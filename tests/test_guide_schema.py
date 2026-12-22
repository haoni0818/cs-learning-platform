"""Optional wrong-answer guide keys on immutable daily and chapter receipts."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg

from schema_fixture import rollback_to_29
from production_store import migrate, SCHEMA_VERSION
from test_community import local_test_db


TABLES = ("school_daily_checks", "school_chapter_checks")
INSERTS = {
    "school_daily_checks": """INSERT INTO school_daily_checks
        (tenant_id,learner_id,request_id,day,step_index,attempt,variant,correct,answer_digest,guide_code)
        VALUES ('t','a',$1,CURRENT_DATE,0,$2,0,$3,$4,$5) RETURNING guide_code""",
    "school_chapter_checks": """INSERT INTO school_chapter_checks
        (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest,guide_code)
        VALUES ('t','a',$1,1,0,$2,0,$3,$4,$5) RETURNING guide_code""",
}


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class GuideChecks(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        conn = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                     server_settings={"search_path": self.schema})
        self.addAsyncCleanup(conn.close)
        return conn

    async def asyncSetUp(self):
        self.schema = "guide_checks_" + uuid4().hex
        self.db = await self.connect()
        await self.db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(self.db)
        await self.db.execute("""INSERT INTO school_daily_paths VALUES
            ('t','a',CURRENT_DATE,ARRAY['A','B','C'],ARRAY['a','b','c'])""")

    async def write(self, table, attempt, correct, key):
        return await self.db.fetchval(INSERTS[table], uuid4(), attempt, correct, b"x"*32, key)

    async def test_key_shape_and_outcome(self):
        for table in TABLES:
            for key in ("", "a", "x"*49, "_a", "0a", "Zb", "a-b", "aB", "éü", "汉字",
                        "a ", " x", "a+b", "aa\n", "a\r", "ab\t"):
                with self.subTest(table=table, key=key), self.assertRaises(asyncpg.CheckViolationError):
                    await self.write(table,1,False,key)
            with self.assertRaises(asyncpg.CheckViolationError):
                await self.write(table,1,True,"same_prefix")
            for attempt,key in enumerate(("a0", "b_", "same_prefix", "k"+"4"*47, None),1):
                self.assertEqual(await self.write(table,attempt,False,key),key)
            self.assertIsNone(await self.write(table,6,True,None))

    async def test_receipts_stay_scoped_and_unique(self):
        for table in TABLES:
            await self.write(table,1,False,"same_prefix")
            with self.assertRaises(asyncpg.UniqueViolationError):
                await self.write(table,1,False,"other")
            self.assertEqual(await self.db.fetchval("SELECT guide_code FROM "+table), "same_prefix")
            await self.write(table,2,True,None)
            with self.assertRaises(asyncpg.UniqueViolationError):
                await self.write(table,3,True,None)

    async def test_v23_atomic_migration_preserves_both_tables(self):
        db=self.db
        for table in TABLES:
            await self.write(table,1,False,None)
            await self.write(table,2,True,None)
            await db.execute("ALTER TABLE "+table+" DROP COLUMN guide_code")
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
            DROP TABLE school_paper_checks, school_recall_checks;
            DROP INDEX school_daily_missed;
            DELETE FROM school_schema WHERE version >= 24;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version <= 23)""")
        async def snapshot():
            return {table:await db.fetch("SELECT xmin::text AS tx,ctid::text AS pos,"
                        " (to_jsonb(t)-'guide_code') AS data FROM "+table+" t ORDER BY attempt")
                    for table in TABLES}
        original=await snapshot()
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT MAX(version) FROM school_schema"),23)
        for table in TABLES:
            self.assertFalse(await db.fetchval("""SELECT EXISTS(SELECT FROM pg_attribute
                WHERE attrelid=$1::text::regclass AND attname='guide_code' AND NOT attisdropped)""",table))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other=await self.connect()
        await asyncio.gather(migrate(db),migrate(other))
        self.assertEqual(await snapshot(),original)
        self.assertEqual(await db.fetchval("SELECT MAX(version) FROM school_schema"),SCHEMA_VERSION)
        for table in TABLES:
            self.assertEqual(await db.fetchval("SELECT count(guide_code) FROM "+table),0)
            await self.write(table,3,False,"same_prefix")
        await migrate(other)
        for table in TABLES:
            self.assertEqual(await db.fetchval("SELECT count(guide_code) FROM "+table),1)
