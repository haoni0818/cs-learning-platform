"""Private practice set checks. All records are synthetic and rolled back."""
import json
import os
import unittest
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
import httpx
from fastapi import FastAPI, Request

from practice_sets import current, publish, roster
from production_store import import_questions, migrate
from revision import routes, save_snapshot


Q1, Q2 = "9618_s25_22_q6", "9618_w23_21_q3"
PLAN = dict(key="test-01", title="Synthetic exercise", intro="Demo", items=[
    dict(question_id=Q1, title="One", guide="Choose a number",
         check=dict(prompt="Synthetic", answers=["2", "-1"], feedback="Test only")),
    dict(question_id=Q2, title="Two", guide="Trace", optional=True),
])


def local_test_db():
    uri = urlsplit(os.environ.get("SCHOOL_TEST_DATABASE_URL", ""))
    return (uri.hostname in ("localhost", "127.0.0.1", "::1") and
            uri.path == "/cs_validation_v023" and not uri.query)


@unittest.skipUnless(local_test_db(), "Requires isolated local validation database")
class PrivateSets(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        db = self.db = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"])
        self.addAsyncCleanup(db.close)
        tx = db.transaction()
        await tx.start()

        async def rollback():
            await tx.rollback()

        self.addAsyncCleanup(rollback)
        schema = "practice_" + uuid4().hex
        await db.execute("CREATE SCHEMA " + schema)
        await db.execute("SET LOCAL search_path TO " + schema)
        await migrate(db)
        await migrate(db)
        for tenant, learner in (("one", "learner"), ("one", "peer"), ("two", "learner")):
            await save_snapshot(db, tenant, learner, dict(records=[], materials=0, topics=[]))
        await import_questions(db, [
            dict(id=q, paper=2, topic="Chapter 10 · test", prompt="Data", rubric="private-rubric", max_marks=4)
            for q in (Q1, Q2)])
        self.grant = await db.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES ('one','learner','grading') RETURNING grant_version""")

    async def attempt(self, qid, second, *, tenant="one", learner="learner", ai=None, teacher=None):
        aid = uuid4()
        await self.db.execute("""INSERT INTO school_attempts(id,tenant_id,learner_id,request_id,
                  question_id,answer,created_at,ai_grading_consent,ai_grading_grant_version,practice_only)
            VALUES($1,$2,$3,$4,$5,'private-answer',now()+$6*interval '1 second',$7,$8,$9)""",
            aid, tenant, learner, uuid4(), qid, second, ai is not None, self.grant, teacher is None)
        result = None
        if ai is not None:
            result = json.dumps(dict(assessor="openai_responses_rubric_v2", validation_code="ok",
                                     suggested_score=ai, learner=dict(score=ai, feedback="private-feedback",
                                     points=[dict(awarded=ai, part="x", feedback="private-feedback")])))
        await self.db.execute("""INSERT INTO school_jobs(attempt_id,state,result)
            VALUES ($1,'complete',$2)""", aid, result)
        if teacher is not None:
            await self.db.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
                VALUES($1,1,$2,'private-feedback','synthetic')""", aid, teacher)

    async def test_atomic_replacement_and_idempotent_replay(self):
        db = self.db
        self.assertTrue(await publish(db, "one", "learner", PLAN))
        before = await current(db, "one", "learner")
        self.assertFalse(await publish(db, "one", "learner", PLAN))
        self.assertEqual([r["question_id"] for r in before["items"]], [Q1, Q2])
        self.assertEqual(before["items"][0]["check"], PLAN["items"][0]["check"])
        with self.assertRaises(asyncpg.ForeignKeyViolationError):
            await publish(db, "one", "learner", dict(PLAN, items=[
                PLAN["items"][0], dict(PLAN["items"][1], question_id="9618_s26_23_q9")]))
        with self.assertRaises(ValueError):
            await publish(db, "one", "learner", dict(PLAN, items=PLAN["items"] * 2))
        with self.assertRaises(ValueError):
            await publish(db, "one", "learner", dict(PLAN, items=[PLAN["items"][1]]))
        with self.assertRaises(ValueError):
            await publish(db, "one", "learner", dict(PLAN, items=[dict(PLAN["items"][0], score=4)]))
        with self.assertRaises(ValueError):
            await publish(db, "one", "learner", dict(PLAN, items=[dict(
                PLAN["items"][0], check=dict(PLAN["items"][0]["check"], answers=["non-numeric"]))]))
        self.assertEqual(before, await current(db, "one", "learner"))
        self.assertTrue(await publish(db, "one", "learner", dict(PLAN, items=[PLAN["items"][0]])))
        self.assertEqual(len((await current(db, "one", "learner"))["items"]), 1)
        self.assertFalse(await save_snapshot(db, "one", "learner", dict(records=[], materials=0, topics=[])))
        await save_snapshot(db, "one", "learner", dict(records=[], materials=1, topics=[]))
        self.assertEqual(len((await current(db, "one", "learner"))["items"]), 1)

    async def test_scores_and_scoped_routes(self):
        db = self.db
        await self.attempt(Q1, -1, teacher=4)
        await publish(db, "one", "learner", PLAN)
        await self.attempt(Q1, 1, tenant="two", teacher=4)
        await self.attempt(Q1, 1, learner="peer", teacher=3)
        await self.attempt(Q2, 1)
        items = (await current(db, "one", "learner"))["items"]
        self.assertEqual([(i["attempted"], i["score"]) for i in items], [(False, None), (True, None)])
        await self.attempt(Q1, 1)
        self.assertFalse((await current(db, "one", "learner"))["items"][0]["attempted"])
        await self.attempt(Q1, 2, ai=3)
        await self.attempt(Q1, 3, ai=2, teacher=0)
        await self.attempt(Q1, 4)
        await self.attempt(Q2, 4, ai=4)
        self.assertFalse(await publish(db, "one", "learner", PLAN))
        mine = await current(db, "one", "learner")
        self.assertEqual([i["score"] for i in mine["items"]], [0, 4])
        self.assertIsNone(await current(db, "one", "peer"))
        self.assertIsNone(await current(db, "two", "learner"))
        self.assertEqual(await roster(db, "two"), {})
        staff_plan = json.loads(json.dumps(mine))
        for item in staff_plan["items"]:
            self.assertTrue(item.pop("attempt_id"))
        self.assertEqual(await roster(db, "one"), {"learner": staff_plan})
        self.assertNotIn("private-", json.dumps(mine))

        async def actor(request: Request):
            return dict(tenant_id=request.headers["tenant"], subject_id=request.headers["subject"])

        app = FastAPI()
        app.state.pool = db
        app.include_router(routes(actor, actor, None))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://localhost") as client:
            for tenant, learner, expected in (("one", "learner", mine), ("one", "peer", None),
                                              ("two", "learner", None)):
                for path in ("/v1/revision", "/v1/revision/progress"):
                    response = await client.get(path, headers={"tenant": tenant, "subject": learner},
                                                params=dict(tenant_id="one", learner_id="learner"))
                    self.assertEqual(response.json()["practice_set"], expected)
            for tenant, count in (("one", 1), ("two", 0)):
                response = await client.get("/v1/teacher/revision", headers={"tenant": tenant, "subject": "teacher"})
                self.assertEqual([r["practice_set"] for r in response.json() if r["practice_set"]], [staff_plan] * count)

        await db.execute("UPDATE school_ai_permissions SET grant_version=gen_random_uuid()")
        self.assertEqual([r["score"] for r in (await current(db, "one", "learner"))["items"]], [0, None])
