"""Cookie sessions across two browsers, isolated validation PostgreSQL and Redis DB 9."""
import os
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
import httpx
from redis.asyncio import Redis
from starlette.datastructures import State

import chapter_run
from production_api import app
from production_store import issue_token, migrate
from revision import save_snapshot
import student_accounts as accounts


class CrossDevice(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        pg = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        redis = urlsplit(os.getenv("SCHOOL_TEST_REDIS_URL", ""))
        if (pg.path != "/cs_validation_v023" or redis.path != "/9" or pg.query or redis.query
                or any(u.hostname not in ("localhost", "127.0.0.1", "::1") for u in (pg, redis))):
            self.skipTest("Requires local cs_validation_v023 and isolated Redis DB 9")

        schema = "devices_" + uuid4().hex
        db = await asyncpg.connect(pg.geturl(), server_settings={"search_path": schema})
        self.addAsyncCleanup(db.close)
        await db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await migrate(db)
        pool = await asyncpg.create_pool(pg.geturl(), min_size=1, max_size=4,
                                         server_settings={"search_path": schema})
        self.addAsyncCleanup(pool.close)
        self.cache = Redis.from_url(redis.geturl())
        self.addAsyncCleanup(self.cache.aclose)
        self.enterContext(patch.object(app, "state", State(dict(pool=pool, redis=self.cache))))
        self.enterContext(patch("production_api.api_key", return_value=None))

        self.group, self.me, self.peer, staff = (str(uuid4()) for _ in range(4))
        self.teacher = {"Authorization": "Bearer " + await issue_token(db, self.group, staff, "teacher", 1)}
        self.keys = [f"school:rate:invites:{self.group}:{staff}"]
        self.addAsyncCleanup(self.cleanup_keys)
        for subject in (self.me, self.peer):
            await save_snapshot(db, self.group, subject, dict(records=[], topics=[], materials=0))
            for lane in ("chapter-read", "chapter-check", "draft-write", "draft-read"):
                self.keys.append(f"school:rate:{lane}:{self.group}:{subject}")

        async def preview(scope, receive, send):
            if scope["path"] == "/":
                scope.setdefault("state", {}).update(personal_workspace=True, park_pilot=True)
            await app(scope, receive, send)

        self.phone, self.desktop = [await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=preview, client=(schema, 1234)),
            base_url="https://school.test", headers={"Origin": "https://school.test"},
            trust_env=False)) for _ in range(2)]
        self.auth_key("addr-" + schema)

    async def cleanup_keys(self):
        await self.cache.delete(*self.keys)

    def auth_key(self, suffix):
        self.keys.append("school:auth:" + accounts.digest(suffix).hex())

    async def register(self, client, subject):
        invitation = await client.post("/v1/teacher/invites", headers=self.teacher,
                                       json={"view": accounts.account_slot(self.group, subject)})
        self.assertEqual(invitation.status_code, 200)
        credentials = dict(username=uuid4().hex, password=uuid4().hex)
        self.auth_key("user-" + credentials["username"])
        reg = await client.post("/v1/auth/register",
                                json=dict(credentials, invite=invitation.json()["invite"]))
        self.assertEqual(reg.status_code, 200)
        self.assertIn("HttpOnly", reg.headers["set-cookie"])
        self.assertIn("Secure", reg.headers["set-cookie"])
        await self.bind(client, reg)
        return credentials

    async def bind(self, client, receipt):
        client.headers.pop("X-CS-Session-Tag", None)
        session = await client.get("/v1/session")
        self.assertEqual(session.status_code, 200)
        tag = session.json()["session_tag"]
        self.assertEqual(receipt.json()["session_tag"], tag)
        client.headers["X-CS-Session-Tag"] = tag

    async def test_same_student_resumes_checked_progress_and_signs_out_one_device_at_a_time(self):
        phone, desktop = self.phone, self.desktop
        user = await self.register(phone, self.me)
        login = await desktop.post("/v1/auth/login", json=user)
        self.assertEqual(login.status_code, 200)
        await self.bind(desktop, login)
        self.assertNotEqual(phone.headers["X-CS-Session-Tag"], desktop.headers["X-CS-Session-Tag"])

        path = "/v1/chapter-run"
        item = chapter_run.item_for(self.group, self.me, 1, 0)
        answer = dict(unit=1, step=0, tries=0, answer=item.answer, request_id=str(uuid4()))
        result = await phone.post(path+"/check", json=answer)
        self.assertTrue(result.json()["correct"])
        self.assertEqual((await desktop.get(path+"?unit=1")).json()["current"]["step"], 1)
        stale = await desktop.post(path+"/check", json=dict(answer, request_id=str(uuid4())))
        self.assertEqual(stale.status_code, 409)
        self.assertEqual((await desktop.post(path+"/check", json=answer)).json(), result.json())

        self.assertEqual((await phone.delete("/v1/session")).status_code, 200)
        self.assertEqual((await phone.get("/v1/session")).status_code, 401)
        self.assertEqual((await desktop.get("/v1/session")).status_code, 200)
        self.assertEqual((await desktop.get(path+"/summary")).json()["completed"], 1)
        self.assertEqual((await desktop.delete("/v1/session")).status_code, 200)
        self.assertEqual((await desktop.get("/v1/session")).status_code, 401)

    async def test_preview_entry_and_switched_accounts_do_not_inherit_private_drafts(self):
        phone, desktop = self.phone, self.desktop
        user = await self.register(phone, self.me)
        await self.bind(desktop, await desktop.post("/v1/auth/login", json=user))
        for url in ("/", "/?view=teacher"):
            self.assertTrue('id="personal-entry"' in (await desktop.get(url)).text, url)
        self.assertTrue('id="student-login"' in (await desktop.get("/?login=1")).text)

        path = "/v1/community/drafts/" + str(uuid4())
        draft = dict(revision=0, topic=chapter_run.TOPICS[0], title="One byte", body="Eight bits")
        self.assertEqual((await desktop.put(path, json=draft)).status_code, 200)
        self.assertEqual((await phone.get(path)).json()["body"], draft["body"])
        old = phone.headers["X-CS-Session-Tag"]
        previous = accounts.digest(phone.cookies[accounts.COOKIE])
        await self.register(phone, self.peer)
        self.assertFalse(await app.state.pool.fetchval(
            "SELECT EXISTS(SELECT 1 FROM school_login_sessions WHERE digest=$1)", previous))
        self.assertEqual((await phone.get(path)).status_code, 404)
        stale = await phone.put(path, json=draft, headers={"X-CS-Session-Tag":old})
        self.assertEqual(stale.status_code, 401)
        self.assertEqual((await phone.get(path)).status_code, 404)
        self.assertEqual((await desktop.get(path)).json()["body"], draft["body"])
