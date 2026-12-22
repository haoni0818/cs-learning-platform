"""Schema 22. Each submitted revision follows a single post in its author's class."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg

from production_store import migrate, SCHEMA_VERSION
from test_community import local_test_db


POST = """INSERT INTO school_community_posts
    (tenant_id,author_id,id,request_id,content_key,kind,title,body,topic,state,parent_id)
    VALUES ($1,$2,$3,$3,$4,'flashcard','Index?','Zero.','Arrays','rejected',$5) RETURNING id"""
DRAFT = """INSERT INTO school_card_drafts
    (tenant_id,learner_id,draft_id,topic,title,body,parent_id)
    VALUES ($1,$2,$3,'Arrays','Index?','',$4) RETURNING draft_id"""


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class PostParents(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        conn = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                     server_settings={"search_path": self.schema})
        self.addAsyncCleanup(conn.close)
        return conn

    async def asyncSetUp(self):
        self.schema = "parents_" + uuid4().hex
        self.db = await self.connect()
        await self.db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(self.db)

    async def test_upgrade_preserves_rows_on_failure_and_retry(self):
        db = self.db
        await db.execute("""DROP TABLE school_chapter_checks;
            ALTER TABLE school_daily_checks DROP COLUMN guide_code;
            ALTER TABLE school_card_drafts DROP COLUMN parent_id;
            ALTER TABLE school_community_posts DROP COLUMN parent_id, DROP CONSTRAINT school_community_owner;
            DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
            DROP TABLE school_paper_checks, school_recall_checks;
            DROP INDEX school_daily_missed;
            DELETE FROM school_schema WHERE version >= 22;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version <= 21)""")
        await db.execute("""INSERT INTO school_community_posts
            (tenant_id,author_id,id,request_id,content_key,kind,title,body,topic,state,review_note)
            VALUES ('class','author',$1,$2,$3,'flashcard','Index?','Zero.','Arrays','rejected','Explain.')""",
            uuid4(),uuid4(),b"hash")
        await db.execute("""INSERT INTO school_card_drafts(tenant_id,learner_id,draft_id,topic,title,body)
            VALUES ('class','author',$1,'Arrays','Index?','Zero.')""", uuid4())
        tables = ("school_community_posts", "school_card_drafts")
        async def snapshot():
            return [dict(await db.fetchrow("SELECT xmin::text AS tx, * FROM " + t)) for t in tables]
        before = await snapshot()
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 21)
        self.assertEqual(await snapshot(), before)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_community_one_successor')"))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other = await self.connect()
        await asyncio.gather(migrate(db), migrate(other))
        await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await snapshot(), [dict(row, parent_id=None) for row in before])
        self.assertTrue(await other.fetchval("""SELECT indisvalid AND indisunique AND indpred IS NOT NULL
            FROM pg_index WHERE indexrelid='school_community_one_successor'::regclass"""))

    async def test_both_foreign_keys_include_tenant_and_author(self):
        db = self.db
        parent = await db.fetchval(POST, "a", "u", uuid4(), b"one", None)
        for tenant, author, key in (("a","v",parent), ("b","u",parent), ("a","u",uuid4())):
            with self.subTest(tenant=tenant,author=author):
                with self.assertRaises(asyncpg.ForeignKeyViolationError):
                    await db.execute(POST, tenant, author, uuid4(), b"two", key)
                with self.assertRaises(asyncpg.ForeignKeyViolationError):
                    await db.execute(DRAFT, tenant, author, uuid4(), key)
        key = uuid4()
        with self.assertRaises(asyncpg.CheckViolationError):
            await db.execute(POST, "a", "u", key, b"self", key)
        # An identical UUID assigned in a separate class is an independent post.
        await db.execute(POST, "b", "u", parent, b"one", None)
        for tenant in ("a","b"):
            second = await db.fetchval(POST, tenant, "u", uuid4(), b"two", parent)
            await db.execute(POST, tenant, "u", uuid4(), b"three", second)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_community_posts"), 6)

    async def test_two_drafts_one_successor_even_under_concurrent_writes(self):
        db = self.db
        other = await self.connect()
        parent = await db.fetchval(POST, "a", "u", uuid4(), b"one", None)
        a = await db.fetchval(DRAFT, "a", "u", uuid4(), parent)
        b = await db.fetchval(DRAFT, "a", "u", uuid4(), parent)
        results = await asyncio.gather(db.fetchval(POST,"a","u",uuid4(),b"two",parent),
                                       other.fetchval(POST,"a","u",uuid4(),b"three",parent),
                                       return_exceptions=True)
        self.assertEqual(sum(isinstance(r, asyncpg.UniqueViolationError) for r in results), 1)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_community_posts WHERE parent_id=$1",
                                          parent), 1)
        for key, state in ((a,"submitted"),(b,"discarded")):
            args = (state, uuid4() if state == "submitted" else None, key)
            clear = """UPDATE school_card_drafts SET topic='',title='',body='',state=$1,submit_request_id=$2"""
            with self.assertRaises(asyncpg.CheckViolationError):
                await db.execute(clear + " WHERE draft_id=$3", *args)
            await db.execute(clear + ",parent_id=NULL WHERE draft_id=$3", *args)
        self.assertEqual(await db.fetchval("SELECT count(parent_id) FROM school_card_drafts"), 0)
