"""Student-only explicit draft lifecycle, rejection and concurrent retries."""
import asyncio
from unittest.mock import AsyncMock
from uuid import uuid4
import unittest

from fastapi import HTTPException, Request

from as_cards import BY_ID, TOPICS
import card_drafts
import community
import test_student_path as fixtures
from test_student_path import ME, OTHER, PEER, TENANT


PATH = "/v1/community/drafts"


class Drafts(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await fixtures.StudentPath.asyncSetUp(self)
        async def student(request: Request):
            subject = request.headers.get("user",ME)
            if subject == "teacher":
                raise HTTPException(403)
            return dict(subject_id=subject,tenant_id=request.headers.get("group",TENANT))
        self.app.include_router(card_drafts.routes(student,AsyncMock()))
        self.app.include_router(community.routes(student,student,AsyncMock()))
        self.app.state.local_names = {(TENANT,ME):"示例姓名"}
        self.path = PATH+"/"+str(uuid4())
        self.content = dict(topic="Arrays",title="What is the last valid index in 0..5?",body="",revision=0)

    async def test_parent_survives_edit_and_replay_but_not_erasure(self):
        root = dict(topic="Arrays",title="Which index?",body="Five.",kind="flashcard",request_id=str(uuid4()))
        parent = (await self.client.post("/v1/community",json=root)).json()["id"]
        await self.db.execute("UPDATE school_community_posts SET state='rejected', review_note='Explain bounds.'")
        draft = self.content | dict(parent_id=parent,body="Count from zero.")
        self.assertEqual((await self.client.put(self.path,json=draft,headers={"user":PEER})).status_code,404)
        self.assertEqual((await self.client.put(self.path,json=draft)).status_code,200)
        self.assertEqual((await self.client.get(self.path)).json()["previous"]["reason"],"Explain bounds.")
        mine = (await self.client.get("/v1/community?view=returned")).json()["items"][0]
        self.assertEqual(mine["draft_id"],self.path.split("/")[-1])
        review = (await self.client.get("/v1/teacher/community?view=archived")).json()
        self.assertNotIn("draft_id",str(review))
        self.assertNotIn("Count from zero.",str(review))
        self.assertEqual((await self.client.put(self.path,json=self.content|dict(revision=1))).status_code,409)
        send = draft | dict(revision=1,consent=True,request_id=str(uuid4()))
        for attempt in range(2):
            self.assertEqual((await self.client.post(self.path+"/submit",json=send)).status_code,200)
        self.assertEqual((await self.client.post(self.path+"/submit",json=send|dict(parent_id=None))).status_code,409)
        self.assertIsNone(await self.db.fetchval("SELECT parent_id FROM school_card_drafts"))
        self.assertEqual(await self.db.fetchval("SELECT count(parent_id) FROM school_community_posts"),1)

    async def test_half_card_and_privacy(self):
        for change in ({"title":""},{"topic":"outside"},{"title":"示例","body":"姓名"},
                       {"title":"a@b.com"},{"body":"<a>match</a>"},{"title":"0"*121},
                       {"learner_id":PEER},{"revision":True}):
            result = await self.client.put(self.path,json=self.content|change)
            self.assertEqual(result.status_code,422)
        self.assertEqual((await self.client.get(PATH)).json(),dict(items=[],limit=12))
        r = await self.client.put(self.path,json=self.content)
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.json()["revision"],1)
        summary = (await self.client.get(PATH)).json()["items"]
        self.assertEqual(len(summary),1)
        self.assertEqual(set(summary[0]),{"id","revision","title","topic","updated_at"})
        self.assertEqual((await self.client.get(self.path)).json(),summary[0]|{"body":""})
        for other in ({"user":PEER},{"group":OTHER}):
            self.assertEqual((await self.client.get(PATH,headers=other)).json()["items"],[])
            self.assertEqual((await self.client.get(self.path,headers=other)).status_code,404)
            self.assertEqual((await self.client.delete(self.path+"?revision=1",headers=other)).status_code,404)
        self.assertEqual((await self.client.get(PATH,headers={"user":"teacher"})).status_code,403)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_community_posts"),0)

    async def test_retries_do_not_overwrite_or_restore(self):
        saves = await asyncio.gather(*(self.client.put(self.path,json=self.content) for _ in range(4)))
        self.assertTrue(all(r.status_code==200 and r.json()["revision"]==1 for r in saves))
        edits = await asyncio.gather(*(self.client.put(self.path,json=self.content|dict(
            revision=1,body=answer)) for answer in ("one","two")))
        self.assertEqual(sorted(r.status_code for r in edits),[200,409])
        self.assertEqual((await self.client.delete(self.path+"?revision=1")).status_code,409)
        for _ in range(2):
            self.assertEqual((await self.client.delete(self.path+"?revision=2")).status_code,200)
        self.assertEqual((await self.client.put(self.path,json=self.content)).status_code,409)
        self.assertEqual((await self.client.get(self.path)).status_code,404)
        self.assertEqual(tuple(await self.db.fetchrow("SELECT state,title,body,topic FROM school_card_drafts")),
                         ("discarded","","",""))

    async def test_submit_consumes_exactly_one_draft(self):
        second = PATH+"/"+str(uuid4())
        for path in (self.path,second):
            self.assertEqual((await self.client.put(path,json=self.content)).status_code,200)
        payload = self.content|dict(revision=1,request_id=str(uuid4()),consent=True,body="5, the upper bound.")
        submit = self.path+"/submit"
        for error in (dict(consent=False),dict(consent=1),dict(title=""),dict(body="示例姓名"),
                      dict(body=payload["title"].upper()),dict(extra=1)):
            self.assertEqual((await self.client.post(submit,json=payload|error)).status_code,422)
        replies = await asyncio.gather(*(self.client.post(submit,json=payload) for _ in range(4)))
        self.assertTrue(all(r.status_code==200 and r.json()==replies[0].json() for r in replies))
        self.assertEqual(replies[0].json()["status"],"pending")
        for path in (self.path,second):
            self.assertEqual((await self.client.post(path+"/submit",json=payload|dict(body="Changed"))).status_code,409)
        self.assertEqual((await self.client.post(second+"/submit",json=payload)).status_code,409)
        self.assertEqual((await self.client.get(second)).status_code,200)
        self.assertEqual((await self.client.get(self.path)).status_code,404)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_community_posts"),1)
        self.assertEqual(tuple(await self.db.fetchrow(
            "SELECT title,body,topic FROM school_card_drafts WHERE state='submitted'")),("","",""))

    async def test_local_examples_and_originality(self):
        seen = []
        for topic in TOPICS:
            response = await self.client.get(PATH+"/examples",params={"topic":topic})
            rows = response.json()
            self.assertEqual(rows["topic"],topic)
            self.assertEqual(rows["items"],[dict(front=BY_ID[k]["front"],back=BY_ID[k]["back"]) for k in TOPICS[topic]])
            seen.extend(TOPICS[topic])
        self.assertEqual(set(seen),set(BY_ID))
        item = BY_ID["ch1-02"]
        direct = dict(kind="flashcard",topic=item["topic"],title=item["front"].upper(),
                      body="  "+item["back"],request_id=str(uuid4()))
        self.assertEqual((await self.client.post("/v1/community",json=direct)).status_code,422)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_card_drafts"),0)
