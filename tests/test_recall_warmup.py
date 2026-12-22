"""Chapter 1 warm-up reads use the same schedule and receipts on every device."""
from datetime import timedelta
import json
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi import HTTPException, Request
import httpx

import chapter_run
import daily_items
import daily_path
import daily_quick
import paper_drills
import paper_practice
import quick_check_items
import recall
from production_store import import_questions
import test_student_path as fixture
from test_student_path import ME, OTHER, PEER, TENANT


BOOK = "/v1/recall"
TODAY = "/v1/student-path?view=today&journey=true"
HEADERS = {"fixture-group":TENANT, "fixture-user":ME}
A, B, C = chapter_run.TOPICS[:3]


def key(item):
    return item["topic"],item["skill"]


class Warmup(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await fixture.StudentPath.asyncSetUp(self)

        async def student(request: Request):
            if request.headers["fixture-user"]=="teacher":
                raise HTTPException(403)
            return dict(tenant_id=request.headers["fixture-group"], subject_id=request.headers["fixture-user"])

        self.app.include_router(recall.routes(student, AsyncMock()))
        self.other = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=self.app), base_url="http://localhost", trust_env=False))

    async def get(self, path, *, other=False, headers=HEADERS):
        r = await (self.other if other else self.client).get(path, headers=headers)
        self.assertEqual(r.status_code,200,r.text[:100])
        return r.json()

    async def progress(self, **kwargs):
        full = await self.get(BOOK+"?warmup=true", **kwargs)
        warmup = full.pop("warmup")
        for field in ("prompt","hint","answer","token","request_id","worked","guide_code","source_id","private-"):
            self.assertNotIn(field,json.dumps(warmup))
        return warmup

    async def miss(self, topic, skill, age):
        day = self.today-timedelta(days=age)
        variant = next(v for v in range(daily_quick.BASE,daily_quick.BASE+128)
                       if daily_items.skill_for(topic,daily_path.item_seed(TENANT,ME,day,topic,v))==skill)
        await self.db.execute("""INSERT INTO school_daily_paths
            (tenant_id,learner_id,day,topics,reasons) VALUES ($1,$2,$3,$4,$5)""",
            TENANT, ME, day, [topic,"Records","Stack"], ["sample"]*3)
        rid = uuid4()
        await self.db.execute("""INSERT INTO school_daily_checks
            (tenant_id,learner_id,day,request_id,step_index,attempt,variant,correct,answer_digest)
            VALUES ($1,$2,$3,$4,0,1,$5,false,$6)""",TENANT,ME,day,rid,variant,bytes(32))
        return rid

    async def submit(self, topic, skill, correct=True):
        view, q, _, _ = await recall._challenge(self.db,TENANT,ME,topic,skill)
        data = dict(topic=topic,skill=skill,answer=q.answer if correct else "0",
                    token=view["token"],request_id=str(uuid4()))
        first = await self.client.post(BOOK+"/check",headers=HEADERS,json=data)
        self.assertEqual(first.status_code,200,first.text[:100])
        self.assertEqual(first.json()["correct"],correct)
        replay = await self.other.post(BOOK+"/check",headers=HEADERS,json=data)
        self.assertEqual(first.json(),replay.json())
        return first.json()

    async def test_oldest_first_interleaving_resumption_and_superseded_result(self):
        original = await self.miss(A,0,12)
        # Already at stage 1. Tomorrow's queue cannot be reconstructed by
        # assuming every skill was last seen on its original mistake date.
        await self.db.execute("""INSERT INTO school_recall_checks
            (tenant_id,learner_id,request_id,topic,skill,source_id,source_day,
             review_day,variant,stage,correct,answer_digest)
            VALUES($1,$2,$3,$4,0,$5,$6,$7,0,1,true,$8)""",
            TENANT,ME,uuid4(),A,original,self.today-timedelta(days=12),
            self.today-timedelta(days=8),bytes(32))
        await self.miss(A,1,5)
        await self.miss(B,0,4)
        await self.miss(C,0,3)
        await self.miss("Arrays",4,15)
        await self.submit("Arrays",4)
        self.assertNotIn("warmup",await self.get(BOOK))
        self.assertNotIn("warmup",await self.get(BOOK+"/summary"))
        self.assertNotIn("warmup",await self.get("/v1/student-path?view=today"))
        start = await self.progress()
        self.assertEqual((start["goal"],start["done"],start["remaining"]),(3,0,4))
        self.assertEqual(list(map(key,start["queue"])),[(A,0),(B,0),(A,1)])
        for group,student in ((TENANT,PEER),(OTHER,ME)):
            private = await self.progress(headers={"fixture-group":group,"fixture-user":student})
            self.assertEqual((private["done"],private["goal"],private["results"]),(0,0,[]))

        # A pending teacher task that happens to match the old stem is never
        # shown by the scheduled endpoint used to open the warm-up.
        old = await recall._item(self.db,TENANT,ME,A,0)
        v = next(i for i in range(512)
                 if quick_check_items.item_for(TENANT,ME,1,0,i).prompt==old["prompt"])
        await self.db.execute("""INSERT INTO school_quick_checks
            (tenant_id,learner_id,teacher_id,id,batch,request_id,unit,step,variant)
            VALUES($1,$2,'fixture',$3,$4,$5,1,0,$6)""", TENANT,ME,uuid4(),uuid4(),uuid4(),v)
        other = await recall._item(self.db,TENANT,ME,A,0)
        self.assertNotEqual(old["prompt"],other["prompt"])
        result = await self.submit(A,0,False)
        self.assertEqual(result["stage"],0)
        self.assertEqual(result["due_on"],(self.today+timedelta(days=1)).isoformat())
        await recall._practice(self.db,TENANT,ME,A,0)
        resumed = await self.progress(other=True)
        self.assertEqual(resumed["queue"],start["queue"][1:])
        self.assertEqual((resumed["done"],resumed["correct"],resumed["remaining"]),(1,0,3))
        self.assertFalse(resumed["results"][0]["correct"])
        hero = (await self.get(TODAY,other=True))["next_review"]
        self.assertEqual(key(hero),key(resumed["queue"][0]))
        self.assertEqual(hero["warmup"],dict(day=start["day"],goal=3,done=1))
        await self.submit(B,0)
        await self.miss(B,0,0)
        later = await self.progress()
        self.assertEqual(later["queue"],start["queue"][2:])
        self.assertEqual((later["done"],later["correct"]),(2,1))
        same = next(r for r in later["results"] if key(r)==(B,0))
        self.assertEqual((same["correct"],same["review_stage"],same["stage"]),(True,1,0))
        self.assertEqual(same["due_on"],(self.today+timedelta(days=1)).isoformat())
        await self.submit(A,1)
        home = await self.get(TODAY)
        self.assertIsNone(home["next_review"])
        done = await self.progress()
        self.assertEqual(done["queue"],[])
        self.assertEqual(home["warmup"],{k:done[k] for k in ("day","goal","done","correct","remaining","next_on")})
        self.assertEqual((done["goal"],done["done"],done["remaining"]),(3,3,1))
        await self.submit(C,0)
        extra = await self.progress()
        self.assertEqual((extra["goal"],extra["done"],extra["correct"],extra["remaining"]),(3,4,3,0))

    async def test_paper_correction_and_assignment_priorities(self):
        drill = paper_drills.DRILLS[0]
        await import_questions(self.db,[dict(id=drill.question_id,topic=drill.topic,max_marks=3,
                                             prompt="Synthetic",rubric="Synthetic")])
        day = self.today - timedelta(days=2)
        async def check(attempt):
            await self.db.execute("""INSERT INTO school_paper_checks
                (tenant_id,learner_id,request_id,drill_key,question_id,unit,attempt,correct,answer_digest,checked_at)
                VALUES($1,$2,$3,$4,$5,1,$6,$7,$8,$9::date::timestamp AT TIME ZONE 'Asia/Shanghai')""",
                TENANT,ME,uuid4(),drill.key,drill.question_id,attempt,attempt==2,bytes(32),day)
        await check(1)
        groups = [dict(unit=1,topic=A,pending=1)]
        with patch.object(paper_practice,"_state",AsyncMock(return_value=({}, {}, {}))), \
             patch.object(paper_practice,"_plan",return_value=(groups,None)):
            home = await self.get(TODAY)
        self.assertEqual(home["next_review"]["kind"],"paper")
        self.assertNotIn("warmup",home)
        await check(2)
        progress = await self.progress()
        self.assertEqual((progress["goal"],progress["remaining"]),(1,1))
        first = progress["queue"][0]
        self.assertEqual((first["source"],first["display_topic"]),("paper",drill.topic))
        self.assertEqual(key((await self.get(TODAY))["next_review"]),key(first))
        await fixture.StudentPath.assign(self,1)
        home = await self.get(TODAY)
        self.assertNotIn("warmup",home)
        self.assertNotIn("next_review",home)
        await self.submit(*key(first))
        after = await self.progress()
        self.assertEqual((after["done"],after["correct"]),(1,1))

    async def test_resumed_chapter_is_not_interrupted(self):
        await self.miss(C,0,3)
        await self.db.execute("""INSERT INTO school_chapter_checks
            (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest)
            VALUES ($1,$2,$3,1,0,1,0,false,$4)""",TENANT,ME,uuid4(),bytes(32))
        home = await self.get(TODAY)
        self.assertTrue(home["journey"]["resumed"])
        self.assertNotIn("warmup",home)
        self.assertNotIn("next_review",home)
