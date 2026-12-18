"""The home lesson must agree with Chapter 1 across days and devices."""
from datetime import date, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4
import unittest

from fastapi import Request
import chapter_run as run
import test_today_focus as focus
from test_student_path import ME, OTHER, PEER, TENANT


class LessonDay(unittest.TestCase):
    def test_resume_and_challenge_selection(self):
        d=date(2026,12,18)
        rows={}
        signals=SimpleNamespace(weak={run.TOPICS[3]:((0,),None,None)},due={})
        def read():
            return run.journey(rows,d,signals)
        self.assertEqual(read()['unit'],4)
        rows[3,0]=dict(unit=3,step=0,attempt=1,correct=False,checked_at=1,checked_day=d)
        self.assertEqual((read()['unit'],read()['resumed'],read()['step']),(3,True,0))
        for u in range(1,7):
            for s in range(4):
                rows[u,s]=dict(unit=u,step=s,attempt=3 if s==0 else 1,correct=True,
                    checked_at=10*u+s,checked_day=d if u==6 else d-timedelta(days=1))
        self.assertEqual((read()['unit'],read()['completed_today'],read()['skill']),(7,1,run.SKILLS[0][0]))
        self.assertFalse(read()['finished'])
        for s in range(6):
            self.assertEqual(read()['focus_topic'],run.TOPICS[s])
            rows[7,s]=dict(unit=7,step=s,attempt=1,correct=True,checked_at=80+s,checked_day=d)
        self.assertTrue(read()['finished'])
        self.assertIsNone(read()['skill'])
        self.assertEqual(read()['completed_today'],2)
        self.assertEqual(run.journey(rows,d+timedelta(days=1),signals)['completed_today'],0)


class JourneyAPI(unittest.IsolatedAsyncioTestCase):
    read=focus.FocusInPostgres.read

    async def asyncSetUp(self):
        await focus.FocusInPostgres.asyncSetUp(self)
        async def who(request: Request):
            return dict(subject_id=ME,tenant_id=TENANT)
        self.app.include_router(run.routes(who,AsyncMock()))

    async def test_real_receipts_isolation_and_midnight(self):
        self.assertNotIn("journey",await self.read(view='today'))
        await self.read(journey=True,status=422)
        await self.read(view='today',journey=True,user='teacher',status=403)
        async def home(**kw):
            return (await self.read(view='today',journey=True,learner_id=PEER,tenant_id=OTHER,**kw))['journey']
        empty=await home()
        self.assertEqual((empty['unit'],empty['progress'],empty['completed_today']),(1,[0]*7,0))
        for s in range(4):
            q=run.item_for(TENANT,ME,6,s)
            body=dict(unit=6,step=s,tries=0,request_id=str(uuid4()),answer=q.answer)
            for repeat in range(2):
                res=await self.client.post('/v1/chapter-run/check',json=body)
                self.assertTrue(res.json()['correct'])
            lesson=await home()
            actual=(await self.client.get('/v1/chapter-run')).json()['current']
            self.assertEqual((lesson['unit'],lesson['step'],lesson['skill']),
                             (actual['unit'],actual['step'],actual['label']))
            self.assertEqual(lesson['completed_today'],int(s==3))
            self.assertEqual(lesson['progress'][5],s+1)
            if s<3:
                self.assertTrue(lesson['resumed'])
                self.assertEqual((await home(topic='Arrays'))['unit'],6)
        view=await self.read(view='today',journey=True)
        self.assertEqual(view["week"]["study_days"],1)
        self.assertEqual(view["week"]["week_xp"],0)
        self.assertEqual(view["week"]["days"][-1]["chapter"],4)
        self.assertEqual(view["week"]["days"][-1]["recall"],0)
        self.assertEqual((await self.read(view='today',journey=True,user=PEER))["week"]["study_days"],0)
        self.assertEqual(await home(user=PEER),empty)
        self.assertEqual(await home(tenant=OTHER),empty)
        for seconds,groups in [(-1,0),(0,1)]:
            await self.db.execute("""UPDATE school_chapter_checks SET checked_at=
                (($1::date::timestamp AT TIME ZONE 'Asia/Shanghai') + $2::int*interval '1 second')""",
                self.today,seconds)
            self.assertEqual((await home())['completed_today'],groups)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_chapter_checks"),4)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"),0)
