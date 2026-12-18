import asyncio
from datetime import date
import json
import os
from pathlib import Path
import tempfile
import unittest
from uuid import uuid4

import student_memory_exchange as exchange

QUESTION = "9618_s22_13_q1"
TENANT = "0bbb5394-648c-4e7f-afc9-8dd283a92efd"


def reviewed(**overrides):
    args = dict(record_id=str(uuid4()), learner_id=str(uuid4()), revision=1,
                observed_on=date.today().isoformat(), quality="complete",
                teacher_awarded_marks=1, teacher_confirmed=True)
    source = {"asset_id": QUESTION, "question_part": "(a)(iii)", "max_marks": 3, "awarded_marks": 3,
              "feedback": "PRIVATE_SYNTHETIC", "grader": {"ms_files": ["PRIVATE_SYNTHETIC"]},
              "needs_teacher_review": False}
    return exchange.project_examiner(source, **{**args, **overrides})


def judgement(event, **overrides):
    args = dict(record_id=str(uuid4()), learner_id=event["learner_id"], revision=1, topic_ref="9618/4.1",
                observed_on=event["observed_on"], status="Developing", evidence_quality="Partial", teacher_confirmed=True)
    return exchange.project_tracker(**{**args, **overrides})


class ProjectionTests(unittest.TestCase):
    def test_grade_separation_and_private_fields(self):
        with self.assertRaises(exchange.EvidenceError):
            reviewed(teacher_confirmed=False)
        event = reviewed()
        self.assertEqual(event["awarded_marks"], 1)
        self.assertNotIn("PRIVATE_SYNTHETIC", json.dumps(event))
        for patch in ({"feedback": "PRIVATE_SYNTHETIC"}, {"awarded_marks": True},
                      {"learner_id": "PRIVATE_SYNTHETIC"}, {"question_id": "PRIVATE_SYNTHETIC"},
                      {"version": "unknown"}, {"revision": 0}, {"max_marks": -1}, {"quality": []}):
            with self.subTest(field=next(iter(patch))), self.assertRaises(exchange.EvidenceError):
                exchange.validate({**event, **patch})

    def test_tracker_semantics(self):
        event = reviewed()
        self.assertEqual(judgement(event)["quality"], "partial")
        with self.assertRaises(exchange.EvidenceError):
            judgement(event, status="Secure")
        with self.assertRaises(exchange.EvidenceError):
            judgement(event, status="Secure", assistance="independently_checked", evidence_quality="Insufficient")
        self.assertEqual(judgement(event, status="Secure", assistance="independently_checked")["judgement"], "secure")

    def test_release_file_validation(self):
        event = reviewed()
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.jsonl"
            valid = json.dumps(event)
            path.write_bytes((valid + "\n").encode())
            self.assertEqual(exchange.read_batch(path), [event])
            for invalid in (valid[:-1] + ',"revision":5}', "[" * 1800, "X" * (exchange.MAX_LINE_BYTES + 1)):
                path.write_bytes((valid + "\n" + invalid).encode())
                with self.assertRaisesRegex(exchange.EvidenceError, "Line 2"):
                    exchange.read_batch(path)


@unittest.skipUnless(os.environ.get("MEMORY_TEST_DATABASE_URL"), "Set MEMORY_TEST_DATABASE_URL to a test PostgreSQL database")
class PostgresExchangeTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import asyncpg
        self.pg = asyncpg
        self.dsn = os.environ["MEMORY_TEST_DATABASE_URL"]
        self.conn = await asyncpg.connect(self.dsn)
        self.schema = "test_memory_" + uuid4().hex
        await self.conn.execute(f"CREATE SCHEMA {self.schema}")
        self.addAsyncCleanup(self.drop_schema)
        await self.conn.execute(f"SET search_path TO {self.schema}")
        await self.conn.execute(exchange.MEMORY_SCHEMA)
        self.event = reviewed()

    async def drop_schema(self):
        await self.conn.execute(f"DROP SCHEMA {self.schema} CASCADE")
        await self.conn.close()

    async def write(self, *events, tenant=TENANT):
        return await exchange.apply_batch(self.conn, tenant, list(events))

    async def retrieve(self, learner=None, question=QUESTION, tenant=TENANT, topics=()):
        return await exchange.memory_context(self.conn, tenant, learner or self.event["learner_id"], question, topic_refs=topics)

    async def test_replay_atomic_conflict_correction_and_withdrawal(self):
        event = self.event
        self.assertEqual((await self.write(event))["applied"], 1)
        self.assertEqual((await self.write(event))["replayed"], 1)
        update = {**event, "revision": 2, "awarded_marks": 2}
        await self.write(update)
        # Force a valid update before a conflict, then verify it was rolled back.
        extra = {**event, "record_id": "00000000-0000-4000-8000-000000000001"}
        with self.assertRaisesRegex(exchange.EvidenceError, "same revision"):
            await self.write(extra, {**update, "awarded_marks": 0})
        self.assertEqual(await self.conn.fetchval("SELECT count(*) FROM school_learning_evidence"), 1)
        self.assertEqual((await self.write(event))["stale"], 1)
        self.assertEqual((await self.retrieve())["reviewed_marks"][0]["awarded_marks"], 2)
        with self.assertRaisesRegex(exchange.EvidenceError, "owner conflict"):
            await self.write({**update, "revision": 3, "learner_id": str(uuid4())})
        withdrawal = {k: v for k, v in update.items() if k in exchange.BASE}
        withdrawal.update(operation="withdraw", revision=3)
        await self.write(withdrawal)
        self.assertEqual((await self.write(update))["stale"], 1)
        self.assertEqual((await self.retrieve())["reviewed_marks"], [])
        self.assertIsNone(await self.conn.fetchval("SELECT evidence FROM school_learning_evidence"))

    async def test_scoped_bounded_retrieval(self):
        event = self.event
        rows = [reviewed(learner_id=event["learner_id"]) for _ in range(6)]
        await self.write(*rows, judgement(event))
        await self.write({**event, "quality": "insufficient", "awarded_marks": 3})
        await self.write({**event, "awarded_marks": 0}, tenant=str(uuid4()))
        await self.write(reviewed(teacher_awarded_marks=0))
        result = await self.retrieve(topics=["9618/4.1"])
        self.assertEqual([r["awarded_marks"] for r in result["reviewed_marks"]], [1] * 3)
        self.assertEqual([r["judgement"] for r in result["topic_judgements"]], ["developing"])
        self.assertEqual((await self.retrieve(topics=["9618/2.1"]))["topic_judgements"], [])
        self.assertEqual((await self.retrieve(question="9618_s22_13_q2"))["reviewed_marks"], [])
        self.assertEqual((await self.retrieve(learner=str(uuid4())))["reviewed_marks"], [])
        self.assertNotIn(event["learner_id"], json.dumps(result))
        self.assertNotIn("record_id", json.dumps(result))

    async def test_concurrent_revisions_converge(self):
        event = self.event

        async def send(revision):
            conn = await self.pg.connect(self.dsn)
            try:
                await conn.execute(f"SET search_path TO {self.schema}")
                await exchange.apply_batch(conn, TENANT, [{**event, "revision": revision, "awarded_marks": revision % 3}])
            finally:
                await conn.close()

        await asyncio.gather(*(send(n) for n in (4, 3, 6, 5, 1, 2)))
        self.assertEqual(await self.conn.fetchval("SELECT revision FROM school_learning_evidence"), 6)
        self.assertEqual((await self.retrieve())["reviewed_marks"][0]["awarded_marks"], 0)

    async def test_tracker_current_judgement_conflict_and_downgrade(self):
        original = judgement(self.event)
        await self.write(original)
        with self.assertRaisesRegex(exchange.EvidenceError, "existing record ID"):
            await self.write({**original, "record_id": str(uuid4())})
        await self.write({**original, "revision": 2, "quality": "insufficient"})
        self.assertEqual((await self.retrieve(topics=[original["topic_ref"]]))["topic_judgements"], [])

    async def test_tracker_reset_suppresses_prior_secure_judgement(self):
        original = judgement(self.event, status="Secure", assistance="independently_checked")
        await self.write(original)
        await self.write({**original, "revision": 2, "judgement": "not_assessed"})
        self.assertEqual((await self.retrieve(topics=[original["topic_ref"]]))["topic_judgements"], [])


if __name__ == "__main__":
    unittest.main()
