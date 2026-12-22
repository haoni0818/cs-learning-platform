"""Private Daily three history in local, synthetic, per-test PostgreSQL schemas."""
from datetime import date, timedelta
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi import HTTPException, Request

import daily_history
import daily_items
import daily_path
import daily_quick
import quick_check_items
import recall
import test_student_path as fixture
from test_student_path import TENANT, ME, PEER, OTHER


OWNER = TENANT, ME
TODAY = date(2026,12,15)
OLD = TODAY - timedelta(days=27)
TOPICS = (daily_items.TOPICS[0], "Arrays", daily_items.TOPICS[3])
URL = "/v1/daily-path/history"


def variant_for(day, skill, *, start=daily_quick.BASE, prompt=None):
    for v in range(start, start+1024):
        seed = daily_path.item_seed(*OWNER, day, TOPICS[0], v)
        if daily_items.skill_for(TOPICS[0], seed) == skill and (
                not prompt or daily_path.item_for(*OWNER, day, TOPICS[0], v).prompt==prompt):
            return v
    raise AssertionError("Synthetic generator fixture changed")


class DailyHistory(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await fixture.StudentPath.asyncSetUp(self)
        self.enterContext(patch.object(daily_path, "TODAY_SQL", "SELECT DATE '2026-12-15'"))
        self.enterContext(patch.object(recall, "TODAY_SQL", daily_path.TODAY_SQL))
        self.budget = AsyncMock()

        async def student(request: Request):
            user = request.headers["fixture-user"]
            if user=="teacher":
                raise HTTPException(403)
            return dict(tenant_id=request.headers["fixture-group"], subject_id=user)

        self.app.include_router(daily_history.routes(student, self.budget))

    async def seed(self, day, steps):
        await self.db.execute("""INSERT INTO school_daily_paths
            (tenant_id,learner_id,day,topics,reasons) VALUES ($1,$2,$3,$4,$5)""",
            *OWNER,day,TOPICS,["new"]*3)
        rows = [(*OWNER,day,uuid4(),idx,i,variant,correct,code,bytes(32))
                for idx, attempts in enumerate(steps)
                for i, (variant,correct,code) in enumerate(attempts,1)]
        if rows:
            await self.db.executemany("""INSERT INTO school_daily_checks
                (tenant_id,learner_id,day,request_id,step_index,attempt,variant,correct,guide_code,answer_digest)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)""",rows)

    async def read(self, query="", *, tenant=TENANT, user=ME, code=200):
        r = await self.client.get(URL + query,headers={"fixture-group":tenant,"fixture-user":user})
        self.assertEqual(r.status_code,code,r.text[:100])
        if code==200:
            for field in ("private-", '"answer"', '"hint"', '"request_id"', '"variant"', '"score"',
                          '"learner_id"', '"teacher_id"', '"tenant_id"', '"guide_code"', '"answer_digest"'):
                self.assertNotIn(field,r.text)
        return r.json()

    async def test_strict_window_scoping_and_read_only_snapshot(self):
        await self.seed(TODAY, [])
        await self.seed(OLD-timedelta(days=1), [[(0,True,None)]])
        await self.seed(OLD, [[(0,False,None)]])
        for query in ("?day=", "?day=20261215", "?day=2026-11-31", "?day=2026-12-16",
                      "?day=2026-11-17", "?day=2026-12-15&day=2026-12-15", "?learner_id=other",
                      "?step=1&before_round=2", "?day=2026-12-15&step=1",
                      "?day=2026-12-15&step=0&before_round=01", "?day=2026-12-15&step=3&before_round=1",
                      "?day=2026-12-15&step=0&before_round=2147483648"):
            await self.read(query,code=422)
        await self.read(user="teacher",code=403)
        for student,tenant in ((ME,OTHER),(PEER,TENANT)):
            page = await self.read(user=student,tenant=tenant)
            self.assertEqual((page["days"],page["selected"],page["items"]),([],None,[]))
        self.assertEqual((await self.read("?day=2026-12-15"))["items"],[])
        original = daily_history._read
        async def check(db,*args):
            self.assertEqual(await db.fetchval("SHOW transaction_read_only"),"on")
            self.assertEqual(await db.fetchval("SHOW transaction_isolation"),"repeatable read")
            return await original(db,*args)
        with patch.object(daily_history,"_read",check):
            page = await self.read()
        self.assertEqual(page["from_day"],OLD.isoformat())
        self.assertEqual(page["selected"],OLD.isoformat())
        self.assertEqual(page["days"],[dict(day=OLD.isoformat(),attempted=1,completed=0,finished=False)])
        self.assertEqual(page["items"][0]["status"],"incomplete")
        self.assertEqual(self.budget.await_args.args[2:],("daily-history",60))

    async def test_reconstruct_old_and_quick_steps_and_live_review(self):
        miss = variant_for(OLD,0,start=0)
        second = variant_for(OLD,2)
        await self.seed(OLD, [[(miss,False,"same_prefix"),(miss,False,None),(second,False,None),(second,True,None)],
                              [(0,True,None)],[(daily_quick.BASE,True,None)]])
        await self.seed(TODAY, [[(variant_for(TODAY,0),False,"same_prefix")]])
        recent = await self.read()
        self.assertEqual(len(recent["items"]),1)
        open_item = recent["items"][0]
        self.assertEqual(open_item["status"],"open")
        self.assertTrue(open_item["locked"])
        self.assertFalse(open_item["worked"] or open_item["reminder"] or open_item["review"])
        page = await self.read("?day="+OLD.isoformat())
        self.assertEqual([d["completed"] for d in page["days"]],[0,3])
        self.assertEqual([i["status"] for i in page["items"]],["replaced","passed","passed","passed"])
        a,b,c,_ = page["items"]
        self.assertEqual((a["skill"],b["skill"],b["attempts"]),(0,2,2))
        self.assertEqual(a["reminder"]["code"],"same_prefix")
        self.assertEqual(a["review"]["source_day"],TODAY.isoformat())
        self.assertEqual(a["review"]["status"],"waiting")
        self.assertEqual(b["review"]["status"],"due")
        for entry, variant in ((a,miss),(b,second),(c,0)):
            q = daily_path.item_for(*OWNER, OLD, entry["topic"], variant)
            self.assertEqual((entry["prompt"],entry["options"],entry["worked"]),
                             (q.prompt,list(q.options),q.explanation))
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_recall_checks"),0)

    async def test_duplicate_stem_cannot_disclose_teacher_task_or_unresolved_daily(self):
        task = quick_check_items.item_for(*OWNER,1,0,0)
        prior = variant_for(OLD,0,prompt=task.prompt)
        await self.seed(OLD, [[(prior,False,"same_prefix"),(prior,True,None)]])
        query = "?day="+OLD.isoformat()
        self.assertTrue((await self.read(query))["items"][0]["worked"])
        await self.db.execute("""INSERT INTO school_quick_checks
            (tenant_id,learner_id,teacher_id,id,batch,request_id,unit,step,variant)
            VALUES ($1,$2,'teacher',$3,$4,$5,1,0,0)""",*OWNER,uuid4(),uuid4(),uuid4())
        protected = (await self.read(query))["items"][0]
        self.assertTrue(protected["locked"])
        self.assertFalse(protected["worked"] or protected["reminder"] or protected["review"])
        await self.db.execute("UPDATE school_quick_checks SET cancelled_at=clock_timestamp()")
        await self.seed(TODAY,[[(variant_for(TODAY,0,prompt=task.prompt),False,"same_prefix")]])
        self.assertEqual(protected,(await self.read(query))["items"][0])

    async def test_replacement_is_protected_before_its_first_attempt(self):
        last = dict(variant=daily_quick.BASE, attempt=2, correct=False)
        variant, live = daily_path._current(*OWNER, TODAY, TOPICS[0], last, quick=True)
        skill = daily_items.skill_for(TOPICS[0], daily_path.item_seed(*OWNER,TODAY,TOPICS[0],variant))
        prior = variant_for(OLD, skill, prompt=live.prompt)
        await self.seed(OLD, [[(prior,True,None)]])
        await self.seed(TODAY, [[(last["variant"],False,None)]*2])
        query = "?day="+OLD.isoformat()
        hidden = (await self.read(query))["items"][0]
        self.assertTrue(hidden["locked"])
        self.assertIsNone(hidden["worked"])
        # Only the previously attempted item belongs in today's history.
        today = (await self.read())["items"]
        self.assertEqual(len(today),1)
        self.assertNotEqual(today[0]["prompt"],live.prompt)
        self.assertTrue(today[0]["worked"])
        with patch.object(daily_path, "_current", side_effect=HTTPException(503)):
            self.assertEqual((await self.read(query))["items"][0]["worked"],live.explanation)
        await self.db.execute("""INSERT INTO school_daily_checks
            (tenant_id,learner_id,day,request_id,step_index,attempt,variant,correct,answer_digest)
            VALUES($1,$2,$3,$4,0,3,$5,true,$6)""",*OWNER,TODAY,uuid4(),variant,bytes(32))
        self.assertEqual((await self.read(query))["items"][0]["worked"],live.explanation)

    async def test_saved_plan_protects_unattempted_next_and_locked_steps(self):
        # Same stems as today's opening step and both versions of its last step.
        await self.seed(OLD, [[(687,True,None)],[(0,True,None)],
                              [(24,False,None),(24,False,None),(daily_quick.BASE+112,True,None)]])
        await self.seed(TODAY, [])
        query = "?day="+OLD.isoformat()
        old = (await self.read(query))["items"]
        for position, step, quick in ((0,0,True),(2,2,False),(3,2,True)):
            _, live = daily_path._current(*OWNER, TODAY, TOPICS[step], None, quick=quick)
            self.assertEqual(old[position]["prompt"], live.prompt)
            self.assertTrue(old[position]["locked"])
            self.assertIsNone(old[position]["worked"])
        self.assertEqual((await self.read("?day="+TODAY.isoformat()))["items"],[])
        for step in range(3):
            await self.db.execute("""INSERT INTO school_daily_checks
                (tenant_id,learner_id,day,request_id,step_index,attempt,variant,correct,answer_digest)
                VALUES($1,$2,$3,$4,$5,1,$6,true,$7)""",*OWNER,TODAY,uuid4(),step,daily_quick.BASE,bytes(32))
            prior = (await self.read(query))["items"]
            self.assertTrue(prior[0]["worked"])
            self.assertEqual([i["locked"] for i in prior[2:]], [step<2]*2)
        self.assertTrue(all(i["worked"] for i in prior))

    async def test_paged_retries_recover_all_rounds_and_limit_source_scan(self):
        misses = [(daily_quick.BASE+v,False,None) for v in range(19) for _ in range(2)]
        await self.seed(OLD,[misses,[(0,True,None)]])
        with patch.object(daily_history,"SOURCE_LIMIT",1):
            first = await self.read()
        self.assertEqual(first["earlier"],[dict(step_index=0,before_round=12,remaining=11)])
        self.assertTrue(any(i.get("review_unavailable") and i["review"] is None for i in first["items"]))
        seen = [i["round"] for i in first["items"] if i["step_index"]==0]
        while first["earlier"]:
            cursor = first["earlier"][0]["before_round"]
            first = await self.read(f"?day={OLD}&step=0&before_round={cursor}")
            self.assertLessEqual(len(first["items"]),8)
            self.assertTrue(all(i["step_index"]==0 for i in first["items"]))
            seen = [i["round"] for i in first["items"]] + seen
        self.assertEqual(seen,list(range(1,20)))
        self.assertEqual(first["omitted"],0)
