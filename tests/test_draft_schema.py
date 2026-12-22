"""Schema 21. Private flashcards and their content-free terminal receipts."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg

from schema_fixture import rollback_to_29
from production_store import migrate, SCHEMA_VERSION
from test_community import local_test_db


INSERT = """INSERT INTO school_card_drafts
    (tenant_id,learner_id,draft_id,topic,title,body)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING revision, state, submit_request_id, updated_at"""


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class DraftMigration(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.uri = os.environ["SCHOOL_TEST_DATABASE_URL"]
        db = self.db = await asyncpg.connect(self.uri)
        self.addAsyncCleanup(db.close)
        self.schema = "draft_" + uuid4().hex
        await db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await db.execute("SET search_path TO " + self.schema)
        await migrate(db)

    async def test_migration_rolls_back_and_can_be_retried_concurrently(self):
        db = self.db
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_card_drafts, school_chapter_checks;
            ALTER TABLE school_daily_checks DROP COLUMN guide_code;
            ALTER TABLE school_community_posts DROP COLUMN parent_id, DROP CONSTRAINT school_community_owner;
            DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
            DROP TABLE school_paper_checks, school_recall_checks;
            DROP INDEX school_daily_missed;
            DELETE FROM school_schema WHERE version >= 21;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version <= 20)""")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 20)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_card_drafts')"))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other = await asyncpg.connect(self.uri, server_settings={"search_path":self.schema})
        self.addAsyncCleanup(other.close)
        await asyncio.gather(migrate(db), migrate(other))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_card_drafts"), 0)
        self.assertTrue(await db.fetchval("""SELECT indisvalid AND indpred IS NOT NULL FROM pg_index
            WHERE indexrelid='school_card_drafts_active'::regclass"""))
        row = await db.fetchrow(INSERT, "a", "u", uuid4(), "Arrays", "Question?", "")
        self.assertEqual(tuple(row)[:3], (1, "active", None))
        await migrate(db)
        self.assertEqual(await other.fetchval("SELECT updated_at FROM school_card_drafts"), row["updated_at"])

    async def test_partial_content_and_limits(self):
        db = self.db
        for topic,title,body in (("", "A", "B"), (" "*2,"A","B"), ("T"*41,"A","B"),
                                 ("T","",""), ("T"," \n","\t"), ("T","题"*121,""), ("T","","答"*2001)):
            with self.subTest(lengths=(len(topic),len(title),len(body))), self.assertRaises(asyncpg.CheckViolationError):
                await db.fetchrow(INSERT, "a", "u", uuid4(), topic, title, body)
        for title,body in (("A",""), ("","B"), ("题"*120,"答"*2000)):
            await db.fetchrow(INSERT, "a", "u", uuid4(), "T"*40, title, body)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_card_drafts"), 3)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_community_posts"), 0)

    async def test_archive_erases_text_and_binds_request_to_owner(self):
        db = self.db
        draft, rid = uuid4(), uuid4()
        for tenant, user in (("a","u"), ("a","v"), ("b","u")):
            await db.fetchrow(INSERT, tenant, user, draft, "Arrays", "Question?", "Answer.")
        with self.assertRaises(asyncpg.UniqueViolationError):
            await db.fetchrow(INSERT, "a", "u", draft, "Arrays", "", "New answer.")
        for invalid in ("revision=0", "state='unknown'", "state='discarded'", "submit_request_id=draft_id",
                        "state='submitted', submit_request_id=draft_id, title='', body=''",
                        "state='discarded', topic='', title=''", "state='discarded', topic='', body=''",
                        "state='submitted', topic='', title='', body=''",
                        "state='discarded', topic='', title='', body='', submit_request_id=draft_id"):
            with self.subTest(invalid=invalid), self.assertRaises(asyncpg.CheckViolationError):
                await db.execute("UPDATE school_card_drafts SET "+invalid)
        close = """UPDATE school_card_drafts SET state='submitted', topic='', title='', body='',
                   revision=revision+1, submit_request_id=$1 WHERE draft_id=$2"""
        self.assertEqual(await db.execute(close,rid,draft), "UPDATE 3")
        second = uuid4()
        await db.fetchrow(INSERT, "a", "u", second, "Arrays", "Example?", "")
        with self.assertRaises(asyncpg.UniqueViolationError):
            await db.execute(close,rid,second)
        await db.execute("""UPDATE school_card_drafts SET state='discarded', topic='', title='', body='',
            revision=revision+1 WHERE draft_id=$1""", second)
        self.assertTrue(await db.fetchval("""SELECT bool_and(topic='' AND title='' AND body=''
            AND revision=2) FROM school_card_drafts"""))
