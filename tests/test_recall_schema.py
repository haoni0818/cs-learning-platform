"""Private spaced-review receipts, migration and competing writers on disposable schemas."""
import asyncio
from datetime import date, timedelta
import os
import unittest
from uuid import uuid4

import asyncpg

from schema_fixture import rollback_to_29
from production_store import migrate, SCHEMA_VERSION
from test_community import local_test_db


DAY = date(2026, 12, 17)
INSERT = """INSERT INTO school_recall_checks
    (tenant_id,learner_id,request_id,topic,skill,source_id,source_day,review_day,
     variant,correct,stage,answer_digest,guide_code)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING stage"""


def receipt(**changes):
    row = dict(tenant_id="t", learner_id="a", request_id=uuid4(), topic="声音采样", skill=2,
               source_id=uuid4(), source_day=DAY-timedelta(days=1), review_day=DAY,
               variant=0, correct=False, stage=0, answer_digest=b"x"*32, guide_code=None)
    return (row | changes).values()


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class RecallChecks(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        db = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                   server_settings={"search_path": self.schema})
        self.addAsyncCleanup(db.close)
        return db

    async def asyncSetUp(self):
        self.schema = "recall_checks_" + uuid4().hex
        self.db = await self.connect()
        await self.db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(self.db)

    async def test_no_answer_text_and_legal_dates_stages_and_guides(self):
        db = self.db
        fields = await db.fetch("""SELECT attname,attnotnull FROM pg_attribute
            WHERE attrelid='school_recall_checks'::regclass AND attnum>0 AND NOT attisdropped""")
        self.assertEqual({r["attname"] for r in fields}, {"tenant_id","learner_id","request_id","topic",
            "skill","source_id","source_day","review_day","variant","correct","stage","answer_digest","guide_code"})
        self.assertEqual([r["attname"] for r in fields if not r["attnotnull"]], ["guide_code"])
        for bad in (dict(topic=""), dict(topic="  "), dict(topic="音"*81), dict(skill=-1), dict(skill=5),
                    dict(variant=-1), dict(stage=1), dict(stage=-1), dict(correct=True),
                    dict(correct=True,stage=4), dict(correct=True,stage=1,guide_code="same_prefix"),
                    dict(answer_digest=b"x"*31), dict(answer_digest=b"x"*33), dict(guide_code="a"),
                    dict(guide_code="1test"), dict(guide_code="Title"), dict(guide_code="x"*49),
                    dict(guide_code="aa\n"), dict(guide_code="汉字"), dict(source_day=DAY),
                    dict(source_day=DAY+timedelta(days=2)), dict(review_day=date.max), dict(source_day=date.min)):
            with self.subTest(bad=bad), self.assertRaises(asyncpg.CheckViolationError):
                await db.fetchval(INSERT,*receipt(**bad))
        for i,stage in enumerate((0,1,2,3)):
            saved = await db.fetchval(INSERT,*receipt(skill=i,stage=stage,correct=bool(stage),
                                                     guide_code=None if stage else "audio_bits"))
            self.assertEqual(saved,stage)
        self.assertEqual(await db.fetchval(INSERT,*receipt(skill=4,topic="A"*80)),0)

    async def test_competing_requests_scoped_by_day_topic_and_learner(self):
        db, other = self.db, await self.connect()
        key = uuid4()
        for owner in ({},{"tenant_id":"other"},{"learner_id":"other"}):
            await db.fetchval(INSERT,*receipt(request_id=key,**owner))
        with self.assertRaises(asyncpg.UniqueViolationError):
            await db.fetchval(INSERT,*receipt(request_id=key,skill=1,review_day=DAY+timedelta(days=1)))
        await db.fetchval(INSERT,*receipt(topic="补码运算"))
        await db.fetchval(INSERT,*receipt(skill=1))
        writes = await asyncio.gather(
            db.fetchval(INSERT,*receipt(review_day=DAY+timedelta(days=1),correct=True,stage=1)),
            other.fetchval(INSERT,*receipt(review_day=DAY+timedelta(days=1),variant=3)),
            return_exceptions=True)
        conflicts = [r.constraint_name for r in writes if isinstance(r,asyncpg.UniqueViolationError)]
        self.assertEqual(conflicts,["school_recall_latest"])
        self.assertEqual(await db.fetchval("SELECT COUNT(*) FROM school_recall_checks"),6)
        self.assertTrue(await db.fetchval("""SELECT indisvalid AND indisunique AND indpred IS NULL
            FROM pg_index WHERE indexrelid='school_recall_latest'::regclass"""))
        self.assertTrue(await db.fetchval("""SELECT indisvalid AND NOT indisunique AND indpred IS NOT NULL
            FROM pg_index WHERE indexrelid='school_daily_missed'::regclass"""))

    async def test_v24_failed_upgrade_rolls_back_then_serializes_without_backfill(self):
        db = self.db
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
            DROP TABLE school_paper_checks, school_recall_checks;
            DROP INDEX school_daily_missed;
            DELETE FROM school_schema WHERE version >= 25;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version <= 24);
            INSERT INTO school_daily_paths VALUES
              ('t','a',CURRENT_DATE,ARRAY['A','B','C'],ARRAY['a','b','c'])""")
        await db.execute("""INSERT INTO school_daily_checks
            (tenant_id,learner_id,day,request_id,step_index,attempt,correct,variant,answer_digest,guide_code)
            VALUES('t','a',CURRENT_DATE,$1,0,1,false,0,$2,'same_prefix')""",uuid4(),b"x"*32)
        await db.execute("""INSERT INTO school_chapter_checks
            (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest)
            VALUES('t','a',$1,1,0,1,0,false,$2)""",uuid4(),b"x"*32)
        async def snapshot():
            return [await db.fetchrow("SELECT xmin::text AS tx,ctid::text AS pos,* FROM "+table)
                    for table in ("school_daily_checks","school_chapter_checks")]
        before = await snapshot()
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"),24)
        for relation in ("school_recall_checks","school_daily_missed"):
            self.assertIsNone(await db.fetchval("SELECT to_regclass($1)",relation))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other = await self.connect()
        await asyncio.gather(migrate(db),migrate(other))
        self.assertEqual(await other.fetchval("SELECT max(version) FROM school_schema"),SCHEMA_VERSION)
        self.assertEqual(before,await snapshot())
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_recall_checks"),0)
        await db.fetchval(INSERT,*receipt())
        await migrate(other)
        self.assertEqual(await other.fetchval("SELECT count(*) FROM school_recall_checks"),1)
