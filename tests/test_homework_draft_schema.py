"""Homework storage in disposable PostgreSQL schemas. Use only synthetic content."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg

from production_store import SCHEMA_VERSION, import_questions, migrate, rollback_schema_30
from schema_fixture import rollback_to_30
from test_community import local_test_db


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class HomeworkSchema(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        db = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                   server_settings={"search_path": self.schema})
        self.addAsyncCleanup(db.close)
        return db

    async def asyncSetUp(self):
        self.schema = "hw_schema_" + uuid4().hex
        self.db = await self.connect()
        await self.db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(self.db)
        await import_questions(self.db,[dict(id="9618_s24_12_q1",topic="Example",prompt="Synthetic",
                                             rubric="Synthetic criteria",max_marks=1)])

    async def save(self, *, tenant="a", learner="s", question="9618_s24_12_q1", key="a"*64,
                   revision=1, answer=""):
        return await self.db.fetchrow("""INSERT INTO school_homework_drafts
            (tenant_id,learner_id,question_id,assignment_key,revision,answer)
            VALUES ($1,$2,$3,$4,$5,$6) RETURNING answer,revision,updated_at""",
            tenant,learner,question,key,revision,answer)

    async def test_atomic_upgrade_preserves_v30_records(self):
        db = self.db
        with self.assertRaises(ValueError):
            await rollback_schema_30(db)
        await rollback_to_30(db)
        await db.execute("""INSERT INTO school_question_ratings(tenant_id,learner_id,question_id,stars)
            VALUES ('a','s','9618_s24_12_q1',3)""")
        snapshot = "SELECT xmin::text,ctid::text,* FROM school_question_ratings"
        before = await db.fetchrow(snapshot)
        await db.execute("ALTER TABLE school_schema ADD CONSTRAINT stop_at_30 CHECK(version<=30)")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_homework_drafts')"))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),30)
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT stop_at_30")
        other = await self.connect()
        await asyncio.gather(migrate(db),migrate(other))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_homework_drafts"),0)
        self.assertEqual(before,await db.fetchrow(snapshot))
        await rollback_to_30(db)
        self.assertEqual(before,await db.fetchrow(snapshot))
        with self.assertRaises(ValueError):
            await rollback_to_30(db)

    async def test_scoped_rows_limits_and_guard_after_clear(self):
        db = self.db
        for invalid in (dict(key="a"*63),dict(key="F"*64),dict(key="a"*64+"\n"),
                        dict(revision=0),dict(answer="x"*12001)):
            with self.assertRaises(asyncpg.CheckViolationError):
                await self.save(**invalid)
        with self.assertRaises(asyncpg.ForeignKeyViolationError):
            await self.save(question="9618_s24_12_q2")
        with self.assertRaises(asyncpg.NotNullViolationError):
            await self.save(answer=None)
        text = " \n" + "\U0001f4dd"*11997 + " "
        row = await self.save(answer=text,revision=2**32)
        self.assertEqual((row["answer"],row["revision"]),(text,2**32))
        self.assertIsNotNone(row["updated_at"].tzinfo)
        with self.assertRaises(asyncpg.UniqueViolationError):
            await self.save(key="1"*64)
        with self.assertRaisesRegex(ValueError,"Homework draft records exist"):
            await rollback_to_30(db)
        await self.save(tenant="b")
        await self.save(learner="other")
        await db.execute("UPDATE school_homework_drafts SET answer='', revision=revision+1")
        with self.assertRaisesRegex(ValueError,"Homework draft records exist"):
            await rollback_to_30(db)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_homework_drafts WHERE answer=''"),3)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_attempts"),0)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_jobs"),0)
