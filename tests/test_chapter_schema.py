"""Chapter 1 v23 persistence, isolated synthetic migration and concurrency checks."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg

from schema_fixture import rollback_to_29
from production_store import migrate, SCHEMA_VERSION
from test_community import local_test_db


INSERT = """INSERT INTO school_chapter_checks
    (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING checked_at"""


def receipt(*, tenant="t", learner="a", key=None, unit=1, step=0,
            attempt=1, variant=0, correct=False, digest=b"x"*32):
    return tenant, learner, key or uuid4(), unit, step, attempt, variant, correct, digest


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class ChapterChecks(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        conn = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                     server_settings={"search_path": self.schema})
        self.addAsyncCleanup(conn.close)
        return conn

    async def asyncSetUp(self):
        self.schema = "chapter_checks_" + uuid4().hex
        self.db = await self.connect()
        await self.db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(self.db)

    async def test_v22_upgrade_aborts_then_two_migrations_preserve_daily_records(self):
        db = self.db
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_chapter_checks;
            ALTER TABLE school_daily_checks DROP COLUMN guide_code;
            DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
            DROP TABLE school_paper_checks, school_recall_checks;
            DROP INDEX school_daily_missed;
            DELETE FROM school_schema WHERE version >= 23;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version <= 22);
            INSERT INTO school_daily_paths VALUES
              ('t','a',CURRENT_DATE,ARRAY['A','B','C'],ARRAY['a','b','c'])""")
        await db.execute("""INSERT INTO school_daily_checks VALUES
            ('t','a',CURRENT_DATE,$1,0,1,true,0,$2)""", uuid4(), b"x"*32)
        previous = await db.fetchrow("SELECT xmin::text AS tx,* FROM school_daily_checks")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 22)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_chapter_checks')"))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other = await self.connect()
        await asyncio.gather(migrate(db), migrate(other))
        self.assertEqual(await other.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_chapter_checks"), 0)
        upgraded = dict(await db.fetchrow("SELECT xmin::text AS tx,* FROM school_daily_checks"))
        self.assertIsNone(upgraded.pop("guide_code"))
        self.assertEqual(upgraded, dict(previous))
        row = receipt()
        first = await db.fetchval(INSERT, *row)
        await migrate(db)
        self.assertEqual(await other.fetchval("SELECT checked_at FROM school_chapter_checks"), first)

    async def test_domains_and_no_plain_answers(self):
        db = self.db
        fields = await db.fetch("""SELECT attname,attnotnull FROM pg_attribute
            WHERE attrelid='school_chapter_checks'::regclass AND attnum>0 AND NOT attisdropped""")
        self.assertEqual({r["attname"] for r in fields}, {"tenant_id","learner_id","request_id","unit",
                         "step","attempt","variant","correct","answer_digest","checked_at","guide_code"})
        self.assertEqual([r["attname"] for r in fields if not r["attnotnull"]], ["guide_code"])
        for invalid in (dict(unit=0), dict(unit=8), dict(step=-1), dict(unit=6,step=4),
                        dict(unit=7,step=6), dict(attempt=0), dict(variant=-1),
                        dict(digest=b"d"*31), dict(digest=b"d"*33)):
            with self.subTest(values=invalid), self.assertRaises(asyncpg.CheckViolationError):
                await db.fetchval(INSERT, *receipt(**invalid))
        for unit in range(1,8):
            for step in range(6 if unit==7 else 4):
                timestamp = await db.fetchval(INSERT, *receipt(unit=unit,step=step,correct=True))
                self.assertIsNotNone(timestamp.tzinfo)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_chapter_checks"), 30)

    async def test_scoped_requests_attempt_numbers_and_one_pass_across_two_writers(self):
        db, other = self.db, await self.connect()
        key = uuid4()
        for tenant,learner in (("t","a"),("t","b"),("other","a")):
            await db.fetchval(INSERT,*receipt(tenant=tenant,learner=learner,key=key))
        for conflict in (dict(key=key,unit=7,step=4), dict(variant=2)):
            with self.subTest(values=conflict), self.assertRaises(asyncpg.UniqueViolationError):
                await db.fetchval(INSERT,*receipt(**conflict))
        # Even distinct attempt numbers cannot both register a pass.
        writes = await asyncio.gather(
            db.fetchval(INSERT,*receipt(attempt=2,correct=True)),
            other.fetchval(INSERT,*receipt(attempt=3,variant=1,correct=True)), return_exceptions=True)
        conflicts = [r for r in writes if isinstance(r,asyncpg.UniqueViolationError)]
        self.assertEqual([r.constraint_name for r in conflicts], ["school_chapter_pass"])
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_chapter_checks"), 4)
        self.assertTrue(await db.fetchval("""SELECT correct FROM school_chapter_checks
            WHERE tenant_id='t' AND learner_id='a' AND unit=1 AND step=0 ORDER BY attempt DESC LIMIT 1"""))
        self.assertTrue(await db.fetchval("""SELECT indisvalid AND indpred IS NULL
            FROM pg_index WHERE indexrelid='school_chapter_latest'::regclass"""))
