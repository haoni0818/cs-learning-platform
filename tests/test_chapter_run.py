"""Chapter practice is private, resumable and independent of daily rewards."""
from datetime import date
from types import SimpleNamespace
import asyncio
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi import Request, HTTPException

import chapter_run as run
import test_student_path as fixtures
from test_student_path import TENANT, OTHER, ME, PEER

URL = "/v1/chapter-run"


class UnitOrdering(unittest.TestCase):
    def test_personalisation_prefers_resume_then_weak_then_due(self):
        topics=run.TOPICS
        signal=SimpleNamespace(weak={topics[2]:((False,.5),None,None),topics[4]:((True,.1),None,None)},
                               due={topics[1]:date(2026,12,11)})
        self.assertEqual(run._snapshot(TENANT,ME,{},None,signal)["recommended"],3)
        signal.weak.clear()
        self.assertEqual(run._snapshot(TENANT,ME,{},None,signal)["recommended"],2)
        rows={(6,0):dict(unit=6,step=0,attempt=1,correct=False,variant=0,checked_at=10)}
        current=run._snapshot(TENANT,ME,rows,None,signal)
        self.assertEqual(current["recommended"],6)
        self.assertIsNotNone(current["current"]["hint"])
        self.assertIsNone(current["current"]["worked"])
        rows[6,0].update(correct=True,attempt=2)
        rows[3,0]=dict(unit=3,step=0,attempt=1,correct=True,variant=0,checked_at=20)
        self.assertEqual(run._snapshot(TENANT,ME,rows,None,signal)["current"]["step"],1)
        self.assertEqual(run._snapshot(TENANT,ME,rows,None,signal)["recommended"],3)

    def test_all_skills_fit_the_short_answer_validator(self):
        for unit in range(1,7):
            for step in range(4):
                for variant in (0,1,2,9):
                    q=run.item_for(TENANT,ME,unit,step,variant)
                    self.assertTrue(run.daily_items.check(q,q.answer))
                    self.assertTrue(q.hint and q.explanation)
                    self.assertNotEqual(q.hint,q.explanation)


class RunHistory(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await fixtures.StudentPath.asyncSetUp(self)
        async def student(request: Request):
            user=request.headers.get("user",ME)
            if user=="teacher":
                raise HTTPException(403)
            return dict(subject_id=user,tenant_id=request.headers.get("group",TENANT))
        self.app.include_router(run.routes(student,AsyncMock()))

    async def page(self,unit):
        r=await self.client.get(URL,params={"unit":unit})
        self.assertEqual(r.status_code,200)
        return r.json()

    async def send(self,data,code=200):
        r=await self.client.post(URL+"/check",json=data)
        self.assertEqual(r.status_code,code,r.text[:120])
        return r.json()

    async def test_retry_change_replacement_and_isolation(self):
        async def summary(**headers):
            return (await self.client.get(URL+"/summary",headers=headers)).json()
        empty=dict(completed=0,started=False,units=[0]*7)
        self.assertEqual(await summary(),empty)
        page=await self.page(7)
        self.assertIsNone(page["current"])
        self.assertEqual(page["steps"],[])
        a=dict(unit=1,step=0,tries=0,answer="0",request_id=str(uuid4()))
        await self.send(a|dict(unit=7),409)
        await self.send(a|dict(step=1),409)
        for update in (dict(answer="5 bytes"),dict(step=True),dict(learner_id=PEER),dict(tries=0.5)):
            await self.send(a|update,422)
        self.assertEqual(await summary(),empty)
        first=(await self.page(1))["current"]
        self.assertNotIn("answer",first)
        result=await asyncio.gather(*(self.send(a) for _ in range(3)))
        self.assertTrue(result[0]["hint"])
        guide=result[0]["guide"]
        self.assertEqual(guide["code"],"same_prefix")
        self.assertEqual((await self.page(1))["current"]["guide"],guide)
        self.assertNotIn("guide",first)
        for header in ({"user":PEER},{"group":OTHER}):
            page=(await self.client.get(URL,params={"unit":1},headers=header)).json()
            self.assertNotIn("guide",page["current"])
        self.assertEqual(result[0],result[2])
        self.assertEqual(await summary(),dict(started=True,completed=0,units=[0]*7))
        self.assertEqual(await summary(user=PEER),empty)
        self.assertEqual(await summary(group=OTHER),empty)
        self.assertEqual((await self.client.get(URL,headers={"user":"teacher"})).status_code,403)
        await self.send(a|dict(request_id=str(uuid4())),409)
        await self.send(a|dict(answer="1"),409)
        wrong=await self.send(a|dict(request_id=str(uuid4()),tries=1))
        self.assertTrue(wrong["changed"])
        next_q=(await self.page(1))["current"]
        self.assertNotIn("guide",wrong)
        self.assertNotIn("guide",next_q)
        self.assertNotEqual(first["prompt"],next_q["prompt"])
        self.assertEqual(next_q["worked"],wrong["worked"])
        self.assertEqual(next_q["previous_prompt"],first["prompt"])
        # Age only this disposable schema's receipts, as its test owner.
        await self.db.execute("UPDATE school_chapter_checks SET checked_at=checked_at-interval '8 days'")
        resumed=(await self.client.get(URL)).json()
        self.assertEqual(resumed["recommended"],1)
        self.assertEqual(resumed["current"],next_q)
        answer=run.item_for(TENANT,ME,1,0,next_q["variant"]).answer
        right=await self.send(a|dict(request_id=str(uuid4()),tries=2,answer=answer))
        self.assertTrue(right["correct"])
        self.assertNotIn("guide",right)
        self.assertEqual((await self.page(1))["steps"][0]["reminder"],
                         {key:guide[key] for key in ("code","title","why")})
        self.assertEqual(await summary(),dict(completed=1,started=True,units=[1]+[0]*6))
        self.assertEqual(await self.send(a),result[0])
        self.assertEqual((await self.page(1))["steps"][0]["mistakes"],2)
        self.assertEqual(await self.db.fetchval("SELECT COUNT(*) FROM school_chapter_checks"),3)
        self.assertEqual(await self.db.fetchval("SELECT COUNT(*) FROM school_daily_checks"),0)

    async def test_mixed_review_returns_to_missed_skill(self):
        previous=[]
        for unit in range(1,8):
            for step in range(6 if unit==7 else 4):
                q=(await self.page(unit))["current"]
                self.assertEqual(q["step"],step)
                item=run.item_for(TENANT,ME,unit,step,q["variant"],q["skill"])
                post=dict(unit=unit,step=step,tries=0,request_id=str(uuid4()),answer=item.answer)
                if unit<7 and step==0:
                    previous.append(item)
                    bad="0"*len(item.answer) if item._notation=="binary" else "-999"
                    self.assertFalse((await self.send(post|dict(answer=bad)))["correct"])
                    post.update(tries=1,request_id=str(uuid4()))
                if unit==7:
                    self.assertTrue(q["revisit"])
                    self.assertEqual(q["skill"],0)
                    self.assertNotEqual(previous[step].answer,item.answer)
                    self.assertNotEqual(previous[step].prompt,item.prompt)
                self.assertTrue((await self.send(post))["correct"])
        page=await self.page(7)
        self.assertTrue(page["finished"])
        self.assertEqual(page["completed"],30)
        self.assertEqual([u["first_try"] for u in page["units"]],[3]*6+[6])
        self.assertIsNone(page["current"])
        self.assertTrue(all(s["worked"] for s in page["steps"]))
        await self.send(post|dict(request_id=str(uuid4())),409)
        self.assertTrue((await self.send(post))["correct"])
        self.assertEqual(await self.db.fetchval("SELECT COUNT(*) FROM school_attempts"),0)
