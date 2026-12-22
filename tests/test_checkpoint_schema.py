"""Migration and integrity tests for the opt-in check after classmate flashcards."""
import asyncio
from datetime import date, timedelta
import os
import unittest
from uuid import uuid4

import asyncpg

from schema_fixture import rollback_to_29
from production_store import import_questions, migrate, SCHEMA_VERSION
from test_community import local_test_db


MONDAY = date(2026, 12, 14)
QUESTION = "9618_s25_12_q1"
ANOTHER = "9618_s25_12_q2"
INSERT = """INSERT INTO school_peer_checkpoints
    (tenant_id, learner_id, week_start, topic, question_id, card_request_id)
    VALUES ($1, $2, $3, $4, $5, $6) RETURNING started_at"""


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class CheckpointMigration(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.uri = os.environ["SCHOOL_TEST_DATABASE_URL"]
        self.db = db = await asyncpg.connect(self.uri)
        self.addAsyncCleanup(db.close)
        self.schema = "checkpoint_" + uuid4().hex
        await db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await db.execute("SET search_path TO " + self.schema)
        await migrate(db)
        await import_questions(db, [dict(id=key, topic="Synthetic", max_marks=2,
                                         prompt="Test only", rubric="Test only")
                                    for key in (QUESTION, ANOTHER)])
        self.receipt = uuid4()
        await db.execute("""INSERT INTO school_card_checks
            (tenant_id, learner_id, request_id, card_id, checked_on, stage, due_on, xp)
            VALUES ('class', 'reader', $1, $2, $3, 1, $3, 2)""",
            self.receipt, str(uuid4()), MONDAY)

    async def rollback_to_18(self):
        # On this disposable schema only, reconstruct the last release.
        await rollback_to_29(self.db)
        await self.db.execute("""DROP TABLE school_peer_checkpoints, school_relay_lessons, school_card_drafts,
            school_chapter_checks;
                                 ALTER TABLE school_daily_checks DROP COLUMN guide_code;
                                 ALTER TABLE school_community_posts DROP COLUMN parent_id,
                                     DROP CONSTRAINT school_community_owner;
                                 DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
                                 DROP TABLE school_paper_checks, school_recall_checks;
                                 DROP INDEX school_daily_missed;
                                 DELETE FROM school_schema WHERE version >= 19""")
        self.assertEqual(await self.db.fetchval("SELECT max(version) FROM school_schema"), 18)

    async def test_failed_upgrade_rolls_back_and_retry_never_backfills(self):
        db = self.db
        await self.rollback_to_18()
        before = await db.fetch("SELECT * FROM school_card_checks")
        # Force failure after creating the relation and before recording v19.
        await db.execute("CREATE TABLE school_peer_checkpoints_started (collision integer)")
        with self.assertRaises(asyncpg.DuplicateTableError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 18)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_peer_checkpoints')"))
        await db.execute("DROP TABLE school_peer_checkpoints_started")
        await migrate(db)
        await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_peer_checkpoints"), 0)
        self.assertEqual(await db.fetch("SELECT * FROM school_card_checks"), before)
        self.assertTrue(await db.fetchval("""SELECT pg_get_indexdef(
            'school_peer_checkpoints_started'::regclass) LIKE '%(tenant_id, started_at)'"""))

    async def test_concurrent_migrations_preserve_starts(self):
        db = self.db
        await self.rollback_to_18()
        other = await asyncpg.connect(self.uri, server_settings={"search_path": self.schema})
        self.addAsyncCleanup(other.close)
        await asyncio.gather(migrate(db), migrate(other))
        before = await db.fetchval("SELECT clock_timestamp()")
        started = await db.fetchval(INSERT, "class", "reader", MONDAY, "Arrays", QUESTION, self.receipt)
        self.assertLessEqual(before, started)
        self.assertLessEqual(started, await db.fetchval("SELECT clock_timestamp()"))
        await migrate(db)
        self.assertEqual(await other.fetchval("SELECT started_at FROM school_peer_checkpoints"), started)

    async def test_receipt_cannot_cross_classes_or_readers(self):
        db = self.db
        for tenant, user, qid, rid in (
            ("other", "reader", QUESTION, self.receipt),
            ("class", "writer", QUESTION, self.receipt),
            ("class", "reader", QUESTION, uuid4()),
            ("class", "reader", "unpublished", self.receipt),
        ):
            with self.subTest(tenant=tenant, user=user, question=qid):
                with self.assertRaises(asyncpg.ForeignKeyViolationError):
                    await db.fetchval(INSERT, tenant, user, MONDAY, "Arrays", qid, rid)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_peer_checkpoints"), 0)

    async def test_one_question_and_one_topic_per_reader_per_week(self):
        async def begin(topic, question, week=MONDAY):
            await self.db.fetchval(INSERT, "class", "reader", week, topic, question, self.receipt)
        with self.assertRaises(asyncpg.CheckViolationError):
            await begin("Arrays", QUESTION, MONDAY+timedelta(days=1))
        await begin("Arrays", QUESTION)
        with self.assertRaises(asyncpg.UniqueViolationError):
            await begin("Arrays", ANOTHER)
        with self.assertRaises(asyncpg.UniqueViolationError):
            await begin("Records", QUESTION)
        await begin("Arrays", QUESTION, MONDAY+timedelta(days=7))
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_peer_checkpoints"), 2)
