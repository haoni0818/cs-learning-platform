"""Feedback ownership and reversible migrations in a disposable synthetic schema."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg

from production_store import SCHEMA_VERSION, import_questions, migrate, rollback_schema_31, rollback_schema_32
from test_community import local_test_db


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class FeedbackReadSchema(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        db = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                   server_settings={"search_path":self.schema})
        self.addAsyncCleanup(db.close)
        return db

    async def asyncSetUp(self):
        self.schema = "read_schema_" + uuid4().hex
        self.db = db = await self.connect()
        await db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(db)
        await import_questions(db,[dict(id="synthetic",topic="Example",prompt="Synthetic",
                                        rubric="Synthetic criteria",max_marks=1)])
        self.attempt = uuid4()
        await db.execute("""INSERT INTO school_attempts(id,tenant_id,learner_id,request_id,question_id,answer)
            VALUES ($1,'class','student',$2,'synthetic','Synthetic answer')""",self.attempt,uuid4())
        await db.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
            VALUES ($1,1,1,'Synthetic feedback','teacher')""",self.attempt)

    async def test_atomic_upgrade_and_empty_rollback(self):
        db = self.db
        with self.assertRaises(ValueError):
            await rollback_schema_31(db)
        await rollback_schema_32(db)
        async def snapshot():
            return [await db.fetchrow("SELECT xmin::text,ctid::text,* FROM " + table)
                    for table in ("school_attempts","school_reviews")]
        before = await snapshot()
        await db.execute("ALTER TABLE school_schema ADD CONSTRAINT stop_at_31 CHECK(version<=31)")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),31)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_feedback_reads')"))
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_attempt_owner')"))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT stop_at_31")
        other = await self.connect()
        await asyncio.gather(migrate(db),migrate(other))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_feedback_reads"),0)
        self.assertEqual(before,await snapshot())
        await rollback_schema_32(db)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_attempt_owner')"))
        self.assertEqual(before,await snapshot())
        with self.assertRaises(ValueError):
            await rollback_schema_32(db)

    async def test_owner_review_revision_and_no_lossy_rollback(self):
        db = self.db
        async def insert(tenant="class",learner="student",revision=1):
            return await db.fetchval("""INSERT INTO school_feedback_reads(tenant_id,learner_id,attempt_id,revision)
                VALUES ($1,$2,$3,$4) RETURNING read_at""",tenant,learner,self.attempt,revision)
        for changes in (dict(tenant="other"),dict(learner="other"),dict(revision=2)):
            with self.assertRaises(asyncpg.ForeignKeyViolationError):
                await insert(**changes)
        with self.assertRaises(asyncpg.CheckViolationError):
            await insert(revision=0)
        stamp = await insert()
        self.assertIsNotNone(stamp.tzinfo)
        with self.assertRaises(asyncpg.UniqueViolationError):
            await insert()
        with self.assertRaises(asyncpg.CheckViolationError):
            await db.execute("UPDATE school_feedback_reads SET read_at='infinity'")
        with self.assertRaises(asyncpg.ForeignKeyViolationError):
            await db.execute("UPDATE school_feedback_reads SET revision=2")
        with self.assertRaisesRegex(ValueError,"Feedback read records exist"):
            await rollback_schema_32(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(tuple(await db.fetchrow("SELECT revision,read_at FROM school_feedback_reads")),(1,stamp))
