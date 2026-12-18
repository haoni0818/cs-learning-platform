"""Anonymous progress checks. PostgreSQL fixtures live only in a rolled-back test schema."""
import json
import os
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from learning_progress import WARMUPS, _summary, learning_progress


def score(index, earned, total=10, chapter=2):
    return dict(chapter=chapter, question_id=f"q{index}", score=earned, max_marks=total,
                source="teacher" if index % 2 else "ai")


class ProgressRules(unittest.IsolatedAsyncioTestCase):
    def test_five_slots_use_best_rates_and_exact_pass_threshold(self):
        records = [score(1, 50, 100), score(2, 4, 5), score(3, 9), score(4, 1, 1),
                   score(5, 0), score(6, 1, 2)]
        result = _summary(records, 0)
        ch = result["chapters"][1]
        self.assertEqual((ch["attempted"], ch["counted"], ch["passed"], ch["required"]), (6, 5, 3, 5))
        self.assertEqual(ch["percent"], 74)
        self.assertEqual(result["percent"], 9)
        self.assertEqual(ch["evidence"][0]["question_id"], "q4")
        self.assertNotIn("q5", [v["question_id"] for v in ch["evidence"]])

    def test_warmups_are_capped_and_missing_slots_are_zero(self):
        self.assertEqual(len(WARMUPS), 7)
        self.assertEqual(_summary([], 7)["chapters"][0]["percent"], 20)
        records = [score(1, 10, chapter=1)]
        self.assertEqual(_summary(records, 0)["chapters"][0]["percent"], 16)
        self.assertEqual(_summary(records, 7)["chapters"][0]["percent"], 36)
        all_full = [score(n, 10, chapter=i) for n in range(5) for i in range(1, 9)]
        self.assertEqual(_summary(all_full, 7)["percent"], 100)

    async def test_one_scoped_query_and_empty_personal_history(self):
        pool = AsyncMock()
        pool.fetch.return_value = []
        result = await learning_progress(pool, "tenant", "learner")
        pool.fetch.assert_awaited_once()
        self.assertEqual(pool.fetch.call_args.args[1:3], ("tenant", "learner"))
        self.assertEqual(result["learner"]["percent"], 0)
        self.assertEqual([r["chapter"] for r in result["learner"]["chapters"]], list(range(1, 9)))
        self.assertEqual(await learning_progress(pool, "tenant"), {})


@unittest.skipUnless(os.environ.get("SCHOOL_TEST_DATABASE_URL"), "Requires isolated PostgreSQL")
class ProgressDatabase(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import asyncpg
        from production_store import migrate, import_questions
        self.conn = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"])
        self.addAsyncCleanup(self.conn.close)
        txn = self.conn.transaction()
        await txn.start()

        async def rollback_fixture():
            await txn.rollback()

        self.addAsyncCleanup(rollback_fixture)
        schema = "test_progress_" + uuid4().hex
        await self.conn.execute("CREATE SCHEMA " + schema)
        await self.conn.execute("SET LOCAL search_path TO " + schema)
        await migrate(self.conn)
        await self.conn.execute("""INSERT INTO school_revision_profiles
            (tenant_id,learner_id,evidence,source_digest)
            VALUES ('A','one','{}','a'),('A','empty','{}','b'),('B','one','{}','c'),('B','other','{}','d')""")
        self.grant = await self.conn.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES ('A','one','grading') RETURNING grant_version""")
        await import_questions(self.conn, [
            {"id": f"9618_s22_11_q{i}", "topic": f"Chapter {chapter} · synthetic",
             "prompt": prompt, "rubric": "synthetic", "max_marks": 10, "paper": 1}
            for i, (chapter, prompt) in enumerate(((1, "1 First question"), (1, "2 FIRST    QUESTION"),
                                                   (1, "3 Another question"), (11, "4 Outside scope"),
                                                   (3, "5 Third chapter")), 1)])
        self.seq = 0

    async def attempt(self, n, *, tenant="A", mark=None, teacher=None, credit=None):
        self.seq += 1
        aid = uuid4()
        await self.conn.execute("""INSERT INTO school_attempts(id,tenant_id,learner_id,request_id,question_id,
          answer,created_at,ai_grading_consent,ai_grading_grant_version,practice_only)
          VALUES($1,$2,'one',$3,$4,'private synthetic input',now()+$5*interval '1 second',$6,$7,$8)""",
          aid, tenant, uuid4(), f"9618_s22_11_q{n}", self.seq, mark is not None, self.grant, teacher is None)
        payload = None
        if mark is not None:
            payload = json.dumps({"assessor": "openai_responses_rubric_v2", "validation_code": "ok",
                                  "suggested_score": mark,
                                  "learner": {"score": mark, "feedback": "private synthetic comment",
                                              "points": [{"awarded": mark if credit is None else credit,
                                                          "part": "a", "feedback": "private"}]}})
        await self.conn.execute("""INSERT INTO school_jobs(attempt_id,state,result)
            VALUES ($1,'complete',$2::jsonb)""", aid, payload)
        if teacher is not None:
            await self.conn.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
                VALUES($1,1,$2,'private comment','synthetic')""", aid, teacher)
        return aid

    async def test_tenant_latest_stem_latest_teacher_and_grant_scope(self):
        await self.attempt(1, teacher=10)
        aid = await self.attempt(2, mark=10, teacher=9)
        await self.conn.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
            VALUES($1,2,0,'revised','synthetic')""", aid)
        await self.attempt(1)
        await self.attempt(3, mark=8)
        await self.attempt(3, mark=10, credit=1)
        await self.attempt(4, teacher=10)
        await self.attempt(5)
        await self.attempt(5, tenant="B", teacher=10)
        for key in (*WARMUPS, WARMUPS[0], "not-approved"):
            await self.conn.execute("""INSERT INTO school_revision_checks
                (tenant_id,learner_id,request_id,exercise,answer_digest,correct)
                VALUES ('A','one',$1,$2,'unused',true)""", uuid4(), key)
        roster = await learning_progress(self.conn, "A")
        self.assertEqual(set(roster), {"one", "empty"})
        self.assertEqual(roster["empty"]["percent"], 0)
        self.assertNotIn("private", json.dumps(roster))
        first = roster["one"]["chapters"][0]
        self.assertEqual((first["attempted"], first["passed"], first["warmup_passed"]), (2, 1, 7))
        self.assertEqual((first["teacher_count"], first["ai_count"], first["percent"]), (1, 1, 33))
        self.assertEqual(roster["one"]["attempted"], 2)
        self.assertEqual((await learning_progress(self.conn, "B", "one"))["one"]["chapters"][2]["percent"], 20)
        await self.conn.execute("UPDATE school_ai_permissions SET grant_version=gen_random_uuid()")
        result = await learning_progress(self.conn, "A", "one")
        self.assertEqual(set(result), {"one"})
        self.assertEqual(result["one"]["chapters"][0]["percent"], 20)
