"""Chapter class boundaries, first responses, membership and diary parity."""
from datetime import date, timedelta
import json
import os
import unittest
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
from fastapi import FastAPI, HTTPException, Request
import httpx

import chapter_class
from production_store import import_questions, migrate
from revision import save_snapshot
from study_growth import _checkin, TODAY_SQL


PATH = "/v1/teacher/chapter-class"
CLASS, OTHER = "private-class", "private-other"
A, B, C, D, E, F, G = PEOPLE = ["private-" + i for i in "abcdefg"]


class Projection(unittest.TestCase):
    def test_all_skills_and_mixed_stay_distinct(self):
        roster = {person: dict(view=person, name=str(i)) for i, person in enumerate(PEOPLE)}
        rows = [dict(unit=u, step=s, learner_id=person, passed=p, first_try=f, initial_guide=None)
                for u in range(1, 8) for s in range(6 if u == 7 else 4)
                for person, p, f in ((A, True, True), (B, True, False), (C, False, False))]
        report = chapter_class._summary(roster, date(2026, 12, 18), {A}, rows)
        self.assertEqual(len(report["skills"]), 24)
        self.assertEqual(report["priorities"], list(range(24)))
        self.assertFalse(report["strengths"])
        for skill in report["skills"]:
            self.assertEqual([skill[k] for k in ("first", "retry", "pending", "unseen")], [1, 1, 1, 4])
        for student, state in zip(report["members"], ["first", "retry", "pending"] + 4*["unseen"]):
            self.assertEqual(student["basics"], 24*[state])
            self.assertEqual(student["mixed"], 6*[state])

    def test_unknown_and_single_guides_never_projected(self):
        roster = {s: dict(view=s, name=str(i)) for i, s in enumerate(PEOPLE)}
        rows = [dict(unit=1, step=0, learner_id=s, passed=False, first_try=False, initial_guide=code)
                for s, code in ((B, "same_prefix"), (A, "private_code"), (C, "private_code"))]
        report = chapter_class._summary(roster, date.today(), set(), rows)
        self.assertNotIn("example", report["skills"][0])
        self.assertNotIn("private", json.dumps(report, default=str))


class TeacherRoute(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        url = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        if (url.path != "/cs_validation_v023" or url.query or url.fragment
                or url.hostname not in {"127.0.0.1", "::1", "localhost"}):
            self.skipTest("Requires the dedicated local validation database")
        self.db = db = await asyncpg.connect(url.geturl())
        self.addAsyncCleanup(db.close)
        self.assertEqual(await db.fetchval("SELECT current_database()"), "cs_validation_v023")
        schema = "chapter_class_" + uuid4().hex
        await db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await db.execute("SET search_path TO " + schema)
        await migrate(db)
        for tenant, person in [(CLASS, s) for s in PEOPLE + ["extra"]] + [(OTHER, A)]:
            await save_snapshot(db, tenant, person, dict(records=[], topics=[]))
        self.today = await db.fetchval(TODAY_SQL)
        self.app = app = FastAPI()
        app.state.pool = await asyncpg.create_pool(url.geturl(), min_size=1, max_size=3,
                                                   server_settings={"search_path": schema})
        self.addAsyncCleanup(app.state.pool.close)
        app.state.local_names = {(CLASS, s): s[-1] for s in PEOPLE}
        app.state.local_slots = {(CLASS, s): "private_slot_" + s for s in PEOPLE + ["extra"]}
        app.state.local_slots[OTHER, A] = "private_other"
        app.state.local_names[OTHER, A] = "other"

        async def teacher(request: Request):
            if request.headers.get("role") != "teacher":
                raise HTTPException(403)
            return dict(tenant_id=request.headers.get("group", CLASS), subject_id="private teacher")

        async def budget(request, who, lane, calls):
            self.assertEqual(lane, "teacher-chapter-class")

        app.include_router(chapter_class.routes(teacher, budget))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))

    async def read(self, group=CLASS):
        response = await self.client.get(PATH, headers={"role": "teacher", "group": group},
                                         params={"tenant_id": OTHER, "learner_id": "extra"})
        self.assertEqual(response.status_code, 200)
        for key in ("private", "extra", "same_prefix", "digest", "request_id", "learner_id", "answer", "view"):
            self.assertNotIn(key, response.text)
        return response.json()

    async def insert(self, person, unit, step, correct, attempt=1, code=None, tenant=CLASS, day=None):
        await self.db.execute("""INSERT INTO school_chapter_checks(
                tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest,guide_code,checked_at)
            VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8,$9,$10::date::timestamp AT TIME ZONE 'Asia/Shanghai')""",
            tenant, person, uuid4(), unit, step, attempt, correct, b"x"*32, code, day or self.today)

    async def test_boundaries_and_retries(self):
        self.assertEqual((await self.client.get(PATH, headers={"role": "student"})).status_code, 403)
        self.assertEqual((await self.client.post(PATH, headers={"role": "teacher"})).status_code, 405)
        empty = await self.read("private-none")
        self.assertEqual((empty["members"], empty["priorities"], empty["strengths"]), ([], [], []))
        self.assertEqual(len(empty["skills"]), 24)
        await self.insert(A, 1, 0, False, code="same_prefix")
        await self.insert(A, 1, 0, False, 2, "same_prefix")
        self.assertNotIn("example", (await self.read())["skills"][0])
        await self.insert(A, 1, 0, True, 3)
        await self.insert(B, 1, 0, False, code="same_prefix")
        await self.insert(C, 1, 0, True)
        for who in [A, B, C]:
            await self.insert(who, 2, 0, True)
        for who in [A, B]:
            await self.insert(who, 3, 0, False)
        await self.insert(C, 4, 0, True)
        await self.insert(D, 4, 0, True)
        await self.insert(E, 5, 0, True)
        await self.insert("extra", 6, 0, True)
        await self.insert(A, 6, 0, True, tenant=OTHER)
        await self.insert(F, 7, 0, False)
        before = await self.db.fetchval("SELECT count(*) FROM school_chapter_checks")
        report = await self.read()
        self.assertEqual(report["priorities"], [8, 0])
        self.assertEqual(report["strengths"], [4, 12])
        self.assertEqual(report["skills"][0]["example"]["count"], 2)
        self.assertEqual([s["name"] for s in report["members"]], list("abcdefg"))
        self.assertEqual([s["basics"][0] for s in report["members"]],
                         ["retry", "pending", "first"] + 4*["unseen"])
        self.assertEqual(report["members"][5]["mixed"][0], "pending")
        self.assertEqual(report["skills"][20]["unseen"], 7)
        other = await self.read(OTHER)
        self.assertEqual(len(other["members"]), 1)
        self.assertEqual(other["skills"][20]["first"], 1)
        self.assertEqual(other["skills"][0]["unseen"], 1)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_chapter_checks"), before)

    async def test_stamp_parity_and_revocation(self):
        db, today = self.db, self.today
        await self.insert(A, 1, 0, True)
        await self.insert(B, 1, 0, True, day=today-timedelta(days=1))
        await self.insert(B, 1, 1, False)
        await db.execute("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            VALUES($1,$2,$3,'ch1-01',$4,0,$4,2)""", CLASS, C, uuid4(), today)
        await db.execute("""INSERT INTO school_daily_paths VALUES(
            $1,$2,$3,ARRAY['x','y','z'],ARRAY['a','b','c'])""", CLASS, D, today)
        await db.execute("""INSERT INTO school_daily_checks
            (tenant_id,learner_id,day,request_id,step_index,attempt,correct,variant,answer_digest)
            VALUES($1,$2,$3,$4,0,1,TRUE,0,$5)""", CLASS, D, today, uuid4(), b"x"*32)
        await db.execute("""INSERT INTO school_recall_checks
            (tenant_id,learner_id,request_id,topic,skill,source_id,source_day,review_day,variant,
             correct,stage,answer_digest) VALUES($1,$2,$3,'数制与单位',0,$4,$5,$6,1,FALSE,0,$7)""",
            CLASS, E, uuid4(), uuid4(), today-timedelta(days=1), today, b"x"*32)
        await import_questions(db, [dict(id="9618_s24_11_q1", topic="Chapter 1", max_marks=6,
                                         prompt="private prompt", rubric="private rubric")])
        for who in (F, G):
            grant = await db.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
                VALUES ($1,$2,'grading') RETURNING grant_version""", CLASS, who)
            aid = uuid4()
            await db.execute("""INSERT INTO school_attempts(
                id,tenant_id,learner_id,question_id,request_id,answer,ai_grading_consent,ai_grading_grant_version)
                VALUES($1,$2,$3,'9618_s24_11_q1',$4,'private answer',true,$5)""", aid, CLASS, who, uuid4(), grant)
            if who == F:
                await db.execute("""INSERT INTO school_reviews(attempt_id,revision,reviewer,score,feedback)
                    VALUES($1,1,'private reviewer',0,'private feedback')""", aid)
            else:
                result = dict(assessor="openai_responses_rubric_v2", validation_code="ok", suggested_score=1,
                              learner=dict(score=1, feedback="private AI", points=[
                                  dict(awarded=1, part="private part", feedback="private feedback")]))
                await db.execute("""INSERT INTO school_jobs(attempt_id,state,result)
                    VALUES($1,'complete',$2::jsonb)""", aid, json.dumps(result))
        for enabled in (True, False):
            if not enabled:
                await db.execute("DELETE FROM school_ai_permissions")
            observed = [s["checked_in"] for s in (await self.read())["members"]]
            self.assertEqual(observed, [True, False, True, True, True, True, enabled])
            self.assertEqual(observed, [(await _checkin(db, CLASS, who))["done"] for who in PEOPLE])

