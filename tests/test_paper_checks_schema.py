"""Short paper practice receipts in isolated synthetic PostgreSQL schemas."""
import asyncio
from datetime import datetime
import os
import unittest
from uuid import uuid4

import asyncpg

from schema_fixture import rollback_to_29
from production_store import SCHEMA_VERSION, import_questions, migrate
from test_community import local_test_db

INSERT = """INSERT INTO school_paper_checks
    (tenant_id,learner_id,request_id,drill_key,question_id,unit,attempt,correct,answer_digest)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING checked_at"""


def receipt(**changes):
    row = dict(tenant_id="class",learner_id="student",request_id=uuid4(),drill_key="unit1:a-i-v1",
               question_id="synthetic",unit=1,attempt=1,correct=False,answer_digest=b"x"*32)
    return (row | changes).values()


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class PaperReceipts(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        db = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                   server_settings={"search_path":self.schema})
        self.addAsyncCleanup(db.close)
        return db

    async def asyncSetUp(self):
        self.schema = "paper_checks_" + uuid4().hex
        self.db = await self.connect()
        await self.db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(self.db)
        await import_questions(self.db,[dict(id="synthetic",topic="Test",prompt="Synthetic prompt",
                                             rubric="Synthetic criteria",max_marks=2)])

    async def test_validated_fields_and_published_question_required(self):
        db = self.db
        fields = await db.fetch("""SELECT attname,attnotnull FROM pg_attribute
            WHERE attrelid='school_paper_checks'::regclass AND attnum>0 AND NOT attisdropped""")
        self.assertEqual({r["attname"] for r in fields},set(("tenant_id","learner_id","request_id",
            "drill_key","question_id","unit","attempt","correct","answer_digest","checked_at")))
        self.assertTrue(all(r["attnotnull"] for r in fields))
        for bad in (dict(unit=0),dict(unit=7),dict(attempt=0),dict(attempt=-1),
                    dict(answer_digest=b"x"*31),dict(answer_digest=b"x"*33),
                    *(dict(drill_key=v) for v in ("","A"*129,"a b","a\n","\t","技能"))):
            with self.subTest(bad=bad), self.assertRaises(asyncpg.CheckViolationError):
                await db.fetchval(INSERT,*receipt(**bad))
        with self.assertRaises(asyncpg.ForeignKeyViolationError):
            await db.fetchval(INSERT,*receipt(question_id="unpublished"))
        stamp = await db.fetchval(INSERT,*receipt(unit=6,drill_key="A"*128))
        self.assertIsInstance(stamp,datetime)
        self.assertIsNotNone(stamp.tzinfo)
        with self.assertRaises(asyncpg.CheckViolationError):
            await db.execute("UPDATE school_paper_checks SET checked_at='infinity'")
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_attempts"),0)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_jobs"),0)

    async def test_independent_request_attempt_and_pass_keys(self):
        db,other = self.db,await self.connect()
        rid = uuid4()
        for owner in ({},{"learner_id":"other"},{"tenant_id":"other"}):
            await db.fetchval(INSERT,*receipt(request_id=rid,**owner))
        # A reused request ID cannot refer to a different answer field.
        with self.assertRaises(asyncpg.UniqueViolationError):
            await db.fetchval(INSERT,*receipt(request_id=rid,drill_key="another"))
        await db.fetchval(INSERT,*receipt(drill_key="another",correct=True))
        # Only one receipt per attempt. Attempts with different numbers still
        # cannot create a second pass for the same tenant, learner and drill.
        for first,second,correct in [(2,2,False),(3,4,True)]:
            results = await asyncio.gather(
                db.fetchval(INSERT,*receipt(attempt=first,correct=correct)),
                other.fetchval(INSERT,*receipt(attempt=second,correct=correct)),
                return_exceptions=True)
            winners = [r for r in results if isinstance(r,datetime)]
            collisions = [r.constraint_name for r in results if isinstance(r,asyncpg.UniqueViolationError)]
            self.assertEqual((len(winners),len(collisions)),(1,1))
            if correct:
                self.assertEqual(collisions,["school_paper_pass"])
        for owner in ({"learner_id":"other"},{"tenant_id":"other"}):
            await db.fetchval(INSERT,*receipt(attempt=2,correct=True,**owner))
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_paper_checks"),8)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_paper_checks WHERE correct"),4)

    async def test_v29_drill_upgrade_preserves_rows_and_refuses_lossy_rollback(self):
        db = self.db
        await db.fetchval(INSERT, *receipt(unit=6, correct=True))
        await rollback_to_29(db)
        with self.assertRaises(ValueError):
            await rollback_to_29(db)
        query = "SELECT xmin::text,ctid::text,* FROM school_paper_checks WHERE unit=6"
        before = await db.fetchrow(query)
        await db.execute("ALTER TABLE school_schema ADD CONSTRAINT stop_at_29 CHECK (version<=29)")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 29)
        with self.assertRaises(asyncpg.CheckViolationError):
            await db.fetchval(INSERT, *receipt(unit=101, drill_key="network:test"))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT stop_at_29")
        other = await self.connect()
        await asyncio.gather(migrate(db), migrate(other))
        self.assertEqual(await other.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await db.fetchrow(query), before)
        for unit in (7, 100, 110):
            with self.subTest(unit=unit), self.assertRaises(asyncpg.CheckViolationError):
                await db.fetchval(INSERT, *receipt(unit=unit, drill_key=f"network:{unit}"))
        for unit in range(101,110):
            await db.fetchval(INSERT, *receipt(unit=unit, drill_key=f"network:{unit}"))
        with self.assertRaisesRegex(ValueError, "Chapter 2 paper receipts exist"):
            await rollback_to_29(other)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_paper_checks"), 10)
        self.assertEqual(await db.fetchrow(query), before)

    async def test_v25_failure_atomic_then_serialized_upgrade_without_backfill(self):
        db = self.db
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
            DROP TABLE school_paper_checks;
            DELETE FROM school_schema WHERE version>=26;
            ALTER TABLE school_schema ADD CONSTRAINT abort_migration CHECK (version<=25)""")
        await db.execute("""INSERT INTO school_recall_checks
            (tenant_id,learner_id,request_id,topic,skill,source_id,source_day,review_day,
            variant,correct,stage,answer_digest)
            VALUES ('class','student',$1,'图像表示',0,$2,CURRENT_DATE-1,CURRENT_DATE,
                    0,true,1,$3)""",uuid4(),uuid4(),b"x"*32)

        async def existing():
            return [await db.fetchrow("SELECT xmin::text AS tx,ctid::text AS pos,* FROM "+table)
                    for table in ("school_questions","school_recall_checks")]

        before = await existing()
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),25)
        for name in ("school_paper_checks","school_paper_pass"):
            self.assertIsNone(await db.fetchval("SELECT to_regclass($1)",name))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT abort_migration")
        other = await self.connect()
        await asyncio.gather(migrate(db),migrate(other))
        self.assertEqual(await other.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_paper_checks"),0)
        self.assertTrue(await db.fetchval("""SELECT indisvalid AND indisunique AND indpred IS NOT NULL
            FROM pg_index WHERE indexrelid='school_paper_pass'::regclass"""))
        await db.fetchval(INSERT,*receipt())
        await migrate(other)
        self.assertEqual(await other.fetchval("SELECT count(*) FROM school_paper_checks"),1)
        self.assertEqual(before,await existing())
