"""Synthetic student history through the ASGI app, in a rolled-back schema."""
import json
import os
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4


Q1, Q2, Q3 = "9618_s25_22_q6", "9618_w23_21_q3", "9618_s24_11_q1"
FIELDS = {"id", "question_id", "created_at", "phase", "practice_only", "revision",
          "score", "max_marks", "ai_score", "status_message"}


class AttemptHistory(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        pg = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        redis = urlsplit(os.getenv("SCHOOL_TEST_REDIS_URL", ""))
        if (pg.path != "/cs_validation_v023" or redis.path != "/11" or pg.query or redis.query
                or any(u.hostname not in ("localhost", "127.0.0.1", "::1") for u in (pg, redis))):
            self.skipTest("Requires the local validation database and Redis DB 11")
        import asyncpg
        import httpx
        from redis.asyncio import Redis
        from starlette.datastructures import State
        from production_api import app
        from production_store import import_questions, issue_token, migrate
        import student_presence

        self.db = await asyncpg.connect(pg.geturl())
        self.addAsyncCleanup(self.db.close)
        tx = self.db.transaction()
        await tx.start()

        async def rollback():
            await tx.rollback()

        self.addAsyncCleanup(rollback)
        schema = "history_" + uuid4().hex
        await self.db.execute("CREATE SCHEMA " + schema)
        await self.db.execute("SET LOCAL search_path TO " + schema)
        await migrate(self.db)
        await import_questions(self.db, [dict(id=q, topic="Example", max_marks=4,
            prompt="private-prompt", rubric="private-rubric") for q in (Q1, Q2, Q3)])
        cache = Redis.from_url(redis.geturl())
        self.addAsyncCleanup(cache.aclose)
        self.enterContext(patch.object(app, "state", State(dict(pool=self.db, redis=cache))))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))
        tenant, student = str(uuid4()), str(uuid4())
        self.subjects = {"me": (tenant, student), "peer": (tenant, str(uuid4())),
                         "outside": (str(uuid4()), student), "teacher": (tenant, str(uuid4()))}
        self.auth = {}
        for who, pair in self.subjects.items():
            role = "teacher" if who == "teacher" else "student"
            token = await issue_token(self.db, *pair, role, 1)
            self.auth[who] = {"Authorization": "Bearer " + token}
            if role == "student":
                self.addAsyncCleanup(student_presence.leave, cache, student_presence.scope_id(*pair))
        self.grant = await self.db.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES ($1,$2,'grading') RETURNING grant_version""", tenant, student)

    async def get(self, suffix="/history", who="me", status=200, **params):
        response = await self.client.get("/v1/attempts" + suffix, headers=self.auth.get(who, {}),
                                         params=params)
        self.assertEqual(response.status_code, status)
        self.assertIn("no-store", response.headers["cache-control"])
        return response.json()

    async def record(self, qid, second, *, who="me", ai=None, teacher=None):
        aid, rid = uuid4(), uuid4()
        await self.db.execute("""INSERT INTO school_attempts(id,tenant_id,learner_id,request_id,
             question_id,answer,created_at,ai_grading_consent,ai_grading_grant_version,practice_only)
             VALUES($1,$2,$3,$4,$5,$6,now()+$7*interval '1 second',$8,$9,$10)""",
             aid, *self.subjects[who], rid, qid, "private-answer-" + who, second,
             ai is not None, self.grant if ai is not None else None, teacher is None)
        result = None if ai is None else json.dumps(dict(
            assessor="openai_responses_rubric_v2", validation_code="ok", suggested_score=ai,
            evidence="hidden-teacher-evidence", learner=dict(score=ai, feedback="private-ai",
            points=[dict(awarded=ai, part="(a)", feedback="private-point")] if ai else [])))
        await self.db.execute("INSERT INTO school_jobs(attempt_id,state,result) VALUES($1,'complete',$2)",
                              aid, result)
        if teacher is not None:
            await self.db.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
                VALUES($1,1,$2,'private-teacher','test')""", aid, teacher)
        return str(aid)

    async def test_paging_stable_on_ties_and_new_submissions(self):
        oldest = await self.record(Q2, -1, teacher=3)
        # now() is transaction-stable. All 61 rows share a timestamp.
        ids = sorted([await self.record(Q1, 0) for _ in range(61)], reverse=True)
        first = await self.get()
        self.assertTrue(first["has_more"])
        self.assertEqual([r["id"] for r in first["rows"]], ids[:30])
        old_api = await self.get("")
        self.assertEqual(old_api, (await self.get(limit=50))["rows"])
        self.assertEqual(len(old_api), 50)
        await self.record(Q3, 1)
        second = await self.get(before=ids[29])
        self.assertTrue(second["has_more"])
        self.assertEqual([r["id"] for r in second["rows"]], ids[30:60])
        third = await self.get(before=ids[59])
        self.assertFalse(third["has_more"])
        self.assertEqual([r["id"] for r in third["rows"]], [ids[60], oldest])
        self.assertEqual(await self.get(before=oldest), {"rows": [], "has_more": False})
        item = await self.get(question_id=Q1, before=ids[59], limit=1)
        self.assertFalse(item["has_more"])
        self.assertEqual(item["rows"][0]["id"], ids[-1])
        self.assertEqual(await self.get(anchor=ids[0], limit=1),
                         {"rows": [first["rows"][0]], "has_more": True})
        self.assertEqual(await self.get(question_id=Q2, anchor=oldest),
                         {"rows": third["rows"][1:], "has_more": False})
        summary = await self.get("/overview")
        self.assertEqual(summary["total"], 63)
        self.assertEqual([(q["question_id"], q["count"]) for q in summary["questions"]],
                         [(Q3, 1), (Q1, 61), (Q2, 1)])
        self.assertEqual(summary["questions"][1]["latest"]["id"], ids[0])
        self.assertEqual(summary["questions"][2]["graded"]["id"], oldest)

    async def test_overview_release_rules_and_projection(self):
        from ai_permissions import set_permissions
        self.assertEqual(await self.get("/overview"), {"questions": [], "total": 0})
        await self.record(Q1, 0, ai=4)
        marked = await self.record(Q1, 1, ai=3, teacher=0)
        saved = await self.record(Q1, 2)
        auto = await self.record(Q2, 3, ai=0)
        await self.record(Q3, 4, ai=2)
        published = await self.record(Q3, 5, ai=1, teacher=4)
        summary = await self.get("/overview")
        self.assertNotIn("private-", json.dumps(summary))
        old_api = await self.get("")
        for q in summary["questions"]:
            self.assertEqual(set(q), {"question_id", "latest", "count", "graded"})
            latest = next(r for r in old_api if r["question_id"] == q["question_id"])
            self.assertEqual(q["latest"], {k: latest[k] for k in FIELDS})
            self.assertEqual(set(q["graded"]), {"id", "score", "max_marks", "created_at", "source"})
        published_row, ai_row, saved_row = summary["questions"]
        self.assertEqual(saved_row["latest"]["id"], saved)
        self.assertEqual([tuple(q["graded"][k] for k in ("id", "source", "score"))
                          for q in (published_row, ai_row, saved_row)],
                         [(published, "teacher", 4), (auto, "ai", 0), (marked, "teacher", 0)])
        self.assertNotIn("hidden-teacher-evidence", json.dumps(await self.get()))
        for permissions in ([], ["grading"]):
            await set_permissions(self.db, *self.subjects["me"], permissions)
            rows = (await self.get("/overview"))["questions"]
            self.assertEqual(rows[0]["graded"]["score"], 4)
            self.assertIsNone(rows[1]["graded"])
            self.assertIsNone(rows[1]["latest"]["ai_score"])
            self.assertEqual(rows[2]["graded"]["score"], 0)
            self.assertNotIn("private-ai", json.dumps(await self.get()))

    async def test_access_cursor_scope_and_invalid_queries(self):
        mine = await self.record(Q1, 0)
        other = await self.record(Q2, 1)
        peer = await self.record(Q1, 2, who="peer")
        outside = await self.record(Q1, 3, who="outside")
        for path in ("/history", "/overview"):
            await self.get(path, who=None, status=401)
            await self.get(path, who="teacher", status=403)
            data = await self.get(path, tenant_id=self.subjects["outside"][0],
                                  learner_id=self.subjects["peer"][1])
            self.assertNotIn(peer, json.dumps(data))
            self.assertNotIn(outside, json.dumps(data))
        for key in ("before", "anchor"):
            for bad in (other, peer, outside, str(uuid4())):
                self.assertEqual(await self.get(question_id=Q1, status=404, **{key: bad}),
                                 {"detail": "Unknown attempt"})
            await self.get(status=404, **{key: peer})
            await self.get(status=422, **{key: "not-a-uuid"})
            await self.get(status=422, **{key: [mine, other]})
        for invalid in (dict(anchor=mine, before=mine), dict(limit=0), dict(limit=51),
                        dict(question_id=""), dict(question_id="  "), dict(question_id="q"*121)):
            await self.get(status=422, **invalid)
        self.assertEqual(await self.get(question_id="unknown"), {"rows": [], "has_more": False})

    async def test_pending_and_rejected_grades_keep_last_eligible_score(self):
        valid = await self.record(Q1, 0, ai=1)
        pending = await self.record(Q1, 1, ai=2)
        await self.db.execute("""UPDATE school_jobs SET state='pending', tries=1
                                 WHERE attempt_id=$1""", pending)
        summary = (await self.get("/overview"))["questions"][0]
        self.assertEqual(summary["latest"]["phase"], "retry")
        self.assertEqual(summary["graded"]["id"], valid)
        # A completed response with an inconsistent total grants no new credit.
        await self.db.execute("""UPDATE school_jobs SET state='complete',
            result=jsonb_set(result, '{learner,points,0,awarded}', '3')
            WHERE attempt_id=$1""", pending)
        updated = (await self.get("/overview"))["questions"][0]
        self.assertEqual(updated["latest"]["phase"], "review")
        self.assertIsNone(updated["latest"]["ai_score"])
        self.assertEqual(updated["graded"], summary["graded"])
        self.assertEqual((await self.get(anchor=valid))["rows"][0]["ai_score"], 1)
