"""Run with GRADING_TEST_DATABASE_URL set to an isolated PostgreSQL instance."""
import asyncio
import json
import os
import unittest
from unittest.mock import patch
from uuid import uuid4

import asyncpg
import httpx

from openai_responses import post_response, ProviderError
from production_grading import process_batch
from production_store import import_questions, migrate


def suggestion(quote="volatile"):
    marks = {"suggested_score": 1, "evidence": "Correct term.", "mark_points": [
             {"criterion": "Uses the correct term", "awarded": 1, "quote": quote}]}
    return {"status": "completed", "output": [{"type": "message", "role": "assistant",
            "content": [{"type": "output_text", "text": json.dumps(marks)}]}]}


@unittest.skipUnless(os.getenv("GRADING_TEST_DATABASE_URL"), "Set GRADING_TEST_DATABASE_URL")
class GradingTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.uri = os.environ["GRADING_TEST_DATABASE_URL"]
        self.schema = "grade_" + uuid4().hex
        self.db = await asyncpg.connect(self.uri)
        await self.db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(self.drop)
        await self.db.execute("SET search_path TO " + self.schema)
        await migrate(self.db)
        self.tenant, self.learner = str(uuid4()), str(uuid4())
        await import_questions(self.db, [dict(id="fixture-q",topic="Synthetic",prompt="Give the term for memory losing data.",
                                              rubric="Award one mark for volatile.", max_marks=1)])

    async def drop(self):
        await self.db.execute("DROP SCHEMA " + self.schema + " CASCADE")
        await self.db.close()

    async def grant(self, *, tenant=None, learner=None):
        await self.db.execute("INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose) VALUES($1,$2,'grading') ON CONFLICT DO NOTHING",
                              tenant or self.tenant, learner or self.learner)

    async def submit(self, consent=False, answer="volatile"):
        aid = uuid4()
        await self.db.execute("""INSERT INTO school_attempts(id,tenant_id,learner_id,question_id,request_id,answer,ai_grading_consent,ai_grading_grant_version)
                              VALUES($1,$2,$3,'fixture-q',$4,$5,$6,CASE WHEN $6 THEN (SELECT grant_version
                              FROM school_ai_permissions WHERE tenant_id=$2 AND subject_id=$3 AND purpose='grading') END)""",
                              aid, self.tenant, self.learner, uuid4(), answer, consent)
        await self.db.execute("INSERT INTO school_jobs(attempt_id) VALUES($1)", aid)
        return aid

    async def state(self, aid):
        return await self.db.fetchrow("SELECT state,tries,result FROM school_jobs WHERE attempt_id=$1", aid)

    async def run_one(self, transport):
        conn = await asyncpg.connect(self.uri, server_settings={"search_path": self.schema})
        try:
            return await process_batch(conn, 1, client=object(), transport=transport, model="fixture-model")
        finally:
            await conn.close()

    async def test_two_grants_and_private_content(self):
        async def forbidden(*args):
            self.fail("An unauthorized projection reached the provider")
        missing_school = await self.submit(consent=True)
        await self.grant(tenant=str(uuid4()))
        await self.grant(learner=str(uuid4()))
        await self.run_one(forbidden)
        self.assertEqual((await self.state(missing_school))["state"],"manual")
        await self.grant()
        missing_opt_in = await self.submit()
        includes_pii = await self.submit(consent=True,answer="test@example.org volatile")
        reviewed = await self.submit(consent=True)
        await self.db.execute("INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer) "
                              "VALUES($1,1,0,'private','teacher')", reviewed)
        for _ in range(3):
            await self.run_one(forbidden)
        for aid in (missing_opt_in,includes_pii,reviewed):
            self.assertEqual((await self.state(aid))["state"],"manual")

    async def test_concurrent_claim_validates_real_responses_shape_without_locks(self):
        await self.grant()
        aid = await self.submit(consent=True)
        entered, finish = asyncio.Event(), asyncio.Event()
        calls = []
        async def mock_http(request):
            self.assertEqual(str(request.url),"https://api.openai.com/v1/responses")
            body = json.loads(request.content)
            self.assertIs(body["store"],False)
            self.assertIs(body["text"]["format"]["strict"],True)
            fields = json.loads(body["input"][0]["content"])
            self.assertEqual(set(fields),{"prompt","rubric","max_marks","answer"})
            self.assertNotIn(self.learner, request.content.decode())
            self.assertNotIn(self.tenant, request.content.decode())
            self.assertNotIn(str(aid), request.content.decode())
            calls.append(1)
            entered.set()
            await finish.wait()
            return httpx.Response(200,json=suggestion())
        async with httpx.AsyncClient(transport=httpx.MockTransport(mock_http)) as client:
            async def send(_,payload):
                return await post_response(client,payload,key="offline-fixture-no-credential")
            task = asyncio.create_task(self.run_one(send))
            try:
                await asyncio.wait_for(entered.wait(),5)
                async with self.db.transaction():
                    self.assertEqual(await self.db.fetchval("SELECT state FROM school_jobs WHERE attempt_id=$1 "
                                                           "FOR UPDATE NOWAIT",aid),"sending")
                self.assertEqual(await self.run_one(send),0)
            finally:
                finish.set()
                await task
        row=await self.state(aid)
        self.assertEqual((len(calls),row["state"],row["tries"]),(1,"complete",1))
        self.assertEqual(json.loads(row["result"])["suggested_score"],1)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_reviews"),0)

    async def test_revocation_while_sending_refuses_result(self):
        await self.grant()
        aid=await self.submit(consent=True)
        async def revoked(_,payload):
            await self.db.execute("DELETE FROM school_ai_permissions WHERE tenant_id=$1",self.tenant)
            await self.grant()
            return suggestion()
        await self.run_one(revoked)
        row=await self.state(aid)
        self.assertEqual(row["state"],"manual")
        self.assertIsNone(json.loads(row["result"])["suggested_score"])

    async def test_queued_submission_cannot_inherit_a_new_grant_on_replay(self):
        from types import SimpleNamespace
        from unittest.mock import AsyncMock
        from production_api import submit, Submission
        state = SimpleNamespace(pool=self.db,redis=SimpleNamespace(eval=AsyncMock(return_value=1)))
        request = SimpleNamespace(app=SimpleNamespace(state=state))
        body = Submission(question_id="fixture-q",request_id=uuid4(),answer="volatile",ai_grading_consent=True)
        who = {"tenant_id":self.tenant,"subject_id":self.learner}
        await self.grant()
        first = await submit(body,request,who)
        await self.db.execute("DELETE FROM school_ai_permissions WHERE tenant_id=$1",self.tenant)
        await self.grant()
        self.assertEqual(first,await submit(body,request,who))
        async def forbidden(*args):
            self.fail("Work submitted under an earlier grant reached OpenAI")
        await self.run_one(forbidden)
        self.assertEqual((await self.state(first["attempt_id"]))["state"],"manual")

    async def test_definite_rate_limit_backoff_and_retry_cap(self):
        await self.grant()
        aid=await self.submit(consent=True)
        async def limited(_,payload):
            raise ProviderError("rate_limited",status=429,retry_after=45)
        for n in (1,2,3):
            self.assertEqual(await self.run_one(limited),1)
            row=await self.state(aid)
            self.assertEqual(row["tries"],n)
            self.assertEqual(row["state"],"pending" if n<3 else "manual")
            if n<3:
                self.assertEqual(await self.run_one(limited),0)
                self.assertGreater(await self.db.fetchval("SELECT extract(epoch FROM next_run_at-now()) "
                                                         "FROM school_jobs WHERE attempt_id=$1",aid),40)
                await self.db.execute("UPDATE school_jobs SET next_run_at=now() WHERE attempt_id=$1",aid)
        self.assertEqual(await self.run_one(limited),0)

    async def test_no_configured_key_keeps_authorized_submission_in_teacher_queue(self):
        await self.grant()
        aid=await self.submit(consent=True)
        def forbidden(_):
            self.fail("Missing credential unexpectedly opened a connection")
        async with httpx.AsyncClient(transport=httpx.MockTransport(forbidden)) as client:
            with patch("openai_settings.api_key",return_value=None):
                self.assertEqual(await process_batch(self.db,1,client=client,model="fixture"),1)
        row=await self.state(aid)
        self.assertEqual(row["state"],"manual")
        self.assertIsNone(json.loads(row["result"])["suggested_score"])

    async def test_ambiguous_dispatch_fenced_and_bad_quotes_abstain(self):
        await self.grant()
        aid=await self.submit(consent=True)
        async def expired(_,payload):
            await self.db.execute("UPDATE school_jobs SET lease_until=now()-interval '1 second' WHERE attempt_id=$1",aid)
            async def unexpected(*_):
                self.fail("Expired dispatched request was sent twice")
            self.assertEqual(await self.run_one(unexpected),1)
            return suggestion()
        await self.run_one(expired)
        self.assertEqual((await self.state(aid))["state"],"manual")
        second=await self.submit(consent=True)
        async def invalid(_,payload):
            return suggestion(quote="not in the supplied answer")
        await self.run_one(invalid)
        self.assertIsNone(json.loads((await self.state(second))["result"])["suggested_score"])
        third=await self.submit(consent=True)
        async def unavailable(_,payload):
            raise ProviderError("unavailable",status=503)
        await self.run_one(unavailable)
        self.assertEqual((await self.state(third))["state"],"manual")
