"""Synthetic learner-only checks of delayed practice, replay and daily history."""
import json
import unittest
from uuid import uuid4

import daily_history
import daily_items
import daily_network
import daily_path
import daily_quick
import feedback_items
import recall
from production_store import import_questions
try:
    from . import test_daily_path as fixture
except ImportError:
    import test_daily_path as fixture


class FromHomework(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixture.DailyPath.asyncSetUp
    read = fixture.DailyPath.read
    send = fixture.DailyPath.send
    attempt = fixture.DailyPath.attempt
    payload = fixture.DailyPath.payload
    tomorrow = fixture.DailyPath.tomorrow
    xp = fixture.DailyPath.xp

    async def seed(self, chapter=2, *, related=False, correct=False):
        self.qid="9618_w21_11_q8" if chapter==2 else "9618_s24_13_q1"
        await import_questions(self.db,[dict(id=self.qid,topic=f"Chapter {chapter}",paper=1,
                                           max_marks=9,prompt="private-question",rubric="private-rubric")])
        aid=await self.attempt()
        parts={"(a)":2,"(b)":0,"(c)":0} if chapter==2 else {
            "(a)":4,"(b)":0,"(c)":1,"(d)(i)":1,"(d)(ii)":2}
        await self.db.execute("""INSERT INTO school_reviews
            (attempt_id,reviewer,revision,score,part_scores,feedback)
            VALUES($1,'private-name',1,$2,$3,'private-review')""",aid,sum(parts.values()),
            None if related else json.dumps(parts))
        missed={"(c)":(0,4)} if chapter==2 else {"(b)":(0,1)}
        key=feedback_items.choose(self.qid,{} if related else missed,"seed")
        await self.db.execute("""INSERT INTO school_feedback_checks
            (tenant_id,learner_id,attempt_id,revision,request_id,check_key,try_no,answer_digest,correct)
            VALUES('class-a','learner',$1,1,$2,$3,1,$4,$5)""",aid,uuid4(),key,bytes(32),correct)
        return aid

    async def path(self, user="self"):
        response=await self.client.get("/v1/daily-path?guided=true&quick=true",headers={"fixture":user})
        self.assertEqual(response.status_code,200)
        for private in ("check_key","attempt_id","private-","answer_digest","f1-part-"):
            self.assertNotIn(private,response.text)
        return response.json()

    def ordinary(self, data):
        self.assertFalse(any("start_variant" in step for step in data["steps"]))

    async def test_next_day_retry_history_and_one_frozen_review(self):
        aid=await self.seed()
        before=await self.xp()
        self.ordinary(await self.path())
        with self.tomorrow():
            self.ordinary(await self.path("peer"))
            self.ordinary(await self.path("outside"))
            data=await self.path()
            steps=data["steps"]
            self.assertEqual(len({step["topic"] for step in steps}),3)
            self.assertIn(steps[0]["topic"],daily_items.TOPICS)
            step=steps[1]
            self.assertEqual(step["reason"],"Homework review")
            self.assertIsNone(data["guide"][1]["paper"])
            variant=step["start_variant"]
            params=("class-a","learner",data["day"],step["topic"],variant)
            self.assertEqual(daily_network.scope(step["topic"],daily_path.item_seed(*params)),(4,1,1))
            self.assertEqual(await self.xp(),before)
            first=dict(self.payload(data,variant=daily_quick.BASE),quick=True)
            frozen=await self.send(first)
            await self.db.execute("""INSERT INTO school_reviews
                (attempt_id,reviewer,revision,score,feedback) VALUES($1,'private',2,9,'private-review')""",aid)
            self.assertEqual((await self.path())["steps"][1],frozen["path"]["steps"][1])
            item=daily_path.item_for(*params)
            body=dict(self.payload(frozen["path"],1,variant),quick=True)
            await self.send(body,409)
            body.update(start_variant=variant,answer=str(int(item.answer)%3+1))
            miss=await self.send(body)
            self.assertFalse(miss["correct"])
            self.assertEqual((await self.path())["steps"][1]["prompt"],item.prompt)
            with unittest.mock.patch.object(recall,"TODAY_SQL",daily_path.TODAY_SQL):
                history=await daily_history._read(self.db,"class-a","learner")
                attempts=[i for i in history["items"] if i["topic"]==step["topic"]]
                self.assertTrue(attempts[0]["locked"])
            self.assertTrue((await self.send(dict(body,tries=1,answer=item.answer,request_id=str(uuid4()))))["correct"])
            self.assertEqual(miss,await self.send(body))
            self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"),1)
            self.assertEqual(await self.db.fetchval("SELECT max(score) FROM school_reviews"),9)

    async def test_first_slot_consumed_once_and_rejects_stale_question(self):
        await self.seed(1)
        with self.tomorrow():
            view=await self.path()
            v=view["steps"][0]["start_variant"]
            item=self.payload(view,0,v)
            self.assertEqual(daily_items.skill_for(item["topic"],daily_path.item_seed(
                "class-a","learner",view["day"],item["topic"],v)),2)
            await self.send(dict(item,start_variant=v+1),409)
            self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_daily_paths"),0)
            self.assertTrue((await self.send(dict(item,start_variant=v)))["correct"])
        with self.tomorrow(2):
            self.ordinary(await self.path())

    async def test_total_only_or_first_try_success_does_not_claim_a_gap(self):
        await self.seed(2,related=True)
        await self.seed(1,correct=True)
        with self.tomorrow():
            self.ordinary(await self.path())
