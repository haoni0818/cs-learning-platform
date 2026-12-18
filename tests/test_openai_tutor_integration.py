"""Integration test uses a uniquely named PostgreSQL schema, Redis leases and a synthetic local HTTP transport."""
import asyncio
import json
import os
import unittest
import uuid
from unittest.mock import patch


@unittest.skipUnless(os.getenv("SCHOOL_TEST_DATABASE_URL") and os.getenv("SCHOOL_TEST_REDIS_URL"),
                     "Set explicitly isolated PostgreSQL and Redis test URLs")
class TutorPrivacyIntegration(unittest.IsolatedAsyncioTestCase):
    async def test_release_replay_inflight_withdrawal_and_new_grant(self):
        import asyncpg
        import httpx
        import redis.asyncio as redis
        from fastapi import FastAPI,HTTPException,Request
        from ai_permissions import set_permissions
        from production_store import migrate
        from production_tutor import make_tutor_router

        schema="tutor_test_"+uuid.uuid4().hex
        db=os.environ["SCHOOL_TEST_DATABASE_URL"]
        owner=await asyncpg.connect(db)
        await owner.execute("CREATE SCHEMA "+schema)
        pool=await asyncpg.create_pool(db,min_size=2,max_size=6,server_settings={"search_path":schema})
        cache=redis.Redis.from_url(os.environ["SCHOOL_TEST_REDIS_URL"])
        tenant,student_id,other=str(uuid.uuid4()),str(uuid.uuid4()),str(uuid.uuid4())
        aid=uuid.uuid4()
        qid="9618_s22_11_q1"
        reached,release=asyncio.Event(),asyncio.Event()
        pause=False
        calls=[]

        async def school_student(request:Request):
            subject=request.headers.get("X-Test-Student")
            if subject not in (student_id,other):
                raise HTTPException(401)
            who={"subject_id":subject,"role":"student","tenant_id":tenant}
            request.state.principal=who
            return who

        async def budget(*args):
            pass

        async def mock_provider(request):
            calls.append(request.content)
            if pause:
                reached.set()
                await asyncio.wait_for(release.wait(),8)
            return httpx.Response(200,json={"status":"completed","output":[
                {"type":"message","role":"assistant","content":[{"type":"output_text","text":"Which bit changes?"}]}]})

        app=FastAPI()
        app.include_router(make_tutor_router(school_student,budget))
        app.state.pool=pool
        app.state.redis=cache
        try:
            async with pool.acquire() as conn:
                await migrate(conn)
                await conn.execute("""INSERT INTO school_questions
                    (id,topic,task_type,paper,prompt,rubric,max_marks,accepted,provenance,fingerprint)
                    VALUES($1,'bit','explanation',1,'Explain this bit.','private-rubric',2,'[]','{}','fixture')""",qid)
                await conn.execute("""INSERT INTO school_attempts(id,tenant_id,learner_id,request_id,question_id,answer)
                    VALUES($1,$2,$3,$4,$5,'unique-private-work')""",aid,tenant,student_id,uuid.uuid4(),qid)
                await conn.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
                    VALUES($1,1,1,'private-teacher-note','private-teacher')""",aid)
                await conn.execute("""INSERT INTO school_turns(attempt_id,seq,request_id,question,reply)
                    VALUES($1,1,$2,'private-legacy-turn','private-legacy-response')""",aid,uuid.uuid4())
            async with httpx.AsyncClient(transport=httpx.MockTransport(mock_provider)) as provider, \
                       httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url="http://test",
                                         headers={"X-Test-Student":student_id}) as client:
                app.state.model_http=provider
                route=f"/v1/attempts/{aid}/tutor"
                async def post(message="Help with this bit.",**overrides):
                    body={"message":message,"consent":True,"request_id":str(uuid.uuid4()),**overrides}
                    return await client.post(route,json=body)
                self.assertEqual((await post()).status_code,403)
                async with pool.acquire() as conn:
                    await set_permissions(conn,tenant,student_id,["tutor"])
                    async def grant_version():
                        return await conn.fetchval("""SELECT grant_version FROM school_ai_permissions
                            WHERE tenant_id=$1 AND subject_id=$2 AND purpose='tutor'""",tenant,student_id)
                    initial_grant=await grant_version()
                    await set_permissions(conn,tenant,student_id,["voice","tutor"])
                    self.assertEqual(await grant_version(),initial_grant)
                    await set_permissions(conn,tenant,student_id,["tutor"])
                    self.assertEqual(await grant_version(),initial_grant)
                    await set_permissions(conn,tenant,other,["tutor"])
                self.assertEqual((await post(consent=False)).status_code,403)
                self.assertEqual((await post("Contact me at fixture@example.org")).status_code,422)
                self.assertEqual((await client.post(route,json={"message":"Hint","consent":True,"request_id":str(uuid.uuid4())},
                                 headers={"X-Test-Student":other})).status_code,404)
                self.assertEqual(len(calls),0)
                with patch.dict(os.environ,{"OPENAI_API_KEY":"synthetic-test-only-key"}):
                    rid=str(uuid.uuid4())
                    self.assertEqual((await post(request_id=rid)).status_code,200)
                    self.assertEqual((await post(request_id=rid)).status_code,200)
                    self.assertEqual((await post(request_id=rid,include_answer=True)).status_code,409)
                    self.assertEqual(len(calls),1)
                    for forbidden in (tenant,student_id,qid,"private-rubric","private-teacher","unique-private-work",
                                      "private-legacy","private-legacy-response",str(aid),rid):
                        self.assertNotIn(forbidden.encode(),calls[0])
                    self.assertEqual((await post("Help with my answer.",include_answer=True)).status_code,200)
                    self.assertIn(b"unique-private-work",calls[-1])
                    pause=True
                    pending=asyncio.create_task(post("Concurrent fixture."))
                    await asyncio.wait_for(reached.wait(),4)
                    self.assertEqual((await post("Another turn.")).status_code,429)
                    async with pool.acquire() as conn:
                        await set_permissions(conn,tenant,student_id,[])
                    release.set()
                    self.assertEqual((await pending).status_code,403)
                    count=await pool.fetchval("SELECT count(*) FROM school_turns WHERE attempt_id=$1",aid)
                    self.assertEqual(count,3)
                    async with pool.acquire() as conn:
                        await set_permissions(conn,tenant,student_id,["tutor"])
                        version=await conn.fetchval("""SELECT grant_version FROM school_ai_permissions
                            WHERE tenant_id=$1 AND subject_id=$2 AND purpose='tutor'""",tenant,student_id)
                        self.assertNotEqual(version,initial_grant)
                    self.assertEqual((await post("Fresh question.")).status_code,200)
                    self.assertNotIn(b"Which bit changes?",calls[-1])
                    self.assertNotIn(b"unique-private-work",calls[-1])
                    reached.clear()
                    release.clear()
                    pending=asyncio.create_task(post("Review revision fixture."))
                    await asyncio.wait_for(reached.wait(),4)
                    await pool.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
                        VALUES($1,2,2,'private-amendment','private-reviewer')""",aid)
                    release.set()
                    self.assertEqual((await pending).status_code,409)
        finally:
            release.set()
            await cache.aclose()
            await pool.close()
            await owner.execute("DROP SCHEMA "+schema+" CASCADE")
            await owner.close()
