"""Explicit paper starts and immutable first-answer selection on an isolated tenant."""
import asyncio
import json
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi import HTTPException, Request

import peer_checkpoint
import test_student_path as fixtures
from test_student_path import ME, PEER, TENANT, OTHER, Q


URL="/v1/community/checkpoint"


class PeerCheckpoints(unittest.IsolatedAsyncioTestCase):
    whole=fixtures.StudentPath.whole
    mixed=fixtures.StudentPath.mixed
    attempt=fixtures.StudentPath.attempt
    review=fixtures.StudentPath.review
    points=fixtures.StudentPath.points

    async def asyncSetUp(self):
        await fixtures.StudentPath.asyncSetUp(self)
        async def student(request:Request):
            user=request.headers.get("user",ME)
            if user=="teacher":
                raise HTTPException(403)
            return dict(subject_id=user,tenant_id=request.headers.get("group",TENANT))
        self.app.include_router(peer_checkpoint.routes(student,student,AsyncMock()))
        self.post=uuid4()
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,topic,title,body,state)
            VALUES($1,$2,$3,$4,$5,'flashcard','Arrays','Private title','Private answer','published')""",
            TENANT,self.post,PEER,uuid4(),b"card")

    async def check(self):
        await self.db.execute("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            VALUES($1,$2,$3,$4,$5,0,$5,0)""",TENANT,ME,uuid4(),str(self.post),self.today)

    async def report(self):
        r=await self.client.get(URL)
        self.assertEqual(r.status_code,200)
        for token in ("Private","private-",str(self.post),"request_id","attempt_id","learner_id","author_id"):
            self.assertNotIn(token,r.text)
        return r.json()["topics"]

    async def first(self,q,expected,**headers):
        r=await self.client.get(URL+"/first",params={"topic":"Arrays","question_id":q},
                                headers=headers)
        self.assertEqual(r.status_code,expected)
        return r.json()

    async def begin(self,q):
        return await self.client.post(URL,json=dict(topic="Arrays",question_id=q,day=str(self.today)))

    async def test_concurrent_start_and_first_feedback_are_scoped_and_idempotent(self):
        self.whole()
        self.assertEqual((await self.begin(Q[1])).status_code,409)
        self.assertEqual(await self.report(),[])
        await self.check()
        self.assertEqual((await self.report())[0]["phase"],"ready")
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_peer_checkpoints"),0)
        calls=await asyncio.gather(*(self.begin(Q[1]) for _ in range(5)))
        for r in calls:
            self.assertEqual(r.status_code,200)
            self.assertEqual(r.json()["phase"],"open")
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_peer_checkpoints"),1)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"),0)
        self.assertEqual(await self.db.fetchval("SELECT sum(xp) FROM school_card_checks"),0)
        self.assertEqual((await self.begin(Q[3])).status_code,409)
        await self.first(Q[1],404)
        aid=await self.attempt(1)
        await self.first(Q[1],404)
        await self.attempt(1,10)
        self.assertEqual((await self.report())[0]["phase"],"pending")
        await self.review(aid,7)
        self.assertEqual((await self.report())[0]["phase"],"review")
        self.assertEqual(await self.first(Q[1],200),{"id":str(aid)})
        await self.first(Q[1],404,user=PEER)
        await self.first(Q[1],404,group=OTHER)
        await self.first(Q[1],403,user="teacher")
        await self.first(Q[2],404)
        await self.review(aid,8)
        self.assertEqual((await self.report())[0]["phase"],"passed")
        await self.db.execute("UPDATE school_community_posts SET state='withdrawn'")
        self.assertEqual(await self.report(),[])
        await self.first(Q[1],404)

    async def test_total_only_must_not_pass_a_mixed_check(self):
        self.mixed()
        await self.check()
        self.assertEqual((await self.begin(Q[3])).status_code,200)
        first=await self.attempt(3,8)
        self.assertEqual((await self.report())[0]["phase"],"missing")
        self.assertEqual((await self.first(Q[3],200))["id"],str(first))
        await self.points(first,1,7)
        row=(await self.report())[0]
        self.assertEqual(row["phase"],"review")
        self.assertEqual(row["evidence"]["parts"],[{"part":"(b)","score":7,"max_marks":9}])
        await self.review(first,9)
        self.assertEqual((await self.report())[0]["phase"],"missing")
        await self.points(first,1,8)
        self.assertEqual((await self.report())[0]["phase"],"passed")

    async def test_history_and_families_cannot_produce_false_first_answers(self):
        self.whole()
        await self.check()
        self.assertEqual((await self.begin(Q[1])).status_code,200)
        await self.attempt(2,9)
        await self.attempt(1,10)
        self.assertEqual((await self.report())[0]["phase"],"invalid")
        await self.first(Q[1],404)

    async def test_newly_imported_history_reverses_a_pass(self):
        self.whole()
        await self.check()
        await self.begin(Q[1])
        await self.attempt(1,10)
        self.assertEqual((await self.report())[0]["phase"],"passed")
        await self.db.execute("UPDATE school_revision_profiles SET evidence=$1 WHERE tenant_id=$2 AND learner_id=$3",
            json.dumps({"records":[{"items":[{"question_id":Q[2]}]}]}),TENANT,ME)
        self.assertEqual((await self.report())[0]["phase"],"invalid")
        await self.first(Q[1],404)

    async def test_spaced_practice_holds_future_question(self):
        self.whole()
        await self.attempt(1,8)
        await self.check()
        row=(await self.report())[0]
        self.assertEqual(row["phase"],"wait")
        self.assertIsNone(row["question_id"])
        self.assertEqual((await self.begin(Q[3])).status_code,409)
