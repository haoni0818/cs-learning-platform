"""Privacy, real recurrence intervals and replacement of a missed skill."""
import unittest
from datetime import date,timedelta
from uuid import uuid4
from unittest.mock import patch

import chapter_run
import daily_path
import daily_items
import recall
import study_growth
import test_student_path as setup
from test_student_path import TENANT,ME,PEER,OTHER


class Generator(unittest.TestCase):
    def test_attendance_is_calendar_based_and_independent_of_xp(self):
        monday=date(2026,12,21)
        prior=[monday-timedelta(days=i+1) for i in range(11)]
        self.assertEqual(study_growth.calendar(prior,monday)["streak"],11)
        self.assertEqual(study_growth.calendar(prior,monday+timedelta(days=1))["streak"],0)
        result=study_growth.calendar([*prior,monday,monday,monday+timedelta(days=3)],monday)
        self.assertEqual(result["streak"],12)
        self.assertEqual([r["done"] for r in result["week"]],[True]+[False]*6)

    def test_daily_skill_matches_original(self):
        from random import Random
        for topic in daily_items.TOPICS:
            for n in range(120):
                seed=daily_path.item_seed(TENANT,ME,"2026-12-15",topic,n)
                rng=Random(f"9618-ch1-v1:{topic}:{seed}")
                skill=rng.randrange(4)
                self.assertEqual(daily_items.skill_for(topic,seed),skill)
                self.assertEqual(daily_items._BUILDERS[topic](rng,skill),daily_items.make(topic,seed))
        self.assertEqual(daily_items.skill_for("Arrays","5"),4)


class NaturalWeekSchedule(unittest.TestCase):
    def test_due_is_next_monday_and_spring_festival_defers(self):
        # Correction in the week of Mon 2027-02-01: due Mon 2027-02-08 falls
        # in the Spring Festival break, so it moves to Mon 2027-02-15.
        self.assertEqual(recall._due(date(2027,2,3),0),date(2027,2,15))
        self.assertEqual(recall._due(date(2027,1,27),0),date(2027,2,1))
        self.assertEqual(recall._due(date(2027,2,15),2),date(2027,2,22))
        self.assertIsNone(recall._due(date(2027,2,15),3))
        self.assertTrue(recall._in_holiday(date(2027,2,10)))
        self.assertFalse(recall._in_holiday(date(2027,2,15)))


class Recall(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await setup.StudentPath.asyncSetUp(self)
        self.today=await self.db.fetchval(recall.TODAY_SQL)
        self.topic=chapter_run.TOPICS[0]
        await self.db.execute("""INSERT INTO school_chapter_checks
            (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest)
            VALUES($1,$2,$3,1,0,1,0,false,$4)""",TENANT,ME,uuid4(),bytes(32))

    async def submit(self,body):
        async with self.db.transaction():
            return await recall._check(self.db,TENANT,ME,body)

    async def test_private_retry_replay_and_new_cycle(self):
        for tenant,user in [(OTHER,ME),(TENANT,PEER)]:
            self.assertFalse((await recall._read(self.db,tenant,user))["items"])
        self.assertEqual((await recall._read(self.db,TENANT,ME))["waiting"],1)
        self.assertFalse((await study_growth._checkin(self.db,TENANT,ME))["done"])
        old=None
        first=self.today-timedelta(days=self.today.weekday())+timedelta(days=7)
        for n,stage,delta in [(0,0,7),(7,1,7),(14,2,7),(21,3,None)]:
            day=first+timedelta(days=n)
            with patch.object(recall,"TODAY_SQL","SELECT DATE '"+str(day)+"'"):
                view,item,source,variant=await recall._challenge(self.db,TENANT,ME,self.topic,0)
                self.assertNotIn("answer",view)
                self.assertNotIn("worked",view)
                self.assertNotIn("source_id",view)
                check=recall.Check(topic=self.topic,skill=0,token=view["token"],
                    request_id=uuid4(),answer=item.answer if stage else "０")
                if old:self.assertEqual(await self.submit(old[0]),old[1])
                result=await self.submit(check)
                self.assertEqual(result["stage"],stage)
                self.assertEqual(result["due_on"],day+timedelta(days=delta) if delta else None)
                self.assertEqual(await self.submit(check),result)
                with self.assertRaises(recall.HTTPException) as raised:
                    await self.submit(check.model_copy(update={"request_id":uuid4()}))
                self.assertEqual(raised.exception.status_code,409)
                with patch.object(study_growth,"TODAY_SQL",recall.TODAY_SQL):
                    self.assertTrue((await study_growth._checkin(self.db,TENANT,ME))["done"])
                    self.assertFalse((await study_growth._checkin(self.db,TENANT,PEER))["done"])
                old=check,result
                board=await recall._read(self.db,TENANT,ME)
                self.assertEqual(board["kept"],int(stage==3))
                self.assertEqual(board["reviewed_today"],1)
                self.assertEqual(board["items"][0]["review"]["worked"],item.explanation)
        self.assertEqual(await self.db.fetchval("SELECT COUNT(*) FROM school_recall_checks"),4)
