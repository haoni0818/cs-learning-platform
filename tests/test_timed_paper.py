"""Synthetic papers in a disposable schema on the local validation cluster."""
import asyncio
import os
import unittest
from unittest.mock import AsyncMock
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
from fastapi import FastAPI, HTTPException, Request
import httpx

import production_store
import timed_paper


P1, P2 = "9618_s21_11", "9618_w24_23"


def question(qid, marks):
    return dict(id=qid, max_marks=marks, topic="Synthetic", prompt="private-prompt",
                rubric="private-rubric", paper=int(qid[9]) if qid.startswith("9618_") else None)


def start(paper_id):
    return dict(paper_id=paper_id, request_id=str(uuid4()))


class TimedPaper(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        uri = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        if (uri.hostname not in ("127.0.0.1", "localhost", "::1") or uri.query
                or uri.path != "/cs_validation_v023"):
            self.skipTest("Requires local validation database")
        schema = "timed_" + uuid4().hex
        self.db = await asyncpg.connect(uri.geturl())
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await self.db.execute("SET search_path TO " + schema)
        await production_store.migrate(self.db)
        await production_store.import_questions(self.db, [
            question(f"demo-{n}", marks) for n, marks in enumerate((1, 1, 1, 2))
        ])

        async def student(request: Request):
            who = request.headers.get("fixture-user", "private-student")
            if who == "teacher":
                raise HTTPException(403)
            return dict(tenant_id=request.headers.get("fixture-group", "private-class"), subject_id=who)

        self.budget = AsyncMock()
        app = FastAPI()
        app.include_router(timed_paper.routes(student, self.budget))
        app.state.pool = await asyncpg.create_pool(uri.geturl(), min_size=1, max_size=4,
                                                  server_settings={"search_path": schema})
        self.addAsyncCleanup(app.state.pool.close)
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))

    async def call(self, path="", data=None, status=200, **headers):
        result = await self.client.request("POST" if data is not None else "GET", "/v1/timed"+path,
                                           headers=headers, json=data)
        self.assertEqual(result.status_code, status, result.text[:120])
        for field in ("private-", "tenant_id", "learner_id", "fingerprint", "rubric", "prompt"):
            self.assertNotIn(field, result.text)
        return result.json()

    async def test_complete_papers_only_and_numeric_question_order(self):
        self.assertEqual((await self.call())["papers"][0]["paper_id"], "sample")
        await production_store.import_questions(self.db, [
            question("9618_s21_12_q1", 35), question("9618_s21_12_q3", 40),
            question("9618_s21_13_q1", 74), question("9618_w24_31_q1", 75),
            question("9618_w24_22_q2", 75)
        ])
        self.assertEqual((await self.call())["papers"], [])
        for paper in ("sample", "9618_s21_12", "9618_s21_13"):
            await self.call("/start", start(paper), 404)
        await production_store.import_questions(self.db, [
            question(f"{P1}_q{n}", 7 if n <= 5 else 8) for n in range(1, 11)
        ] + [question(P2+"_q1", 40), question(P2+"_q2", 35)])
        papers = (await self.call())["papers"]
        self.assertEqual({p["paper_id"]: (p["marks"], p["minutes"], p["count"]) for p in papers},
                         {P1: (75, 90, 10), P2: (75, 120, 2)})
        body = start(P1)
        session = await self.call("/start", body)
        self.assertEqual([q["question_id"] for q in session["items"]],
                         [f"{P1}_q{n}" for n in range(1, 11)])
        self.assertTrue(5300 < session["remaining_seconds"] <= 5400)
        await self.call("/start", dict(body, paper_id=P2), 409)
        await self.call("/start", start(P2), 409)
        await self.call("/start", dict(body, minutes=500), 422)
        path = "/" + session["id"]
        save = dict(revision=0, question_id=P1+"_q1", answer="First draft", flagged=True, position=1)
        delta = await self.call(path+"/save?compact=true", save)
        self.assertEqual(set(delta), {"id", "revision", "position", "remaining_seconds", "status", "item"})
        self.assertEqual(delta["revision"], 1)
        self.assertEqual(delta["item"]["answer"], save["answer"])
        self.assertEqual(delta["item"], (await self.call(path))["items"][0])
        await self.call(path+"/save?compact=true", save, 409)

    async def test_ownership_competing_devices_and_sealed_receipts(self):
        body = start("sample")
        first, replay = await asyncio.gather(*(self.call("/start", body) for _ in range(2)))
        self.assertEqual(first["id"], replay["id"])
        path = "/" + first["id"]
        save = dict(revision=0, question_id="demo-0", answer="  IF X\n    THEN", flagged=True, position=1)
        for headers in ({"fixture-user": "peer"}, {"fixture-group": "other"}):
            self.assertIsNone((await self.call(**headers))["active"])
            await self.call(path, status=404, **headers)
            await self.call(path+"/save", save, 404, **headers)
            await self.call(path+"/finish", {"revision": 0}, 404, **headers)
        await self.call(status=403, **{"fixture-user": "teacher"})
        for change in (dict(position=4), dict(question_id="other"), dict(answer="a\x00b"),
                       dict(answer="x"*12001), dict(flagged=1), dict(revision=False), dict(deadline=99)):
            await self.call(path+"/save", dict(save, **change), 422)
        saves = await asyncio.gather(*(self.client.post("/v1/timed"+path+"/save",
                    json=dict(save, flagged=flag)) for flag in (True, False)))
        self.assertEqual(sorted(r.status_code for r in saves), [200, 409])
        winner = next(r.json() for r in saves if r.status_code == 200)
        current = (await self.call())["active"]
        self.assertEqual(current["items"], winner["items"])
        self.assertEqual((current["revision"], current["position"]), (1, 1))
        self.assertEqual(current["items"][0]["answer"], save["answer"])
        await self.call(path+"/finish", {"revision": 0}, 409)
        receipt = await self.call(path+"/finish", {"revision": 1})
        self.assertEqual((receipt["status"], receipt["remaining_seconds"]), ("submitted", 0))
        self.assertEqual(receipt["items"], current["items"])
        self.assertEqual(await self.call(path+"/finish", {"revision": 1}), receipt)
        self.assertEqual(await self.call("/start", body), receipt)
        await self.call(path+"/save", dict(save, revision=2), 409)
        recent = (await self.call())["recent"][0]
        self.assertEqual((recent["answered"], recent["count"]), (1, 4))
        self.assertNotIn("items", recent)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"), 0)
        self.assertEqual({call.args[2] for call in self.budget.await_args_list},
                         {"timed-start", "timed-read", "timed-save", "timed-finish"})

    async def test_read_and_late_save_persist_server_expiry(self):
        for via_read in (True, False):
            session = await self.call("/start", start("sample"))
            path = "/" + session["id"]
            await self.db.execute("""UPDATE school_timed_sessions SET
                started_at=started_at-interval '1 day',deadline=deadline-interval '1 day' WHERE id=$1""",
                session["id"])
            if via_read:
                overview = await self.call()
                self.assertIsNone(overview["active"])
                self.assertEqual(overview["recent"][0]["status"], "expired")
            else:
                await self.call(path+"/save", dict(revision=0, question_id="demo-0", answer="late",
                                                    flagged=False, position=0), 409)
            self.assertTrue(await self.db.fetchval("""SELECT status='expired' AND closed_at=deadline
                FROM school_timed_sessions WHERE id=$1""", session["id"]))
            sealed = await self.call(path+"/finish", {"revision": 0})
            self.assertEqual((sealed["status"], sealed["remaining_seconds"]), ("expired", 0))
            self.assertEqual(sealed["items"][0]["answer"], "")
            self.assertEqual(await self.call(path), sealed)
