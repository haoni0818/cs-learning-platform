"""Private creator milestones on a synthetic school. No external services."""
from datetime import timedelta
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi import HTTPException, Request

from revision import save_snapshot
import test_student_path as fixtures
from test_student_path import ME, OTHER, PEER, Q, TENANT
import writer_impact


URL = "/v1/community/impact"


class WriterImpact(unittest.IsolatedAsyncioTestCase):
    whole = fixtures.StudentPath.whole
    attempt = fixtures.StudentPath.attempt
    review = fixtures.StudentPath.review

    async def asyncSetUp(self):
        await fixtures.StudentPath.asyncSetUp(self)
        self.whole()
        self.readers = (ME, "reader-b", "reader-c")
        for user in self.readers[1:]:
            await save_snapshot(self.db, TENANT, user, dict(records=[], topics=[]))

        async def student(request: Request):
            user = request.headers.get("user", PEER)
            if user == "teacher":
                raise HTTPException(403)
            return dict(subject_id=user, tenant_id=request.headers.get("group", TENANT))

        self.app.include_router(writer_impact.routes(student, AsyncMock()))
        self.post = uuid4()
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,topic,title,body,state,created_at)
            VALUES($1,$2,$3,$4,$5,'flashcard','Arrays','Private title','Private answer','published',
                   now()-interval '35 days')""", TENANT, self.post, PEER, uuid4(), b"card")

    async def check(self, user, day=None):
        key = uuid4()
        await self.db.execute("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            VALUES($1,$2,$3,$4,$5,0,$5,0)""", TENANT, user, key, str(self.post), day or self.today)
        return key

    async def milestone(self, level, published=1, **headers):
        response = await self.client.get(URL, headers=headers,
                                         params={"learner_id":ME,"topic":"private","post":str(self.post)})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), dict(window_days=28, minimum=3, percent=80,
                         published=published, reached=level>=1, passed=level>=2, improved=level>=3))

    async def test_only_current_classmates_within_window(self):
        await self.milestone(0)
        await self.check(PEER)
        for user in self.readers[:2]:
            await self.check(user)
            await self.check(user)
        await self.check(self.readers[-1], self.today-timedelta(days=28))
        await self.milestone(0)
        await self.check(self.readers[-1], self.today-timedelta(days=27))
        await self.milestone(1)
        await self.milestone(0, 0, user=ME)
        await self.milestone(0, 0, user=ME, group=OTHER)
        for user in ["teacher", "absent"]:
            self.assertEqual((await self.client.get(URL,headers={"user":user})).status_code,403)
        await self.db.execute("UPDATE school_community_posts SET state='withdrawn'")
        await self.milestone(0, 0)

    async def test_regrades_retract_signals_without_rewriting_history(self):
        for user in self.readers:
            prior = await self.attempt(1, 7, days=1, learner=user)
            key = await self.check(user)
            await self.db.execute("""INSERT INTO school_peer_checkpoints
                (tenant_id,learner_id,week_start,topic,question_id,card_request_id)
                VALUES($1,$2,$3,'Arrays',$4,$5)""", TENANT,user,
                self.today-timedelta(days=self.today.weekday()), Q[3],key)
            current = await self.attempt(3, 8, learner=user)
        await self.milestone(3)
        await self.review(prior, 8)
        await self.milestone(2)
        await self.review(prior, 7)
        await self.milestone(3)
        await self.review(current, 7)
        await self.attempt(3, 10, learner=user)
        await self.milestone(1)
        await self.review(current, 8)
        await self.milestone(3)
        await self.db.execute("UPDATE school_attempts SET practice_only=true WHERE id=$1",current)
        await self.milestone(1)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_peer_checkpoints"),3)
        self.assertEqual(await self.db.fetchval("SELECT sum(xp) FROM school_card_checks"),0)
