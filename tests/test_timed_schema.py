"""Timed paper migration and least-privilege checks on a synthetic local schema."""
import asyncio
import os
from pathlib import Path
import unittest
from uuid import uuid4

import asyncpg

from deploy.pilot import PERSONAL_TABLES, VERSION
from deploy.recovery_drill import TIMED_UPDATES, exercise_timed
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
        self.assertTrue(set(TIMED_UPDATES).issubset(PERSONAL_TABLES))
        await db.execute("""DROP TABLE school_timed_marks, school_timed_items, school_timed_sessions;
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
        for name in TIMED_UPDATES:
            self.assertIsNone(await db.fetchval("SELECT to_regclass($1)", name))
        await db.execute("ALTER TABLE school_schema DROP CONSTRAINT refuse_upgrade")
        other = await self.connect()
        await asyncio.gather(migrate(db), migrate(other))
        self.assertEqual(await other.fetchval("SELECT max(version) FROM school_schema"), SCHEMA_VERSION)
        self.assertEqual(await other.fetchrow(query), before)
        for name in TIMED_UPDATES:
            self.assertEqual(await db.fetchval("SELECT count(*) FROM " + name), 0)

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
                             f"GRANT SELECT(answer) ON school_timed_items TO {worker}")
            await db.execute(grants)
            attempt = uuid4()
            await db.execute("""INSERT INTO school_attempts
                (id,tenant_id,learner_id,request_id,question_id,answer,ai_grading_consent)
                VALUES ($1,'class','student',$2,'synthetic','synthetic answer',false)""",
                attempt, uuid4())
            args = db, api, worker, "class", "student", "synthetic", attempt
            sid = await exercise_timed(*args)
            await exercise_timed(*args, previous=sid)
        finally:
            await tx.rollback()
