"""Follow-up exercises on synthetic profiles in a private, disposable PostgreSQL schema."""
import asyncio
import json
import os
import unittest
from unittest.mock import AsyncMock
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
from fastapi import FastAPI, HTTPException, Request
import httpx

import followups
import practice_sets
from production_store import migrate, import_questions
from student_accounts import account_slot

CLASS, OTHER = "class-fixture", "other-fixture"
A, B, C = "learner-alpha", "learner-beta", "learner-gamma"
T, U = "teacher-alpha", "teacher-beta"
Q, SECOND = "9618_s25_12_q1", "9618_w24_22_q3"
TEACHER = "/v1/teacher/followups"
PERSONAL = "/v1/followups"


def assignment(*learners, question=Q):
    return dict(views=[account_slot(CLASS,k) for k in learners],
                question_id=question,request_id=str(uuid4()))


class Followups(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        uri = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL",""))
        if (uri.path!="/cs_validation_v023" or uri.query
                or uri.hostname not in ("127.0.0.1","localhost","::1")):
            self.skipTest("Requires local validation database")
        schema = "followups_"+uuid4().hex
        self.db = await asyncpg.connect(uri.geturl())
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA "+schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA "+schema+" CASCADE")
        await self.db.execute("SET search_path TO "+schema)
        await migrate(self.db)
        await migrate(self.db)
        await import_questions(self.db,[dict(id=q,topic="Binary",prompt="private-prompt",
            rubric="private-rubric",max_marks=8) for q in (Q,SECOND,"non-exam")])
        await self.db.executemany("""INSERT INTO school_revision_profiles
            (tenant_id,learner_id,evidence,source_digest) VALUES($1,$2,'{"records":[]}','fixture')""",
            [(CLASS,A),(CLASS,B),(CLASS,C),(OTHER,A)])
        self.app = app = FastAPI()
        app.state.pool = await asyncpg.create_pool(uri.geturl(),min_size=1,max_size=6,
                                                  server_settings={"search_path":schema})
        self.addAsyncCleanup(app.state.pool.close)

        def principal(teacher):
            async def authenticate(request: Request):
                subject = request.headers["fixture-user"]
                if (subject in (T,U))!=teacher:
                    raise HTTPException(403)
                return dict(tenant_id=request.headers["fixture-class"],subject_id=subject)
            return authenticate

        app.include_router(followups.routes(principal(False),principal(True),AsyncMock()))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),base_url="http://localhost",trust_env=False))

    async def call(self, user=T, *, data=None, cancel=None, tenant=CLASS, path=None, status=200):
        url = path or (TEACHER if user in (T,U) else PERSONAL)
        if cancel:
            url += f"/{cancel}/cancel"
        result = await self.client.request("PUT" if cancel else "POST" if data else "GET",
            url,json=data,headers={"fixture-user":user,"fixture-class":tenant})
        if status is None:
            return result
        self.assertEqual(result.status_code,status,result.text[:180])
        if status==200:
            for hidden in (A,B,C,T,U,CLASS,OTHER,"private-","request_id","learner_id","teacher_id"):
                self.assertNotIn(hidden,result.text)
            if user not in (T,U):
                self.assertNotIn('"view"',result.text)
        return result.json()

    async def mark(self, score=None, *, tenant=CLASS, learner=A, ai=False, question=Q):
        aid = uuid4()
        grant = None
        if ai:
            grant = await self.db.fetchval("""INSERT INTO school_ai_permissions
                (tenant_id,subject_id,purpose) VALUES($1,$2,'grading')
                ON CONFLICT(tenant_id,subject_id,purpose) DO UPDATE SET purpose='grading'
                RETURNING grant_version""",tenant,learner)
        await self.db.execute("""INSERT INTO school_attempts
            (id,tenant_id,learner_id,request_id,question_id,answer,ai_grading_consent,ai_grading_grant_version)
            VALUES($1,$2,$3,$4,$5,'private-answer',$6,$7)""",
            aid,tenant,learner,uuid4(),question,ai,grant)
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

    async def test_practice_is_private_and_bound_to_the_displayed_review(self):
        import feedback_items
        q = "9618_w21_11_q8"
        await import_questions(self.db,[dict(id=q,topic="Chapter 2",prompt="private-prompt",
                                             rubric="private-rubric",max_marks=9)])
        await self.call(data=assignment(A,question=q))
        aid = await self.mark(2, question=q)
        key = feedback_items.choose(q, {}, "f"*64)
        for n, status in [(1, "retry"), (2, "passed")]:
            await self.db.execute("""INSERT INTO school_feedback_checks
                (tenant_id,learner_id,attempt_id,revision,request_id,check_key,try_no,answer_digest,correct)
                VALUES ($1,$2,$3,1,$4,$5,$6,$7,$8)""", CLASS,A,aid,uuid4(),key,n,bytes(32),n==2)
            row = (await self.call())["items"][0]
            self.assertEqual(row["feedback_check"],dict(status=status,tries=n,skill=feedback_items.describe(key)))
            self.assertNotIn("attempt_id",row)
            self.assertEqual(row["latest"],2)
            self.assertFalse((await self.call(U))["items"])
            mine = await self.call(A,path=PERSONAL+"?checks=true")
            self.assertEqual(mine["feedback_checks"],{str(aid):status})
            self.assertNotIn("feedback_checks",await self.call(B,path=PERSONAL+"?checks=true"))
        await self.review(aid,3)
        self.assertNotIn("feedback_check",(await self.call())["items"][0])
        self.assertNotIn("feedback_checks",await self.call(A,path=PERSONAL+"?checks=true"))

    async def test_single_verified_topic_is_a_label_not_an_assignment_constraint(self):
        one, mixed = "9618_s24_13_q1", "9618_w21_11_q8"
        await import_questions(self.db,[dict(id=q,topic="Chapter 1",prompt="private-prompt",
                                             rubric="private-rubric",max_marks=9) for q in (one,mixed)])
        for q in (one,mixed):
            await self.call(data=assignment(A,question=q))
        mine = {item["question_id"]:item for item in (await self.call(A))["items"]}
        self.assertEqual(mine[one]["topic"],"数制与单位")
        self.assertNotIn("focus_topic",mine[one])
        self.assertNotIn("topic",mine[mixed])
        self.assertTrue(all("topic" not in item for item in (await self.call())["items"]))

    async def test_optional_focus_is_verified_and_part_of_idempotency(self):
        from learning_links import FOCUS
        q="9618_s25_12_q2"
        await import_questions(self.db,[dict(id=q,topic="Chapter 1",prompt="private-prompt",
                                             rubric="private-rubric",max_marks=8)])
        request=assignment(A,question=q)
        for invalid in ("Linked list","arbitrary text",""):
            await self.call(data=dict(request,focus_topic=invalid),status=422)
        self.assertEqual((await self.call(A))["items"],[])
        selection=dict(request,focus_topic="补码运算")
        receipt=await self.call(data=selection)
        self.assertEqual(receipt,await self.call(data=selection))
        await self.call(data=request,status=409)
        await self.call(data=dict(request,focus_topic="数制与单位"),status=409)
        for who in (A,T):
            row,=(await self.call(who))["items"]
            self.assertEqual(row["focus_topic"],"补码运算")
            self.assertEqual(row["focus"],FOCUS["补码运算",q])
        self.assertEqual((await self.call(B))["items"],[])

    async def test_replay_overlapping_groups_cancellation_and_private_set_preservation(self):
        await practice_sets.publish(self.db,CLASS,A,dict(key="original",title="private-set",intro="private",
            items=[dict(question_id=SECOND,title="Test",guide="Guide")]))
        original = await practice_sets.current(self.db,CLASS,A)
        data = assignment(A,B)
        results = await asyncio.gather(*(self.call(data=data) for _ in range(5)))
        first = results[0]
        self.assertTrue(all(r==first and r["count"]==2 for r in results))
        self.assertEqual(await self.call(data=dict(data,views=data["views"][::-1])),first)
        await self.call(data=dict(data,question_id=SECOND),status=409)
        await self.call(data=dict(data,views=[account_slot(CLASS,C)]),status=409)
        await self.call(U,data=assignment(B,C),status=409)
        self.assertEqual((await self.call(C))["items"],[])
        rows = (await self.call())["items"]
        self.assertEqual(len({r["created_at"] for r in rows}),1)
        self.assertEqual({r["view"] for r in rows},set(data["views"]))
        self.assertEqual(len((await self.call(B))["items"]),1)
        self.assertEqual((await self.call(U))["items"],[])
        await self.call(U,cancel=first["id"],status=404)
        cancelled = await self.call(cancel=first["id"])
        self.assertEqual(cancelled,dict(first,ok=True))
        self.assertEqual(await self.call(data=data),first)
        await self.mark(6)
        self.assertEqual(await self.call(cancel=first["id"]),cancelled)
        entry = (await self.call(A))["items"][0]
        self.assertTrue(entry["cancelled"])
        self.assertFalse(entry["active"] or entry["attempted"])
        self.assertIsNone(entry["score"])
        self.assertEqual(await practice_sets.current(self.db,CLASS,A),original)
        await self.call(data=assignment(A,C))
        self.assertEqual((await self.call(A))["items"][0]["previous"],6)

    async def test_concurrent_teachers_leave_one_whole_batch(self):
        replies = await asyncio.gather(self.call(data=assignment(A,B),status=None),
                                       self.call(U,data=assignment(B,C),status=None))
        self.assertEqual(sorted(r.status_code for r in replies),[200,409])
        shared = (await self.call(B))["items"]
        self.assertEqual(len(shared),1)
        self.assertTrue(shared[0]["active"])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_followups"),2)

    async def test_local_slots_tenant_and_roles(self):
        await self.call(A,path=TEACHER,status=403)
        await self.call(A,path=TEACHER,data=assignment(A),status=403)
        await self.call(T,path=PERSONAL,status=403)
        await self.call(tenant=OTHER,data=assignment(A),status=404)
        await self.call(data=assignment(A,A),status=422)
        await self.call(data=assignment(),status=422)
        await self.call(data=assignment(A,question="non-exam"),status=422)
        await self.call(data=assignment(A,question="9618_s25_12_q8"),status=404)
        await self.call(data=dict(assignment(A),learner_id=B),status=422)
        self.app.state.local_slots = {(CLASS,A):"student",(CLASS,B):"b"*32,(OTHER,A):"c"*32}
        self.app.state.local_names = {(CLASS,A):"private-label",(CLASS,C):"private-label"}
        await self.call(data=assignment(A),status=404)
        await self.call(data=dict(assignment(A),views=["student","b"*32]),status=404)
        await self.call(data=dict(assignment(A),views=["c"*32]),status=404)
        self.assertEqual((await self.call())["items"],[])
        batch = await self.call(data=dict(assignment(A),views=["student"]))
        self.assertEqual((await self.call())["items"][0]["view"],"student")
        self.assertEqual((await self.call(A))["items"][0]["id"],batch["id"])
        await self.call(A,path=TEACHER,cancel=batch["id"],status=403)
        del self.app.state.local_slots
        self.assertEqual((await self.call(A,tenant=OTHER))["items"],[])
        self.assertEqual((await self.call(tenant=OTHER))["items"],[])
        await self.call(tenant=OTHER,cancel=batch["id"],status=404)

    async def test_zero_draft_revision_and_reassignment_boundaries(self):
        await self.mark(4)
        await self.mark(0)
        await self.mark()
        old = await self.call(data=assignment(A))
        await self.mark(8,tenant=OTHER)
        await self.mark(8,learner=B)
        await self.mark(8,question=SECOND)
        entry = (await self.call(A))["items"][0]
        self.assertEqual(entry["previous"],0)
        self.assertFalse(entry["attempted"])
        private = await self.mark()
        await self.db.execute("UPDATE school_attempts SET practice_only=true WHERE id=$1", private)
        self.assertFalse((await self.call(A))["items"][0]["attempted"])
        submitted = await self.mark()
        snapshot = await self.call(A,path=PERSONAL+"?checks=true")
        self.assertIsNone(snapshot["practice_set"])
        pending = snapshot["items"][0]
        self.assertEqual(pending["attempt_id"],str(submitted))
        self.assertNotIn("attempt_id",(await self.call())["items"][0])
        self.assertTrue(pending["attempted"] and pending["active"])
        self.assertIsNone(pending["score"])
        await self.call(data=assignment(A),status=409)
        aid = await self.mark(2)
        await self.review(aid,0)
        graded = await self.mark(5)
        await self.mark()
        result = (await self.call(A))["items"][0]
        self.assertEqual(result["attempt_id"],str(graded))
        self.assertEqual((result["score"],result["latest"],result["max_marks"]),(0,5,8))
        self.assertFalse(result["active"])
        second = await self.call(U,data=assignment(A))
        await self.call(cancel=old["id"])
        recent, earlier = (await self.call(A))["items"]
        self.assertEqual((recent["id"],recent["previous"]),(second["id"],5))
        self.assertTrue(recent["active"] and earlier["superseded"] and earlier["cancelled"])
        await self.mark(7)
        self.assertEqual((await self.call())["items"][0]["latest"],5)
        self.assertEqual((await self.call(U))["items"][0]["score"],7)

    async def test_live_ai_grants_and_superseded_history(self):
        await self.call(data=assignment(A))
        await self.mark(6,ai=True)
        self.assertEqual((await self.call(A))["items"][0]["score"],6)
        await self.db.execute("UPDATE school_ai_permissions SET grant_version=gen_random_uuid()")
        revoked = (await self.call(A))["items"][0]
        self.assertTrue(revoked["active"] and revoked["attempted"])
        self.assertIsNone(revoked["score"])
        await self.call(data=assignment(A),status=409)
        await self.mark(4,ai=True)
        await self.call(data=assignment(A))
        await self.db.execute("DELETE FROM school_ai_permissions")
        current, prior = (await self.call(A))["items"]
        self.assertTrue(current["active"])
        self.assertIsNone(current["previous"])
        self.assertTrue(prior["superseded"])
        self.assertFalse(prior["active"])
        self.assertIsNone(prior["score"])
