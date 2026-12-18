"""Teacher split scores on synthetic publications. No Redis, catalog or model calls."""
import asyncio
import json
import os
import threading
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
from fastapi import Request
import httpx
from starlette.datastructures import State

import part_marks
import production_api as api
from production_store import import_questions, migrate


QUESTION = "9618_s25_11_q1"
TOTAL_ONLY = "9618_s25_11_q2"
LIMITS = {"(a)":2,"(b)(i)":1,"(b)(ii)":2}
SCORES = {"(a)":0,"(b)(i)":1,"(b)(ii)":2}
REVIEW = dict(score=3,previous_revision=0,feedback="Published feedback")


class ReviewParts(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        uri = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL",""))
        if (uri.hostname not in ("127.0.0.1","localhost","::1") or uri.query
                or uri.path!="/cs_validation_v023"):
            self.skipTest("Requires local validation database")
        schema = "review_parts_"+uuid4().hex
        self.db = await asyncpg.connect(uri.geturl())
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA "+schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA "+schema+" CASCADE")
        await self.db.execute("SET search_path TO "+schema)
        await migrate(self.db)
        await migrate(self.db)
        await import_questions(self.db,[dict(id=q,paper=1,topic="Chapter 1",max_marks=5,
            prompt="Fixture",rubric="PRIVATE RUBRIC") for q in (QUESTION,TOTAL_ONLY)])
        self.fingerprint = await self.db.fetchval("SELECT fingerprint FROM school_questions WHERE id=$1",QUESTION)
        pool = await asyncpg.create_pool(uri.geturl(),min_size=1,max_size=5,
                                         server_settings={"search_path":schema})
        self.addAsyncCleanup(pool.close)
        self.enterContext(patch.object(api.app,"state",State(dict(pool=pool))))

        async def identity(request: Request):
            user = request.headers["fixture"]
            return dict(tenant_id="another" if user=="outside" else "class",subject_id=user,
                        role="student" if user in ("learner","peer") else "teacher")

        self.enterContext(patch.dict(api.app.dependency_overrides,{api.principal:identity}))
        self.enterContext(patch.object(api,"release_text",return_value={}))
        self.main_thread = threading.get_ident()

        def limits(qid, fingerprint, maximum):
            self.assertNotEqual(threading.get_ident(),self.main_thread)
            if (qid,fingerprint,maximum)==(QUESTION,self.fingerprint,5):
                return dict(LIMITS)
            return {}

        self.limits = self.enterContext(patch.object(part_marks,"limits",side_effect=limits))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=api.app),base_url="http://localhost",trust_env=False))

    async def attempt(self, question=QUESTION, user="learner", practice=False):
        aid = uuid4()
        await self.db.execute("""INSERT INTO school_attempts
            (id,tenant_id,learner_id,request_id,question_id,answer,practice_only)
            VALUES($1,'class',$2,$3,$4,'Synthetic answer',$5)""",aid,user,uuid4(),question,practice)
        suggestion = dict(suggested_score=5,evidence="PRIVATE evidence",learner=dict(score=5,points=[]))
        await self.db.execute("INSERT INTO school_jobs(attempt_id,state,result) VALUES($1,'complete',$2)",
                              aid,json.dumps(suggestion))
        return aid

    async def get(self, path="/v1/attempts", user="learner", status=200):
        result = await self.client.get(path,headers={"fixture":user})
        self.assertEqual(result.status_code,status)
        if user=="learner":
            for hidden in ("PRIVATE","reviewer","part_scores","fingerprint","part_limits",self.fingerprint):
                self.assertNotIn(hidden,result.text)
        return result.json()

    async def publish(self, aid, user="teacher", status=200, **changes):
        res = await self.client.put("/v1/teacher/reviews/"+str(aid),headers={"fixture":user},
                                    json=dict(REVIEW,**changes))
        self.assertEqual(res.status_code,status,res.text[:120])
        return res.json()

    async def test_queue_limits_access_and_whole_score_compatibility(self):
        first = await self.attempt()
        await self.attempt(user="peer")
        regular = await self.attempt(TOTAL_ONLY)
        private = await self.attempt(practice=True)
        route = "/v1/teacher/queue"
        await self.get(route,"learner",403)
        self.assertEqual(await self.get(route,"outside"),[])
        queue = await self.get(route,"teacher")
        self.assertEqual([r["part_limits"] for r in queue],[LIMITS,LIMITS,{}])
        self.assertEqual(self.limits.call_count,2)
        self.assertEqual(queue[0]["result"]["suggested_score"],5)
        self.assertNotIn("part_scores",queue[0])
        await self.publish(first,user="learner",status=403,part_scores=SCORES)
        await self.publish(first,user="outside",status=404,part_scores=SCORES)
        await self.publish(private,status=404,part_scores=SCORES)
        await self.publish(regular,status=422,part_scores=SCORES)
        self.limits.reset_mock()
        await self.publish(regular)
        await self.publish(first)
        with patch("student_feedback.asyncio.to_thread",side_effect=AssertionError("unexpected offload")):
            for row in await self.get():
                self.assertNotIn("teacher_points",row)
            await self.get("/v1/attempts/history")
        self.limits.assert_not_called()

    async def test_reject_invalid_or_incomplete_scores_without_partial_write(self):
        aid = await self.attempt()
        for bad in (None, {}, [1,2], {"(a)":1,"(b)(i)":1}, {"(a)":1,"(b)":2},
                    dict(SCORES,extra=0), dict(SCORES,**{"(a) ":0}), dict(SCORES,**{"(a)":False}),
                    dict(SCORES,**{"(a)":0.0}),dict(SCORES,**{"(b)(i)":"1"}),
                    {"(a)":-1,"(b)(i)":2,"(b)(ii)":2},{"(a)":0,"(b)(i)":2,"(b)(ii)":1}):
            await self.publish(aid,status=422,part_scores=bad)
        await self.publish(aid,status=422,score=2,part_scores=SCORES)
        await self.publish(aid,status=422,score=6)
        await self.publish(aid,status=422,part_scores=SCORES,part_limits=LIMITS)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_reviews"),0)
        self.assertNotIn("teacher_points",(await self.get())[0])
        self.assertEqual(await self.publish(aid,score=0,part_scores=dict.fromkeys(LIMITS,0)),{"revision":1})
        self.assertEqual([p["awarded"] for p in (await self.get())[0]["teacher_points"]],[0,0,0])

    async def test_split_publication_replay_history_and_whole_revision(self):
        aid = await self.attempt()
        replies = await asyncio.gather(*(self.publish(aid,part_scores=SCORES) for _ in range(4)))
        self.assertEqual(replies,[{"revision":1}]*4)
        await self.publish(aid,part_scores=dict(reversed(list(SCORES.items()))))
        await self.publish(aid,status=409,part_scores={"(a)":2,"(b)(i)":0,"(b)(ii)":1})
        await self.publish(aid,status=409,part_scores=SCORES,user="another-reviewer")
        await self.publish(aid,status=409,part_scores=SCORES,feedback="Changed")
        await self.publish(aid,status=409)
        raw, = await self.db.fetch("SELECT part_scores FROM school_reviews")
        self.assertEqual(json.loads(raw["part_scores"]),SCORES)
        self.assertEqual(await self.get("/v1/teacher/queue","teacher"),[])
        published, = await self.get()
        self.assertEqual((published["score"],published["feedback"],published["ai_score"]),(3,"Published feedback",None))
        self.assertEqual(published["teacher_points"],[dict(part=k,awarded=SCORES[k],max_marks=v)
                                                       for k,v in LIMITS.items()])
        self.assertEqual((await self.get("/v1/attempts/history"))["rows"],[published])
        self.assertNotIn("teacher_points",json.dumps(await self.get("/v1/attempts/overview")))
        self.assertEqual(await self.get(user="peer"),[])
        self.assertEqual(await self.publish(aid,previous_revision=1,score=4),{"revision":2})
        revised, = await self.get()
        self.assertEqual(revised["score"],4)
        self.assertNotIn("teacher_points",revised)
        await self.publish(aid,status=409,part_scores=SCORES)

    async def test_corrupt_or_unavailable_part_evidence_preserves_only_the_total(self):
        aid = await self.attempt()
        await self.publish(aid,part_scores=SCORES)
        with patch.object(part_marks,"limits",return_value={}):
            total, = await self.get()
            self.assertEqual(total["score"],3)
            self.assertNotIn("teacher_points",total)
        await self.db.execute("UPDATE school_reviews SET part_scores=$1",json.dumps({"PRIVATE":3}))
        self.assertNotIn("teacher_points",(await self.get())[0])

    async def test_existing_v16_total_survives_migration(self):
        async with self.db.transaction():
            legacy = "old_reviews_"+uuid4().hex
            await self.db.execute("CREATE SCHEMA "+legacy)
            try:
                await self.db.execute("SET LOCAL search_path TO "+legacy)
                await self.db.execute("""CREATE TABLE school_schema(version integer PRIMARY KEY);
                    INSERT INTO school_schema VALUES(16);
                    CREATE TABLE school_questions(id text PRIMARY KEY);
                    CREATE TABLE school_card_checks(
                      tenant_id text, learner_id text, request_id uuid,
                      PRIMARY KEY (tenant_id, learner_id, request_id));
                    CREATE TABLE school_community_posts(
                      tenant_id text, author_id text NOT NULL, id uuid, PRIMARY KEY (tenant_id,id));
                    CREATE TABLE school_community_interactions(
                      item_id text NOT NULL, post_id uuid, reported integer, helpful boolean,
                      CHECK (CASE WHEN post_id IS NULL THEN item_id ~ '^ch1-[0-9]{2}$'
                            AND NOT helpful AND reported IS NULL ELSE item_id=post_id::text END));
                    CREATE TABLE school_reviews(score integer NOT NULL);
                    CREATE TABLE school_daily_checks(
                      tenant_id text, learner_id text, day date, step_index smallint,
                      variant integer, attempt integer, request_id uuid, correct boolean NOT NULL);
                    INSERT INTO school_reviews VALUES(0);""")
                await migrate(self.db)
                await migrate(self.db)
                self.assertEqual(tuple(await self.db.fetchrow("SELECT score,part_scores FROM school_reviews")),(0,None))
            finally:
                await self.db.execute("DROP SCHEMA "+legacy+" CASCADE")
