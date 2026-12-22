"""Feedback ownership and reversible migrations in a disposable synthetic schema."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg

from production_store import SCHEMA_VERSION, import_questions, migrate, rollback_schema_31, rollback_schema_32, rollback_schema_33, rollback_schema_34
from schema_fixture import rollback_to_31, rollback_to_32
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

    async def test_daily_starting_variants_upgrade_replays_prior_plans(self):
        db = self.db
        with self.assertRaises(ValueError):
            await rollback_schema_33(db)
        await rollback_schema_34(db)
        await db.execute("""INSERT INTO school_daily_paths VALUES
            ('class','student',CURRENT_DATE,'{a,b,c}','{a,b,c}')""")
        await db.execute("""INSERT INTO school_daily_checks
            (tenant_id,learner_id,day,request_id,step_index,attempt,correct,variant,answer_digest)
            VALUES ('class','student',CURRENT_DATE,$1,0,1,false,1073741824,$2)""",uuid4(),bytes(32))
        async def snapshot():
            return (await db.fetchrow("""SELECT xmin::text,ctid::text,tenant_id,learner_id,day,topics,reasons
                                           FROM school_daily_paths"""),
                    await db.fetchrow("SELECT xmin::text,ctid::text,* FROM school_daily_checks"))
        before = await snapshot()
        column = """SELECT count(*) FROM pg_attribute WHERE attrelid='school_daily_paths'::regclass
                      AND attname='start_variants' AND NOT attisdropped"""
        await db.execute("ALTER TABLE school_schema ADD CONSTRAINT stop_at_33 CHECK(version<=33)")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),33)
        self.assertEqual(await db.fetchval(column),0)
        for table in ("school_homework_edits","school_question_flags"):
            self.assertIsNone(await db.fetchval("SELECT to_regclass($1)",table))
        self.assertEqual(await snapshot(),before)
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT stop_at_33")
        other = await self.connect()
        await asyncio.gather(migrate(db),migrate(other))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT start_variants FROM school_daily_paths"),[0,0,0])
        self.assertEqual(await snapshot(),before)
        await rollback_schema_34(db)
        self.assertEqual(await db.fetchval(column),0)
        for table in ("school_homework_edits","school_question_flags"):
            self.assertIsNone(await db.fetchval("SELECT to_regclass($1)",table))
        self.assertEqual(await snapshot(),before)
        with self.assertRaises(ValueError):
            await rollback_schema_34(db)

    async def test_daily_starting_variants_limits_and_guarded_rollback(self):
        db = self.db
        insert = """INSERT INTO school_daily_paths
            (tenant_id,learner_id,day,topics,reasons,start_variants)
            VALUES ('class',$1,CURRENT_DATE,'{a,b,c}','{a,b,c}', $2::text::int[])"""
        with self.assertRaises(asyncpg.NotNullViolationError):
            await db.execute(insert,"missing",None)
        for invalid in ("{}","{0,0}","{0,0,0,0}","{NULL,0,0}","{0,1073741823,0}","{0,0,1073742848}",
                        "{0,-1,0}","{1073741824,0,1073741824}","{1073741824,0,NULL}",
                        "{{0,0,1073741824}}","[0:2]={0,0,0}","[0:2]={0,0,1073741824}"):
            with self.subTest(invalid=invalid), self.assertRaises(asyncpg.CheckViolationError):
                await db.execute(insert,"invalid",invalid)
        for i,valid in enumerate(("{0,0,0}","{0,1073741824,0}","{0,0,1073742847}","{1073741825,0,0}")):
            await db.execute(insert,str(i),valid)
        await migrate(db)
        with self.assertRaisesRegex(ValueError,"Targeted daily practice exists"):
            await rollback_schema_34(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        values = await db.fetch("SELECT start_variants FROM school_daily_paths ORDER BY learner_id")
        self.assertEqual([row[0] for row in values],[[0,0,0],[0,1073741824,0],[0,0,1073742847],[1073741825,0,0]])

    async def test_edit_owner_revision_idempotency_and_rollback(self):
        db = self.db
        async def edit(request=None,revision=1,answer="indented",learner="student",tenant="class"):
            return await db.fetchval("""INSERT INTO school_homework_edits
                (tenant_id,learner_id,attempt_id,revision,request_id,answer)
                VALUES ($1,$2,$3,$4,$5,$6) RETURNING created_at""",
                tenant,learner,self.attempt,revision,request or uuid4(),answer)
        for change in (dict(learner="another"),dict(tenant="other")):
            with self.assertRaises(asyncpg.ForeignKeyViolationError):
                await edit(**change)
        for change in (dict(revision=0),dict(answer=""),dict(answer="a"*12001)):
            with self.assertRaises(asyncpg.CheckViolationError):
                await edit(**change)
        key = uuid4()
        stamp = await edit(request=key,answer="a"*12000)
        self.assertIsNotNone(stamp.tzinfo)
        with self.assertRaises(asyncpg.UniqueViolationError):
            await edit()
        with self.assertRaises(asyncpg.UniqueViolationError):
            await edit(request=key,revision=2)
        await edit(revision=2)
        with self.assertRaisesRegex(ValueError,"Homework edits exist"):
            await rollback_schema_34(db)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_homework_edits"),2)
        self.assertEqual(await db.fetchval("SELECT answer FROM school_attempts WHERE id=$1",self.attempt),
                         "Synthetic answer")
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)

    async def test_private_flags_scope_and_rollback(self):
        db = self.db
        insert = """INSERT INTO school_question_flags(tenant_id,learner_id,question_id)
                    VALUES ($1,$2,$3) RETURNING created_at"""
        with self.assertRaises(asyncpg.ForeignKeyViolationError):
            await db.execute(insert,"class","student","missing")
        for t,s in (("class","student"),("another","student"),("class","another")):
            stamp = await db.fetchval(insert,t,s,"synthetic")
            self.assertIsNotNone(stamp.tzinfo)
        with self.assertRaises(asyncpg.UniqueViolationError):
            await db.execute(insert,"class","student","synthetic")
        with self.assertRaisesRegex(ValueError,"Question flags exist"):
            await rollback_schema_34(db)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_question_flags"),3)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)

    async def test_feedback_checks_upgrade_preserves_read_markers(self):
        db = self.db
        with self.assertRaises(ValueError):
            await rollback_schema_32(db)
        await rollback_to_32(db)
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
        await rollback_to_32(db)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_feedback_one_pass')"))
        self.assertEqual(before,await db.fetchrow(snapshot))
        with self.assertRaises(ValueError):
            await rollback_to_32(db)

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
            await rollback_to_32(db)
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
