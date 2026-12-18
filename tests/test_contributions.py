"""Private contribution milestones on an isolated, synthetic class."""
import os
from types import SimpleNamespace
import unittest
from urllib.parse import urlsplit
from uuid import UUID, uuid4

import asyncpg
from fastapi import HTTPException

import community
from production_store import migrate
import study_growth


CLASS, AUTHOR = "mock-class", "writer"
TOPIC = "数制与单位"
EMPTY = dict(topics=[],pending_topics=[],returned=0,saved_by_class=False,practiced_by_class=False)


class Contributions(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        url = os.getenv("SCHOOL_TEST_DATABASE_URL","")
        uri = urlsplit(url)
        if (uri.hostname not in ("127.0.0.1","localhost","::1")
                or uri.path!="/cs_validation_v023" or uri.query):
            self.skipTest("Needs the isolated validation PostgreSQL database")
        self.db = await asyncpg.connect(url)
        self.addAsyncCleanup(self.db.close)
        self.assertEqual(await self.db.fetchval("SELECT current_database()"), "cs_validation_v023")
        schema = "contributions_"+uuid4().hex
        await self.db.execute("CREATE SCHEMA "+schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA "+schema+" CASCADE")
        await self.db.execute("SET search_path TO "+schema)
        await migrate(self.db)
        self.number = 0

    def recap(self, user=AUTHOR, group=CLASS):
        return community._contributions(self.db,group,user)

    async def submit(self, topic=TOPIC):
        self.number += 1
        post = community.Contribution(kind="flashcard",topic=topic,request_id=uuid4(),
            title="Examples of binary numbers "+str(self.number),body="Private synthetic response")
        return (await community._submit(self.db,CLASS,AUTHOR,post))["id"]

    async def moderate(self, key, action, reason=None):
        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))
        async with self.db.transaction():
            await community._moderate(request,self.db,CLASS,"marker",UUID(key),
                                      community.Review(action=action,reason=reason))

    async def react(self, user, key, action="save", active=True):
        async with self.db.transaction():
            await community._interact(self.db,CLASS,user,key,community.Interaction(action=action,active=active))

    async def practice(self, user, key):
        async with self.db.transaction():
            await study_growth._check(self.db,CLASS,user,key,study_growth.SelfCheck(known=True,request_id=uuid4()))

    async def test_private_aggregation_distinct_peers_and_reversals(self):
        first, second = await self.submit(), await self.submit()
        self.assertEqual(await self.recap(),dict(EMPTY,pending_topics=[TOPIC]))
        await self.moderate(first,"approve")
        await self.moderate(second,"approve")
        self.assertEqual(await self.recap(),dict(EMPTY,topics=[TOPIC]))
        with self.assertRaises(HTTPException) as refused:
            await self.react(AUTHOR,first,"helpful")
        self.assertEqual(refused.exception.status_code,403)
        for user in [AUTHOR,"one","two","one"]:
            for card in [first,second]:
                await self.react(user,card)
                await self.practice(user,card)
        # A different class with the very same card ID cannot push the
        # author's practice milestone over the minimum audience size.
        await self.db.execute("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            VALUES('another','three',$1,$2,current_date,1,current_date+1,2)""",uuid4(),first)
        self.assertEqual(await self.recap(),dict(EMPTY,topics=[TOPIC]))
        before = await study_growth._week(self.db,CLASS,AUTHOR)
        await self.react("three",first)
        self.assertEqual(await self.recap(),dict(EMPTY,topics=[TOPIC],saved_by_class=True))
        await self.practice("three",first)
        active = dict(EMPTY,topics=[TOPIC],saved_by_class=True,practiced_by_class=True)
        self.assertEqual(await self.recap(),active)
        self.assertEqual(await self.recap("three"),EMPTY)
        self.assertEqual(await self.recap(group="another"),EMPTY)
        self.assertEqual(await study_growth._week(self.db,CLASS,AUTHOR),before)
        self.assertEqual((await community._summary(self.db,CLASS,AUTHOR))["reputation"],20)
        await self.react("three",first,active=False)
        self.assertEqual(await self.recap(),dict(active,saved_by_class=False))
        await self.react("three",first)
        await self.react("one",first,"helpful")
        await self.moderate(first,"feature")
        self.assertEqual((await community._summary(self.db,CLASS,AUTHOR))["reputation"],42)
        await self.react("one",first,"helpful",False)
        await self.moderate(first,"unfeature")
        self.assertEqual((await community._summary(self.db,CLASS,AUTHOR))["reputation"],20)
        await self.react("two",first,"report")
        self.assertEqual(await self.recap(),dict(EMPTY,topics=[TOPIC]))
        await self.moderate(first,"approve")
        self.assertEqual(await self.recap(),active)
        await self.react(AUTHOR,first,"withdraw")
        self.assertEqual(await self.recap(),dict(EMPTY,topics=[TOPIC]))
        await self.moderate(second,"remove")
        self.assertEqual(await self.recap(),dict(EMPTY,returned=1))
        self.assertEqual((await community._summary(self.db,CLASS,AUTHOR))["reputation"],0)

    async def test_topics_are_allowlisted_and_returned_notes_are_private(self):
        keys = [await self.submit(t) for t in ("声音采样","other",TOPIC,TOPIC,"字符编码")]
        for key in keys[:3]:
            await self.moderate(key,"approve")
        await self.moderate(keys[3],"reject","补充解题过程")
        self.assertEqual(await self.recap(),dict(EMPTY,topics=[TOPIC,"声音采样"],
                                               pending_topics=["字符编码"],returned=1))
        await self.moderate(keys[1],"remove","练习目标不清晰")
        self.assertEqual((await self.recap())["returned"],2)

        async def archive(user=AUTHOR,group=CLASS,offset=0):
            return await community._page(self.db,group,user,"returned","flashcard",None,offset,1)

        self.assertEqual((await archive("peer"))["total"],0)
        self.assertEqual((await archive(group="another"))["total"],0)
        self.assertEqual((await archive())["items"][0]["reason"],"练习目标不清晰")
        self.assertEqual((await archive(offset=1))["items"][0]["reason"],"补充解题过程")
        self.assertEqual((await archive(offset=2))["items"],[])
        await self.react(AUTHOR,keys[3],"withdraw")
        self.assertEqual((await self.recap())["returned"],1)
        self.assertEqual((await archive())["total"],1)
