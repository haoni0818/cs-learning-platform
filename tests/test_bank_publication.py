"""Run against an explicitly selected integration database. Fixture DDL is rolled back."""
import os
import unittest
import uuid


@unittest.skipUnless(os.getenv("SCHOOL_TEST_DATABASE_URL"), "Set SCHOOL_TEST_DATABASE_URL for PostgreSQL coverage")
class BankPublicationTests(unittest.IsolatedAsyncioTestCase):
    async def test_only_published_class_scope_is_visible_and_retries_preserve_revision(self):
        import asyncpg
        import httpx
        from fastapi import FastAPI, Header, HTTPException
        from production_bank import TOPIC_MAPPING_SCHEMA, make_bank_router, trusted_topic_refs

        async def authorize_teacher(x_role: str = Header(default=""), x_class: str = Header(default="a")):
            if x_role != "teacher":
                raise HTTPException(403)
            return {"tenant_id": x_class, "subject_id": "test-teacher"}

        connection = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"])
        transaction = connection.transaction()
        await transaction.start()
        try:
            schema = "bank_test_" + uuid.uuid4().hex
            await connection.execute("CREATE SCHEMA " + schema)
            await connection.execute("SET LOCAL search_path TO " + schema)
            await connection.execute("CREATE TABLE school_questions(id text PRIMARY KEY)")
            await connection.execute(TOPIC_MAPPING_SCHEMA)
            qid = "9618_s22_11_q1"
            await connection.execute("INSERT INTO school_questions VALUES($1)", qid)
            app = FastAPI()
            app.state.pool = connection
            app.include_router(make_bank_router(authorize_teacher))
            url = f"/v1/teacher/catalog/{qid}/topics"
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://local",
                                         headers={"x-role": "teacher"}) as client:
                self.assertEqual(await trusted_topic_refs(connection, "a", qid), ())
                body = {"expected_revision": 0, "topic_refs": ["9618/1.2"]}
                for attempt in range(2):
                    response = await client.put(url, json=body)
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json()["revision"], 1)
                self.assertEqual(await trusted_topic_refs(connection, "a", qid), ("9618/1.2",))
                self.assertEqual(await trusted_topic_refs(connection, "b", qid), ())
                self.assertEqual((await client.get(url, headers={"x-class": "b"})).json()["revision"], 0)
                self.assertEqual((await client.put(url, json=body, headers={"x-role": "student"})).status_code, 403)
                stale = {"topic_refs": ["9618/2"], "expected_revision": 0}
                self.assertEqual((await client.put(url, json=stale)).status_code, 409)
                invalid = {"topic_refs": ["9618/999"], "expected_revision": 1}
                self.assertEqual((await client.put(url, json=invalid)).status_code, 422)
                withdraw = {"topic_refs": [], "expected_revision": 1}
                self.assertEqual((await client.put(url, json=withdraw)).json()["revision"], 2)
                self.assertEqual(await trusted_topic_refs(connection, "a", qid), ())
        finally:
            await transaction.rollback()
            await connection.close()
