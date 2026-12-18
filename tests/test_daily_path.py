"""Synthetic students only. Run each case in a separate local PostgreSQL schema."""
import asyncio
import json
from datetime import date, timedelta
import os
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
from fastapi import FastAPI, HTTPException, Request
import httpx

import daily_coach
import daily_items
import daily_path
import learning_links
import part_marks
from production_store import migrate, import_questions
from revision import save_snapshot
import study_growth


class DailyOrder(unittest.TestCase):
    def test_two_personal_slots_keep_order_and_exclude_pending_foundations(self):
        pending={daily_items.TOPICS[0],"Stack"}
        practice=SimpleNamespace(plan=SimpleNamespace(waiting=pending),weak={},
            candidate=lambda t,*_: ((0,date.min,(),t),"小问巩固") if t=="Arrays" else None)
        wrong={"Stack":date(2026,12,16),"Records":date(2026,12,15)}
        plan=daily_coach.select(practice,{}, {},wrong,{})
        self.assertEqual(plan["topics"],[daily_items.TOPICS[1],"Records","Arrays"])
        self.assertEqual(plan["reasons"],["初次练习","最近的挑战答错过","小问巩固"])
        pending.update(daily_items.TOPICS)
        plan=daily_coach.select(practice,{}, {},wrong,{})
        self.assertEqual(plan["topics"][:2],["Records","Arrays"])
        self.assertEqual(len(set(plan["topics"])),3)
        self.assertTrue(pending.isdisjoint(plan["topics"]))


class DailyPath(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        uri = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        if (uri.hostname not in ("127.0.0.1","localhost","::1") or uri.query
                or uri.path!="/cs_validation_v023"):
            self.skipTest("Requires local validation database")
        schema = "daily_" + uuid4().hex
        self.db = await asyncpg.connect(uri.geturl())
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA "+schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA "+schema+" CASCADE")
        await self.db.execute("SET search_path TO "+schema)
        await migrate(self.db)
        await migrate(self.db)
        app = FastAPI()
        app.state.pool = await asyncpg.create_pool(uri.geturl(), min_size=1,max_size=5,
                                                  server_settings={"search_path":schema})
        self.addAsyncCleanup(app.state.pool.close)

        async def student(request: Request):
            user = request.headers.get("fixture")
            if user=="teacher":
                raise HTTPException(403)
            return dict(tenant_id="outside" if user=="outside" else "class-a",
                        subject_id="peer" if user=="peer" else "learner")

        app.include_router(daily_path.routes(student,None,AsyncMock()))
        app.include_router(study_growth.routes(student,None,AsyncMock()))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),base_url="http://localhost",trust_env=False))
        self.today = await self.db.fetchval(daily_path.TODAY_SQL)

    async def read(self, who="self", status=200):
        response = await self.client.get("/v1/daily-path",headers={"fixture":who})
        self.assertEqual(response.status_code,status)
        for field in ("learner","class-a","answer","variant","explanation","seed"):
            self.assertNotIn('"'+field+'"',response.text)
        return response.json()

    async def send(self, data, status=200, who="self"):
        response = await self.client.post("/v1/daily-path/check",json=data,headers={"fixture":who})
        self.assertEqual(response.status_code,status,response.text[:100])
        return response.json()

    async def xp(self, who="self"):
        return (await self.client.get("/v1/study-growth",headers={"fixture":who})).json()["today_xp"]

    async def guided(self,who="self"):
        r=await self.client.get("/v1/daily-path?guided=true&learner_id=learner",headers={"fixture":who})
        self.assertEqual(r.status_code,200)
        for field in ("private-","learner_id","reviewer","answer","variant","feedback","fingerprint","seed"):
            self.assertNotIn(field,r.text)
        data=r.json()
        self.assertEqual([s["topic"] for s in data["steps"]],[s["topic"] for s in data["guide"]])
        return data

    async def exam(self,qid="9618_s23_21_q3"):
        self.qid=qid
        self.caps={"(a)(i)":3,"(a)(ii)":4,"(b)":2}
        self.enterContext(patch.object(part_marks,"limits",return_value=self.caps))
        paper=int(qid.split("_")[2][0])
        await import_questions(self.db,[dict(id=self.qid,topic="Chapter 1" if paper==1 else "Chapter 10",paper=paper,max_marks=9,
                                        prompt="private-question",rubric="private-rubric")])

    async def attempt(self, *, ai=False):
        key=uuid4()
        grant=None
        if ai:
            grant=await self.db.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
                VALUES('class-a','learner','grading') RETURNING grant_version""")
        await self.db.execute("""INSERT INTO school_attempts(id,tenant_id,learner_id,question_id,request_id,
                answer,ai_grading_consent,ai_grading_grant_version) VALUES($1,'class-a','learner',$2,$3,
                'private-attempt',$4,$5)""",key,self.qid,uuid4(),ai,grant)
        if ai:
            result=dict(assessor="openai_responses_rubric_v2",validation_code="ok",suggested_score=8,
                learner=dict(score=8,feedback="private-AI",points=[
                    dict(part=k,awarded=v,feedback="private-quote") for k,v in zip(self.caps,[2,4,2])]))
            await self.db.execute("INSERT INTO school_jobs(attempt_id,state,result) VALUES($1,'complete',$2)",key,json.dumps(result))
        return key

    async def teacher(self,key,scores,rev=1):
        await self.db.execute("""INSERT INTO school_reviews(attempt_id,reviewer,revision,score,part_scores,feedback)
            VALUES($1,'private-name',$2,8,$3,'private-review')""",key,rev,
            json.dumps(dict(zip(self.caps,scores))) if scores else None)

    async def test_revoke_first_chapter_loss_rejects_stale_first_step(self):
        # The bitmap question has the same part labels as the programming fixture.
        await self.exam("9618_w24_12_q7")
        await self.attempt(ai=True)
        first=await self.guided()
        self.assertEqual(first["steps"][0]["topic"],"图像表示")
        self.assertEqual(first["guide"][0]["paper"]["point"]["source"],"ai")
        await self.db.execute("DELETE FROM school_ai_permissions")
        await self.send(self.payload(first),409)
        updated=await self.guided()
        self.assertEqual(updated["steps"][0]["topic"],daily_items.TOPICS[0])
        self.assertNotIn("图像表示",[x["topic"] for x in updated["steps"]])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_daily_paths"),0)
        self.assertEqual(await self.xp(),0)

    async def test_guided_current_real_scores_revoke_and_revise_without_changing_receipt(self):
        await self.exam()
        key=await self.attempt(ai=True)
        first=await self.guided()
        self.assertEqual(first["guide"][0]["chapter"],1)
        step=first["guide"][1]
        self.assertEqual((step["topic"],step["chapter"],step["paper"]["point"]),
                         ("Records",10,dict(part="(a)(i)",score=2,max_marks=3,source="ai")))
        self.assertEqual((await self.guided("peer"))["steps"][0]["topic"],daily_items.TOPICS[0])
        self.assertEqual((await self.guided("outside"))["steps"][0]["topic"],daily_items.TOPICS[0])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_daily_paths"),0)
        await self.db.execute("DELETE FROM school_ai_permissions")
        # An unstarted page from the previous release could show Records first.
        await self.send(dict(self.payload(first,1),index=0),409)
        self.assertNotIn("Records",[s["topic"] for s in (await self.guided())["steps"]])
        await self.teacher(key,[3,3,2])
        view=await self.guided()
        self.assertEqual(view["guide"][0]["chapter"],1)
        self.assertEqual(view["guide"][1]["topic"],"Arrays")
        self.assertEqual(view["steps"][1]["reason"],"小问巩固")
        self.assertEqual(view["guide"][1]["paper"]["point"]["source"],"teacher")
        self.assertEqual(await self.xp(),10)  # The existing graded paper already earned its credit.
        warmup=await self.send(self.payload(view))
        self.assertTrue(warmup["correct"])
        form=self.payload(warmup["path"],1)
        receipt=await self.send(form)
        self.assertNotIn("guide",receipt["path"])
        await self.teacher(key,None,2)
        latest=await self.guided()
        self.assertEqual(latest["steps"],receipt["path"]["steps"])
        self.assertNotIn("point",latest["guide"][1]["paper"])
        await self.attempt()
        self.assertIsNone((await self.guided())["guide"][1]["paper"])
        self.assertEqual(await self.send(form),receipt)
        self.assertEqual(await self.xp(),16)  # Warm-up and Arrays, no credit for replays.
        stored=await self.db.fetchval("SELECT array_to_string(reasons,',') FROM school_daily_paths")
        self.assertNotIn(self.qid,stored)
        self.assertNotIn("3/4",stored)

    async def test_revisit_heat_cooldown_and_chapter_one_daily(self):
        await self.exam()
        record=dict(id="mine",question_id=self.qid,part="Q3(a)(i)",score="0/3",note="private-note")
        await save_snapshot(self.db,"class-a","learner",dict(records=[dict(provisional=False,items=[record])],topics=[]))
        path=await self.guided()
        self.assertEqual(path["guide"][0]["chapter"],1)
        self.assertEqual(path["guide"][1]["topic"],"Records")
        self.assertEqual(path["guide"][1]["paper"]["point"]["source"],"history")
        await self.db.execute("""INSERT INTO school_revision_notes(tenant_id,learner_id,item,revisited)
             VALUES('class-a','learner','mine',true)""")
        self.assertNotIn("Records",[s["topic"] for s in (await self.guided())["steps"]])
        await self.db.execute("UPDATE school_revision_notes SET revisited=false")
        warmup=await self.send(self.payload(path))
        await self.send(self.payload(warmup["path"],1))
        for n in (1,2,3):
            with self.tomorrow(n):
                view=await self.guided()
                topics=[s["topic"] for s in view["steps"]]
                self.assertIn(topics[0],daily_items.TOPICS)
                self.assertEqual("Records" in topics,n==3)
                if n==3:
                    self.assertEqual(topics[1],"Records")
                    self.assertEqual(view["guide"][1]["previous"],dict(day=str(self.today),first_correct=True))
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"),0)

    async def test_expand_only_after_six_foundations_and_keep_chapter_one(self):
        used=set()
        for n in range(3):
            with self.tomorrow(n):
                view=await self.guided()
                self.assertEqual(view["guide"][0]["chapter"],1)
                topics={q["topic"] for q in view["steps"]}
                self.assertEqual(len(topics),3)
                if n<2:
                    used.update(topics)
                    for i in range(3):
                        view=(await self.send(self.payload(view,i)))["path"]
                else:
                    self.assertEqual(used,set(daily_items.TOPICS))
                    self.assertEqual(len(topics&used),1)
        self.assertTrue(set(daily_items.PRACTICE_TOPICS)<=set(learning_links.LINKS))
        self.assertEqual({learning_links.CHAPTERS[t] for t in daily_items.PRACTICE_TOPICS},set(range(1,13)))

    def payload(self, path, index=0, variant=0, wrong=False):
        step = path["steps"][index]
        item = daily_path.item_for("class-a","learner",path["day"],step["topic"],variant)
        self.assertEqual(step["prompt"],item.prompt)
        answer = item.answer
        if wrong:
            answer = answer[:-1] + ("1" if answer[-1]=="0" else "0")
            self.assertFalse(daily_items.check(item,answer))
        return dict(day=path["day"],index=index,topic=step["topic"],tries=step["tries"],
                    request_id=str(uuid4()),answer=answer)

    async def test_existing_personal_first_plan_continues_and_replays_in_original_order(self):
        topics=["Arrays",*daily_items.TOPICS[:2]]
        reasons=["小问巩固","初次练习","间隔复习"]
        with patch.object(daily_coach,"select",return_value=dict(topics=topics,reasons=reasons)):
            old=await self.read()
            original=self.payload(old)
            receipt=await self.send(original)
        latest=await self.guided()
        self.assertEqual([s["topic"] for s in latest["steps"]],topics)
        self.assertEqual([s["reason"] for s in latest["steps"]],reasons)
        self.assertEqual(latest["steps"][1]["status"],"next")
        second=await self.send(self.payload(latest,1))
        self.assertEqual(second["path"]["completed"],2)
        self.assertEqual(await self.send(original),receipt)
        self.assertEqual(await self.read(),second["path"])
        self.assertEqual(await self.xp(),6)

    async def test_restored_daily_plan_without_checks_accepts_first_answer(self):
        path=await self.read()
        await self.db.execute("""INSERT INTO school_daily_paths(tenant_id,learner_id,day,topics,reasons)
            VALUES('class-a','learner',$1,$2,$3)""",self.today,
            [s["topic"] for s in path["steps"]],[s["reason"] for s in path["steps"]])
        payload=self.payload(path)
        first=await self.send(payload)
        self.assertTrue(first["correct"])
        self.assertEqual(await self.send(payload),first)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_daily_paths"),1)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_daily_checks"),1)

    async def test_same_prefix_persists_for_the_owner_and_replays(self):
        from random import Random
        item=daily_items._numbers(Random(71),0)
        with patch.object(daily_path,"item_for",return_value=item):
            path=await self.read()
            payload=self.payload(path)
            wrong=dict(payload,answer="０")
            receipt=await self.send(wrong)
            guide=receipt["guide"]
            self.assertEqual(guide["code"],"same_prefix")
            self.assertEqual((await self.guided())["steps"][0]["guide"],guide)
            for who in ("peer","outside"):
                self.assertNotIn("guide",(await self.read(who))["steps"][0])
            self.assertEqual(await self.xp(),0)
            passed=await self.send(self.payload(receipt["path"]))
            self.assertNotIn("guide",passed)
            self.assertNotIn("guide",passed["path"]["steps"][0])
            self.assertEqual(await self.send(wrong),receipt)
            self.assertNotIn("guide",(await self.read())["steps"][0])
            self.assertEqual(await self.xp(),3)

    async def mark(self, key="ch1-23", stage=0):
        await self.db.execute("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            VALUES('class-a','learner',$1,$2,$3,$4,$3,0)""",uuid4(),key,self.today,stage)

    def tomorrow(self, days=1):
        return patch.object(daily_path,"TODAY_SQL",f"SELECT DATE '{self.today+timedelta(days=days)}'")

    async def test_readonly_cold_start_invalid_format_and_stale_plan(self):
        path = await self.read()
        self.assertEqual(date.fromisoformat(path["day"]),self.today)
        self.assertEqual(path["steps"][0]["topic"],daily_items.TOPICS[0])
        self.assertEqual(len({s["topic"] for s in path["steps"]}),3)
        self.assertEqual([s["status"] for s in path["steps"]],["next","locked","locked"])
        self.assertTrue(all(s["worked"] is None for s in path["steps"]))
        body = self.payload(path)
        await self.read("teacher",403)
        await self.send(body,403,"teacher")
        for extra in (dict(answer="???"),dict(answer=""),dict(index=True),dict(tries=-1),
                      dict(tenant_id="outside"),dict(correct=True),dict(day=1234)):
            await self.send(dict(body,**extra),422)
        await self.send(self.payload(path,1),409)
        await self.send(dict(body,tries=1),409)
        await self.mark()
        await self.send(body,409)
        self.assertEqual((await self.read())["steps"][0]["topic"],daily_items.TOPICS[-1])
        await self.mark(stage=1)
        self.assertEqual((await self.read())["steps"][0]["topic"],daily_items.TOPICS[0])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_daily_paths"),0)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_daily_checks"),0)

    async def test_atomic_completion_replay_and_identity_boundaries(self):
        path = await self.read()
        body = self.payload(path)
        results = await asyncio.gather(*(self.send(body) for _ in range(5)))
        first = results[0]
        self.assertTrue(all(r==first for r in results))
        self.assertTrue(first["correct"] and first["explanation"])
        self.assertEqual(await self.xp(),3)
        await self.send(dict(body,answer="other"),409)
        await self.send(dict(body,request_id=str(uuid4())),409)
        path = first["path"]
        for i in (1,2):
            result = await self.send(self.payload(path,i))
            path = result["path"]
        self.assertTrue(path["finished"])
        self.assertEqual(path["completed"],3)
        self.assertTrue(all(s["status"]=="passed" for s in path["steps"]))
        self.assertTrue(all(s["worked"] for s in path["steps"]))
        self.assertEqual(await self.send(body),first)
        self.assertEqual(await self.read(),path)
        self.assertEqual(await self.xp(),9)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_daily_checks"),3)
        for who in ("peer","outside"):
            self.assertEqual((await self.read(who))["completed"],0)
            self.assertEqual(await self.xp(who),0)
            await self.send(self.payload(path,1),409,who)
        with self.tomorrow():
            await self.send(body,409)
            fresh = await self.read()
            self.assertEqual(fresh["completed"],0)
            self.assertFalse({s["topic"] for s in path["steps"]} & {s["topic"] for s in fresh["steps"]})
            await self.send(dict(self.payload(fresh),request_id=body["request_id"]),409)

    async def test_second_mistake_replaces_problem_and_locks_plan(self):
        path = await self.read()
        wrong = self.payload(path,wrong=True)
        first = await self.send(wrong)
        self.assertFalse(first["correct"])
        self.assertTrue(first["hint"])
        self.assertIsNone(first["explanation"])
        await self.mark()
        self.assertEqual(await self.read(),first["path"])
        self.assertEqual(first["path"]["steps"][0]["hint"],first["hint"])
        await self.send(dict(wrong,request_id=str(uuid4())),409)
        second = await self.send(self.payload(first["path"],wrong=True))
        self.assertTrue(second["explanation"])
        self.assertEqual(second["path"]["completed"],0)
        self.assertEqual(await self.xp(),0)
        old, new = path["steps"][0],second["path"]["steps"][0]
        self.assertIsNone(new["hint"])
        self.assertIsNone(new["worked"])
        self.assertEqual((new["topic"],new["tries"]),(old["topic"],2))
        self.assertNotEqual(old["prompt"],new["prompt"])
        self.assertEqual((await self.read()),second["path"])
        self.assertEqual(await self.send(wrong),first)
        variant = next(v for v in range(1,65) if daily_path.item_for(
            "class-a","learner",path["day"],new["topic"],v).prompt==new["prompt"])
        right = self.payload(second["path"],variant=variant)
        self.assertNotEqual(right["answer"],self.payload(path)["answer"])
        passed = await self.send(right)
        self.assertTrue(passed["correct"])
        reviewed = (await self.read())["steps"][0]
        self.assertEqual(reviewed["prompt"],new["prompt"])
        self.assertEqual(reviewed["worked"],passed["explanation"])
        self.assertNotEqual(reviewed["worked"],second["explanation"])
        self.assertEqual(await self.xp(),3)
        with self.tomorrow():
            tomorrow = await self.read()
            topics = [s["topic"] for s in tomorrow["steps"]]
            self.assertEqual(topics[:2],[old["topic"],daily_items.TOPICS[-1]])
            self.assertIn("错",tomorrow["steps"][0]["reason"])
            self.assertIn("闪卡",tomorrow["steps"][1]["reason"])
            await self.send(self.payload(tomorrow))
        with self.tomorrow(2):
            self.assertNotIn(old["topic"],[s["topic"] for s in (await self.read())["steps"]])

    async def test_shared_daily_cap_and_only_visible_class_cards(self):
        key = uuid4()
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,title,body,topic,state)
            VALUES('class-a',$1,'peer',$2,$3,'flashcard','Test card','Example',$4,'published')""",
            key,uuid4(),b"example",daily_items.TOPICS[-1])
        await self.mark(str(key))
        self.assertEqual((await self.read())["steps"][0]["topic"],daily_items.TOPICS[-1])
        await self.db.execute("UPDATE school_community_posts SET state='reported' WHERE id=$1",key)
        self.assertEqual((await self.read())["steps"][0]["topic"],daily_items.TOPICS[0])
        await self.db.execute("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            SELECT 'class-a','learner',gen_random_uuid(),gen_random_uuid()::text,$1,1,$1,2
            FROM generate_series(1,49)""",self.today)
        self.assertEqual(await self.xp(),98)
        await self.send(self.payload(await self.read()))
        self.assertEqual(await self.xp(),100)
