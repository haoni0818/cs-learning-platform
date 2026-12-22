"""Exercise the school HTTP and SSE endpoints on a private schema and test Redis DB."""
import asyncio
import json
import os
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import UUID, uuid4


@unittest.skipUnless(os.getenv("SCHOOL_TEST_DATABASE_URL") and os.getenv("SCHOOL_TEST_REDIS_URL"),
                     "Set isolated PostgreSQL and Redis test URLs")
class AttemptUpdatesTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import asyncpg
        import httpx
        import uvicorn
        import attempt_updates
        import student_presence
        from ai_permissions import set_permissions
        from production_api import app
        from production_store import import_questions, issue_token, migrate

        redis_url = os.environ["SCHOOL_TEST_REDIS_URL"]
        pg_url = urlsplit(os.environ["SCHOOL_TEST_DATABASE_URL"])
        schema = "updates_" + uuid4().hex
        settings = "&".join(filter(None, (pg_url.query, "search_path=" + schema)))
        dsn = pg_url._replace(query=settings).geturl()
        self.db = await asyncpg.connect(dsn)
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await migrate(self.db)
        await import_questions(self.db, [dict(id="test-q", topic="Numbers", max_marks=2,
            prompt="Convert binary 101 and 111.", rubric="PRIVATE RUBRIC for the teacher")])
        tenant, other = str(uuid4()), str(uuid4())
        self.auth = {}
        self.accounts = {}
        for name, role, group in (("student", "student", tenant), ("peer", "student", tenant),
                                  ("reader", "student", tenant), ("teacher", "teacher", tenant),
                                  ("outside", "teacher", other), ("outsider", "student", other)):
            subject = str(uuid4())
            token = await issue_token(self.db, group, subject, role, 1)
            self.auth[name] = {"Authorization": "Bearer " + token}
            self.accounts[name] = (group, subject, role)
            if name == "student":
                self.student = subject
                await set_permissions(self.db, group, subject, ["grading"])

        # Track only this test's dedicated LISTEN socket so a fault cannot affect another connection.
        self.listeners = []
        async def open_listener(*args, **kwargs):
            conn = await asyncpg.connect(*args, **kwargs)
            self.listeners.append(conn)
            return conn
        listener_driver = SimpleNamespace(connect=open_listener, PostgresError=asyncpg.PostgresError,
                                          InterfaceError=asyncpg.InterfaceError)
        self.enterContext(patch.object(attempt_updates, "asyncpg", listener_driver))
        self.enterContext(patch.dict(os.environ, {"DATABASE_URL": dsn, "REDIS_URL": redis_url,
                               "OPENAI_API_KEY": "", "OPENAI_API_KEY_FILE": "", "SCHOOL_OPENAI_DPAPI_FILE": ""}))
        server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=0, ws="none",
                                access_log=False, log_level="error", timeout_graceful_shutdown=3))
        task = asyncio.create_task(server.serve())
        async def shutdown():
            server.should_exit = True
            await asyncio.wait_for(task, 8)
        self.addAsyncCleanup(shutdown)
        async with asyncio.timeout(10):
            while not server.started:
                if task.done():
                    await task
                    self.fail("School API failed to start")
                await asyncio.sleep(.02)
        self.updates = app.state.updates
        await self.wait_online()

        async def release_accounts():
            cache = app.state.redis
            for group, subject, role in self.accounts.values():
                if role == "student":
                    await student_presence.leave(cache, student_presence.scope_id(group, subject))
                lanes = ("attempt-events", "submit", "daily-check", "community_post", "community_actions",
                         "moderation_actions", "assign-followups", "cancel-followups")
                await cache.delete(*(f"school:rate:{lane}:{group}:{subject}" for lane in lanes))
        self.addAsyncCleanup(release_accounts)
        port = server.servers[0].sockets[0].getsockname()[1]
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            base_url=f"http://127.0.0.1:{port}", trust_env=False, timeout=6))

    async def wait_online(self):
        async with asyncio.timeout(8):
            while not self.updates.online:
                await asyncio.sleep(.02)

    async def stream(self, user):
        response = await self.enterAsyncContext(self.client.stream(
            "GET", "/v1/attempt-events", headers=self.auth[user]))
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.headers["content-type"].startswith("text/event-stream"))
        self.assertEqual(response.headers["x-accel-buffering"], "no")
        lines = response.aiter_lines()
        await self.sync(lines)
        return lines

    async def sync(self, lines):
        async with asyncio.timeout(5):
            self.assertEqual(await anext(lines), "data: sync")
            self.assertEqual(await anext(lines), "")

    async def submit(self):
        response = await self.client.post("/v1/attempts", headers=self.auth["student"], json={
            "question_id": "test-q", "request_id": str(uuid4()), "answer": "A equals 5. B equals 6.",
            "ai_grading_consent": True, "practice_only": False})
        self.assertEqual(response.status_code, 200)
        return response.json()["attempt_id"]

    async def history(self, user="student"):
        result = await self.client.get("/v1/attempts", headers=self.auth[user])
        self.assertEqual(result.status_code, 200)
        for forbidden in ("PRIVATE", "suggested_score", "validation_code", "mark_points", "rubric", "evidence"):
            self.assertNotIn(forbidden, result.text)
        return result.json()

    async def publish(self, aid, account="teacher"):
        return await self.client.put("/v1/teacher/reviews/" + aid, headers=self.auth[account],
            json={"score": 1, "previous_revision": 0, "feedback": "Teacher published feedback"})

    async def watch_club(self):
        self.room = {name: await self.stream(name) for name in self.accounts}

    async def expect_club(self, *names):
        """Check the entire wire event including the absence of metadata or extra lines."""
        async with asyncio.timeout(5):
            for name in names:
                self.assertEqual(await anext(self.room[name]), "data: club", name)
                self.assertEqual(await anext(self.room[name]), "", name)
            # A subsequent NOTIFY on the same listener delimits any earlier events
            # without guessing a quiet period or cancelling the stream. A sync may
            # flush before a coalesced club, so read a second independent marker too.
            for _ in range(2):
                await self.db.execute("""
                    SELECT pg_notify('school_attempt_changed',encode(sha256(convert_to(
                        CASE WHEN role='student' THEN tenant_id||'/'||subject_id ELSE tenant_id END,
                        'UTF8')), 'hex')) FROM school_tokens""")
                for name, lines in self.room.items():
                    self.assertEqual(await anext(lines), "data: sync", name)
                    self.assertEqual(await anext(lines), "", name)

    def card(self, title):
        return dict(kind="flashcard", topic="Records", title=title,
                    body="A record groups named fields of different types.", request_id=str(uuid4()))

    async def post_card(self, card):
        response = await self.client.post("/v1/community",headers=self.auth["student"],json=card)
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()["status"],"pending")
        return response.json()["id"]

    async def moderate_card(self, pid, action, revision):
        response = await self.client.put("/v1/teacher/community/"+pid, headers=self.auth["teacher"],
            json=dict(action=action,revision=revision,reason="Private moderation note"))
        self.assertEqual(response.status_code,200)

    async def test_club_pending_and_rejection_are_private_and_replays_are_silent(self):
        await self.watch_club()
        draft=self.card("Why would a library keep a record for each book?")
        pid=await self.post_card(draft)
        await self.expect_club("student","teacher")
        self.assertEqual(await self.post_card(draft),pid)
        await self.expect_club()
        await self.moderate_card(pid,"reject",1)
        await self.expect_club("student","teacher")

    async def test_club_publish_report_remove_withdraw_only_wake_the_same_class(self):
        await self.watch_club()
        members=("student","peer","reader","teacher")
        for action,noun in (("withdraw","book"),("report","room"),("remove","game")):
            with self.subTest(action=action):
                pid=await self.post_card(self.card("Which fields describe one "+noun+"?"))
                await self.expect_club("student","teacher")
                await self.moderate_card(pid,"approve",1)
                await self.expect_club(*members)
                if action=="remove":
                    await self.moderate_card(pid,action,2)
                    await self.expect_club(*members)
                    continue
                actor="student" if action=="withdraw" else "peer"
                for expected in (members,()):
                    response=await self.client.put("/v1/community/"+pid+"/action",
                        headers=self.auth[actor],json=dict(action=action,active=True))
                    self.assertEqual(response.status_code,200)
                    await self.expect_club(*expected)

    async def test_club_rollback_and_mixed_grading_notifications(self):
        import community
        await self.watch_club()
        tenant=self.accounts["student"][0]
        draft=community.Contribution(**self.card("How can a record store a stock item?"))
        tx=self.db.transaction()
        await tx.start()
        try:
            await community._submit(self.db,tenant,self.student,draft)
            self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_community_posts"),1)
        finally:
            await tx.rollback()
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_community_posts"),0)
        await self.expect_club()

        aid=UUID(await self.submit())
        for name in ("student","teacher"):
            await self.sync(self.room[name])
        # Both message types must survive a single commit in either delivery order.
        async with self.db.transaction():
            await community._submit(self.db,tenant,self.student,draft)
            await self.db.execute("UPDATE school_jobs SET state='manual' WHERE attempt_id=$1",aid)
        for name in ("student","teacher"):
            events=[]
            async with asyncio.timeout(5):
                for _ in range(2):
                    events.append(await anext(self.room[name]))
                    self.assertEqual(await anext(self.room[name]),"")
            self.assertCountEqual(events,["data: sync","data: club"])
        await self.expect_club()

    async def test_daily_only_notifies_teacher_after_new_committed_answer(self):
        import daily_items
        import daily_path
        import daily_quick
        import student_presence

        await self.watch_club()
        tenant, learner, _ = self.accounts["student"]
        day = await self.db.fetchval(daily_path.TODAY_SQL)
        topics = daily_items.TOPICS[:3]
        await self.db.execute("""INSERT INTO school_daily_paths
            (tenant_id,learner_id,day,topics,reasons) VALUES ($1,$2,$3,$4,$5)""",
            tenant,learner,day,topics,["private"]*3)
        item = daily_path.item_for(tenant,learner,day,topics[0],daily_quick.BASE)
        wrong = item.answer[:-1] + ("1" if item.answer[-1]=="0" else "0")
        first = daily_path.Check(day=day, index=0, topic=topics[0], tries=0, answer=wrong,
                                 quick=True, request_id=uuid4())

        transaction = self.db.transaction()
        await transaction.start()
        try:
            await daily_path._check(self.db,tenant,learner,first)
        finally:
            await transaction.rollback()
        # A payload equal to a learner's sync key still cannot target that
        # learner. Use the existing two sync markers to delimit silent streams.
        await self.db.execute("SELECT pg_notify('school_daily_changed',$1)",
                              student_presence.scope_id(tenant,learner))
        await self.expect_club()

        async def send(body):
            response = await self.client.post("/v1/daily-path/check", headers=self.auth["student"],
                                              json=body.model_dump(mode="json"))
            self.assertEqual(response.status_code,200)
            return response.json()

        retry = first.model_copy(update=dict(tries=1,answer=item.answer,request_id=uuid4()))
        for body, expected in ((first,False),(retry,True)):
            receipt = await send(body)
            self.assertEqual(receipt["correct"],expected)
            async with asyncio.timeout(5):
                self.assertEqual(await anext(self.room["teacher"]),"data: daily")
                self.assertEqual(await anext(self.room["teacher"]),"")
            self.assertEqual(await send(body),receipt)
            # No extra teacher event on replay, and no student or other-class
            # event on either the original insert or its replay.
            await self.expect_club()

    async def test_followup_wakes_only_assigned_student_and_teacher_on_commit(self):
        from production_store import import_questions
        from revision import save_snapshot
        from student_accounts import account_slot
        tenant=await self.db.fetchval("SELECT tenant_id FROM school_tokens WHERE subject_id=$1",self.student)
        await save_snapshot(self.db,tenant,self.student,dict(records=[],topics=[],materials=0))
        qid="9618_s24_11_q2"
        await import_questions(self.db,[dict(id=qid,topic="Binary",prompt="Example",rubric="Example",max_marks=2)])
        learner=await self.stream("student")
        teacher=await self.stream("teacher")
        peer=await self.stream("peer")
        observer=await self.stream("outside")
        idle=[asyncio.create_task(anext(it)) for it in (peer,observer)]
        try:
            res=await self.client.post("/v1/teacher/followups",headers=self.auth["teacher"],json={
                "views":[account_slot(tenant,self.student)],"question_id":qid,"request_id":str(uuid4())})
            self.assertEqual(res.status_code,200)
            await asyncio.gather(self.sync(learner),self.sync(teacher))
            result=await self.client.put("/v1/teacher/followups/"+res.json()["id"]+"/cancel",
                                         headers=self.auth["teacher"])
            self.assertEqual(result.status_code,200)
            await asyncio.gather(self.sync(learner),self.sync(teacher))
            self.assertFalse(any(task.done() for task in idle))
        finally:
            for task in idle:
                task.cancel()
            await asyncio.gather(*idle,return_exceptions=True)

    async def test_commit_worker_teacher_and_private_streams(self):
        from production_grading import process_one
        from student_feedback import TIPS

        self.assertEqual((await self.client.get("/v1/attempt-events")).status_code, 401)
        learner = await self.stream("student")
        teacher = await self.stream("teacher")
        peer = await self.stream("peer")
        outside = await self.stream("outside")
        aid = await self.submit()
        await self.sync(learner)
        await self.sync(teacher)
        self.assertEqual((await self.history())[0]["phase"], "queued")
        self.assertEqual(await self.history("peer"), [])
        self.assertEqual((await self.publish(aid, "outside")).status_code, 404)
        self.assertEqual((await self.publish(aid, "peer")).status_code, 403)

        async def local_transport(client, payload):
            nonlocal learner, teacher
            await self.sync(learner)
            self.assertEqual((await self.history())[0]["phase"], "grading")
            # Both "claimed" and "sending" may have signalled the previous subscribers.
            # Subscribe after those commits so a missing "complete" event cannot pass.
            learner = await self.stream("student")
            teacher = await self.stream("teacher")
            draft = {"suggested_score": 1, "study_tip": "check_calculation", "evidence": "PRIVATE note",
                     "mark_points": [{"criterion": "PRIVATE point", "awarded": 1, "quote": "A equals 5"}]}
            return {"status": "completed", "output": [{"type": "message", "role": "assistant",
                    "content": [{"type": "output_text", "text": json.dumps(draft)}]}]}

        self.assertTrue(await process_one(self.db, None, transport=local_transport, model="fixture"))
        await self.sync(learner)
        await self.sync(teacher)
        assessed, = await self.history()
        self.assertEqual(assessed["phase"], "assessed")
        self.assertEqual(assessed["study_tip"], TIPS["check_calculation"])
        self.assertIsNone(assessed["score"])
        queue = await self.client.get("/v1/teacher/queue", headers=self.auth["teacher"])
        self.assertIn("PRIVATE note", queue.json()[0]["result"]["evidence"])
        self.assertEqual(queue.headers["x-queue-total"], "1")
        self.assertNotIn("total",queue.json()[0])
        self.assertEqual((await self.client.get("/v1/teacher/queue", headers=self.auth["outside"])).json(), [])
        self.assertEqual((await self.client.get("/v1/teacher/queue", headers=self.auth["peer"])).status_code, 403)
        self.assertEqual((await self.publish(aid)).json(), {"revision": 1})
        await self.sync(learner)
        await self.sync(teacher)
        published, = await self.history()
        self.assertEqual((published["phase"], published["score"], published["feedback"]),
                         ("published", 1, "Teacher published feedback"))
        self.assertIsNone(published["study_tip"])
        self.assertEqual(await self.history("peer"), [])
        for unrelated in (peer, outside):
            with self.assertRaises(TimeoutError):
                await asyncio.wait_for(anext(unrelated), .2)

    async def test_listener_recovery_legacy_job_and_revocation(self):
        stream = await self.stream("student")
        await self.listeners[0].close()
        self.assertIsNone(await asyncio.wait_for(anext(stream, None), 4))
        aid = await self.submit()
        legacy = {"suggested_score": None, "assessor": "openai_responses_rubric_v1",
                  "evidence": "Invalid mark or supporting evidence; teacher review required."}
        await self.db.execute("UPDATE school_jobs SET state='manual',result=$1::jsonb WHERE attempt_id=$2",
                              json.dumps(legacy), UUID(aid))
        await self.wait_online()
        self.assertGreater(len(self.listeners), 1)
        restored = await self.stream("student")
        manual, = await self.history()
        self.assertEqual(manual["phase"], "review")
        self.assertIn("Marking evidence could not be verified", manual["status_message"])
        self.assertNotIn(legacy["evidence"], manual["status_message"])
        self.assertIsNone(manual["study_tip"])
        # An old or malformed result cannot turn the tip field into a free-text channel.
        unknown_tip = {"validation_code": "ok", "suggested_score": 2, "study_tip": "PRIVATE raw message"}
        await self.db.execute("UPDATE school_jobs SET state='complete',result=$1::jsonb WHERE attempt_id=$2",
                              json.dumps(unknown_tip), UUID(aid))
        await self.sync(restored)
        updated, = await self.history()
        self.assertEqual(updated["phase"], "assessed")
        self.assertIsNone(updated["study_tip"])
        self.assertIsNone(updated["score"])
        await self.db.execute("DELETE FROM school_tokens WHERE subject_id=$1", self.student)
        self.assertEqual((await self.publish(aid)).status_code, 200)
        self.assertIsNone(await asyncio.wait_for(anext(restored, None), 4))
        denied = await self.client.get("/v1/attempt-events", headers=self.auth["student"])
        self.assertEqual(denied.status_code, 401)
