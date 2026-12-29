"""Private growth regression on synthetic students only, with no live service calls."""
import asyncio
from datetime import date, datetime, timedelta
import json
import os
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
from fastapi import FastAPI, HTTPException, Request
import httpx

import study_growth as growth
from community import CARD_LIMIT
from production_store import migrate, import_questions


class Rules(unittest.TestCase):
    def test_calendar_streak_grace_and_persistent_badge(self):
        today = date(2026, 1, 3)
        def summary(*ages):
            return growth._summary([
                dict(day=today-timedelta(days=i),xp=2,practiced=0,improved=0,reviewed=1)
                for i in ages], today)
        self.assertEqual(summary()["streak"], 0)
        self.assertEqual(summary(3,2,1)["streak"], 3)
        self.assertEqual(summary(4,3,2)["streak"], 0)
        self.assertTrue(summary(4,3,2)["badges"][3]["earned"])
        self.assertEqual(summary(3,1,0)["streak"], 2)
        self.assertEqual(summary(0)["today_xp"], 2)

    def test_rolling_consistency_crosses_month_leap_and_gap(self):
        # Wednesday 2028-03-01; the 28-day window reaches back to 2028-02-03.
        today = date(2028, 3, 1)
        days = [today, date(2028, 2, 29), date(2028, 2, 3), date(2028, 2, 2),
                today+timedelta(days=2)]
        cal = growth.calendar(days, today)
        self.assertEqual((cal["last28"], cal["week_done"], cal["total_days"]), (3, 2, 4))
        self.assertEqual(cal["week_goal"], 5)
        # Returning after a gap: rolling count and history survive, no reset.
        back = growth.calendar([date(2028, 2, 20), date(2028, 2, 22)], today)
        self.assertEqual((back["last28"], back["streak"], back["days_since_last"]), (2, 0, 8))
        # A make-up activity row for yesterday counts like any study day.
        made_up = growth.calendar([date(2028, 2, 28), date(2028, 2, 29)], today)
        self.assertEqual((made_up["last28"], made_up["week_done"]), (2, 2))
        summary = growth._summary([
            dict(day=d, xp=2, practiced=0, improved=0, reviewed=1)
            for d in (today, date(2028, 2, 29), date(2028, 2, 2))], today)
        self.assertEqual((summary["last28"], summary["week_done"], summary["total_days"]), (2, 2, 3))

    def test_due_dates_and_early_review(self):
        today = date(2026,1,1)
        self.assertEqual(growth._iso(today), "2026-01-01T00:00:00+08:00")
        prev = None
        for interval in (1,3,7,14,30,30):
            stage, due = growth._schedule(prev,today,True)
            self.assertEqual((due-today).days, interval)
            prev = dict(stage=stage, due_on=due)
            self.assertEqual(growth._schedule(prev,today,True), (stage,due))
            self.assertEqual(growth._schedule(prev,today,False), (0,today))
            today = due


class GrowthInPostgres(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        uri = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        if (uri.path!="/cs_validation_v023" or uri.query or
                uri.hostname not in ("127.0.0.1","localhost","::1")):
            self.skipTest("Requires the local validation database")
        schema = "growth_" + uuid4().hex
        conn = await asyncpg.connect(uri.geturl())
        self.addAsyncCleanup(conn.close)
        await conn.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(conn.execute, "DROP SCHEMA "+schema+" CASCADE")
        await conn.execute("SET search_path TO "+schema)
        await migrate(conn)
        await import_questions(conn, [
            dict(id=f"9618_s24_11_q{n}", topic="Example", max_marks=8, paper=1,
                 prompt=f"Private question {n}",rubric="Private rubric") for n in range(1,11)])
        self.db = conn
        self.grant = await conn.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES ('tenant','learner','grading') RETURNING grant_version""")
        self.seq = 0
        self.uri = "/v1/study-growth"
        app = FastAPI()
        app.state.pool = await asyncpg.create_pool(uri.geturl(), min_size=1,max_size=5,
                                                  server_settings={"search_path":schema})
        self.addAsyncCleanup(app.state.pool.close)

        async def student(request: Request):
            role = request.headers.get("fixture")
            if role=="teacher":
                raise HTTPException(403)
            return dict(tenant_id="outside" if role=="outside" else "tenant",
                        subject_id="peer" if role=="peer" else "learner")

        app.include_router(growth.routes(student, None, AsyncMock()))
        import card_path
        app.include_router(card_path.routes(student, AsyncMock()))
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                        base_url="http://localhost",trust_env=False)
        self.addAsyncCleanup(self.client.aclose)

    async def get(self, who="self"):
        res = await self.client.get(self.uri,headers={"fixture":who})
        self.assertEqual(res.status_code,200)
        self.assertNotIn("Private",res.text)
        return res.json()

    async def week(self, who="self"):
        with patch.object(growth, "fetch_cards", side_effect=AssertionError("Unexpected deck read")):
            res = await self.client.get("/v1/study-week", headers={"fixture":who},
                                        params={"tenant_id":"tenant", "learner_id":"learner"})
        self.assertEqual(res.status_code, 200)
        for value in ("Private", "9618_", "ch1-", "learner", "tenant", '"answer"', '"body"', '"prompt"'):
            self.assertNotIn(value, res.text)
        week = res.json()
        self.assertEqual(set(week), {"xp","today_xp","daily_limit","streak","badges","last28","week_done",
                                     "week_goal","total_days",
                                     "days","week_xp","active_days","due_review","due_new"})
        self.assertEqual(len(week["days"]), 7)
        for d in week["days"]:
            self.assertEqual(set(d), {"day","xp","questions","improved","daily","cards"})
        full = await self.get(who)
        for field in ("xp","today_xp","daily_limit","streak","badges","last28","week_done","total_days"):
            self.assertEqual(week[field], full[field])
        self.assertEqual(week["due_new"],sum(c["due_at"] is None for c in full["cards"]))
        self.assertEqual(week["due_review"],sum(c["due_at"] is not None and c["due"] for c in full["cards"]))
        return week

    async def check(self, n=1, known=True, rid=None, status=200, **extra):
        key = f"ch1-{n:02d}" if isinstance(n,int) else n
        form = dict(request_id=str(rid or uuid4()),known=known,**extra)
        res = await self.client.post(f"{self.uri}/cards/{key}",json=form)
        self.assertEqual(res.status_code,status,res.text[:100])
        return res.json()

    async def mark(self, n, *, teacher=None, ai=None, instant=None):
        self.seq += 1
        aid = uuid4()
        await self.db.execute("""INSERT INTO school_attempts(
            id,tenant_id,learner_id,question_id,request_id,answer,ai_grading_consent,
            ai_grading_grant_version,created_at)
            VALUES($1,'tenant','learner',$2,$3,'Private answer',$4,$5,
            coalesce($7::timestamptz,(date_trunc('day',now() AT TIME ZONE 'Asia/Shanghai')
                +$6*interval '1 second') AT TIME ZONE 'Asia/Shanghai'))""",
            aid,f"9618_s24_11_q{n}",uuid4(),ai is not None,self.grant,self.seq,instant)
        if teacher is not None:
            await self.db.execute("""INSERT INTO school_reviews(attempt_id,reviewer,score,feedback,revision)
                VALUES($1,'examiner',$2,'Private note',1)""",aid,teacher)
        if ai is not None:
            result = dict(assessor="openai_responses_rubric_v2",validation_code="ok",suggested_score=ai,
                learner=dict(score=ai,feedback="Private AI",points=[dict(part="a",awarded=ai,feedback="Private point")]))
            await self.db.execute("""INSERT INTO school_jobs(attempt_id,state,result)
                VALUES($1,'complete',$2::jsonb)""",aid,json.dumps(result))

    async def test_effective_grade_and_once_only_improvement(self):
        await self.mark(1)
        self.assertEqual((await self.get())["xp"],0)
        await self.mark(1,teacher=0,ai=8)
        await self.mark(1,teacher=2)
        await self.mark(1,teacher=8)
        await self.mark(1,teacher=6)
        await self.mark(2,ai=5)
        report = await self.get()
        self.assertEqual((report["practiced"],report["improved"],report["xp"]),(2,1,25))
        await self.db.execute("UPDATE school_ai_permissions SET grant_version=gen_random_uuid()")
        self.assertEqual((await self.get())["xp"],15)
        for who in ("peer","outside"):
            self.assertEqual((await self.get(who))["xp"],0)

    async def test_empty_week_private_to_learner(self):
        self.assertEqual((await self.client.get("/v1/study-week",headers={"fixture":"teacher"})).status_code,403)
        await self.mark(1, teacher=2)
        await self.check(known=False)
        today = await self.db.fetchval(growth.TODAY_SQL)
        for who in ("peer","outside"):
            week = await self.week(who)
            self.assertEqual((week["week_xp"],week["active_days"],week["due_review"]),(0,0,0))
            self.assertEqual(week["due_new"],len(growth.CARDS))
            self.assertEqual(week["days"],[
                dict(day=(today-timedelta(days=n)).isoformat(),xp=0,questions=0,improved=0,daily=0,cards=0)
                for n in range(6,-1,-1)])

    async def test_week_midnight_retake_without_xp_and_revision(self):
        with patch.object(growth, "TODAY_SQL", "SELECT DATE '2028-01-03'"):
            today = datetime(2028,1,3,tzinfo=growth.LOCAL)
            start = today - timedelta(days=6)
            await self.mark(1,teacher=2,instant=start-timedelta(seconds=1))
            await self.mark(1,teacher=2,instant=start)
            await self.mark(1,teacher=4,instant=start+timedelta(days=1))
            await self.mark(1,teacher=7,instant=start+timedelta(days=1,seconds=1))
            await self.mark(1,teacher=8,instant=start+timedelta(days=2))
            await self.mark(2,ai=6,instant=today-timedelta(seconds=1))
            await self.mark(3,teacher=0,instant=today)
            await self.mark(2,instant=today+timedelta(seconds=1))
            await self.check(1,known=False)
            await self.check(1,known=False)
            await self.check(2,known=True)
            await self.db.execute("""INSERT INTO school_daily_paths VALUES(
                'tenant','learner',$1,$2,$3)""",today.date(),["A","B","C"],["Private"]*3)
            for step, attempt, correct in ((0,1,False),(0,2,True),(1,1,True)):
                await self.db.execute("""INSERT INTO school_daily_checks(
                    tenant_id,learner_id,day,request_id,step_index,attempt,correct,variant,answer_digest)
                    VALUES('tenant','learner',$1,$2,$3,$4,$5,0,$6)""",
                    today.date(),uuid4(),step,attempt,correct,b"x"*32)
            week = await self.week()
            self.assertEqual((week["xp"],week["week_xp"],week["active_days"],week["streak"]),(45,35,3,2))
            self.assertEqual((week["due_review"],week["due_new"]),(1,len(growth.CARDS)-2))
            self.assertEqual([d["day"] for d in week["days"]],
                             [(start.date()+timedelta(days=n)).isoformat() for n in range(7)])
            self.assertEqual([d["questions"] for d in week["days"]],[1,1,1,0,0,1,1])
            self.assertEqual([d["improved"] for d in week["days"]],[0,1,0,0,0,0,0])
            self.assertEqual([d["xp"] for d in week["days"]],[0,5,0,0,0,10,20])
            self.assertEqual(week["days"][-1],dict(day="2028-01-03",xp=20,questions=1,improved=0,daily=2,cards=2))
            self.assertEqual(await self.week(),week)
            await self.db.execute("DELETE FROM school_ai_permissions")
            revised = await self.week()
            self.assertEqual((revised["week_xp"],revised["active_days"],revised["streak"]),(25,2,1))
            self.assertEqual(revised["days"][-2]["questions"],0)

    async def test_week_daily_log_counts_steps_without_rewarding_misses(self):
        today = date(2028,1,3)
        # A clean day, a replacement followed by a pass, then only misses.
        for age, checks in (
            (2, [(0,1,True), (1,1,True), (2,1,True)]),
            (1, [(0,1,False), (0,2,False), (0,3,True), (1,1,True), (2,1,False)]),
            (0, [(0,1,False), (0,2,False), (0,3,False)]),
        ):
            day = today-timedelta(days=age)
            await self.db.execute("""INSERT INTO school_daily_paths VALUES(
                'tenant','learner',$1,$2,$3)""",day,["A","B","C"],["Private"]*3)
            await self.db.executemany("""INSERT INTO school_daily_checks(
                tenant_id,learner_id,day,request_id,step_index,attempt,correct,variant,answer_digest)
                VALUES('tenant','learner',$1,$2,$3,$4,$5,$6,$7)""",
                [(day,uuid4(),step,attempt,correct,(attempt-1)//2,b"x"*32)
                 for step,attempt,correct in checks])

        async def report(who="self", query="?daily_log=true"):
            res = await self.client.get("/v1/study-week"+query,headers={"fixture":who})
            self.assertEqual(res.status_code,200)
            return res.json()

        with patch.object(growth, "TODAY_SQL", "SELECT DATE '2028-01-03'"):
            original = await report(query="")
            logged = await report()
            self.assertEqual(len(logged["days"]),7)
            self.assertEqual([(d["daily_attempted"],d["daily_first"],d["daily"],d["xp"])
                              for d in logged["days"]],[(0,0,0,0)]*4+[(3,3,3,9),(3,1,2,6),(1,0,0,0)])
            self.assertEqual((logged["week_xp"],logged["today_xp"],logged["active_days"]),(15,0,2))
            self.assertFalse((await self.client.get(self.uri+"?view=checkin")).json()["done"])
            for day in logged["days"]:
                for field in ("daily_attempted","daily_first"):
                    self.assertIs(type(day.pop(field)),int)
                self.assertEqual(set(day),{"day","xp","questions","improved","daily","cards"})
            self.assertEqual(logged,original)
            for who in ("peer","outside"):
                other = await report(who)
                self.assertEqual([(d["daily_attempted"],d["daily_first"],d["daily"],d["xp"])
                                  for d in other["days"]],[(0,0,0,0)]*7)

    async def test_week_keeps_lifetime_streak_and_counts_due_card_once(self):
        today = await self.db.fetchval(growth.TODAY_SQL)
        await self.db.execute("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            SELECT 'tenant','learner',gen_random_uuid(),'ch1-01',$1::date-n,0,$1::date-n,2
            FROM generate_series(8,0,-1) AS n""",today)
        week = await self.week()
        self.assertEqual((week["week_xp"],week["xp"],week["active_days"],week["streak"]),(14,18,7,9))
        self.assertEqual((week["due_review"],week["due_new"]),(1,len(growth.CARDS)-1))
        self.assertTrue(all(d["cards"] == 1 for d in week["days"]))

    async def test_race_replays_isolation_and_explicit_visibility(self):
        rid = uuid4()
        first = await asyncio.gather(*(self.check(rid=rid) for _ in range(5)))
        self.assertTrue(all(item==first[0] and item["xp_awarded"]==2 for item in first))
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_card_checks"),1)
        await self.check(known=False,rid=rid,status=409)
        await self.check(n=2,rid=rid,status=409)
        await self.check(n=str(uuid4()),status=404)
        await self.check(n=99,status=404)
        await self.check(known="yes",status=422)
        await self.check(xp=100,status=422)
        self.assertEqual((await self.client.get(self.uri,headers={"fixture":"teacher"})).status_code,403)
        repeat = await self.check(known=False)
        self.assertEqual((repeat["xp_awarded"],repeat["mastered"]),(0,False))
        self.assertEqual(await self.check(rid=rid), first[0])
        own = await self.get()
        self.assertTrue(own["cards"][0]["due"])
        self.assertEqual((own["xp"],own["reviewed"]),(2,1))
        for who in ("peer","outside"):
            r=await self.get(who)
            self.assertEqual((r["xp"],r["cards"][0]["due_at"]),(0,None))
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"),0)

    async def test_distinct_cards_and_serialized_daily_cap(self):
        for n in range(1,10):
            await self.mark(n,teacher=2)
        await self.mark(1,teacher=6)
        items = await asyncio.gather(*(self.check(n) for n in range(1,11)))
        self.assertEqual(sum(i["xp_awarded"] for i in items),5)
        result=await self.get()
        self.assertEqual((result["xp"],result["today_xp"],result["reviewed"]),(100,100,10))
        self.assertTrue(result["badges"][2]["earned"])
        week = await self.week()
        self.assertEqual(week["week_xp"],100)
        self.assertEqual((week["days"][-1]["questions"],week["days"][-1]["cards"]),(9,10))

    async def test_only_published_cards_from_the_current_class(self):
        key = uuid4()
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,title,body,topic)
            VALUES('tenant',$1,'peer',$2,$3,'flashcard','Synthetic card','Synthetic answer','Example')""",
            key,uuid4(),b"fixture")
        self.assertNotIn(str(key),[card["id"] for card in (await self.get())["cards"]])
        await self.check(str(key),status=404)
        await self.db.execute("UPDATE school_community_posts SET state='published' WHERE id=$1",key)
        response = await self.client.post(f"{self.uri}/cards/{key}",headers={"fixture":"outside"},
            json=dict(request_id=str(uuid4()),known=True))
        self.assertEqual(response.status_code,404)
        self.assertEqual((await self.check(str(key)))["xp_awarded"],2)
        mine = {card["id"]:card for card in (await self.get())["cards"]}
        self.assertTrue(mine[str(key)]["mastered"])
        self.assertFalse(mine[str(key)]["mine"])
        self.assertIsNone(mine[str(key)]["created_at"])
        own = {card["id"]:card for card in (await self.get("peer"))["cards"]}
        self.assertTrue(own[str(key)]["created_at"])
        await self.db.execute("UPDATE school_community_posts SET state='reported' WHERE id=$1",key)
        await self.check(str(key),status=404)
        report = await self.get()
        self.assertNotIn(str(key),json.dumps(report))
        self.assertNotIn("Synthetic answer",json.dumps(report))

    async def test_practice_published_card_beyond_the_deck_limit(self):
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,title,body,topic,state,created_at)
            SELECT 'tenant',gen_random_uuid(),'peer',gen_random_uuid(),int4send(i),
                   'flashcard','Card ' || i,'Answer','Example','published',now()-i*interval '1 second'
            FROM generate_series(1,$1::int) AS i""",CARD_LIMIT+1)
        key = await self.db.fetchval("SELECT id FROM school_community_posts ORDER BY created_at LIMIT 1")
        displayed = [c["id"] for c in (await self.get())["cards"] if not c["starter"]]
        self.assertEqual(len(displayed),CARD_LIMIT)
        self.assertNotIn(str(key),displayed)
        rid = uuid4()
        first, retry = await asyncio.gather(*(self.check(str(key),rid=rid) for _ in range(2)))
        self.assertEqual(first,retry)
        self.assertEqual(first["xp_awarded"],2)
        await self.check(key.hex,status=404)
        await self.check(str(key),rid=rid,known=False,status=409)
        self.assertEqual((await self.check(str(key)))["xp_awarded"],0)
        self.assertEqual((await self.week())["due_new"],len(growth.CARDS)+CARD_LIMIT)
        await self.db.execute("""INSERT INTO school_community_interactions
            (tenant_id,learner_id,item_id,post_id,saved) VALUES('tenant','learner',$1,$2,true)""",str(key),key)
        self.assertEqual((await self.week())["due_new"],len(growth.CARDS)+CARD_LIMIT-1)
        await self.db.execute("UPDATE school_community_interactions SET saved=false WHERE item_id=$1",str(key))
        await self.db.execute("UPDATE school_card_checks SET checked_on=checked_on-1,due_on=due_on-1 WHERE card_id=$1",str(key))
        self.assertEqual((await self.week())["due_review"],1)
        self.assertEqual((await self.client.get("/v1/card-path")).json()["due"],1)
        self.assertEqual((await self.client.get("/v1/card-session")).json()["cards"][0]["id"],str(key))
        await self.db.execute("UPDATE school_community_posts SET state='withdrawn' WHERE id=$1",key)
        self.assertEqual((await self.client.get("/v1/card-path")).json()["due"],0)
        self.assertEqual((await self.week())["due_new"],len(growth.CARDS)+CARD_LIMIT)
        await self.check(str(key),status=404)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_card_checks"),2)

    async def test_published_solutions_are_not_practice_cards(self):
        key = uuid4()
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,question_id,title,body,topic,state)
            VALUES('tenant',$1,'peer',$2,$3,'solution','9618_s24_11_q1','Solution','Steps','Example','published')""",
            key,uuid4(),b"fixture")
        await self.check(str(key),status=404)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_card_checks"),0)

    async def test_due_review_earns_again_without_duplicate_reviewed_count(self):
        today = await self.db.fetchval(growth.TODAY_SQL)
        await self.db.execute("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            VALUES('tenant','learner',$1,'ch1-01',$2::date-1,1,$2,2)""",uuid4(),today)
        self.assertTrue((await self.get())["cards"][0]["due"])
        results = await asyncio.gather(*(self.check() for _ in range(5)))
        self.assertEqual(sum(r["xp_awarded"] for r in results),2)
        self.assertEqual({r["due_at"] for r in results},{growth._iso(today+timedelta(days=3))})
        report = await self.get()
        self.assertEqual((report["xp"],report["reviewed"],report["streak"]),(4,1,2))
