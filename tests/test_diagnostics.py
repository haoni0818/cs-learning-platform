"""Read-only teacher diagnostics against isolated synthetic rosters and attempts."""
from datetime import timedelta
import json
import os
import unittest
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
from fastapi import FastAPI, HTTPException, Request
import httpx

import diagnostics
from production_store import import_questions, migrate
from revision import save_snapshot
from student_accounts import account_slot


Q1, Q2 = "9618_s24_11_q1", "9618_s24_11_q2"
ME, PEER, HIDDEN = "inside-key", "peer-key", "hidden-key"
CLASS, OTHER = "tenant-key", "outside-key"
BASE = "/v1/teacher/diagnostics"


class Diagnostics(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        url = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        if (url.path != "/cs_validation_v023" or url.query or url.fragment
                or url.hostname not in {"127.0.0.1", "::1", "localhost"}):
            self.skipTest("Requires the dedicated local validation database")
        self.db = db = await asyncpg.connect(url.geturl())
        self.addAsyncCleanup(db.close)
        self.assertEqual(await db.fetchval("SELECT current_database()"), "cs_validation_v023")
        schema = "diagnostics_" + uuid4().hex
        await db.execute("CREATE SCHEMA "+schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA "+schema+" CASCADE")
        await db.execute("SET search_path TO "+schema)
        await migrate(db)
        await import_questions(db, [dict(id=q, topic="Chapter 1", max_marks=6,
                                         prompt="private prompt", rubric="private rubric") for q in (Q1, Q2)])
        for tenant, student in ((CLASS, ME), (CLASS, PEER), (CLASS, HIDDEN), (OTHER, ME)):
            await save_snapshot(db, tenant, student, dict(records=[], topics=[]))
        self.today = await db.fetchval("SELECT (current_timestamp AT TIME ZONE 'Asia/Shanghai')::date")
        self.counter = 0
        self.app = app = FastAPI()
        app.state.pool = await asyncpg.create_pool(url.geturl(), min_size=1, max_size=3,
                                                   server_settings={"search_path": schema})
        self.addAsyncCleanup(app.state.pool.close)
        app.state.local_names = {(CLASS, ME):"Zulu", (CLASS, PEER):"Alpha", (OTHER, ME):"Other"}
        app.state.local_slots = {(CLASS, ME):"student", (CLASS, PEER):"slot2",
                                 (CLASS, HIDDEN):"forbidden", (OTHER, ME):"student"}

        async def teacher(request: Request):
            if request.headers.get("role") != "teacher":
                raise HTTPException(403)
            return dict(tenant_id=request.headers.get("group", CLASS), subject_id="private teacher")

        async def budget(*args):
            pass

        app.include_router(diagnostics.routes(None, teacher, budget))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))

    async def report(self, group=CLASS):
        response = await self.client.get(BASE, headers={"role": "teacher", "group": group},
                                         params={"tenant_id": OTHER, "learner_id": HIDDEN})
        self.assertEqual(response.status_code, 200)
        for secret in (ME, PEER, HIDDEN, CLASS, OTHER, "private", "forbidden"):
            self.assertNotIn(secret, response.text)
        return response.json()

    async def mark(self, q=Q1, student=ME, tenant=CLASS, grades=(), ai=None, grant=None):
        self.counter += 1
        aid = uuid4()
        await self.db.execute("""INSERT INTO school_attempts(
            id,tenant_id,learner_id,question_id,request_id,answer,ai_grading_consent,
            ai_grading_grant_version,created_at)
            VALUES ($1,$2,$3,$4,$5,'private answer',$6,$7,now()+$8*interval '1 second')""",
            aid, tenant, student, q, uuid4(), ai is not None, grant, self.counter)
        for revision, score in enumerate(grades, 1):
            await self.db.execute("""INSERT INTO school_reviews(attempt_id,revision,reviewer,score,feedback)
                VALUES($1,$2,'private reviewer',$3,'private feedback')""", aid, revision, score)
        if ai is not None:
            result = dict(assessor="openai_responses_rubric_v2", validation_code="ok", suggested_score=ai,
                          learner=dict(score=ai, feedback="private AI", points=[
                              dict(awarded=ai, part="private part", feedback="private feedback")]))
            await self.db.execute("""INSERT INTO school_jobs(attempt_id,state,result)
                VALUES($1,'complete',$2::jsonb)""", aid, json.dumps(result))

    async def test_roster_and_authorized_scores(self):
        self.assertEqual((await self.client.get(BASE, headers={"role":"student"})).status_code, 403)
        grant = await self.db.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES ($1,$2,'grading') RETURNING grant_version""", CLASS, ME)
        await self.mark(grades=(4, 0), ai=6, grant=grant)
        await self.mark(grades=(2,))
        await self.mark(ai=5, grant=grant)
        await self.mark()  # Later draft must not replace the latest valid grade.
        await self.mark(ai=6, grant=uuid4())
        await self.mark(student=PEER, grades=(1,))
        await self.mark(q=Q2, student=HIDDEN, grades=(6,))
        await self.mark(q=Q2, student="not-rostered", grades=(5,))
        await self.mark(q=Q2, tenant=OTHER, grades=(4,))
        report = await self.report()
        self.assertEqual(report["members"], [dict(name="Zulu", view="student"), dict(name="Alpha", view="slot2")])
        self.assertEqual(len(report["questions"]), 1)
        item = report["questions"][0]
        self.assertEqual((item["question_id"], item["max_marks"]), (Q1,6))
        rows = item["rows"]
        self.assertEqual([r["view"] for r in rows], ["student", "slot2"])
        self.assertEqual(set(rows[0]), {"score","first","attempts","source","last_at","view"})
        self.assertEqual((rows[0]["score"], rows[0]["first"], rows[0]["attempts"], rows[0]["source"]),
                         (5,0,3,"ai"))
        await self.db.execute("DELETE FROM school_ai_permissions")
        after = (await self.report())["questions"][0]["rows"][0]
        self.assertEqual((after["score"], after["attempts"], after["first"], after["source"]), (2,2,0,"teacher"))
        other = await self.report(OTHER)
        self.assertEqual(other["questions"][0]["question_id"], Q2)
        self.assertEqual(other["questions"][0]["rows"][0]["score"], 4)
        self.app.state.local_slots = {}
        self.assertEqual(await self.report(), dict(members=[], questions=[], daily=[], history=[], tracking=[]))

    async def test_school_account_slots(self):
        del self.app.state.local_slots
        del self.app.state.local_names
        await self.db.execute("""INSERT INTO school_accounts(tenant_id,learner_id,login_name,pass_key,salt)
            VALUES($1,$2,'demo-login','x','y')""", CLASS, ME)
        members = (await self.report())["members"]
        self.assertEqual(len(members), 3)
        self.assertIn(dict(name="demo-login", view=account_slot(CLASS,ME)), members)
        view = account_slot(CLASS,PEER)
        self.assertIn(dict(name="Student "+view[:6], view=view), members)

    async def day(self, student, age, answers, tenant=CLASS):
        when = self.today - timedelta(days=age)
        await self.db.execute("""INSERT INTO school_daily_paths VALUES($1,$2,$3,$4,$5)""",
                              tenant, student, when, ["数制与单位","图像表示","数据压缩"], ["private"]*3)
        for attempt, correct in enumerate(answers, 1):
            await self.db.execute("""INSERT INTO school_daily_checks(
                tenant_id,learner_id,day,request_id,step_index,attempt,correct,variant,answer_digest)
                VALUES($1,$2,$3,$4,0,$5,$6,0,$7)""", tenant, student, when, uuid4(), attempt, correct, b"x"*32)

    async def test_latest_attempt_and_later_first_try_confirmation(self):
        await self.day(ME, 29, [False, True])
        await self.day(ME, 0, [True])
        await self.day(PEER, 30, [False])
        await self.day(PEER, 1, [True])
        await self.day(HIDDEN, 1, [True])
        await self.day(ME, 1, [False], OTHER)
        subject = (await self.report())["daily"][0]
        self.assertEqual(subject["chapter"],1)
        rows = subject["rows"]
        self.assertEqual(rows[0], dict(view="student",day=self.today.isoformat(),
                                       first_correct=True,passed=True,tries=1,confirmed=True))
        self.assertEqual(len(rows), 2)
        self.assertFalse(rows[1]["confirmed"])
        await self.day(PEER, 0, [False, True])
        second = (await self.report())["daily"][0]["rows"][1]
        self.assertEqual(second, dict(view="slot2",day=self.today.isoformat(),
                                       first_correct=False,passed=True,tries=2,confirmed=False))
        self.assertFalse((await self.report(OTHER))["daily"][0]["rows"][0]["passed"])

    async def test_structured_linked_history_only(self):
        good = dict(question_id=Q1, part="第1组 Q1(a)(i)", score="1 / 2", note="private")
        profile = dict(records=[
            dict(provisional=False, title="private", items=[
                good, dict(good, part="(b)", score="0/1"), dict(good, score="2/1"),
                dict(good, score="4/0"), dict(good, score="4/7"), dict(good, part="private answer"),
                dict(good, part="<div>"), dict(good, score="0/1 private"),
                dict(good, question_id="9618_s24_11_q9"), dict(part="Q1",score="0/1",note=Q1)]),
            dict(provisional=True, items=[dict(good, part="Q1(b)",score="1/1")]),
            dict(items=[dict(good, part="Q1(a)",score="0/2")]), dict(items="private")],
            topics=[dict(chapter="1",topic="Binary",status="Developing",note="private"),
                    dict(chapter=1,topic="private",status="private"),
                    dict(chapter="99",topic="private",status="Secure"),
                    dict(chapter=1,topic="private@example.org",status="Secure"), "private"])
        await save_snapshot(self.db, CLASS, ME, profile)
        await save_snapshot(self.db, CLASS, HIDDEN, profile)
        await save_snapshot(self.db, CLASS, PEER, dict(records={}, topics="private"))
        report = await self.report()
        self.assertEqual(report["tracking"], [dict(chapter=1,topic="Binary",rows=[
            dict(view="student", status="Developing")])])
        self.assertEqual(report["history"], [dict(question_id=Q1,topic="Chapter 1",max_marks=6,rows=[
            dict(view="student",provisional=False,points=[dict(part=good["part"],score="1/2"),
                                                          dict(part="(b)",score="0/1")]),
            dict(view="student",provisional=True,points=[dict(part="Q1(b)",score="1/1")]),
            dict(view="student",provisional=True,points=[dict(part="Q1(a)",score="0/2")])])])
        self.assertEqual(report["questions"], [])
        self.assertEqual((await self.report(OTHER))["history"], [])
