"""Weekly class quest. All posts and readers are synthetic and schema-local."""
from datetime import datetime, timedelta, timezone
import os
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

import asyncpg
from fastapi import FastAPI, HTTPException, Request
import httpx

import class_quest
import community
from production_store import migrate
from revision import save_snapshot
from test_community import local_test_db


URL = "/v1/community/quest"
MONDAY = datetime(2026, 12, 13, 16, tzinfo=timezone.utc)  # Shanghai Monday midnight.


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class ClassQuest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        schema = "quest_" + uuid4().hex
        db = self.db = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                              server_settings={"search_path": schema})
        self.addAsyncCleanup(db.close)
        await db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await migrate(db)
        for tenant in ("one", "two"):
            for user in ("author", "a", "b", "c", "d"):
                await save_snapshot(db, tenant, user, {})

        async def student(request: Request):
            if request.headers.get("user") == "teacher":
                raise HTTPException(403)
            return dict(tenant_id="one", subject_id=request.headers.get("user", "a"))

        self.app = FastAPI()
        self.app.state.pool = db
        self.app.include_router(class_quest.routes(student, AsyncMock()))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=self.app), base_url="http://test", trust_env=False))

    async def post(self, *, tenant="one", key=None, state="published"):
        pid = key or uuid4()
        await self.db.execute("""INSERT INTO school_community_posts
            (tenant_id,id,author_id,request_id,content_key,kind,topic,title,body,state,created_at)
            VALUES ($1,$2,'author',$3,$4,'flashcard','Arrays','Private title','Private body',$5,
                    '2020-01-01T00:00:00Z')""", tenant, pid, uuid4(), pid.bytes, state)
        return pid

    async def vote(self, pid, reader, at, tenant="one"):
        await self.db.execute("""INSERT INTO school_community_interactions
            (tenant_id,learner_id,item_id,post_id,helpful,helpful_since)
            VALUES ($1,$2,$3,$4,true,$5)""", tenant, reader, str(pid), pid, at)

    async def test_shanghai_boundary_distinct_readers_and_class_scope(self):
        first, second = await self.post(), await self.post()
        await self.post(tenant="two", key=first)
        await self.vote(first, "author", MONDAY)
        await self.vote(first, "a", MONDAY)
        await self.vote(second, "a", MONDAY)
        await self.vote(first, "b", MONDAY - timedelta(microseconds=1))
        await self.vote(first, "c", None)
        await self.vote(first, "d", MONDAY + timedelta(hours=1))
        await self.vote(first, "b", MONDAY, "two")
        await community._toggle(self.db, "one", "b", str(first), first, "save", True)
        result = await class_quest.read(self.db, "one", "a", as_of=MONDAY)
        self.assertEqual(result["week_start"].isoformat(), "2026-12-14")
        self.assertEqual(result["progress"], 1)
        later = await class_quest.read(self.db, "one", "c", as_of=MONDAY+timedelta(hours=1))
        self.assertEqual(later["progress"], 2)
        reset = await class_quest.read(self.db, "one", "d", as_of=MONDAY+timedelta(days=7))
        self.assertEqual(reset["progress"], 0)

    async def test_live_reactions_undo_and_withdrawal_recalculate_anonymous_progress(self):
        await self.post(state="pending")
        self.assertFalse((await self.client.get(URL)).json()["has_posts"])
        pid = await self.post()
        for reader in ("a", "b", "c", "d"):
            await community._interact(self.db, "one", reader, str(pid),
                                      community.Interaction(action="helpful", active=True))
        result = (await self.client.get(URL)).json()
        self.assertEqual(result, dict(week_start=result["week_start"], progress=3,
                                      target=3, has_posts=True))
        self.assertEqual((await self.client.get(URL, headers={"user":"author"})).json(), result)
        for reader in ("c", "d"):
            await community._interact(self.db, "one", reader, str(pid),
                                      community.Interaction(action="helpful", active=False))
        self.assertEqual((await self.client.get(URL)).json()["progress"], 2)
        await community._interact(self.db, "one", "author", str(pid),
                                  community.Interaction(action="withdraw", active=True))
        result = (await self.client.get(URL)).json()
        self.assertFalse(result["has_posts"])
        self.assertEqual(result["progress"], 0)

    async def test_roster_and_disabled_account_checks_apply_to_both_sides(self):
        pid = await self.post()
        await self.vote(pid, "a", MONDAY)
        await self.vote(pid, "b", MONDAY)
        await self.db.execute("""INSERT INTO school_accounts
            (tenant_id,learner_id,login_name,pass_key,salt,active)
            VALUES ('one','b','disabled','x','y',false)""")
        for user in ("teacher","b","not-a-member"):
            self.assertEqual((await self.client.get(URL, headers={"user":user})).status_code, 403)
        active = await class_quest.read(self.db, "one", "a", as_of=MONDAY)
        self.assertEqual(active["progress"], 1)
        hidden = await class_quest.read(self.db, "one", "a", ["a"], as_of=MONDAY)
        self.assertEqual(hidden["progress"], 0)
        self.assertFalse(hidden["has_posts"])
