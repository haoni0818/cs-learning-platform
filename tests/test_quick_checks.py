"""Quick-check workflow on synthetic profiles in an isolated PostgreSQL schema."""
import asyncio
import os
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch
from urllib.parse import urlsplit
from uuid import UUID, uuid4

import asyncpg
import httpx
from fastapi import FastAPI, Request

import chapter_run
import quick_check_items
import quick_checks
from production_store import migrate
from revision import save_snapshot
from student_accounts import account_slot


CLASS = "synthetic"
LEARNER = "fixture-a"
PEER = "fixture-b"
SEND = "/v1/teacher/quick-checks"
CHECK = "/v1/quick-checks"


def batch(*learners):
    return dict(views=[account_slot(CLASS, s) for s in learners],
                unit=1, step=0, request_id=str(uuid4()))


class QuickChecks(IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        url = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        if (url.path != "/cs_validation_v023" or url.hostname not in ("127.0.0.1", "::1", "localhost")
                or url.query or url.fragment):
            self.skipTest("Requires dedicated local validation database")
        schema = "quick_checks_" + uuid4().hex
        self.db = await asyncpg.connect(url.geturl())
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await self.db.execute("SET search_path TO " + schema)
        await migrate(self.db)

        async def student(request: Request):
            return dict(tenant_id=request.headers.get("tenant", CLASS),
                        subject_id=request.headers.get("student", LEARNER))

        async def teacher(request: Request):
            return dict(tenant_id=CLASS, subject_id=request.headers.get("teacher", "issuer"))

        app = FastAPI()
        app.state.pool = await asyncpg.create_pool(url.geturl(), min_size=1, max_size=4,
                                                   server_settings={"search_path": schema})
        self.addAsyncCleanup(app.state.pool.close)
        members = [LEARNER, PEER, "first", "miss", "unseen"]
        app.state.local_names = {(CLASS, s): "private-" + s for s in members}
        app.state.local_slots = {(CLASS, s): uuid4().hex for s in members}
        self.private_slot = app.state.local_slots[CLASS, LEARNER]
        app.include_router(quick_checks.routes(student, teacher, AsyncMock()))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))
        for learner in members + ["excluded"]:
            await save_snapshot(self.db, CLASS, learner, dict(records=[], topics=[]))
        await self.practice(LEARNER, False, True)

    async def practice(self, learner, *results, step=0):
        for tries, correct in enumerate(results):
            async with self.db.transaction():
                item = (await chapter_run._read(self.db, CLASS, learner, 1, quick=True))["current"]
                solution = chapter_run.item_for(CLASS, learner, 1, step, item["variant"], item["skill"])
                body = chapter_run.Check(unit=1, step=step, tries=tries, quick=True, request_id=uuid4(),
                                         answer=solution.answer if correct else "0")
                result = await chapter_run._check(self.db, CLASS, learner, body)
                self.assertEqual(result["correct"], correct)

    async def current(self):
        return (await self.client.get(CHECK + "/current")).json()["task"]

    async def test_all_or_none_roster_eligibility_and_replay(self):
        await self.practice(PEER, False, True)
        await self.practice("excluded", False, True)
        await self.practice("first", True)
        await self.practice("miss", False)
        send = self.client.post
        for learner, code in (("excluded", 404), ("unseen", 409), ("first", 409), ("miss", 409),
                              (LEARNER, 422)):
            res = await send(SEND, json=batch(LEARNER, learner))
            self.assertEqual(res.status_code, code)
        for view in (self.private_slot, account_slot("other", LEARNER)):
            res = await send(SEND, json=dict(batch(LEARNER), views=[view]))
            self.assertEqual(res.status_code, 404)
        body = batch(LEARNER, PEER)
        with patch.object(quick_check_items, "select_variants", return_value={LEARNER: 0, PEER: None}):
            self.assertEqual((await send(SEND, json=body)).status_code, 409)
        self.assertIsNone(await self.current())
        a, b = await asyncio.gather(send(SEND, json=body), send(SEND, json=dict(body, views=body["views"][::-1])))
        self.assertEqual(a.status_code, 200)
        self.assertEqual(a.json(), b.json())
        self.assertEqual(set(a.json()), {"count", "batch"})
        self.assertEqual(a.json()["count"], 2)
        other = dict(body, views=body["views"][:1])
        self.assertEqual((await send(SEND, json=other)).status_code, 409)
        report = await quick_checks.class_status(self.db, CLASS, [LEARNER, PEER], "issuer")
        self.assertTrue(all(report[s][1, 0]["can_cancel"] for s in report))
        self.assertNotIn(self.private_slot, str(report))
        self.assertNotIn("private-", str(report))
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_quick_checks"), 2)

    async def test_one_answer_recovery_and_retry_only_after_miss(self):
        post, get = self.client.post, self.client.get
        a, b = await asyncio.gather(*(post(SEND, json=batch(LEARNER)) for _ in range(2)))
        self.assertEqual(sorted((a.status_code, b.status_code)), [200, 409])
        task = await self.current()
        path = CHECK + "/" + task["id"]
        self.assertEqual(task["status"], "pending")
        self.assertNotIn("prompt", task)
        question = (await get(path)).json()
        self.assertIsNone(question["worked"])
        self.assertTrue({"answer", "variant", "hint", "learner_id"}.isdisjoint(question))
        for headers in ({"tenant": "other"}, {"student": PEER}):
            self.assertEqual((await get(path, headers=headers)).status_code, 404)
        answer = path + "/answer"
        miss = dict(request_id=str(uuid4()), answer="0")
        self.assertEqual((await post(answer, json=dict(miss, answer="?"))).status_code, 422)
        received = await post(answer, json=miss)
        self.assertEqual(received.json()["status"], "missed")
        self.assertTrue(received.json()["worked"])
        self.assertEqual((await post(answer, json=miss)).json(), received.json())
        self.assertEqual((await post(answer, json=dict(miss, answer="1"))).status_code, 409)
        self.assertEqual((await get(path)).json(), received.json())
        self.assertIsNone(await self.current())
        self.assertEqual((await post(SEND, json=batch(LEARNER))).status_code, 200)
        again = (await self.current())["id"]
        path = CHECK + "/" + again
        self.assertNotEqual((await get(path)).json()["prompt"], question["prompt"])
        answer = path + "/answer"
        self.assertEqual((await post(answer, json=miss)).status_code, 409)
        variant = await self.db.fetchval("SELECT variant FROM school_quick_checks WHERE id=$1", UUID(again))
        solution = quick_check_items.item_for(CLASS, LEARNER, 1, 0, variant).answer
        results = await asyncio.gather(*(post(answer, json=dict(answer=solution, request_id=str(uuid4())))
                                         for _ in range(2)))
        self.assertEqual(sorted(r.status_code for r in results), [200, 409])
        self.assertEqual((await post(SEND, json=batch(LEARNER))).status_code, 409)
        report = await quick_checks.class_status(self.db, CLASS, [LEARNER])
        self.assertEqual(report[LEARNER][1, 0]["status"], "passed")
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_chapter_checks"), 2)
        for table in ("school_attempts", "school_recall_checks"):
            self.assertEqual(await self.db.fetchval("SELECT count(*) FROM " + table), 0)

    async def test_cancel_scope_replay_and_answer_race(self):
        post, put = self.client.post, self.client.put
        body = batch(LEARNER)
        original = await post(SEND, json=body)
        task = (await self.current())["id"]
        cancel = SEND + "/" + task + "/cancel"
        self.assertEqual((await put(cancel, headers={"teacher": "another"})).status_code, 404)
        self.assertEqual((await put(cancel)).status_code, 200)
        self.assertEqual((await put(cancel)).status_code, 200)
        self.assertEqual((await post(SEND, json=body)).json(), original.json())
        self.assertIsNone(await self.current())
        self.assertEqual((await self.client.get(CHECK + "/" + task)).status_code, 409)
        self.assertEqual((await post(SEND, json=batch(LEARNER))).status_code, 200)
        task = (await self.current())["id"]
        cancel = SEND + "/" + task + "/cancel"
        answer = CHECK + "/" + task + "/answer"
        results = await asyncio.gather(put(cancel), post(answer, json=dict(request_id=str(uuid4()), answer="0")))
        self.assertEqual(sorted(r.status_code for r in results), [200, 409])
        self.assertIsNone(await self.current())
