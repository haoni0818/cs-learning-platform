"""Timed papers, quick checks and network lessons on a synthetic schema with restricted roles."""
import asyncio
import os
from pathlib import Path
import unittest
from uuid import uuid4

import asyncpg

from deploy.pilot import PERSONAL_TABLES, VERSION
from deploy.recovery_drill import ASSESSMENT_UPDATES, exercise_network, exercise_quick_checks, exercise_timed
from schema_fixture import rollback_to_29
from production_store import SCHEMA_VERSION, import_questions, migrate
from test_community import local_test_db


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class TimedSchema(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        db = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                   server_settings={"search_path": self.schema})
        self.addAsyncCleanup(db.close)
        return db

    async def asyncSetUp(self):
        self.schema = "timed_" + uuid4().hex
        self.db = db = await self.connect()
        await db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(db)
        await import_questions(db, [dict(id="synthetic", topic="Test", prompt="Synthetic prompt",
                                         rubric="Synthetic criteria", max_marks=2)])

    async def test_v26_upgrade_is_atomic_and_preserves_drill_receipts(self):
        db = self.db
        self.assertEqual(VERSION, SCHEMA_VERSION)
        self.assertTrue(set(ASSESSMENT_UPDATES).issubset(PERSONAL_TABLES))
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_network_checks, school_quick_checks, school_timed_marks, school_timed_items, school_timed_sessions;
            DELETE FROM school_schema WHERE version>=27;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version<=26)""")
        await db.execute("""INSERT INTO school_paper_checks
            (tenant_id,learner_id,request_id,drill_key,question_id,unit,attempt,correct,answer_digest)
            VALUES ('class','student',$1,'sample','synthetic',1,1,true,$2)""", uuid4(), b"x"*32)
        query = "SELECT xmin::text,ctid::text,* FROM school_paper_checks"
        before = await db.fetchrow(query)
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 26)
        for name in ASSESSMENT_UPDATES:
            self.assertIsNone(await db.fetchval("SELECT to_regclass($1)", name))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other = await self.connect()
        await asyncio.gather(migrate(db), migrate(other))
        self.assertEqual(await other.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await other.fetchrow(query), before)
        for name in ASSESSMENT_UPDATES:
            self.assertEqual(await db.fetchval("SELECT count(*) FROM " + name), 0)

    async def test_v27_upgrade_preserves_active_timed_answer(self):
        db = self.db
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_network_checks, school_quick_checks;
            DELETE FROM school_schema WHERE version>=28;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version<=27)""")
        sid = uuid4()
        await db.execute("""INSERT INTO school_timed_sessions
            (id,tenant_id,learner_id,request_id,paper_id,title,minutes,marks,started_at,deadline)
            VALUES ($1,'class','student',$2,'sample','Synthetic',6,2,now(),now()+interval '6 minutes')
        """, sid, uuid4())
        await db.execute("""INSERT INTO school_timed_items
            (session_id,number,question_id,max_marks,fingerprint,answer)
            SELECT $1,1,id,max_marks,fingerprint,'Saved draft' FROM school_questions WHERE id='synthetic'
        """, sid)
        query = """SELECT s.xmin::text AS sx, i.xmin::text AS ix, s.*, i.*
                   FROM school_timed_sessions s JOIN school_timed_items i ON i.session_id=s.id"""
        before = await db.fetchrow(query)
        self.assertEqual(before["answer"], "Saved draft")
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_quick_checks')"))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 27)
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        await migrate(db)
        await migrate(db)
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await db.fetchval("SELECT count(*) FROM school_quick_checks"), 0)
        self.assertEqual(await db.fetchrow(query), before)

    async def test_v28_atomic_upgrade_preserves_timed_paper_and_creates_empty_network(self):
        db = self.db
        await rollback_to_29(db)
        await db.execute("""DROP TABLE school_network_checks;
            DELETE FROM school_schema WHERE version>=29;
            ALTER TABLE school_schema ADD CONSTRAINT refuse_upgrade CHECK (version<=28)""")
        await db.execute("""INSERT INTO school_timed_sessions
            (id,tenant_id,learner_id,request_id,paper_id,title,minutes,marks,started_at,deadline)
            VALUES ($1,'class','student',$2,'sample','Synthetic',6,2,now(),now()+interval '6 minutes')
        """, uuid4(), uuid4())
        query = "SELECT xmin::text,ctid::text,* FROM school_timed_sessions"
        before = await db.fetchrow(query)
        with self.assertRaises(asyncpg.CheckViolationError):
            await migrate(db)
        self.assertIsNone(await db.fetchval("SELECT to_regclass('school_network_checks')"))
        self.assertEqual(await db.fetchval("SELECT max(version) FROM school_schema"), 28)
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other = await self.connect()
        await asyncio.gather(migrate(db), migrate(other))
        self.assertEqual(await other.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await other.fetchval("SELECT count(*) FROM school_network_checks"), 0)
        self.assertEqual(await other.fetchrow(query), before)

    async def test_api_column_grants_worker_denial_and_marking_link(self):
        db = self.db
        if not await db.fetchval("SELECT rolsuper OR rolcreaterole FROM pg_roles WHERE rolname=current_user"):
            self.skipTest("Test roles require CREATEROLE on the isolated cluster")
        api, worker = "api_" + uuid4().hex, "worker_" + uuid4().hex
        grants = (Path(__file__).resolve().parents[1] / "deploy/grants.sql").read_text("utf8")
        grants = grants.replace("SCHEMA public", "SCHEMA " + self.schema)
        grants = grants.replace("school_api", api).replace("school_worker", worker)
        # Neither role nor any permission changes survive this transaction.
        tx = db.transaction()
        await tx.start()
        try:
            await db.execute(f"CREATE ROLE {api} NOLOGIN; CREATE ROLE {worker} NOLOGIN")
            await db.execute(f"GRANT {api},{worker} TO CURRENT_USER")
            await db.execute(f"GRANT UPDATE(deadline) ON school_timed_sessions TO {api};"
                             f"GRANT UPDATE(variant) ON school_quick_checks TO {api};"
                             f"GRANT UPDATE(skill) ON school_network_checks TO {api};"
                             f"GRANT SELECT(answer_digest) ON school_network_checks TO {worker};"
                             f"GRANT SELECT(answer_digest) ON school_quick_checks TO {worker};"
                             f"GRANT SELECT(answer) ON school_timed_items TO {worker}")
            await db.execute(grants)
            attempt = uuid4()
            await db.execute("""INSERT INTO school_attempts
                (id,tenant_id,learner_id,request_id,question_id,answer,ai_grading_consent)
                VALUES ($1,'class','student',$2,'synthetic','synthetic answer',false)""",
                attempt, uuid4())
            args = db, api, worker, "class", "student", "synthetic", attempt
            # Seed synthetic profiles before SET LOCAL ROLE in nested fixture transactions.
            quick = await exercise_quick_checks(db, api)
            await exercise_quick_checks(db, api, previous=quick)
            network = await exercise_network(db, api, "class", "student")
            await exercise_network(db, api, "class", "student", network)
            sid = await exercise_timed(*args)
            await exercise_timed(*args, previous=sid)
        finally:
            await tx.rollback()
