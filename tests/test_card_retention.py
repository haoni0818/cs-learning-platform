"""Author-only cross-day flashcard self-reports on synthetic validation data."""
from datetime import timedelta
import os
from types import SimpleNamespace
import unittest
from urllib.parse import urlsplit
from uuid import UUID, uuid4

import asyncpg

import community
from production_store import issue_token, migrate
from revision import save_snapshot
import study_growth


CLASS, AUTHOR = str(uuid4()), "writer"
PEERS = ("one", "two", "three")


class CardRetention(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        url = os.getenv("SCHOOL_TEST_DATABASE_URL","")
        uri = urlsplit(url)
        if (uri.hostname not in ("127.0.0.1","localhost","::1")
                or uri.path!="/cs_validation_v023" or uri.query):
            self.skipTest("Needs the isolated validation PostgreSQL database")
        self.db = await asyncpg.connect(url)
        self.addAsyncCleanup(self.db.close)
        self.assertEqual(await self.db.fetchval("SELECT current_database()"),"cs_validation_v023")
        schema = "retention_"+uuid4().hex
        await self.db.execute("CREATE SCHEMA "+schema)
        self.addAsyncCleanup(self.db.execute,"DROP SCHEMA "+schema+" CASCADE")
        await self.db.execute("SET search_path TO "+schema)
        await migrate(self.db)
        self.today = await self.db.fetchval(study_growth.TODAY_SQL)
        for user in (*PEERS,AUTHOR):
            await save_snapshot(self.db,CLASS,user,dict(records=[],topics=[]))
        self.first = await self.card("First example")

    async def card(self, title, author=AUTHOR):
        post = community.Contribution(kind="flashcard",topic="数制与单位",request_id=uuid4(),
                                      title=title,body="Synthetic answer")
        key = (await community._submit(self.db,CLASS,author,post))["id"]
        await self.moderate(key,"approve")
        return key

    async def moderate(self, key, action):
        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace()))
        async with self.db.transaction():
            await community._moderate(request,self.db,CLASS,"marker",UUID(key),
                                      community.Review(action=action))

    async def check(self, user, *steps, card=None, tenant=CLASS):
        # (days ago, stage) in sequence order. day=0 is today in Shanghai.
        await self.db.executemany("""INSERT INTO school_card_checks
            (tenant_id,learner_id,request_id,card_id,checked_on,stage,due_on,xp)
            VALUES($1,$2,$3,$4,$5,$6,$5,0)""",[
                (tenant,user,uuid4(),card or self.first,self.today-timedelta(days=ago),stage)
                for ago,stage in steps])

    async def assertEarned(self, expected, author=AUTHOR, tenant=CLASS, allowed=None):
        result = await community._card_retention(self.db,tenant,author,allowed)
        self.assertEqual(result,dict(earned=expected))

    async def test_first_check_and_new_misses_reset_the_signal(self):
        for user in PEERS[:2]:
            await self.check(user,(6,0),(6,1),(5,2))
        await self.check("three",(6,1),(5,2))
        await self.assertEarned(False)
        await self.check("three",(4,0),(3,0),(3,1),(3,1))
        await self.assertEarned(False)
        await self.check("three",(2,2))
        await self.assertEarned(True)
        await self.check("three",(2,0),(2,1))
        await self.assertEarned(False)
        await self.check("three",(1,2),(0,0),(-1,1))
        await self.assertEarned(False)

    async def test_each_peer_once_across_live_cards_and_only_to_author(self):
        second = await self.card("Second example")
        other = await self.card("Different author","one")
        for key in (self.first,second,other):
            for user in (AUTHOR,"one","two"):
                await self.check(user,(2,0),(1,1),(0,2),card=key)
        await self.check("three",(2,0),card=self.first)
        await self.check("three",(1,1),card=second)
        await self.check("three",(2,0),(1,1),card=other)
        await self.check("three",(2,0),(1,1),tenant="other")
        await self.assertEarned(False)
        await self.check("three",(1,0),(0,1),card=second)
        before = await study_growth._week(self.db,CLASS,AUTHOR)
        await self.assertEarned(True)
        await self.assertEarned(False,author="two")
        await self.assertEarned(False,tenant="other")
        self.assertEqual(await study_growth._week(self.db,CLASS,AUTHOR),before)
        self.assertEqual((await community._summary(self.db,CLASS,AUTHOR))["reputation"],20)
        async with self.db.transaction():
            await community._interact(self.db,CLASS,"one",second,
                                      community.Interaction(action="report",active=True))
        await self.assertEarned(False)
        await self.moderate(second,"approve")
        await self.assertEarned(True)
        await self.moderate(second,"remove")
        await self.assertEarned(False)
        await self.check("three",(0,1))
        await self.assertEarned(True)
        async with self.db.transaction():
            await community._interact(self.db,CLASS,AUTHOR,self.first,
                                      community.Interaction(action="withdraw",active=True))
        await self.assertEarned(False)

    async def test_current_class_membership_and_local_roster(self):
        former,teacher,guest = (str(uuid4()) for _ in range(3))
        for user in (*PEERS,former,teacher,guest):
            await self.check(user,(1,0),(0,1))
        await issue_token(self.db,CLASS,teacher,"teacher",1)
        await issue_token(self.db,str(uuid4()),former,"student",1)
        await self.assertEarned(True)
        await self.assertEarned(False,allowed=list(PEERS[:2]))
        await self.assertEarned(False,allowed=[])
        await self.db.execute("""INSERT INTO school_accounts
            (tenant_id,learner_id,login_name,pass_key,salt,active)
            VALUES($1,'three','sample','','',false)""",CLASS)
        await self.assertEarned(False)
        await issue_token(self.db,CLASS,guest,"student",1)
        await self.assertEarned(True)
        await self.db.execute("UPDATE school_tokens SET expires_at=now() WHERE subject_id=$1",guest)
        await self.assertEarned(False)
