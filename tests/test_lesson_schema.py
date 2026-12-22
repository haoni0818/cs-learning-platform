"""Schema 20. Only ordered catalogue keys and withdrawal receipts are persisted."""
import asyncio
from datetime import date, timedelta
import os
import unittest
from uuid import uuid4

import asyncpg

from as_cards import BY_ID
from schema_fixture import rollback_to_29
from production_store import migrate, SCHEMA_VERSION
from test_community import local_test_db


MONDAY = date(2026, 12, 14)
CARDS = ["ch1-02", "ch1-07", "ch1-10"]
INSERT = """INSERT INTO school_relay_lessons
    (tenant_id,week_start,revision,request_id,card_ids)
    VALUES ($1,$2,$3,$4,$5) RETURNING created_at"""


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class LessonMigration(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.uri = os.environ["SCHOOL_TEST_DATABASE_URL"]
        db = self.db = await asyncpg.connect(self.uri)
        self.addAsyncCleanup(db.close)
        self.schema = "lesson_" + uuid4().hex
        await db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await db.execute("SET search_path TO " + self.schema)
        await migrate(db)

    async def test_upgrade_abort_retry_and_no_backfill(self):
        db = self.db
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_relay_lessons, school_card_drafts, school_chapter_checks;
            ALTER TABLE school_daily_checks DROP COLUMN guide_code;
            ALTER TABLE school_community_posts DROP COLUMN parent_id, DROP CONSTRAINT school_community_owner;
            DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
            DROP TABLE school_paper_checks, school_recall_checks;
            DROP INDEX school_daily_missed;
            DELETE FROM school_schema WHERE version >= 20;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version <= 19)""")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 19)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_relay_lessons')"))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other = await asyncpg.connect(self.uri, server_settings={"search_path": self.schema})
        self.addAsyncCleanup(other.close)
        await asyncio.gather(migrate(db), migrate(other))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_relay_lessons"), 0)
        created = await db.fetchval(INSERT, "a", MONDAY, 1, uuid4(), CARDS)
        await migrate(db)
        self.assertEqual(await other.fetchval("SELECT created_at FROM school_relay_lessons"), created)

    async def test_catalogue_ids_only_and_array_shape(self):
        db = self.db
        for cards in ([CARDS[0]], CARDS[:2], CARDS + ["ch1-12"], [CARDS], CARDS[:2]+[None],
                      [CARDS[2], CARDS[0], CARDS[0]], [CARDS[1], CARDS[1], CARDS[0]],
                      [CARDS[0], CARDS[2], CARDS[0]], CARDS[:2]+["note"], CARDS[:2]+["ch1-25"],
                      CARDS[:2]+["as-07-05-1"], CARDS[:2]+["as-12-10-1"], CARDS[:2]+[str(uuid4())]):
            with self.subTest(cards=cards), self.assertRaises(asyncpg.CheckViolationError):
                await db.fetchval(INSERT, "a", MONDAY, 1, uuid4(), cards)
        with self.assertRaises(asyncpg.CheckViolationError):
            await db.fetchval(INSERT.replace("$5", "'[0:2]={ch1-01,ch1-05,ch1-09}'"),
                              "a", MONDAY, 1, uuid4())
        with self.assertRaises(asyncpg.NotNullViolationError):
            await db.fetchval(INSERT, "a", MONDAY, 1, uuid4(), None)
        # Compare this release's frozen migration against the authored IDs.
        fixtures = [("a", MONDAY, n, uuid4(), [key]+[c for c in CARDS if c!=key][:2])
                    for n, key in enumerate(BY_ID, 1)]
        await db.executemany(INSERT, fixtures)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_relay_lessons"), len(BY_ID))

    async def test_revisions_order_and_tenant_bound_replays(self):
        db = self.db
        next_week = MONDAY + timedelta(days=7)
        for day, rev in ((MONDAY, 0), (MONDAY, -1), (MONDAY+timedelta(days=1), 1)):
            with self.assertRaises(asyncpg.CheckViolationError):
                await db.fetchval(INSERT, "a", day, rev, uuid4(), CARDS)
        rid = uuid4()
        await db.fetchval(INSERT, "a", MONDAY, 1, rid, CARDS)
        await db.fetchval(INSERT, "a", MONDAY, 2, uuid4(), [])
        for day, revision, request_id in ((MONDAY, 2, uuid4()), (MONDAY, 3, rid), (next_week, 1, rid)):
            with self.assertRaises(asyncpg.UniqueViolationError):
                await db.fetchval(INSERT, "a", day, revision, request_id, CARDS)
        await db.fetchval(INSERT, "a", next_week, 1, uuid4(), CARDS)
        await db.fetchval(INSERT, "b", MONDAY, 1, rid, CARDS)
        rows = await db.fetch("""SELECT card_ids FROM school_relay_lessons
            WHERE tenant_id='a' AND week_start=$1 ORDER BY revision""", MONDAY)
        self.assertEqual([r["card_ids"] for r in rows], [CARDS, []])
