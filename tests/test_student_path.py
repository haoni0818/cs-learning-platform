"""Read-only personal recommendations on a synthetic local PostgreSQL school."""
from datetime import timedelta
import json
import os
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
from fastapi import FastAPI, HTTPException, Request
import httpx

import learning_links
import practice_sets
from production_store import import_questions, migrate
from revision import save_snapshot
import student_path
import part_marks
import skill_progress
import followups
from student_accounts import account_slot


TENANT, OTHER = "private-class","private-second"
ME, PEER = "private-me","private-peer"
Q = {n:f"9618_s24_11_q{n}" for n in range(1,20)}
LINKS = {"数制与单位":(Q[19],Q[1],Q[3]),"数据压缩":(Q[4],Q[5]),
         "Arrays":(Q[6],Q[7]),"Stack":(Q[8],Q[9])}


class StudentPath(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        uri = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL",""))
        if (uri.hostname not in ("127.0.0.1","localhost","::1") or uri.query
                or uri.path!="/cs_validation_v023"):
            self.skipTest("Requires local validation database")
        schema = "student_path_"+uuid4().hex
        self.db = await asyncpg.connect(uri.geturl())
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA "+schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA "+schema+" CASCADE")
        await self.db.execute("SET search_path TO "+schema)
        await migrate(self.db)
        await import_questions(self.db,[dict(id=Q[n],topic="Chapter 1 · private-label" if n<=5 else "Chapter 10",
            prompt="private-prompt",rubric="private-rubric",max_marks=10) for n in range(1,18)])
        for tenant,student in ((TENANT,ME),(TENANT,PEER),(OTHER,ME)):
            await save_snapshot(self.db,tenant,student,dict(records=[],topics=[]))
        self.today = await self.db.fetchval("SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date")
        self.enterContext(patch.multiple(learning_links,LINKS=LINKS,FAMILY={Q[2]:Q[1]},
                                       FOCUS={("数制与单位",Q[3]):"第 (b) 小题"}))
        self.app = app = FastAPI()
        app.state.pool = await asyncpg.create_pool(uri.geturl(),min_size=1,max_size=4,
                                                  server_settings={"search_path":schema})
        self.addAsyncCleanup(app.state.pool.close)

        async def student(request: Request):
            user = request.headers["fixture-user"]
            if user=="teacher":
                raise HTTPException(403)
            return dict(tenant_id=request.headers["fixture-group"],subject_id=user)

        app.include_router(student_path.routes(student,None,AsyncMock()))
        app.include_router(skill_progress.routes(student,student,AsyncMock()))
        import exam_badges
        app.include_router(exam_badges.routes(student,AsyncMock()))
        import study_growth
        import card_path
        app.include_router(study_growth.routes(student,None,AsyncMock()))
        app.include_router(card_path.routes(student,AsyncMock()))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),base_url="http://localhost",trust_env=False))

    async def get(self, student=ME, tenant=TENANT, status=200):
        result = await self.client.get("/v1/student-path",params={"learner_id":PEER,"tenant_id":OTHER},
                                       headers={"fixture-user":student,"fixture-group":tenant})
        self.assertEqual(result.status_code,status,result.text[:120])
        for field in ("private-","teacher_id","learner_id","tenant_id","answer","rubric","prompt"):
            self.assertNotIn(field,result.text)
        data = result.json()
        if status==200:
            all_ids = [i["question_id"] for i in data["items"]+data["waiting"]]
            self.assertEqual(len(all_ids),len(set(all_ids)))
            self.assertNotIn(Q[19],all_ids)
        return data

    async def growth(self):
        response=await self.client.get("/v1/transfer",params={"learner_id":PEER},
            headers={"fixture-user":ME,"fixture-group":TENANT})
        self.assertEqual(response.status_code,200)
        for field in ("private-","attempt_id","learner_id","tenant_id","answer","rubric","prompt"):
            self.assertNotIn(field,response.text)
        payload=response.json()
        self.assertEqual(payload["summary"],(await self.get())["review"]["progress"])
        return {row["topic"]:row for row in payload["topics"]}

    def whole(self):
        ids=[Q[n] for n in (1,2,3,11,12,13,14)]
        self.enterContext(patch.object(learning_links,"LINKS",{"Arrays":ids}))
        self.enterContext(patch.object(learning_links,"FOCUS",{("Arrays",q):"整题 · 示例" for q in ids}))

    async def test_transfer_delays_family_and_regrade(self):
        self.whole()
        await self.attempt(1,10,learner=PEER)
        await self.attempt(1,10,tenant=OTHER)
        self.assertEqual(await self.growth(),{})
        await self.attempt(1,3,days=10)
        await self.attempt(1,8,days=9)
        await self.attempt(2,10,days=8)
        start=(await self.growth())["Arrays"]
        self.assertFalse(start["chain"][0]["first"])
        self.assertEqual(start["stage"],"building")
        self.assertEqual(start["target"]["question_id"],Q[3])
        self.assertEqual((await self.get())["items"][0]["verification"],"building")
        await self.attempt(3,8,days=7)
        await self.attempt(11,10,days=1)
        check=(await self.growth())["Arrays"]
        self.assertEqual((check["stage"],check["next_on"]),("verified",str(self.today)))
        self.assertEqual(check["target"]["question_id"],Q[12])
        final=await self.attempt(12)
        self.assertEqual((await self.growth())["Arrays"]["stage"],"pending")
        await self.review(final,10)
        done=(await self.growth())["Arrays"]
        self.assertEqual(done["stage"],"retained")
        self.assertEqual([x["question_id"] for x in done["chain"]],[Q[1],Q[3],Q[12]])
        await self.review(final,7)
        self.assertEqual((await self.growth())["Arrays"]["stage"],"retry")
        await self.review(final,8)
        self.assertEqual((await self.growth())["Arrays"]["stage"],"retained")

    async def test_transfer_same_day_archived_and_early_attempts(self):
        self.whole()
        await self.db.execute("UPDATE school_revision_profiles SET evidence=$1 WHERE tenant_id=$2 AND learner_id=$3",
            json.dumps({"records":[{"items":[{"question_id":Q[11]}]}]}),TENANT,ME)
        await self.attempt(1,8,days=1)
        await self.attempt(3,10,days=1)
        await self.attempt(11,10)
        row=(await self.growth())["Arrays"]
        self.assertEqual(row["stage"],"building")
        self.assertFalse(row["latest"]["first"])
        self.assertEqual(row["options"],[Q[12],Q[13],Q[14]])
        await self.attempt(12,10)
        row=(await self.growth())["Arrays"]
        self.assertEqual(row["stage"],"verified")
        self.assertEqual(row["next_on"],str(self.today+timedelta(days=7)))
        self.assertIsNone(row["target"])

    async def test_transfer_mixed_no_inference_or_stale_credit(self):
        self.mixed()
        aid=await self.attempt(3,9)
        self.assertEqual(await self.growth(),{})
        await self.points(aid,0,9)
        rows=await self.growth()
        self.assertEqual(rows["Arrays"]["stage"],"building")
        self.assertEqual(rows["数制与单位"]["stage"],"retry")
        self.assertEqual(rows["数制与单位"]["latest"]["max_marks"],1)
        await self.review(aid,10)
        self.assertEqual(await self.growth(),{})

    async def test_transfer_assignment_rechecks_every_selected_member(self):
        self.whole()
        staff=dict(tenant_id=TENANT,subject_id="fixture-staff")
        body=followups.Assignment(question_id=Q[3],verify_topic="Arrays",focus_topic="Arrays",
            views=[account_slot(TENANT,k) for k in (ME,PEER)],request_id=uuid4())
        async def send():
            async with self.db.transaction():
                return await followups._assign(self.db,self.app.state,staff,body)
        await self.attempt(1,10,days=2)
        with self.assertRaises(HTTPException) as exc:
            await send()
        self.assertEqual(exc.exception.status_code,409)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_followups"),0)
        await self.attempt(1,9,days=1,learner=PEER)
        saved=await send()
        self.assertEqual(saved["count"],2)
        await self.attempt(3,10)
        self.assertEqual(await send(),saved)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_followups"),2)

    async def assign(self, n, student=ME, tenant=TENANT, cancelled=False):
        await self.db.execute("""INSERT INTO school_followups
            (tenant_id,teacher_id,learner_id,question_id,id,request_id,cancelled_at)
            VALUES($1,'private-teacher',$2,$3,$4,$5,CASE WHEN $6 THEN statement_timestamp() END)""",
            tenant,student,Q[n],uuid4(),uuid4(),cancelled)

    async def attempt(self, n, score=None, *, days=0, learner=ME, tenant=TENANT, ai=False):
        aid, grant = uuid4(), None
        if ai:
            grant = await self.db.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
                VALUES($1,$2,'grading') RETURNING grant_version""",tenant,learner)
        await self.db.execute("""INSERT INTO school_attempts
            (id,tenant_id,learner_id,question_id,request_id,answer,created_at,ai_grading_consent,ai_grading_grant_version)
            VALUES($1,$2,$3,$4,$5,'private-answer',now()-$6::int*interval '1 day',$7,$8)""",
            aid,tenant,learner,Q[n],uuid4(),days,ai,grant)
        if ai:
            result = dict(assessor="openai_responses_rubric_v2",validation_code="ok",suggested_score=score,
                learner=dict(score=score,feedback="private-AI",points=[dict(part="a",awarded=score,
                                                                           feedback="private-point")]))
            await self.db.execute("INSERT INTO school_jobs(attempt_id,state,result) VALUES($1,'complete',$2)",
                                  aid,json.dumps(result))
        elif score is not None:
            await self.review(aid,score)
        return aid

    async def review(self, aid, score):
        await self.db.execute("""INSERT INTO school_reviews(attempt_id,reviewer,score,feedback,revision)
            SELECT $1,'private-reviewer',$2,'private-feedback',coalesce(max(revision),0)+1
            FROM school_reviews WHERE attempt_id=$1""",aid,score)

    def mixed(self):
        self.enterContext(patch.dict(learning_links.LINKS,{"Arrays":(Q[3],Q[6])}))
        self.enterContext(patch.object(part_marks,"limits",return_value={"(a)":1,"(b)":9}))
        self.enterContext(patch.dict(part_marks.FOCUS,{("数制与单位",Q[3]):"(a) · test",
                                                      ("Arrays",Q[3]):"(b) · test"}))

    async def points(self,aid,a,b):
        await self.db.execute("""UPDATE school_reviews SET part_scores=$2 WHERE attempt_id=$1 AND
            revision=(SELECT max(revision) FROM school_reviews WHERE attempt_id=$1)""",
            aid,json.dumps({"(a)":a,"(b)":b}))

    async def test_high_total_mixed_weakness_recovery_and_pending(self):
        self.mixed()
        old=await self.attempt(3,9,days=2)
        await self.points(old,0,9)
        data,rows=await self.read_map()
        self.assertEqual((data["part_count"],data["weak_parts"],data["due"]),(2,1,1))
        self.assertEqual(rows["数制与单位"]["status"],"retry")
        self.assertEqual(rows["Arrays"]["status"],"due")
        self.assertEqual(rows["Arrays"]["review"]["basis"],"parts")
        retry=(await self.get())["items"][0]
        self.assertEqual((retry["kind"],retry["topic"],retry["parts"][0]["score"]),("retry","数制与单位",0))
        self.assertEqual((await self.read_map(PEER))[0]["parts"],[])
        self.assertEqual((await self.read_map(tenant=OTHER))[0]["parts"],[])
        new=await self.attempt(3)
        data,rows=await self.read_map()
        self.assertEqual((rows["Arrays"]["status"],data["weak_parts"]),("pending",0))
        self.assertTrue(all(p["pending_id"]==str(new) for p in data["parts"]))
        self.assertEqual((await self.get())["waiting"][0]["kind"],"retry")
        await self.review(new,9)
        await self.points(new,1,8)
        data,rows=await self.read_map()
        self.assertEqual((data["improved_parts"],data["weak_parts"]),(1,0))
        self.assertEqual((rows["数制与单位"]["review"]["interval"],rows["Arrays"]["review"]["interval"]),(1,3))
        item=(await self.get())["items"][0]
        self.assertEqual((item["kind"],item["topic"],item["question_id"]),("transfer","数制与单位",Q[1]))
        await self.review(new,9)
        data,rows=await self.read_map()
        self.assertEqual(data["parts"],[])
        self.assertEqual(rows["数制与单位"]["review"]["basis"],"whole")

    async def test_ai_only_authorized_complete_exact_parts_and_supersession(self):
        self.mixed()
        aid=await self.attempt(3,9,ai=True)
        async def put(parts):
            values=[dict(part=k,awarded=v,feedback="private-data") for k,v in parts]
            await self.db.execute("""UPDATE school_jobs SET result=jsonb_set(result,
                '{learner,points}',$2::jsonb) WHERE attempt_id=$1""",aid,json.dumps(values))
            return (await self.read_map())[0]
        for points in [[("(b)",9)],[("(a)",0),("(a)",9)],[("(a)",2),("(b)",7)],
                       [("(a)(i)",0),("(b)",9)]]:
            self.assertEqual((await put(points))["part_count"],0)
        data=await put([("(a)",0),("(b)",9)])
        self.assertEqual((data["weak_parts"],data["parts"][0]["source"]),(1,"ai"))
        await self.db.execute("DELETE FROM school_ai_permissions")
        self.assertEqual((await self.read_map())[0]["part_count"],0)
        await self.review(aid,8)
        await self.points(aid,1,7)
        data,rows=await self.read_map()
        self.assertEqual((rows["Arrays"]["status"],data["parts"][0]["source"]),("retry","teacher"))
        await self.review(aid,8)
        self.assertEqual((await self.read_map())[0]["parts"],[])

    async def test_memory_and_legacy_never_create_dates_or_infer_missing_details(self):
        self.mixed()
        item=dict(id="seen",question_id=Q[3],part="第2组 Q3(a)",score="0/1")
        await save_snapshot(self.db,TENANT,ME,dict(records=[
            dict(provisional=False,items=[item,dict(item,id="x",part="Q3(b)",score="0/2"),
                 dict(item,id="y",part="Q5(b)",score="0/9"),dict(item,id="z",score="1/1",provisional=True)])],topics=[]))
        data,rows=await self.read_map()
        self.assertEqual((data["graded"],data["next_on"],data["part_count"]),(0,None,1))
        self.assertEqual(rows["数制与单位"]["status"],"history")
        self.assertEqual(rows["Arrays"]["status"],"new")
        item=(await self.get())["items"][0]
        self.assertEqual((item["parts"][0]["source"],item["score"]),("history",None))
        for part,score,cap in [("(a)",1,1),("(b)",4,9)]:
            mark=dict(kind="reviewed_marks",question_id=Q[3],question_part=part,awarded_marks=score,
                      max_marks=cap,quality="complete",review="teacher_confirmed")
            await self.db.execute("INSERT INTO school_learning_evidence VALUES($1,$2,$3,1,$4,$5)",
                                  TENANT,uuid4(),ME,b"x",json.dumps(mark))
        data,rows=await self.read_map()
        self.assertEqual(data["parts"],[])  # Conflicting maxima and scores cannot be reconciled.
        await save_snapshot(self.db,TENANT,ME,dict(records=[],topics=[]))
        item=(await self.get())["items"][0]
        self.assertEqual((item["topic"],item["parts"][0]["source"]),("Arrays","memory"))
        await self.db.execute("UPDATE school_learning_evidence SET evidence=NULL")
        self.assertEqual((await self.read_map())[0]["part_count"],0)

    async def test_cold_start_and_scope(self):
        await self.get("teacher",status=403)
        await self.assign(10,PEER)
        await self.assign(11,tenant=OTHER)
        await self.assign(12,cancelled=True)
        await self.attempt(1,0,learner=PEER)
        await self.attempt(1,1,tenant=OTHER)
        path = await self.get()
        self.assertEqual([(x["kind"],x["question_id"]) for x in path["items"]],[("chapter",Q[1])])
        self.assertEqual(path["waiting"],[])
        self.assertEqual((await self.get(PEER))["items"][0]["question_id"],Q[10])
        self.assertEqual((await self.get(tenant=OTHER))["items"][0]["question_id"],Q[11])
        with patch.object(learning_links,"LINKS",{}):
            entry = (await self.get())["items"][0]
            self.assertEqual(entry["topic"],"Chapter 1")
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"),2)

    async def test_teacher_and_personal_priority_waiting_and_retries(self):
        await self.attempt(10,0,days=4)
        await self.assign(10)
        await practice_sets.publish(self.db,TENANT,ME,dict(key="plan",title="private-set",intro="private-intro",
            items=[dict(question_id=Q[n],title="private-title",guide="private-guide",optional=n==12)
                   for n in (10,11,12)]))
        failed = await self.attempt(13,0,days=5)
        result = await self.get()
        self.assertEqual([(x["kind"],x["question_id"]) for x in result["items"]],
                         [("assigned",Q[10]),("set",Q[11]),("retry",Q[13])])
        self.assertEqual(result["items"][2]["score"],0)
        self.assertEqual(result["items"][2]["attempt_id"],str(failed))
        a = await self.attempt(10)
        b = await self.attempt(11)
        c = await self.attempt(13,days=3)
        await self.attempt(14,days=1)
        d = await self.attempt(15)
        waiting = (await self.get())["waiting"]
        self.assertEqual([(w["kind"],w["attempt_id"]) for w in waiting],
                         [("assigned",str(a)),("set",str(b)),("retry",str(c)),("practice",str(d))])
        await self.review(a,0)
        await self.review(b,8)
        await self.review(c,10)
        self.assertEqual([(x["kind"],x["question_id"]) for x in (await self.get())["items"]],
                         [("retry",Q[10])])

    async def test_corrected_transfer_needs_a_different_unattempted_family(self):
        await self.attempt(1,2,days=4)
        passed = await self.attempt(1,8,days=2)
        await self.attempt(6,5,days=1)
        await self.attempt(6,10)
        path = await self.get()
        first = path["items"][0]
        self.assertEqual((first["kind"],first["question_id"],first["prior_question_id"],first["focus"]),
                         ("transfer",Q[3],Q[1],"第 (b) 小题"))
        self.assertIsNone(first["score"])
        self.assertEqual(path["evidence"][1],dict(question_id=Q[1],previous=2,score=8,
                                                max_marks=10,attempt_id=str(passed)))
        await self.attempt(3,9)
        self.assertFalse(any(x["prior_question_id"]==Q[1] for x in (await self.get())["items"]))
        await self.review(passed,3)
        self.assertEqual((await self.get())["items"][0]["kind"],"retry")

    async def test_teacher_supersedes_ai_and_revocation_hides_discussions(self):
        await self.assign(8)
        aid = await self.attempt(8,2,ai=True)
        for tenant,state in ((TENANT,"published"),(TENANT,"reported"),(OTHER,"published")):
            await self.db.execute("""INSERT INTO school_community_posts
                (tenant_id,id,author_id,request_id,content_key,kind,question_id,title,body,topic,state)
                VALUES($1,$2,$3,$4,$5,'solution',$6,'private-title','private-body','private-topic',$7)""",
                tenant,uuid4(),PEER,uuid4(),uuid4().bytes,Q[8],state)
        self.assertEqual((await self.get())["items"][0]["discussion_count"],1)
        await self.db.execute("DELETE FROM school_ai_permissions")
        path = await self.get()
        self.assertEqual(path["waiting"][0]["kind"],"assigned")
        self.assertFalse(any(x["discussion_count"] for x in path["items"]))
        await self.review(aid,0)
        retry = (await self.get())["items"][0]
        self.assertEqual((retry["kind"],retry["score"],retry["discussion_count"]),("retry",0,1))

    async def test_correcting_an_unlisted_variant_still_avoids_the_same_stem(self):
        await self.attempt(2,3,days=4)
        await self.attempt(2,9,days=1)
        target = (await self.get())["items"][0]
        self.assertEqual((target["kind"],target["prior_question_id"],target["question_id"]),
                         ("transfer",Q[2],Q[3]))

    async def test_confirmed_history_never_infers_whole_question_marks(self):
        item = dict(id="one",question_id=Q[10],part="Q1(a)",score="0/2",note="private-note")
        await save_snapshot(self.db,TENANT,ME,dict(records=[
            dict(provisional=False,items=[item,dict(item,question_id=Q[11],id="two",provisional=True),
                dict(item,question_id=Q[12],score="1/1"),dict(item,question_id=Q[13],part="private-label"),
                dict(item,question_id=Q[14],id="read"),dict(item,question_id=Q[15],score="1/11")]),
            dict(provisional=True,items=[dict(item,question_id=Q[16])]),
            dict(items=[dict(item,question_id=Q[17])])],
            topics=[dict(topic="Arrays",chapter=10,status="Needs Review"),
                    dict(topic="private-label",chapter=10,status="Needs Review")]))
        await self.db.execute("INSERT INTO school_revision_notes(tenant_id,learner_id,item,revisited) VALUES($1,$2,'read',true)",
                              TENANT,ME)
        await self.attempt(6,9)
        path = await self.get()
        self.assertEqual([x["question_id"] for x in path["items"]],[Q[10],Q[7]])
        self.assertTrue(all(x["kind"]=="history" and x["score"] is None for x in path["items"]))
        await self.attempt(10,10)
        self.assertNotIn(Q[10],[x["question_id"] for x in (await self.get())["items"]])

    async def test_teacher_confirmed_exchange_and_class_specific_mapping(self):
        mark = dict(kind="reviewed_marks",question_id=Q[10],question_part="(a)",awarded_marks=0,
                    max_marks=2,quality="complete",review="teacher_confirmed")
        tracker = dict(kind="topic_judgement",judgement="needs_review",topic_ref="9618/1.2",
                       quality="partial",review="teacher_confirmed")
        for data in (mark,tracker,dict(mark,question_id=Q[13],quality="insufficient")):
            await self.db.execute("INSERT INTO school_learning_evidence VALUES($1,$2,$3,1,$4,$5)",
                                  TENANT,uuid4(),ME,b"x",json.dumps(data))
        for tenant,n in ((TENANT,11),(OTHER,12)):
            await self.db.execute("""INSERT INTO school_question_topics
                (tenant_id,question_id,topic_refs,revision,teacher_id) VALUES($1,$2,$3,1,'private-teacher')""",
                tenant,Q[n],["9618/1.2"])
        self.assertEqual([x["question_id"] for x in (await self.get())["items"]],[Q[10],Q[11]])
        await self.db.execute("UPDATE school_learning_evidence SET evidence=NULL")
        self.assertEqual((await self.get())["items"][0]["kind"],"chapter")

    async def test_daily_takes_only_an_unresolved_recent_challenge(self):
        for age, correct in ((1,False),(0,True)):
            day = self.today-timedelta(days=age)
            await self.db.execute("INSERT INTO school_daily_paths VALUES($1,$2,$3,$4,$5)",
                TENANT,ME,day,["数据压缩","声音采样","补码运算"],["private-reason"]*3)
            await self.db.execute("""INSERT INTO school_daily_checks VALUES($1,$2,$3,$4,0,1,$5,0,$6)""",
                                  TENANT,ME,day,uuid4(),correct,b"x"*32)
            item = (await self.get())["items"][0]
            if correct:
                self.assertEqual(item["kind"],"chapter")
            else:
                self.assertEqual((item["kind"],item["question_id"]),("daily",Q[4]))

    async def read_map(self, user=ME, tenant=TENANT):
        response = await self.client.get("/v1/study-map",params={"learner_id":PEER,"tenant_id":OTHER},
             headers={"fixture-user":user,"fixture-group":tenant})
        if user == "teacher":
            self.assertEqual(response.status_code,403)
            return
        self.assertEqual(response.status_code,200)
        for forbidden in ("private-", "teacher_id", "learner_id", "tenant_id", "answer", "prompt", "rubric", "feedback", Q[19]):
            self.assertNotIn(forbidden,response.text)
        result = response.json()
        self.assertEqual(result["day"],self.today.isoformat())
        return result,{x["topic"]:x for x in result["topics"]}

    async def test_map_isolation_active_task_and_whole_grade_scope(self):
        await self.read_map("teacher")
        peer=await self.attempt(1,10,learner=PEER)
        await self.attempt(1,0,tenant=OTHER)
        await self.assign(3)
        data,rows=await self.read_map()
        self.assertEqual(data["mapped"],8)
        self.assertEqual(data["graded"],0)
        self.assertNotIn(str(peer),str(data))
        self.assertEqual(rows["数制与单位"]["target"],Q[3])
        self.assertEqual(rows["数制与单位"]["status"],"task")
        self.assertEqual((await self.read_map(tenant=OTHER))[1]["数制与单位"]["status"],"retry")
        mine=await self.attempt(3,8,ai=True)
        data,rows=await self.read_map()
        row=rows["数制与单位"]
        self.assertEqual(row["status"],"scheduled")
        self.assertEqual(data["next_on"],str(self.today+timedelta(days=1)))
        self.assertEqual(row["questions"][1]["source"],"ai")
        self.assertEqual(row["questions"][1]["focus"],"第 (b) 小题")
        await self.db.execute("DELETE FROM school_ai_permissions")
        data,rows=await self.read_map()
        self.assertEqual((data["graded"],rows["数制与单位"]["status"]),(0,"pending"))
        self.assertNotIn("score",rows["数制与单位"]["questions"][1])
        await self.review(mine,0)
        _,rows=await self.read_map()
        self.assertEqual(rows["数制与单位"]["status"],"retry")
        self.assertEqual(rows["数制与单位"]["questions"][1]["source"],"teacher")

    async def test_teacher_chooses_second_topic_of_mixed_question(self):
        with patch.object(learning_links,"LINKS",{"数据压缩":(Q[3],Q[5]),"数制与单位":(Q[3],Q[1])}):
            await self.assign(3)
            await self.db.execute("UPDATE school_followups SET focus_topic='数制与单位'")
            item=(await self.get())["items"][0]
            self.assertEqual((item["topic"],item["focus"]),("数制与单位","第 (b) 小题"))
            _,rows=await self.read_map()
            self.assertEqual(rows["数制与单位"]["status"],"task")
            self.assertNotEqual(rows["数据压缩"]["status"],"task")

    async def test_due_uses_fresh_family_waits_then_recalculates_after_revision(self):
        await self.attempt(2,9,days=1)
        data,rows=await self.read_map()
        item=rows["数制与单位"]
        self.assertEqual((data["due"],data["graded"],item["status"]),(1,1,"due"))
        self.assertEqual(item["target"],Q[3])
        self.assertEqual(item["review"]["prior_question_id"],Q[2])
        first=(await self.get())["items"][0]
        self.assertEqual((first["kind"],first["question_id"]),("spaced",Q[3]))
        self.assertEqual(first["lag_days"],1)
        pending=await self.attempt(3)
        data,rows=await self.read_map()
        self.assertEqual((data["due"],rows["数制与单位"]["status"]),(0,"pending"))
        self.assertIsNone(rows["数制与单位"]["target"])
        self.assertNotIn(Q[3],[i["question_id"] for i in (await self.get())["items"]])
        await self.review(pending,10)
        data,rows=await self.read_map()
        self.assertEqual(data["next_on"],str(self.today+timedelta(days=3)))
        self.assertEqual(rows["数制与单位"]["review"]["interval"],3)
        await self.review(pending,2)
        data,rows=await self.read_map()
        self.assertIsNone(data["next_on"])
        self.assertEqual(rows["数制与单位"]["status"],"retry")

    async def test_early_repetitions_and_exhausted_pool(self):
        await self.attempt(1,10,days=4)
        await self.attempt(3,10,days=3)
        await self.attempt(3,9,days=2)
        await self.attempt(3,10,days=2)
        data,rows=await self.read_map()
        self.assertEqual(data["due"],1)
        self.assertEqual(rows["数制与单位"]["review"]["interval"],3)
        self.assertEqual(rows["数制与单位"]["target"],Q[1])
        self.assertEqual((await self.get())["items"][0]["kind"],"spaced")
        await self.attempt(1,8)
        data,rows=await self.read_map()
        self.assertEqual(data["next_on"],str(self.today+timedelta(days=7)))
        await self.attempt(1,0)
        await self.attempt(1,9)
        data,rows=await self.read_map()
        self.assertEqual(data["next_on"],str(self.today+timedelta(days=1)))

    async def test_shared_stem_counts_once_and_does_not_create_parallel_reminders(self):
        with patch.object(learning_links,"LINKS",{"数制与单位":(Q[1],Q[3]),"数据压缩":(Q[1],Q[5])}):
            await self.attempt(1,10,days=9)
            data,rows=await self.read_map()
            self.assertEqual((data["mapped"],data["graded"]),(3,1))
            self.assertEqual(data["topic_count"],2)
            path=await self.get()
            self.assertEqual(len([r for r in path["items"] if r["kind"]=="spaced"]),1)
            self.assertEqual(data["due"],2)

