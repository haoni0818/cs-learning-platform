"""Synthetic daily receipts, private end-of-day links and versioned short reviews."""
from datetime import date, timedelta
from hashlib import sha256
from random import Random
import unittest
from unittest.mock import patch
from uuid import uuid4

import daily_items
import daily_path
import daily_quick
import quick_check_items
import recall
from revision import save_snapshot
import test_daily_path as fixture


OWNER = ("class-a", "learner")
TOPIC = daily_items.TOPICS[0]
DAY = date(2026, 11, 1)
NEXT = DAY + timedelta(days=1)
URL = "/v1/daily-path?guided=true&quick=true"


class DailyReviews(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await fixture.DailyPath.asyncSetUp(self)
        self.enterContext(patch.object(daily_path, "TODAY_SQL", "SELECT DATE '2026-11-01'"))
        self.enterContext(patch.object(recall, "TODAY_SQL", daily_path.TODAY_SQL))
        self.topics = [TOPIC, "Arrays", daily_items.TOPICS[3]]
        await self.db.execute("""INSERT INTO school_daily_paths
            (tenant_id,learner_id,day,topics,reasons) VALUES ($1,$2,$3,$4,$5)""",
            *OWNER, DAY, self.topics, ["new"]*3)

    async def finish(self, mistakes=False):
        for index, topic in enumerate(self.topics):
            # In this fixture the quick generator rotates Storage, Storage,
            # Denary to binary, BCD. The eventual correct BCD is not a miss.
            errors = ["0"]*4 + ["00000000"]*2 if mistakes and index==0 else []
            for tries in range(len(errors)+1):
                variant = daily_quick.BASE + tries//2
                q = daily_path.item_for(*OWNER, DAY, topic, variant)
                answer = errors[tries] if tries<len(errors) else q.answer
                body = dict(day=DAY.isoformat(), index=index, topic=topic, tries=tries,
                            request_id=str(uuid4()), answer=answer, quick=True)
                result = await fixture.DailyPath.send(self, body)
                self.assertEqual(result["correct"], tries==len(errors))
        self.assertTrue(result["path"]["finished"])
        self.assertNotIn("reviews", result["path"])
        self.assertEqual(await fixture.DailyPath.send(self, body), result)

    async def test_only_actual_missed_skills_survive_replacements_and_chapter_tie(self):
        with patch.object(recall, "daily_reviews", wraps=recall.daily_reviews) as lookup:
            self.assertNotIn("reviews", (await self.client.get(URL)).json())
            await self.finish(mistakes=True)
            self.assertNotIn("reviews", await fixture.DailyPath.read(self))
            lookup.assert_not_called()
        reviews = (await self.client.get(URL)).json()["reviews"]
        self.assertEqual([(r["step_index"],r["topic"],r["skill"]) for r in reviews],
                         [(0,TOPIC,0), (0,TOPIC,1)])
        self.assertEqual([r["source"] for r in reviews], ["daily","daily"])
        self.assertTrue(all(set(r)=={"step_index","topic","skill","label","source","source_day",
                                    "first_on","due_on","status","stage"} for r in reviews))
        self.assertTrue(all(r["first_on"]==r["due_on"]==NEXT.isoformat() for r in reviews))
        self.assertEqual(await recall.daily_reviews(self.db, *OWNER, NEXT), [])
        for tenant, learner in (("outside","learner"), ("class-a","peer")):
            self.assertEqual(await recall.daily_reviews(self.db, tenant, learner, DAY), [])
        await self.db.execute("""INSERT INTO school_chapter_checks
            (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest,checked_at)
            VALUES($1,$2,$3,1,0,1,$4,false,$5,'2026-11-01 08:00:00+08')""",
            *OWNER, uuid4(), daily_quick.BASE, bytes(32))
        reviews = await recall.daily_reviews(self.db, *OWNER, DAY)
        book = (await recall._read(self.db, *OWNER))["items"]
        self.assertEqual([r["source"] for r in reviews], ["chapter","daily"])
        for row, entry in zip(reviews,book,strict=True):
            self.assertEqual({k:row[k] for k in row.keys() & entry.keys()},
                             {k:entry[k] for k in row.keys() & entry.keys()})
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_recall_checks"), 0)

    async def test_clean_result_distinct_from_optional_read_failure(self):
        await self.finish()
        self.assertEqual((await self.client.get(URL)).json()["reviews"], [])

        async def broken(db, *args):
            await db.fetchval("SELECT 1/0")

        with patch.object(recall,"daily_reviews",broken), self.assertLogs("daily_path",level="WARNING"):
            page = (await self.client.get(URL)).json()
            self.assertTrue(page["finished"])
            self.assertNotIn("reviews",page)

    async def test_extra_and_scheduled_short_variants_and_old_receipt_replay(self):
        await self.finish(mistakes=True)
        args = self.db, *OWNER, TOPIC, 0
        extra = await recall._practice(*args)
        key = "extra-v2:" + extra["nonce"][:32]
        q = recall.item_for(*OWNER, TOPIC, 0, DAY, key)
        self.assertEqual(extra["prompt"],q.prompt)
        self.assertLessEqual(int(q.answer),480)
        self.assertTrue((await recall._practice(*args, extra["nonce"], q.answer))["correct"])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_recall_checks"),0)
        with patch.object(recall,"TODAY_SQL","SELECT DATE '2026-11-02'"):
            view, q, src, variant = await recall._challenge(*args)
            self.assertGreaterEqual(variant,daily_quick.BASE)
            self.assertNotEqual(extra["prompt"],q.prompt)
            self.assertLessEqual(int(q.answer),480)
            self.assertEqual(q,recall.item_for(*OWNER,TOPIC,0,NEXT,variant))
            old, v = recall._scheduled(*OWNER,TOPIC,0,NEXT,
                                        recall._previous(*OWNER,TOPIC,0,src,None),quick=False)
            seed = f"9618-recall-v1:7:class-a:7:learner:{TOPIC}:0:{NEXT}:{v}"
            self.assertEqual(old,daily_items._BUILDERS[TOPIC](Random(seed),0))
            binding = f"7:class-a:7:learner:daily:{src['request_id']}:{DAY}:{NEXT}:{TOPIC}:0:{v}:{old.prompt}"
            token = sha256(binding.encode()).hexdigest()
            body = recall.Check(topic=TOPIC,skill=0,token=token,request_id=uuid4(),answer=old.answer)
            async with self.db.transaction():
                result = await recall._check(self.db,*OWNER,body)
                self.assertEqual(result["worked"],old.explanation)
                self.assertEqual(result,await recall._check(self.db,*OWNER,body))
            self.assertEqual(await self.db.fetchval("SELECT variant FROM school_recall_checks"),v)


class PendingTeacherCheck(unittest.IsolatedAsyncioTestCase):
    """This learner's v0.53 assignment overlaps the first v0.54 scheduled stem."""
    owner = ("demo", "synthetic-4")
    day = date(2026,12,14)
    due = day + timedelta(days=1)

    async def asyncSetUp(self):
        await fixture.DailyPath.asyncSetUp(self)
        await save_snapshot(self.db, *self.owner, dict(records=[],topics=[]))
        self.args = self.db, *self.owner, TOPIC, 0
        for attempt in (1,2):
            await self.db.execute("""INSERT INTO school_chapter_checks
                (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest,checked_at)
                VALUES($1,$2,$3,1,0,$4,$5,$6,$7,'2026-12-14 12:00:00+08')""",
                *self.owner, uuid4(), attempt, daily_quick.BASE, attempt==2, bytes(32))

    async def issue(self, variant):
        await self.db.execute("""INSERT INTO school_quick_checks
            (tenant_id,learner_id,teacher_id,id,batch,request_id,unit,step,variant)
            VALUES($1,$2,'teacher',$3,$4,$5,1,0,$6)""",
            *self.owner, uuid4(), uuid4(), uuid4(), variant)

    async def select(self):
        async with self.db.transaction():
            tenant, learner = self.owner
            result = await quick_check_items.select_variants(self.db, tenant, [learner], 1, 0)
        return result[learner]

    async def test_existing_assignment_changes_new_schedule_but_not_old_safe_token(self):
        self.enterContext(patch.object(recall, "TODAY_SQL", "SELECT DATE '2026-12-15'"))
        opened, old, source, _ = await recall._challenge(*self.args)
        pending = quick_check_items.item_for(*self.owner, 1, 0, 0)
        self.assertEqual(old.prompt, pending.prompt)
        await self.issue(0)
        _, replacement, _, _ = await recall._challenge(*self.args)
        self.assertNotEqual(replacement.prompt, pending.prompt)
        with patch.object(quick_check_items, "_choose", wraps=quick_check_items._choose) as choose:
            await self.select()
            self.assertIn(replacement, choose.call_args.args[-2])
        invalid = recall.Check(topic=TOPIC,skill=0,request_id=uuid4(),token=opened["token"],answer="0")
        async with self.db.transaction():
            with self.assertRaises(recall.HTTPException) as denied:
                await recall._check(self.db,*self.owner,invalid)
            self.assertEqual(denied.exception.status_code,409)
            self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_recall_checks"),0)
            avoid = recall._previous(*self.owner,TOPIC,0,source,None)
            legacy,v = recall._scheduled(*self.owner,TOPIC,0,self.due,avoid,quick=False)
            binding = (f"4:demo:11:synthetic-4:chapter:{source['request_id']}:{self.day}:"
                       f"{self.due}:{TOPIC}:0:{v}:{legacy.prompt}")
            token = sha256(binding.encode()).hexdigest()
            safe = recall.Check(topic=TOPIC,skill=0,request_id=uuid4(),token=token,answer=legacy.answer)
            result = await recall._check(self.db,*self.owner,safe)
            self.assertTrue(result["correct"])
            self.assertEqual(result,await recall._check(self.db,*self.owner,safe))

    async def test_optional_practice_rechecks_open_task_and_skips_colliding_salt(self):
        self.enterContext(patch.object(recall, "TODAY_SQL", "SELECT DATE '2026-12-14'"))
        variant = await self.select()
        pending = quick_check_items.item_for(*self.owner,1,0,variant)
        salt = f"{10:032x}"
        with patch.object(recall, "token_hex", return_value=salt):
            opened = await recall._practice(*self.args)
        self.assertEqual(opened["prompt"], pending.prompt)
        await self.issue(variant)
        with self.assertRaises(recall.HTTPException) as denied:
            await recall._practice(*self.args, opened["nonce"], "0")
        self.assertEqual(denied.exception.status_code,409)
        # Even after the numeric-answer fallback, the stem remains blocked.
        with patch.object(recall, "token_hex", side_effect=[salt]*33 + [f"{i:032x}" for i in range(64)]):
            practice = await recall._practice(*self.args)
        self.assertNotEqual(practice["prompt"],pending.prompt)
        with patch.object(recall, "TODAY_SQL", "SELECT DATE '2026-12-15'"):
            scheduled = await recall._item(*self.args)
        self.assertNotIn(scheduled["prompt"],[pending.prompt,practice["prompt"]])
