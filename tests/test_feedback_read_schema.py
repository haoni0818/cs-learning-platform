"""Feedback ownership and reversible migrations in a disposable synthetic schema."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg

from production_store import SCHEMA_VERSION, import_questions, migrate, rollback_schema_31, rollback_schema_32, rollback_schema_33
from schema_fixture import rollback_to_31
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
        await rollback_to_31(db)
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
        await rollback_to_31(db)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_attempt_owner')"))
        self.assertEqual(before,await snapshot())
        with self.assertRaises(ValueError):
            await rollback_to_31(db)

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
            await rollback_to_31(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(tuple(await db.fetchrow("SELECT revision,read_at FROM school_feedback_reads")),(1,stamp))

    async def test_feedback_checks_upgrade_preserves_read_markers(self):
        db = self.db
        with self.assertRaises(ValueError):
            await rollback_schema_32(db)
        await rollback_schema_33(db)
        await db.execute("""INSERT INTO school_feedback_reads(tenant_id,learner_id,attempt_id,revision)
            VALUES ('class','student',$1,1)""", self.attempt)
        snapshot = "SELECT xmin::text,ctid::text,* FROM school_feedback_reads"
        before = await db.fetchrow(snapshot)
        await db.execute("ALTER TABLE school_schema ADD CONSTRAINT stop_at_32 CHECK(version<=32)")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),32)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_feedback_checks')"))
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_feedback_one_pass')"))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT stop_at_32")
        other = await self.connect()
        await asyncio.gather(migrate(db),migrate(other))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_feedback_checks"),0)
        self.assertEqual(before,await db.fetchrow(snapshot))
        await rollback_schema_33(db)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_feedback_one_pass')"))
        self.assertEqual(before,await db.fetchrow(snapshot))
        with self.assertRaises(ValueError):
            await rollback_schema_33(db)

    async def test_feedback_checks_permissions_scope_and_uniqueness(self):
        db = self.db
        other = await self.connect()
        async def add(conn, *, tenant="class", learner="student", revision=1, request=None,
                      key="simulation", number=1, digest=b"x"*32, correct=False):
            return await conn.fetchval("""INSERT INTO school_feedback_checks
                (tenant_id,learner_id,attempt_id,revision,request_id,check_key,try_no,answer_digest,correct)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING created_at""",
                tenant,learner,self.attempt,revision,request or uuid4(),key,number,digest,correct)
        for values in (dict(tenant="other"),dict(learner="other"),dict(revision=2)):
            with self.assertRaises(asyncpg.ForeignKeyViolationError):
                await add(db,**values)
        for values in (dict(number=0),dict(number=4),dict(revision=0),dict(key=""),dict(key="a"*141),
                       dict(digest=b"x"*31),dict(digest=b"x"*33)):
            with self.assertRaises(asyncpg.CheckViolationError):
                await add(db,**values)
        rid = uuid4()
        stamp = await add(db,request=rid,key="a"*140)
        self.assertIsNotNone(stamp.tzinfo)
        with self.assertRaisesRegex(ValueError,"Feedback check receipts exist"):
            await rollback_schema_33(db)
        with self.assertRaises(asyncpg.UniqueViolationError):
            await add(db,number=2,request=rid)
        with self.assertRaises(asyncpg.UniqueViolationError):
            await add(db,number=1)
        results = await asyncio.gather(add(db,number=2,correct=True),add(other,number=3,correct=True),
                                       return_exceptions=True)
        failures = [err for err in results if isinstance(err,Exception)]
        self.assertEqual(len(failures),1)
        self.assertIsInstance(failures[0],asyncpg.UniqueViolationError)
        self.assertEqual(failures[0].constraint_name,"school_feedback_one_pass")
        await db.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
            VALUES ($1,2,1,'Revised synthetic feedback','teacher')""",self.attempt)
        await add(db,revision=2,correct=True)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_feedback_checks"),3)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_feedback_reads"),0)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
