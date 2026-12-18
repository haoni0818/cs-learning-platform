"""Community privacy, consent gating and reputation using isolated synthetic tenants."""
import asyncio
import json
import os
from urllib.parse import urlsplit
from uuid import uuid4
import unittest

import asyncpg
from fastapi import FastAPI, Request, HTTPException
import httpx

from community import fetch_cards, routes
from production_store import migrate, import_questions

Q = "9618_s25_22_q2"


def local_test_db():
    uri = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL",""))
    return (uri.hostname in ("127.0.0.1","localhost","::1")
            and uri.path=="/cs_validation_v023" and not uri.query)


def card(**kw):
    return dict(dict(kind="flashcard",title="What is a bit?",body="A binary digit.",
                     topic="Information representation",request_id=str(uuid4())),**kw)


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class Community(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        uri = os.environ["SCHOOL_TEST_DATABASE_URL"]
        self.db = await asyncpg.connect(uri)
        self.addAsyncCleanup(self.db.close)
        schema = "community_"+uuid4().hex
        await self.db.execute("CREATE SCHEMA "+schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA "+schema+" CASCADE")
        await self.db.execute("SET search_path TO "+schema)
        await migrate(self.db)
        await migrate(self.db)
        await import_questions(self.db,[dict(id=Q,topic="Binary",prompt="private-question",
                                             max_marks=2,rubric="private-rubric")])
        self.pool = await asyncpg.create_pool(uri,min_size=1,max_size=6,server_settings={"search_path":schema})
        self.addAsyncCleanup(self.pool.close)
        app = FastAPI()
        app.state.pool = self.pool
        app.state.local_names = {"a":"示例姓名"}

        def principal(role):
            async def auth(request:Request):
                who = request.headers["test-user"]
                if (role=="teacher")!=who.startswith("teacher"):
                    raise HTTPException(403)
                return dict(tenant_id=request.headers.get("test-class","test-group"),subject_id=who)
            return auth

        async def budget(*args):
            pass

        app.include_router(routes(principal("student"),principal("teacher"),budget))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),base_url="http://localhost",trust_env=False))

    async def call(self, who="writer-private", *, group="test-group", path="", data=None, status=200, **params):
        prefix = "/v1/" + ("teacher/" if who.startswith("teacher") else "") + "community"
        method = "GET" if data is None else ("PUT" if path else "POST")
        reply = await self.client.request(method,prefix+path,params=params,json=data,
                                          headers={"test-user":who,"test-class":group})
        self.assertEqual(reply.status_code,status,reply.text[:250])
        for hidden in ("writer-private","teacher-private","peer-private","private-answer","private-rubric",
                       "private-question","private-criteria","private-feedback","test-group"):
            self.assertNotIn(hidden,reply.text)
        return reply.json()

    async def review(self,key,action, *, reason=None,revision=None,**kw):
        return await self.call("teacher-private",path="/"+key,
            data=dict(action=action,reason=reason,revision=revision),**kw)

    async def action(self,key,action,who="peer-private",active=True,**kw):
        return await self.call(who,path=f"/{key}/action",data=dict(action=action,active=active),**kw)

    async def attempt(self,subject,*,teacher=False,grant=None):
        aid = uuid4()
        await self.db.execute("""INSERT INTO school_attempts(id,tenant_id,learner_id,request_id,
                question_id,answer,ai_grading_consent,ai_grading_grant_version,practice_only)
            VALUES($1,'test-group',$2,$3,$4,'private-answer',$5,$6,$7)""",
            aid,subject,uuid4(),Q,grant is not None,grant,not teacher)
        if teacher:
            await self.db.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
                VALUES($1,1,0,'private-feedback','teacher-private')""",aid)
        if grant:
            result = dict(assessor="openai_responses_rubric_v2",suggested_score=1,validation_code="ok",
                          evidence="private-criteria",learner=dict(score=1,feedback="private-feedback",
                          points=[dict(awarded=1,feedback="private-feedback",part="(a)")]))
            await self.db.execute("INSERT INTO school_jobs(attempt_id,state,result) VALUES($1,'complete',$2)",
                                  aid,json.dumps(result))

    async def test_peer_progress_suppression_and_time_anchor(self):
        from learning_impact import impact
        from revision import save_snapshot
        group="test-group"
        users=["reader-a","reader-b","reader-c"]
        await self.attempt("writer-private",teacher=True)
        pid=(await self.call(data=card(kind="solution",question_id=Q,topic="")))["id"]
        await self.review(pid,"approve")
        for pos,user in enumerate(users):
            await save_snapshot(self.db,group,user,dict(records=[],topics=[],materials=0))
            await self.attempt(user,teacher=True)
            await self.action(pid,"helpful",who=user)
            await self.attempt(user,teacher=True)
            await self.db.execute("""UPDATE school_reviews SET score=$2 WHERE attempt_id=(
                SELECT id FROM school_attempts WHERE learner_id=$1 ORDER BY created_at DESC LIMIT 1
            )""",user,pos)
            await self.action(pid,"save",who=user)
            await self.action(pid,"helpful",who=user)
        expected=dict(ready=True,learners=3,pairs=3,improved=2,unchanged=1,lower=0)
        self.assertEqual(await impact(self.db,group,None),expected)
        self.assertEqual(await impact(self.db,group,users[:2]),dict(ready=False))
        self.assertEqual(await impact(self.db,"other",None),dict(ready=False))
        await self.action(pid,"helpful",who=users[-1],active=False)
        self.assertEqual(await impact(self.db,group,None),dict(ready=False))
        await self.action(pid,"helpful",who=users[-1])
        self.assertEqual(await impact(self.db,group,None),dict(ready=False))
        await self.attempt(users[-1],teacher=True)
        self.assertEqual(await impact(self.db,group,None),dict(expected,improved=1,lower=1))
        await self.review(pid,"remove")
        self.assertEqual(await impact(self.db,group,None),dict(ready=False))

    async def test_atomic_replay_anonymity_and_abuse(self):
        body = card()
        results = await asyncio.gather(*(self.call(data=body) for _ in range(4)))
        self.assertEqual(len({item["id"] for item in results}),1)
        pid = results[0]["id"]
        await self.call(data=dict(body,body="different"),status=409)
        await self.call(data=card(body=" A BINARY DIGIT. ",topic="other"),status=409)
        self.assertEqual((await self.call(view="mine"))["items"][0]["status"],"pending")
        self.assertEqual((await self.call("teacher-private"))["pending_count"],1)
        self.assertEqual((await self.call("teacher-private",group="other"))["pending_count"],0)
        self.assertEqual((await self.call("peer-private"))["items"],[])
        await self.action(pid,"helpful",status=404)
        await self.review(pid,"approve",group="other",status=404)
        await self.review(pid,"approve",revision=1)
        await self.review(pid,"feature",revision=1,status=409)
        own_time = (await self.call(view="mine"))["items"][0]["created_at"]
        self.assertTrue(own_time)
        self.assertEqual((await self.call())["items"][0]["created_at"],own_time)
        published = await self.call("teacher-private",view="published")
        self.assertEqual(published["items"][0]["created_at"],own_time)
        self.assertIsNone((await self.call("peer-private"))["items"][0]["created_at"])
        self.assertEqual((await self.call(group="other"))["total"],0)
        await self.action(pid,"save",group="other",status=404)
        await self.action(pid,"helpful","writer-private",status=403)
        await self.action(pid,"report","writer-private",status=403)
        await self.action(pid,"withdraw",status=404)
        await asyncio.gather(*(self.action(pid,"helpful") for _ in range(4)))
        await self.review(pid,"feature")
        summary = await self.call()
        self.assertEqual((summary["published"],summary["featured_count"],summary["helpful_received"],
                          summary["reputation"]),(1,1,1,32))
        await self.action(pid,"helpful",active=False)
        await self.review(pid,"unfeature")
        self.assertEqual((await self.call())["reputation"],10)
        await self.action(pid,"withdraw","writer-private")
        self.assertEqual((await self.call())["reputation"],0)
        self.assertEqual((await self.call("peer-private"))["total"],0)
        await self.review(pid,"approve",status=409)

    async def test_revision_parent_is_private_and_awarded_only_when_published(self):
        pid = (await self.call(data=card()))["id"]
        first = card(parent_id=pid,body="Either zero or one.")
        await self.call(data=first,status=409)
        await self.review(pid,"reject",reason="Show two values.")
        await self.call("peer-private",data=first,status=404)
        await self.call(group="other",data=first,status=404)
        await self.call(data=card(parent_id=pid,body="Ａ binary DIGIT."),status=422)
        self.assertEqual((await self.call(view="returned"))["revision_task_count"],1)
        sent = await asyncio.gather(*(self.call(data=first) for _ in range(4)))
        self.assertEqual(len({r["id"] for r in sent}),1)
        key = sent[0]["id"]
        await self.action(pid,"withdraw","writer-private",status=409)
        await self.call(data=dict(first,parent_id=None),status=409)
        await self.call(data=card(parent_id=pid,body="Try another version."),status=409)
        page = await self.call(view="returned")
        self.assertTrue(page["items"][0]["has_revision"])
        self.assertEqual(page["revision_task_count"],0)
        item = (await self.call("teacher-private"))["items"][0]
        self.assertEqual(item["previous"]["body"],card()["body"])
        self.assertEqual(item["previous"]["reason"],"Show two values.")
        await self.review(key,"approve")
        self.assertTrue((await self.call(path="/contributions"))["revised_published"])
        await self.action(key,"save")
        for view in ("feed","saved"):
            post = (await self.call("peer-private",view=view))["items"][0]
            self.assertFalse({"previous","has_revision","parent_id"} & post.keys())
            self.assertNotIn("Show two values.",str(post))
        await self.action(key,"report")
        self.assertFalse((await self.call(path="/contributions")).get("revised_published"))
        await self.review(key,"remove",reason="Add an example.")
        latest = (await self.call(data=card(parent_id=key,body="One bit, e.g. 0 or 1.")))["id"]
        item = (await self.call("teacher-private"))["items"][0]
        self.assertEqual((item["id"],item["previous"]["reason"]),(latest,"Add an example."))
        self.assertNotIn("Show two values.",str(item))

    async def test_paper_revision_cannot_change_paper_or_bypass_grade(self):
        await self.attempt("writer-private",teacher=True)
        old = (await self.call(data=card(kind="solution",question_id=Q)))["id"]
        await self.review(old,"reject",reason="Show working.")
        edit = card(parent_id=old,body="Write the units at each step.")
        await self.call(data=edit,status=422)
        await self.call(data=dict(edit,kind="solution",question_id=Q[:-1]+"3"),status=422)
        await self.call(data=dict(edit,kind="pitfall",question_id=Q),status=422)
        await self.db.execute("DELETE FROM school_reviews")
        await self.call(data=dict(edit,kind="solution",question_id=Q),status=403)
        await self.attempt("writer-private",teacher=True)
        await self.call(data=dict(edit,kind="solution",question_id=Q))

    async def test_report_hidden_moderation_and_owner_note(self):
        pid = (await self.call(data=card()))["id"]
        await self.review(pid,"approve")
        await self.action(pid,"save")
        await self.action(pid,"report")
        await self.action(pid,"report")
        report = await self.call("teacher-private",view="reported")
        self.assertEqual((report["reported_count"],report["items"][0]["report_count"]),(1,1))
        self.assertEqual((await self.call())["reputation"],0)
        self.assertEqual((await self.call("peer-private",view="saved"))["saved_count"],0)
        await self.review(pid,"approve")
        await self.action(pid,"report")
        self.assertEqual((await self.call("teacher-private",view="reported"))["total"],0)
        await self.action(pid,"report","another")
        self.assertEqual((await self.call("teacher-private",view="reported"))["items"][0]["report_count"],1)
        await self.review(pid,"remove",reason="重新核对分类")
        self.assertEqual((await self.call("peer-private",view="saved"))["items"],[])
        mine = (await self.call(view="mine"))["items"][0]
        self.assertEqual((mine["status"],mine["reason"]),("removed","重新核对分类"))
        key = (await self.call(data=card()))["id"]
        await self.review(key,"reject",reason="换个例子")
        self.assertEqual((await self.call("teacher-private",view="archived"))["total"],2)

    async def test_question_requires_a_live_grade_and_never_exposes_attempt(self):
        example = card(kind="pitfall",question_id=Q)
        await self.call(data=example,status=403)
        await self.attempt("writer-private",teacher=True)
        key=(await self.call(data=example))["id"]
        await self.review(key,"approve")
        await self.attempt("peer-private")
        self.assertEqual((await self.call("peer-private",question_id=Q))["total"],0)
        await self.action(key,"save",status=404)
        grant = await self.db.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
                      VALUES('test-group','peer-private','grading') RETURNING grant_version""")
        await self.attempt("peer-private",grant=grant)
        peer = await self.call("peer-private",question_id=Q)
        self.assertEqual(peer["total"],1)
        self.assertIsNone(peer["items"][0]["created_at"])
        await self.action(key,"save")
        self.assertEqual((await self.call("peer-private",view="saved"))["total"],1)
        await self.db.execute("DELETE FROM school_ai_permissions WHERE tenant_id='test-group'")
        self.assertEqual((await self.call("peer-private",view="saved"))["total"],0)
        await self.action(key,"helpful",status=404)

    async def test_saved_pagination_starter_and_class_deck(self):
        deck = await fetch_cards(self.pool,"test-group","peer-private")
        self.assertTrue(deck and all(x["starter"] for x in deck))
        starter=deck[0]["id"]
        pid=(await self.call(data=card()))["id"]
        await self.review(pid,"approve")
        await self.action(starter,"helpful",status=422)
        await self.action("ch1-99","save",status=404)
        await self.action(starter,"save")
        await self.action(pid,"save")
        self.assertEqual((await self.call("peer-private",limit=1,view="saved"))["items"][0]["id"],starter)
        page = await self.call("peer-private",limit=1,offset=1,view="saved")
        self.assertEqual((page["total"],page["items"][0]["id"]),(2,pid))
        self.assertIsNone(page["items"][0]["created_at"])
        self.assertEqual((await self.call("peer-private",view="saved",kind="solution"))["total"],0)
        refreshed=await fetch_cards(self.pool,"test-group","peer-private")
        self.assertEqual(len(refreshed),len(deck)+1)
        self.assertTrue(refreshed[0]["saved"] and refreshed[-1]["saved"])
        self.assertFalse((await fetch_cards(self.pool,"other","peer-private"))[0]["saved"])
        await self.action(starter,"save",active=False)
        await self.action(pid,"withdraw","writer-private")
        self.assertEqual((await self.call("peer-private",view="saved"))["saved_count"],0)

    async def test_block_identity_links_and_invalid_types(self):
        for text in ["示 例 姓 名","a@example.invalid","手机号 12345","https://example.invalid",
                     "example.com","<img src=x>","my name is Alice","学号: 001","www.example.org"]:
            await self.call(data=card(body=text),status=422)
        await self.call(data=card(kind="solution"),status=422)
        await self.call(data=card(question_id=Q),status=422)
        await self.call(data=card(author_id="someone"),status=422)
        await self.call(data=card(state="published"),status=422)
        pid=(await self.call(data=card()))["id"]
        await self.review(pid,"reject",reason="示例姓名",status=422)
        await self.review(pid,"approve")
        await self.action(pid,"save",active="false",status=422)
        await self.action(pid,"report",active=False,status=422)
