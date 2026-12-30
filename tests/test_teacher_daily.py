"""Teacher Daily three review, synthetic receipts in an isolated local schema."""
from collections import defaultdict
from datetime import date, timedelta
import unittest
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException, Request

import daily_items
import daily_path
import daily_quick
from revision import save_snapshot
import teacher_daily
import test_student_path as fixture
from test_student_path import TENANT, OTHER, ME, PEER


PATH = "/v1/teacher/daily-review"
TODAY = date(2027,1,3)
TOPIC = daily_items.TOPICS[0]
THIRD, IDLE, HIDDEN = "private-third", "private-idle", "private-hidden"


class DailyProjection(unittest.TestCase):
    def test_passing_a_different_stack_prompt_preserves_the_first_miss(self):
        # A capacity calculation can be followed by a push/pop trace. Both
        # use skill 4, so the variant's first attempt is the decisive signal.
        tenant, learner, day = "synthetic", "sim2", date(2026, 12, 30)
        start = daily_quick.BASE
        original = daily_path.item_for(tenant, learner, day, "Stack", start)
        second, item = daily_path._current(tenant, learner, day, "Stack",
            dict(attempt=2, variant=start, correct=False), quick=True)
        self.assertNotEqual(original.prompt, item.prompt)
        progress, latest = defaultdict(int), defaultdict(dict)
        def row(variant, first_attempt, passed, on=day):
            return dict(learner_id=learner, day=on, topic="Stack", step_index=0, variant=variant,
                        first_attempt=first_attempt, first_try=False, passed=passed, initial_guide=None)
        # Query batches can split one step. An older correction cannot
        # replace today's outcome, and one passed step is not a full set.
        teacher_daily._collect(tenant, [row(start, 1, False)], progress, latest)
        teacher_daily._collect(tenant, [row(second, 3, True), row(start, 1, True, day-timedelta(days=1))],
                               progress, latest)
        skill, = teacher_daily._project({learner: {"view": "slot"}}, latest, None)
        self.assertEqual((skill["first"], skill["corrected"], skill["replacement"], skill["unresolved"]),
                         (0, 0, 1, 0))
        self.assertEqual(skill["rows"], [dict(day=day, view="slot", state="replacement")])
        self.assertEqual(progress[learner, day], 1)


class TeacherDaily(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await fixture.StudentPath.asyncSetUp(self)
        self.enterContext(patch.object(daily_path, "TODAY_SQL", "SELECT DATE '2027-01-03'"))
        for learner in (THIRD, IDLE, HIDDEN):
            await save_snapshot(self.db, TENANT, learner, dict(records=[], topics=[]))
        roster = [ME, PEER, THIRD, IDLE]
        self.app.state.local_names = {(TENANT,s):"private-name-"+s for s in roster}
        self.app.state.local_slots = {(TENANT,s):f"view-{i}" for i,s in enumerate(roster+[HIDDEN])}
        self.app.state.local_names[OTHER,ME] = "private-outside-name"
        self.app.state.local_slots[OTHER,ME] = "outside-view"

        async def teacher(request: Request):
            if request.headers.get("role")!="teacher":
                raise HTTPException(403)
            return dict(tenant_id=request.headers["group"], subject_id="private-teacher")

        self.budget = AsyncMock()
        self.lesson = Mock(side_effect=lambda topic,skill: {"title":"Prefixes"} if (topic,skill)==(TOPIC,0) else None)
        self.app.include_router(teacher_daily.routes(teacher, self.budget, self.lesson))

    async def seed(self, person, age, rounds, *, finish=False, tenant=TENANT, quick=True):
        day = TODAY-timedelta(days=age)
        await self.db.execute("""INSERT INTO school_daily_paths
            (tenant_id,learner_id,day,topics,reasons) VALUES ($1,$2,$3,$4,$5)""",
            tenant,person,day,[TOPIC,"Arrays","Stack"],["private-reason"]*3)
        variant = daily_quick.BASE if quick else 0
        rows = []
        for skill, passed, guide in rounds:
            while daily_items.skill_for(TOPIC,daily_path.item_seed(tenant,person,day,TOPIC,variant))!=skill:
                variant += 1
            for attempt, correct in enumerate(passed):
                rows.append((tenant, person, day, uuid4(), 0, len(rows)+1, variant,
                             correct, guide if attempt==0 else None, bytes(32)))
            variant += 1
        if finish:
            for step in (1,2):
                rows.append((tenant,person,day,uuid4(),step,1,0,True,None,bytes(32)))
        await self.db.executemany("""INSERT INTO school_daily_checks
            (tenant_id,learner_id,day,request_id,step_index,attempt,variant,correct,guide_code,answer_digest)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)""",rows)

    async def read(self, tenant=TENANT):
        response = await self.client.get(PATH, headers={"role":"teacher","group":tenant},
                                         params={"tenant_id":OTHER,"learner_id":HIDDEN})
        self.assertEqual(response.status_code,200)
        for private in ("private", "same_prefix", '"request_id"', '"answer"', '"learner_id"',
                        '"name"', '"variant"', '"guide_code"', '"digest"'):
            self.assertNotIn(private,response.text)
        return response.json()

    async def test_library_is_authored_and_teacher_only(self):
        from teacher_lessons import lesson
        self.lesson.side_effect = lesson
        url = PATH+"?view=library"
        self.assertEqual((await self.client.get(url, headers={"role":"student"})).status_code,403)
        res = await self.client.get(url, headers={"role":"teacher","group":TENANT})
        self.assertEqual(res.status_code, 200)
        lessons = res.json()["lessons"]
        self.assertEqual(len({(row["topic"], row["skill"]) for row in lessons}), 58)
        self.assertTrue(all(set(row)=={"topic","label","skill","lesson"} for row in lessons))
        self.assertTrue(all(row["lesson"]==lesson(row["topic"],row["skill"]) for row in lessons))
        self.assertNotIn("private-", res.text)

    async def test_private_list_is_separate_and_scoped(self):
        params = {"view": "roster", "tenant_id": OTHER}
        denied = await self.client.get(PATH, headers={"role":"student"}, params=params)
        self.assertEqual(denied.status_code, 403)
        result = await self.client.get(PATH, headers={"role":"teacher","group":TENANT}, params=params)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(set(result.json()), {"members"})
        self.assertCountEqual(result.json()["members"], [
            {"view":f"view-{i}", "name":"private-name-"+s}
            for i,s in enumerate((ME, PEER, THIRD, IDLE))
        ])
        self.lesson.assert_not_called()

    async def test_latest_per_skill_and_requested_teacher_roster(self):
        self.assertEqual((await self.client.get(PATH, headers={"role":"student"})).status_code,403)
        self.assertEqual((await self.client.post(PATH)).status_code,405)
        empty = await self.read("unconfigured")
        self.assertEqual((empty["total"],empty["started"],empty["completed"],empty["skills"]),(0,0,0,[]))
        await self.seed(ME,6,[(2,[True],None)],finish=True,quick=False)
        await self.seed(ME,2,[(0,[True],None)],finish=True)
        await self.seed(ME,0,[(0,[False,False],"same_prefix"),(1,[True],None)])
        await self.seed(PEER,1,[(0,[False,True],"same_prefix")],quick=False)
        await self.seed(THIRD,1,[(0,[False],"same_prefix")])
        await self.seed(THIRD,0,[(0,[True],None)])
        for learner, age, tenant in ((IDLE,7,TENANT),(IDLE,-1,TENANT),(HIDDEN,0,TENANT),(ME,0,OTHER)):
            await self.seed(learner,age,[(3,[True],None)],tenant=tenant,finish=True)
        original = teacher_daily._report
        async def verify(db,*args):
            self.assertEqual(await db.fetchval("SHOW transaction_isolation"),"repeatable read")
            self.assertEqual(await db.fetchval("SHOW transaction_read_only"),"on")
            return await original(db,*args)
        with patch.object(teacher_daily,"_report",verify):
            report = await self.read()
        self.assertEqual(self.budget.await_args.args[2:],("teacher-daily-review",30))
        self.assertEqual((report["today"],report["from_day"]),("2027-01-03","2026-12-28"))
        self.assertEqual((report["total"],report["started"],report["completed"]),(4,3,1))
        skills = report["skills"]
        self.assertEqual(self.lesson.call_count,len(skills))
        self.assertEqual([(s["topic"],s["skill"]) for s in skills[:3]],[(TOPIC,0),(TOPIC,1),(TOPIC,2)])
        self.assertEqual({s["topic"] for s in skills[3:] if s["skill"]==4},{"Arrays","Stack"})
        first = skills[0]
        self.assertEqual((first["first"],first["corrected"],first["unresolved"]),(1,1,1))
        self.assertEqual(first["rows"],[
            dict(view="view-0",day="2027-01-03",state="unresolved"),
            dict(view="view-1",day="2027-01-02",state="corrected"),
            dict(view="view-2",day="2027-01-03",state="first")])
        self.assertEqual(first["lesson"],{"title":"Prefixes"})
        self.assertEqual(set(first["example"]),{"count","title","prompt","why"})
        self.assertEqual(first["example"]["count"],2)
        self.assertEqual((skills[1]["corrected"], skills[1]["replacement"]), (0, 1))
        self.assertEqual(skills[1]["rows"][0]["state"], "replacement")
        self.assertTrue(all("lesson" not in s and "example" not in s for s in skills[1:]))
        self.assertEqual(report,await self.read())
        outside = await self.read(OTHER)
        self.assertEqual(outside["total"],1)
        self.assertEqual({r["view"] for s in outside["skills"] for r in s["rows"]},{"outside-view"})

    async def test_no_example_from_repeats_late_or_unknown_guides(self):
        await self.seed(ME,0,[(0,[False,False],None),(0,[False,True],"same_prefix")])
        await self.seed(PEER,0,[(0,[False,False],"same_prefix"),(0,[False],"same_prefix")])
        for student in (THIRD,IDLE):
            await self.seed(student,0,[(0,[False],"private_code")])
        report = await self.read()
        self.assertEqual(len(report["skills"]),1)
        skill = report["skills"][0]
        self.assertEqual((skill["first"],skill["corrected"],skill["replacement"],skill["unresolved"]),(0,0,1,3))
        self.assertNotIn("example",skill)
