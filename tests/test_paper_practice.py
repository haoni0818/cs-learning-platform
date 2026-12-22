"""Isolated practice of a reviewed original field never certifies an exam."""
import asyncio
from dataclasses import replace
from hashlib import sha256
from unittest.mock import AsyncMock,patch
import unittest
from uuid import uuid4

from fastapi import HTTPException, Request

import chapter_class
import paper_drills
import paper_practice as practice
import production_bank
import study_growth
import test_student_path as fixtures
from test_student_path import ME, OTHER, TENANT, PEER, Q


PATH='/v1/paper-drill'
IMG=b'synthetic image bytes'


class PaperPractice(unittest.IsolatedAsyncioTestCase):
    attempt=fixtures.StudentPath.attempt
    review=fixtures.StudentPath.review
    assign=fixtures.StudentPath.assign

    async def asyncSetUp(self):
        await fixtures.StudentPath.asyncSetUp(self)
        async def student(request:Request):
            if request.headers.get('user')=='teacher':
                raise HTTPException(403)
            return dict(tenant_id=request.headers.get('tenant',TENANT),subject_id=request.headers.get('user',ME))
        self.app.include_router(practice.routes(student,AsyncMock()))
        self.app.state.local_names={(TENANT,ME):'example A',(TENANT,PEER):'example B'}
        self.app.state.local_slots={(TENANT,ME):'student',(TENANT,PEER):'other'}
        # Preserve registered review keys so a correction can enter the actual notebook.
        sources=[d for d in paper_drills.DRILLS if d.topic=='数制与单位' and d.format=='integer']
        self.rows=[replace(source,question_id=Q[n],answer=str(3000+n),
                           hint='next hint',explanation='worked solution',image_sha256=sha256(IMG).hexdigest())
                   for n,source in zip((1,3),sources)]
        self.enterContext(patch.object(paper_drills,'DRILLS',self.rows))
        reviews={}
        for d in self.rows:
            reviews[d.question_id]=dict(png_sha256=d.image_sha256,question_fingerprint=await self.db.fetchval(
                "SELECT fingerprint FROM school_questions WHERE id=$1",d.question_id))
        self.enterContext(patch.object(production_bank,'screenshot_reviews',return_value=reviews))
        self.image=self.enterContext(patch.object(production_bank,'practice_image',AsyncMock(return_value=IMG)))

    async def read(self,unit=1,status=200,**headers):
        r=await self.client.get(PATH,params=dict(unit=unit,learner_id=PEER),headers=headers)
        self.assertEqual(r.status_code,status,r.text[:200])
        for value in ('"answer"','"rubric"','private-','worked solution','image_sha256','request_id','answer_digest'):
            self.assertNotIn(value,r.text)
        return r.json()

    async def send(self,data,status=200,**headers):
        r=await self.client.post(PATH+'/check',json=data,headers=headers)
        self.assertEqual(r.status_code,status,r.text[:200])
        return r.json()

    def form(self,answer='3001',index=0,tries=0):
        return dict(unit=1,key=self.rows[index].key,tries=tries,answer=answer,request_id=str(uuid4()))

    async def report(self):
        r=await chapter_class._report(self.db,TENANT,self.app.state)
        student=next(m for m in r['members'] if m['name']=='example A')
        self.assertFalse(next(m for m in r['members'] if m['name']=='example B')['papers'])
        return student

    async def home(self):
        r=await self.client.get('/v1/student-path?view=today&journey=true',
            headers={'fixture-user':ME,'fixture-group':TENANT})
        self.assertEqual(r.status_code,200)
        return r.json()

    async def test_privacy_image_fail_closed_and_race(self):
        await self.read(status=403,user='teacher')
        await self.send(self.form(),403,user='teacher')
        await self.read(unit=8,status=422)
        self.assertFalse((await self.read(unit=0))['item'])
        self.assertEqual((await self.read())['total'],2)
        self.image.return_value=b'updated image'
        await self.read(status=503)
        await self.send(self.form(),503)
        self.image.return_value=IMG
        await self.send(self.form('bad format'),422)
        await self.send(self.form()|dict(unit=True),422)
        await self.send(self.form()|dict(learner_id=PEER),422)
        await self.send(self.form(index=1),409)
        self.assertEqual((await self.read())['item']['tries'],0)
        pair=await asyncio.gather(*(self.client.post(PATH+'/check',json=self.form()) for _ in range(2)))
        self.assertEqual(sorted(r.status_code for r in pair),[200,409])
        self.assertEqual((await self.read())['item']['key'],self.rows[1].key)
        for headers in ({'user':PEER},{'tenant':OTHER}):
            self.assertEqual((await self.read(**headers))['completed'],0)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_paper_checks"),1)

    async def test_wrong_retry_week_teacher_and_grade_separation(self):
        before=await self.home()
        bad=self.form('77')
        a,b=await asyncio.gather(self.send(bad),self.send(bad))
        self.assertEqual(a,b)
        self.assertFalse(a['correct'])
        self.assertIsNone(a['explanation'])
        self.assertEqual((await self.read())['item']['hint'],'next hint')
        self.assertEqual((await self.report())['papers'][0]['state'],'pending')
        self.assertFalse((await study_growth._checkin(self.db,TENANT,ME))['done'])
        await self.send(bad|dict(answer='3001'),409)
        good=self.form(tries=1)
        answer=await self.send(good)
        self.assertTrue(answer['correct'])
        self.assertEqual(answer['explanation'],'worked solution')
        self.assertEqual(answer,await self.send(good))
        self.assertEqual(a,await self.send(bad))
        await self.send(self.form(tries=1),409)
        report=await self.report()
        self.assertTrue(report['checked_in'])
        self.assertEqual(report['papers'][0]['state'],'retry')
        self.assertFalse(report['papers'][0]['after_group'])
        self.assertTrue((await study_growth._checkin(self.db,TENANT,ME))['done'])
        after=await self.home()
        self.assertEqual(before['week']['xp'],after['week']['xp'])
        self.assertEqual(after['week']['days'][-1]['paper'],1)
        self.assertEqual(after['week']['study_days'],1)
        self.assertEqual(before['journey'],after['journey'])
        self.assertEqual(before['focus'],after['focus'])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_paper_checks"),2)
        for table in ('school_attempts','school_reviews','school_community_posts','school_jobs'):
            self.assertFalse(await self.db.fetchval('SELECT 1 FROM '+table))

    async def test_held_whole_question_tasks_family_and_stale_replays(self):
        await self.assign(2)
        self.assertEqual((await self.read())['units'][0]['blocked'],1)
        self.assertEqual((await self.read())['item']['question_id'],Q[3])
        await self.send(self.form(),409)
        await self.attempt(2,0)
        self.assertEqual((await self.read())['item']['question_id'],Q[1])
        await self.attempt(1,10)
        pending=await self.attempt(1)
        await self.send(self.form(),409)
        await self.review(pending,5)
        body=self.form()
        self.assertTrue((await self.send(body))['correct'])
        await self.attempt(1)
        await self.send(body,409)
        await self.assign(3)
        final=await self.read()
        self.assertIsNone(final['item'])
        self.assertEqual((final['completed'],final['total'],final['units'][0]['blocked']),(1,2,1))

    async def test_prior_passes_and_after_group_are_not_inferred_retroactively(self):
        await self.send(self.form())
        for step in range(4):
            await self.db.execute("""INSERT INTO school_chapter_checks
                (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest)
                VALUES ($1,$2,$3,1,$4,1,0,true,$5)""",TENANT,ME,uuid4(),step,bytes(32))
        await self.send(self.form('42',index=1))
        report=await self.report()
        self.assertEqual([p['after_group'] for p in report['papers']],[False,True])
        self.assertEqual([p['state'] for p in report['papers']],['first','pending'])
        self.assertEqual((await self.home())['week']['days'][-1]['paper'],1)

    async def test_unpublished_and_unfinished_personal_assignment(self):
        from practice_sets import publish
        await self.attempt(1,8)
        await publish(self.db,TENANT,ME,dict(key='private-set',title='A',intro='B',
            items=[dict(question_id=Q[1],title='C',guide='D')]))
        self.assertEqual((await self.read())['units'][0]['blocked'],1)
        self.assertEqual((await self.read(user=PEER))['units'][0]['blocked'],0)
        self.assertEqual((await self.read())['item']['question_id'],Q[3])
        await self.send(self.form(),409)
        await self.attempt(1,0)
        self.assertEqual((await self.read())['item']['question_id'],Q[1])
        with patch.object(production_bank,'screenshot_reviews',return_value={}):
            self.assertEqual((await self.read())['total'],0)
            await self.send(self.form(),409)
        with patch.object(paper_drills,'DRILLS',(replace(self.rows[0],image_sha256='f'*64),)):
            self.assertEqual((await self.read())['total'],0)

    async def test_valid_nonpaper_pending_is_independent(self):
        await self.attempt(10)
        await self.assign(4)
        self.assertEqual((await self.read())['units'][0]['blocked'],0)
        self.assertTrue((await self.send(self.form()))['correct'])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"),1)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_paper_checks"),1)
