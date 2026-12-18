"""Isolated PostgreSQL checks for a single, consent-bound grading recheck."""
import json
import os
import unittest
from copy import deepcopy
from unittest.mock import patch
from uuid import uuid4

import asyncpg

from production_grading import process_batch
from production_store import import_questions, migrate


MATERIAL = {
    "question_id": "9618_s25_11_q1", "answer": "volatile", "prompt": "Give the term",
    "rubric": "One mark for volatile", "max_marks": 1, "parts": {},
}


def completed(content):
    return {"status": "completed", "output": [
        {"type": "message", "role": "assistant", "content": [content]}
    ]}


def response(body):
    return completed({"type": "output_text", "text": json.dumps(body, ensure_ascii=False)})


def first_result(quote="synthetic-untrusted-first-quote-9712"):
    return response({
        "suggested_score": 1, "evidence": "Correct term.",
        "mark_points": [{"part": "", "criterion": "correct term", "awarded": 1, "quote": quote}],
        "study_tip": "try_variant", "student_feedback": "术语正确。",
    })


def recheck_result(quote="volatile"):
    return response({
        "assessable": True, "credits": {"whole": [{"criterion": "correct term", "quote": quote}]},
        "evidence": "Correct term.", "study_tip": "try_variant", "student_feedback": "术语正确。",
    })


@unittest.skipUnless(os.getenv("GRADING_TEST_DATABASE_URL"), "Set GRADING_TEST_DATABASE_URL")
class RecheckDispatchTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        uri = os.environ["GRADING_TEST_DATABASE_URL"]
        schema = "recheck_" + uuid4().hex
        self.db = await asyncpg.connect(uri)
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await self.db.execute("SET search_path TO " + schema)
        await migrate(self.db)
        self.worker = await asyncpg.connect(uri, server_settings={"search_path": schema})
        self.addAsyncCleanup(self.worker.close)
        self.enterContext(patch.dict(os.environ, SCHOOL_GRADING_RECHECK="1"))
        self.enterContext(patch("production_grading.grading_material", return_value=deepcopy(MATERIAL)))
        self.aid, self.tenant, self.learner = uuid4(), str(uuid4()), str(uuid4())
        await import_questions(self.db, [dict(
            id=MATERIAL["question_id"], topic="Synthetic", prompt=MATERIAL["prompt"],
            rubric=MATERIAL["rubric"], max_marks=1,
        )])
        await self.grant()
        await self.db.execute("""
            INSERT INTO school_attempts(id,tenant_id,learner_id,question_id,request_id,answer,
                                        ai_grading_consent,ai_grading_grant_version,practice_only)
            SELECT $1,tenant_id,subject_id,$2,$3,$4,true,grant_version,true
            FROM school_ai_permissions WHERE tenant_id=$5 AND subject_id=$6 AND purpose='grading'
        """, self.aid, MATERIAL["question_id"], uuid4(), MATERIAL["answer"], self.tenant, self.learner)
        await self.db.execute("INSERT INTO school_jobs(attempt_id) VALUES($1)", self.aid)

    async def grant(self):
        await self.db.execute("""
            INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose) VALUES($1,$2,'grading')
        """, self.tenant, self.learner)

    async def renew_grant(self):
        await self.db.execute("DELETE FROM school_ai_permissions WHERE tenant_id=$1", self.tenant)
        await self.grant()

    async def run_job(self, *steps, success=False):
        calls = []

        async def send(_, payload):
            self.assertLess(len(calls), len(steps), "Unexpected extra provider dispatch")
            step = steps[len(calls)]
            calls.append(deepcopy(payload))
            self.assertIs(payload["store"], False)
            if isinstance(step, Exception):
                raise step
            return await step() if callable(step) else step

        count = await process_batch(self.worker, 2, client=object(), transport=send, model="fixture-model")
        self.assertEqual(count, 1)
        self.assertEqual(len(calls), len(steps))
        if len(calls) == 2:
            self.assertEqual(calls[0]["input"], calls[1]["input"])
            self.assertNotIn("synthetic-untrusted-first-quote-9712", json.dumps(calls[1]))
            self.assertEqual(calls[1]["text"]["format"]["name"],"practice_recheck_v1")
        row = await self.db.fetchrow("""
            SELECT state,tries,result,lease_id FROM school_jobs WHERE attempt_id=$1
        """, self.aid)
        self.assertEqual(row["tries"], 1)
        self.assertIsNone(row["lease_id"])
        result = json.loads(row["result"])
        if not success:
            self.assertEqual(row["state"], "manual")
            self.assertIsNone(result["suggested_score"])
            self.assertNotIn("learner", result)
        else:
            self.assertEqual(row["state"], "complete")
            self.assertEqual(result["validation_code"], "ok")
            self.assertEqual(result["suggested_score"], 1)
            self.assertEqual(result["learner"]["score"], 1)
        return result

    async def test_invalid_quote_rechecked_once_with_original_input(self):
        result = await self.run_job(first_result(), recheck_result(), success=True)
        self.assertEqual(result["recheck_reason"], "invalid_quote")

    async def test_invalid_second_quote_stops_with_no_score(self):
        await self.run_job(first_result(), recheck_result("not in answer"))

    async def test_valid_first_result_never_rechecked(self):
        await self.run_job(first_result("volatile"), success=True)

    async def test_new_grant_cannot_authorize_second_dispatch(self):
        async def revoked():
            await self.renew_grant()
            return first_result()
        await self.run_job(revoked)

    async def test_review_before_second_dispatch_stops_recheck(self):
        async def reviewed():
            await self.db.execute("""
                INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
                VALUES($1,1,0,'private','teacher')
            """, self.aid)
            return first_result()
        await self.run_job(reviewed)
        self.assertEqual(await self.db.fetchval("SELECT score FROM school_reviews WHERE attempt_id=$1",
                                                self.aid), 0)

    async def test_revocation_during_recheck_discards_late_result(self):
        async def revoked():
            await self.renew_grant()
            return recheck_result()
        await self.run_job(first_result(), revoked)

    async def test_refusal_never_rechecked(self):
        await self.run_job(completed({"type": "refusal", "refusal": "Declined"}))

    async def test_unknown_outcome_never_rechecked(self):
        await self.run_job(TimeoutError())

    async def test_recheck_timeout_is_terminal(self):
        await self.run_job(first_result(), TimeoutError())

    async def test_switch_off_suppresses_recheck(self):
        with patch.dict(os.environ, SCHOOL_GRADING_RECHECK="0"):
            result = await self.run_job(first_result())
        self.assertEqual(result["validation_code"], "invalid_quote")
