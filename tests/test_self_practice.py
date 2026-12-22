"""Exercise private practice, teacher submission and opt-in tutoring without external I/O."""
import asyncio
import json
import os
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4


ANSWER = "My synthetic result is five."
REPLY = "Check the place value of the leftmost bit."


class PrivatePayloadTest(unittest.TestCase):
    def test_whole_answer_or_no_dispatch(self):
        from production_tutor import build_self_check, GatewayError
        row = dict(prompt="Sample", answer="(a) " + "x" * 2100 + " (b) last", name="hidden",
                   rubric="hidden", score=5, history=["hidden"])
        payload = build_self_check(row, "fixture")
        message, = payload["input"]
        self.assertEqual(json.loads(message["content"]), {key:row[key] for key in ("prompt","answer")})
        self.assertFalse(payload["store"])
        self.assertLessEqual(payload["max_output_tokens"], 240)
        with self.assertRaises(GatewayError):
            build_self_check({**row, "answer":"字" * 9000}, "fixture")


@unittest.skipUnless(os.getenv("SCHOOL_TEST_DATABASE_URL") and os.getenv("SCHOOL_TEST_REDIS_URL"),
                     "Requires the validation database and isolated Redis DB 9")
class SelfPracticeTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import asyncpg
        import httpx
        from redis.asyncio import Redis
        from starlette.datastructures import State
        import student_presence
        from ai_permissions import set_permissions
        from production_api import app
        from production_store import import_questions, issue_token, migrate

        pg = urlsplit(os.environ["SCHOOL_TEST_DATABASE_URL"])
        redis = urlsplit(os.environ["SCHOOL_TEST_REDIS_URL"])
        if (pg.path != "/cs_validation_v023" or redis.path != "/9" or pg.query or redis.query
                or any(url.hostname not in ("localhost", "127.0.0.1", "::1") for url in (pg, redis))):
            self.skipTest("Use local cs_validation_v023 and Redis DB 9 without query overrides")
        self.enterContext(patch.dict(os.environ, {"OPENAI_API_KEY": "synthetic-test-only-key",
                              "OPENAI_API_KEY_FILE": "", "SCHOOL_OPENAI_DPAPI_FILE": ""}))
        schema = "practice_" + uuid4().hex
        dsn = pg._replace(query="search_path=" + schema).geturl()
        self.db = await asyncpg.connect(dsn)
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await migrate(self.db)
        await import_questions(self.db, [dict(id="private-test", topic="Numbers", max_marks=1,
            prompt="Convert binary 101 to denary.", rubric="PRIVATE TEACHER RUBRIC")])
        pool = await asyncpg.create_pool(dsn, min_size=1, max_size=5)
        self.addAsyncCleanup(pool.close)
        cache = Redis.from_url(redis.geturl())
        self.addAsyncCleanup(cache.aclose)
        self.calls = []

        async def mock_provider(request):
            self.calls.append(request.content)
            return httpx.Response(200, json={"status": "completed", "output": [
                {"type": "message", "role": "assistant", "content": [{"type": "output_text", "text": REPLY}]}]})

        async def clear_student(tenant, student):
            await student_presence.leave(cache, student_presence.scope_id(tenant, student))
            await cache.delete(f"school:rate:submit:{tenant}:{student}", f"school:rate:tutor:{tenant}:{student}")

        model = await self.enterAsyncContext(httpx.AsyncClient(transport=httpx.MockTransport(mock_provider),
                                                               trust_env=False))
        self.enterContext(patch.object(app, "state", State(dict(pool=pool, redis=cache, model_http=model))))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))
        group, other, subject = (str(uuid4()) for _ in range(3))
        self.users = {"me": (group, subject), "peer": (group, str(uuid4())), "outside": (other, subject),
                      "teacher": (group, str(uuid4())), "other_teacher": (other, str(uuid4()))}
        self.auth = {}
        for account, pair in self.users.items():
            role = "teacher" if account.endswith("teacher") else "student"
            self.auth[account] = {"Authorization": "Bearer " + await issue_token(self.db, *pair, role, 1)}
            if role == "student":
                await set_permissions(self.db, *pair, ["grading", "tutor"])
                self.addAsyncCleanup(clear_student, *pair)
        self.rid = str(uuid4())
        self.body = dict(request_id=self.rid, question_id="private-test", answer=ANSWER,
                         practice_only=True, ai_grading_consent=False)

    async def call(self, user="me", method="GET", path="/v1/attempts", status=200, **kw):
        r = await self.client.request(method, path, headers=self.auth[user], **kw)
        self.assertEqual(r.status_code, status)
        self.assertIn("no-store", r.headers["cache-control"])
        return r.json()

    async def submit(self, user="me", status=200, **changes):
        result = await self.call(user, "POST", status=status, json={**self.body, **changes})
        if status == 200:
            return result["attempt_id"]

    async def publish(self, aid, status, user="teacher"):
        return await self.call(user, "PUT", "/v1/teacher/reviews/" + aid, status,
                               json=dict(previous_revision=0, score=1, feedback="Teacher feedback"))

    async def work(self):
        from production_grading import process_one

        async def forbidden(client, payload):
            self.fail("The grading worker must not send private practice or non-consenting submissions")
        return await process_one(self.db, None, transport=forbidden, model="fixture")

    async def test_directory_stays_local_on_both_ai_paths(self):
        from production_api import app
        app.state.local_names = {self.users["me"]: "合成名甲", self.users["peer"]: "合成名乙"}
        aid = await self.submit(answer="合成 名乙 101")
        turn = dict(request_id=self.rid, message="Hint?", include_answer=True, consent=True)
        route = f"/v1/attempts/{aid}/tutor"
        await self.call("me", "POST", route, 422, json=turn)
        await self.call("me", "POST", route, 422,
                        json={**turn, "include_answer":False, "message":"合成名甲"})
        await self.submit(status=422, request_id=str(uuid4()), practice_only=False,
                          ai_grading_consent=True, answer="101 合成名甲")
        self.assertEqual(self.calls, [])
        await self.submit(request_id=str(uuid4()), practice_only=False)
        queue = await self.call("teacher", "GET", "/v1/teacher/queue")
        self.assertEqual(len(queue), 1)
        self.assertEqual(queue[0]["display_name"], "合成名甲")
        self.assertNotIn("learner_id", queue[0])
        self.assertEqual(await self.call("other_teacher", "GET", "/v1/teacher/queue"), [])

    async def test_invalid_consent_and_private_replays_never_dispatch(self):
        await self.submit(ai_grading_consent="true", status=422)
        await self.submit(user="teacher", status=403)
        self.assertEqual(await self.call(), [])
        ids = await asyncio.gather(*(self.submit() for _ in range(5)))
        self.assertEqual(len(set(ids)), 1)
        await self.submit(ai_grading_consent=True, status=409)
        await self.submit(practice_only=False, status=409)
        await self.submit(answer="Changed work", status=409)
        self.assertFalse(await self.work())
        self.assertEqual(await self.call("teacher", path="/v1/teacher/queue"), [])
        await self.publish(ids[0], 404)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_reviews"), 0)
        row, = await self.call()
        self.assertEqual((row["id"], row["answer"]), (ids[0], ANSWER))
        self.assertIs(row["practice_only"], True)
        self.assertEqual(row["phase"], "practice")
        self.assertIn("Saved as practice", row["status_message"])
        self.assertIsNone(row["self_feedback"])
        self.assertEqual(self.calls, [])

    async def test_legacy_teacher_submission_and_private_attempt_coexist(self):
        practice = await self.submit()
        normal = dict(self.body, request_id=str(uuid4()), answer="Work for teacher")
        del normal["practice_only"]
        regular = (await self.call(method="POST", json=normal))["attempt_id"]
        await self.submit(request_id=normal["request_id"], answer=normal["answer"], status=409)
        self.assertTrue(await self.work())
        self.assertFalse(await self.work())
        queued, = await self.call("teacher", path="/v1/teacher/queue")
        self.assertEqual(queued["id"], regular)
        self.assertTrue(queued["teacher_marking"])
        self.assertEqual(await self.call("other_teacher", path="/v1/teacher/queue"), [])
        await self.publish(regular, 404, "other_teacher")
        await self.publish(practice, 404)
        await self.publish(regular, 200)
        rows = {row["id"]: row for row in await self.call()}
        self.assertEqual(set(rows), {practice, regular})
        self.assertIs(rows[regular]["practice_only"], False)
        self.assertEqual(rows[regular]["phase"], "published")
        self.assertEqual(rows[regular]["feedback"], "Teacher feedback")
        self.assertEqual(rows[practice]["phase"], "practice")
        for row in rows.values():
            self.assertIsNone(row["self_feedback"])
        self.assertEqual(self.calls, [])

    async def test_explicit_tutor_reply_is_private_and_replayed_once(self):
        from ai_permissions import set_permissions

        aid = await self.submit()
        route = f"/v1/attempts/{aid}/tutor"
        turn = dict(request_id=self.rid, message="Can you give a hint?", include_answer=True, consent=True)
        await self.call("me", "POST", route, 403, json={**turn, "consent": False})
        await self.call("teacher", "POST", route, 403, json=turn)
        for account in ("peer", "outside"):
            self.assertEqual(await self.call(account), [])
            await self.call(account, "POST", route, 404, json=turn)
            self.assertNotEqual(await self.submit(user=account, answer="Other private work"), aid)
        self.assertEqual(self.calls, [])
        for _ in range(2):
            reply = await self.call("me", "POST", route, json=turn)
            self.assertEqual(reply["reply"], REPLY)
        self.assertEqual(await self.submit(), aid)
        self.assertEqual(len(self.calls), 1)
        prompt = json.loads(self.calls[0])["input"][0]["content"]
        self.assertEqual(json.loads(prompt)["answer"], ANSWER)
        for forbidden in ("PRIVATE TEACHER RUBRIC", "Other private work", aid, self.rid, *self.users["me"]):
            self.assertNotIn(forbidden.encode(), self.calls[0])
        row, = await self.call()
        self.assertEqual(row["self_feedback"], REPLY)
        self.assertEqual(row["phase"], "practice")
        for account in ("peer", "outside"):
            other, = await self.call(account)
            self.assertIsNone(other["self_feedback"])
            self.assertEqual(other["answer"], "Other private work")
        self.assertEqual(await self.call("teacher", path="/v1/teacher/queue"), [])
        self.assertFalse(await self.work())
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_turns"), 1)
        for permissions in ([], ["tutor"]):
            await set_permissions(self.db, *self.users["me"], permissions)
            self.assertIsNone((await self.call())[0]["self_feedback"])

    async def test_ordinary_tutor_turns_are_not_saved_as_self_feedback(self):
        aid = await self.submit()
        route = f"/v1/attempts/{aid}/tutor"
        for request_id, include in ((self.rid, False), (str(uuid4()), True)):
            turn = dict(request_id=request_id, message="Which bit should I check?",
                        include_answer=include, consent=True)
            await self.call("me", "POST", route, json=turn)
            self.assertIsNone((await self.call())[0]["self_feedback"])
        self.assertEqual(len(self.calls), 2)
        self.assertNotIn(ANSWER.encode(), self.calls[0])
        self.assertIn(ANSWER.encode(), self.calls[1])
