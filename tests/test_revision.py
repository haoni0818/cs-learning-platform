"""Production ASGI revision routes, synthetic snapshots, private schema and Redis DB 9."""
import asyncio
import os
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4


def snapshot(marker, *parts):
    items = [{"id": item, "part": "Q1", "score": "0/1", "note": marker} for item in parts]
    return {
        "records": [{"title": marker, "items": items}] if items else [],
        "topics": [marker], "materials": [marker],
    }


@unittest.skipUnless(os.getenv("SCHOOL_TEST_DATABASE_URL") and os.getenv("SCHOOL_TEST_REDIS_URL"),
                     "Requires the validation database and isolated Redis DB 9")
class RevisionTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import asyncpg
        import httpx
        from redis.asyncio import Redis
        from starlette.datastructures import State
        from production_api import app
        from production_store import issue_token, migrate
        from revision import save_snapshot
        import student_presence

        pg = urlsplit(os.environ["SCHOOL_TEST_DATABASE_URL"])
        redis = urlsplit(os.environ["SCHOOL_TEST_REDIS_URL"])
        if (pg.path != "/cs_validation_v023" or redis.path != "/9" or pg.query or redis.query
                or any(url.hostname not in ("localhost", "127.0.0.1", "::1") for url in (pg, redis))):
            self.skipTest("Use local cs_validation_v023 and Redis DB 9 without query overrides")
        schema = "revision_" + uuid4().hex
        dsn = pg._replace(query="search_path=" + schema).geturl()
        self.db = await asyncpg.connect(dsn)
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await migrate(self.db)
        pool = await asyncpg.create_pool(dsn, min_size=1, max_size=6)
        self.addAsyncCleanup(pool.close)
        cache = Redis.from_url(redis.geturl())
        self.addAsyncCleanup(cache.aclose)
        self.enterContext(patch.object(app, "state", State(dict(pool=pool, redis=cache))))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))

        # Reuse the same subject in two classes and the same item in three accounts.
        # Neither an unscoped subject query nor an unscoped item update should pass.
        group, other, subject = (str(uuid4()) for _ in range(3))
        self.users = {
            "me": (group, subject), "peer": (group, str(uuid4())), "outside": (other, subject),
            "empty": (group, str(uuid4())), "teacher": (group, str(uuid4())),
            "other_teacher": (other, str(uuid4())),
        }
        self.auth = {}

        async def clear_student(group, subject):
            await student_presence.leave(cache, student_presence.scope_id(group, subject))
            await cache.delete(f"school:rate:revision:{group}:{subject}")

        for account, pair in self.users.items():
            role = "teacher" if account.endswith("teacher") else "student"
            token = await issue_token(self.db, *pair, role, 1)
            self.auth[account] = {"Authorization": "Bearer " + token}
            if role == "student":
                self.addAsyncCleanup(clear_student, *pair)
        self.names = app.state.local_names = {}
        self.slots = app.state.local_slots = {}
        for account, label, slot in (("me", "Zulu", "student"), ("peer", "Alpha", "student2"),
                                     ("outside", "Other school", "student")):
            pair = self.users[account]
            self.names[pair] = label
            self.slots[pair] = slot
            await save_snapshot(self.db, *pair, snapshot("private-" + account, "common", account))

    async def call(self, user, method="GET", path="/v1/revision", status=200, **kw):
        r = await self.client.request(method, path, headers=self.auth.get(user, {}), **kw)
        self.assertEqual(r.status_code, status)
        self.assertIn("no-store", r.headers.get("cache-control", ""))
        return r.json()

    async def check(self, user, answer, request_id=None, exercise="ch1-binary", status=200, **extra):
        return await self.call(user, "POST", "/v1/revision/check", status, json={
            "request_id": request_id or str(uuid4()), "answer": answer, "exercise": exercise, **extra})

    async def revisit(self, user, item, value, status=200):
        return await self.call(user, "PUT", "/v1/revision/items/" + item, status, json={"revisited": value})

    async def test_student_scope_and_missing_profile(self):
        await self.call(None, status=401)
        await self.call("teacher", status=403)
        await self.check("teacher", "182", status=403)
        await self.revisit("teacher", "common", True, 403)
        await self.call("me", path="/v1/teacher/revision", status=403)
        for account in ("me", "peer", "outside"):
            result = await self.call(account, params={"tenant_id": self.users["outside"][0],
                                                      "learner_id": self.users["peer"][1]})
            expected = snapshot("private-" + account, "common", account)
            self.assertEqual({key: result[key] for key in expected}, expected)
            self.assertEqual(result["name"], self.names[self.users[account]])
            self.assertTrue(all(set(q) == {"id", "topic", "prompt", "unit"} for q in result["exercises"]))
            self.assertEqual(result["progress"], {})
        self.assertEqual(await self.call("empty"), {"enabled": False})
        await self.check("empty", "182", status=404)
        await self.revisit("empty", "common", True, 404)

    async def test_concurrent_request_replay_and_progress(self):
        nonce = str(uuid4())
        first = await asyncio.gather(*(self.check("me", "181", nonce) for _ in range(6)))
        self.assertTrue(all(reply == first[0] for reply in first))
        self.assertFalse(first[0]["correct"])
        self.assertNotIn("182", first[0]["feedback"])
        self.assertEqual(first[0]["progress"], {"ch1-binary": {"tries": 1, "passed": False}})
        await self.check("me", "182", nonce, status=409)
        await self.check("me", "181", nonce, "ch1-depth", 409)
        for account in ("peer", "outside"):
            self.assertEqual((await self.call(account))["progress"], {})
            self.assertTrue((await self.check(account, "182", nonce))["correct"])
        self.assertEqual((await self.call("me"))["progress"], first[0]["progress"])
        await self.check("me", "182")
        await self.check("me", "180")
        await self.check("me", "da", exercise="ch1-hex")
        self.assertEqual((await self.call("me"))["progress"], {
            "ch1-binary": {"tries": 3, "passed": True}, "ch1-hex": {"tries": 1, "passed": True}})
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_revision_checks"), 6)

    async def test_invalid_checks_do_not_consume_a_try(self):
        await self.check("me", "182", learner_id=self.users["peer"][1], status=422)
        await self.check("me", "182", exercise="not-a-question", status=422)
        failure = await self.check("me", "private-invalid", status=422)
        self.assertNotIn("private-invalid", str(failure))
        await self.check("me", "182", request_id="bad-id", status=422)
        self.assertEqual((await self.call("me"))["progress"], {})
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_revision_checks"), 0)

    async def test_revisit_is_private_and_idempotent(self):
        await self.revisit("me", "outside", True, 404)
        await self.revisit("peer", "me", True, 404)
        await self.revisit("me", "common", "false", 422)
        for _ in range(2):
            self.assertEqual(await self.revisit("me", "common", True), {"revisited": True})
        self.assertEqual((await self.call("me"))["revisited"], ["common"])
        for account in ("peer", "outside"):
            self.assertEqual((await self.call(account))["revisited"], [])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_revision_notes"), 1)
        await self.revisit("me", "common", False)
        self.assertEqual((await self.call("me"))["revisited"], [])

    async def test_corrected_snapshot_replaces_removed_items_but_preserves_practice(self):
        from revision import save_snapshot
        pair = self.users["me"]
        self.assertFalse(await save_snapshot(self.db, *pair, snapshot("private-me", "common", "me")))
        await self.revisit("me", "me", True)
        await self.revisit("me", "common", True)
        checked = await self.check("me", "182")
        updated = snapshot("corrected", "common", "replacement")
        self.assertTrue(await save_snapshot(self.db, *pair, updated))
        result = await self.call("me")
        self.assertEqual(result["records"], updated["records"])
        self.assertEqual(result["progress"], checked["progress"])
        self.assertEqual(result["revisited"], ["common"])
        await self.revisit("me", "me", True, 404)

    async def test_teacher_only_sees_own_configured_roster_and_aggregates(self):
        from revision import save_snapshot
        group = self.users["me"][0]
        for mapping in (self.names, self.slots):
            pair = group, str(uuid4())
            mapping[pair] = "only-one-setting"
            await save_snapshot(self.db, *pair, snapshot("unlisted", "hidden"))
        await save_snapshot(self.db, *self.users["peer"], snapshot("empty-history"))
        await self.check("me", "182")
        await self.check("me", "182")
        await self.check("me", "5", exercise="ch1-depth")
        path = "/v1/teacher/revision"
        async def summary(role):
            result=await self.call(role,path=path)
            self.assertTrue(all(not r['registered'] and not r['username'] for r in result))
            return [{key:r[key] for key in ("name","view","records","items","passed")} for r in result]
        self.assertEqual(await summary("other_teacher"), [
            dict(name="Other school", view="student", records=1, items=2, passed=0)])
        self.assertEqual(await summary("teacher"), [
            dict(name="Zulu", view="student", records=1, items=2, passed=1),
            dict(name="Alpha", view="student2", records=0, items=0, passed=0)])
        self.slots.clear()
        self.assertEqual(await self.call("teacher", path=path), [])
