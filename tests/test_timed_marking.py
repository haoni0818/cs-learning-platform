"""Timed marking through the production ASGI app. No worker or model is started."""
import asyncio
from datetime import date
import json
import os
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import UUID, uuid4

import asyncpg
import httpx
from redis.asyncio import Redis
from starlette.datastructures import State

from ai_permissions import set_permissions
import learning_links
from learning_progress import PASS_PERCENT
from production_api import app
from production_store import import_questions, issue_token, migrate
import skill_progress
import student_path


class TimedMarking(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        pg = urlsplit(os.getenv("SCHOOL_TEST_DATABASE_URL", ""))
        rd = urlsplit(os.getenv("SCHOOL_TEST_REDIS_URL", ""))
        if (pg.path != "/cs_validation_v023" or rd.path != "/11" or pg.query or rd.query
                or any(u.hostname not in ("localhost", "127.0.0.1", "::1") for u in (pg, rd))):
            self.skipTest("Requires local validation PostgreSQL and isolated Redis DB 11")
        schema = "timed_marking_" + uuid4().hex
        self.db = await asyncpg.connect(pg.geturl())
        self.addAsyncCleanup(self.db.close)
        await self.db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await self.db.execute("SET search_path TO " + schema)
        await migrate(self.db)
        await import_questions(self.db, [
            dict(id=f"demo-{n}", topic="Synthetic", max_marks=marks,
                 prompt="hidden-prompt", rubric="hidden-rubric")
            for n, marks in enumerate((1, 1, 1, 2), 1)
        ])
        pool = await asyncpg.create_pool(pg.geturl(), min_size=1, max_size=4,
                                         server_settings={"search_path": schema})
        self.addAsyncCleanup(pool.close)
        redis = Redis.from_url(rd.geturl())
        self.addAsyncCleanup(redis.aclose)
        tenant, learner = str(uuid4()), str(uuid4())
        self.me = (tenant, learner)
        identities = {"me": self.me, "peer": (tenant, str(uuid4())), "teacher": (tenant, str(uuid4())),
                      "outside": (str(uuid4()), learner)}
        self.auth = {}
        for actor, pair in identities.items():
            token = await issue_token(self.db, *pair, "teacher" if actor == "teacher" else "student", 1)
            self.auth[actor] = {"Authorization": "Bearer " + token}
        lanes = ("timed-start", "timed-save", "timed-finish", "timed-results", "timed-grade")

        async def clear_budgets():
            await redis.delete(*(f"school:rate:{lane}:{group}:{subject}"
                               for group, subject in identities.values() for lane in lanes))

        self.addAsyncCleanup(clear_budgets)
        state = State(dict(pool=pool, redis=redis, local_names={self.me: "Canary Person"}))
        self.enterContext(patch.object(app, "state", state))
        self.enterContext(patch("production_api.api_key", return_value=None))
        self.key = self.enterContext(patch("timed_marking.api_key", return_value=None))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))

    async def call(self, path, body=None, *, who="me", status=200, method=None):
        response = await self.client.request(method or ("POST" if body is not None else "GET"),
            "/v1/"+path, json=body, headers=self.auth.get(who, {}))
        self.assertEqual(response.status_code, status, response.text[:120])
        self.assertIn("no-store", response.headers["cache-control"])
        if path.endswith("/results"):
            for hidden in ("tenant_id", "learner_id", "attempt_id", "hidden-", "Canary Person",
                           "example.invalid", '"answer"', "grant_version", "fingerprint"):
                self.assertNotIn(hidden, response.text)
        payload = response.json()
        if path.endswith("/results") and status == 200:
            payload["items"].sort(key=lambda item: item["question_id"])
        return payload

    async def paper(self, answers, *, finish=True):
        session = await self.call("timed/start", dict(paper_id="sample", request_id=str(uuid4())))
        path = "timed/" + session["id"]
        for number, text in answers.items():
            session = await self.call(path+"/save", dict(revision=session["revision"],
                question_id=f"demo-{number}", position=number-1, answer=text, flagged=False))
        if finish:
            await self.call(path+"/finish", dict(revision=session["revision"]))
        return path

    async def counts(self):
        row = await self.db.fetchrow("""SELECT (SELECT count(*) FROM school_attempts),
            (SELECT count(*) FROM school_jobs), (SELECT count(*) FROM school_timed_marks)""")
        return tuple(row)

    async def test_delayed_marking_uses_sealed_day_without_reordering_history(self):
        # An old paper sent for marking late cannot count as a fresh check
        # after a more recent ordinary retry.
        paper = "9618_s24_11"
        ids = [paper + "_q1", paper + "_q2"]
        await import_questions(self.db, [
            dict(id=q, topic="Chapter 1", max_marks=marks, prompt="synthetic", rubric="synthetic")
            for q, marks in zip(ids, (35, 40))])
        session = await self.call("timed/start", dict(paper_id=paper, request_id=str(uuid4())))
        path = "timed/" + session["id"]
        for i, q in enumerate(ids):
            session = await self.call(path + "/save", dict(revision=session["revision"],
                question_id=q, position=i, answer="synthetic", flagged=False))
        await self.call(path + "/finish", dict(revision=session["revision"]))
        # Simulate sealing one minute before Shanghai midnight, then a retry
        # one minute after midnight, before either timed answer goes for marking.
        closed = await self.db.fetchval("""UPDATE school_timed_sessions
            SET started_at='2025-06-01 15:00+00', deadline='2025-06-01 16:30+00',
                closed_at='2025-06-01 15:59+00' WHERE id=$1 RETURNING closed_at""", UUID(session["id"]))
        retry = uuid4()
        await self.db.execute("""INSERT INTO school_attempts
            (id,tenant_id,learner_id,request_id,question_id,answer,created_at)
            VALUES($1,$2,$3,$4,$5,'synthetic','2025-06-01 16:01+00')""",
            retry, *self.me, uuid4(), ids[0])
        await self.db.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
            VALUES($1,1,35,'OK','teacher')""", retry)
        self.assertEqual(len(await self.db.fetch(student_path.ATTEMPTS, *self.me, PASS_PERCENT)), 1)
        await self.call(path + "/results", dict(mode="teacher"))
        pending = await self.db.fetch(student_path.ATTEMPTS, *self.me, PASS_PERCENT)
        self.assertEqual((pending[0]["latest_id"], pending[0]["graded_id"]), (retry, retry))
        self.assertIsNone(pending[1]["graded_id"])
        await self.db.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
            SELECT m.attempt_id,1,q.max_marks,'OK','teacher'
            FROM school_timed_marks m JOIN school_questions q ON q.id=m.question_id""")
        tenant, learner = self.me
        with patch.dict(learning_links.LINKS, {"Arrays": ids}, clear=True), patch.dict(
                learning_links.FOCUS, {("Arrays", q): "Full question · fixture" for q in ids}):
            bank, attempts, marks, _, _ = await student_path.practice_records(self.db, tenant, learner)
            topic, = skill_progress.evaluate(date(2025, 6, 2), bank, attempts, marks, [])
        self.assertEqual(topic["stage"], "building")
        self.assertEqual(attempts[ids[0]]["day"], date(2025, 6, 2))
        self.assertEqual(attempts[ids[0]]["first_at"], closed)
        self.assertEqual(attempts[ids[1]]["graded_day"], date(2025, 6, 1))
        staff = await self.db.fetch(skill_progress._batch(student_path.ATTEMPTS),
                                    tenant, [learner, "peer"], PASS_PERCENT)
        self.assertEqual({r["question_id"]: r["first_at"] for r in staff}, dict.fromkeys(ids, closed))
        # Submission history continues to use the real timestamp of the request.
        self.assertTrue(await self.db.fetchval("""SELECT bool_and(a.created_at > $1)
            FROM school_timed_marks m JOIN school_attempts a ON a.id=m.attempt_id""",
            attempts[ids[0]]["created_at"]))

    async def test_teacher_receipts_isolation_concurrent_replay_and_partial_release(self):
        path = await self.paper({1: "  hidden-original\n", 2: " \n", 4: "hidden-end"}, finish=False)
        results = path+"/results"
        teacher = dict(mode="teacher")
        await self.call(results, status=409)
        await self.call(results, teacher, status=409)
        await self.call(path+"/finish", dict(revision=3))
        for actor, status in (("peer", 404), ("outside", 404), ("teacher", 403), ("anonymous", 401)):
            await self.call(results, who=actor, status=status)
            await self.call(results, teacher, who=actor, status=status)
        await self.call(results, dict(teacher, answer="tampered"), status=422)
        self.assertEqual(await self.counts(), (0, 0, 0))
        initial = await self.call(results)
        self.assertIsNone(initial["mode"])
        self.assertEqual(initial["items"], [])

        first, replay = await asyncio.gather(*(self.call(results, teacher) for _ in range(2)))
        self.assertEqual(first, replay)
        self.assertEqual((first["mode"], first["marks"], first["marked"], first["score"]),
                         ("teacher", 5, 0, None))
        self.assertEqual({item["phase"] for item in first["items"]}, {"teacher"})
        await self.call(results, dict(mode="ai"), status=409)
        queue = {r["question_id"]: r for r in await self.call("teacher/queue", who="teacher")}
        self.assertEqual({k: (v["state"], v["answer"]) for k, v in queue.items()},
                         {"demo-1": ("manual", "  hidden-original\n"), "demo-4": ("manual", "hidden-end")})
        self.assertFalse(await self.db.fetchval("""SELECT EXISTS(SELECT FROM school_attempts
            WHERE ai_grading_consent OR practice_only OR ai_grading_grant_version IS NOT NULL)"""))

        async def publish(qid, score, feedback):
            receipt = await self.call("teacher/reviews/"+queue[qid]["id"],
                dict(previous_revision=0, score=score, feedback=feedback), method="PUT", who="teacher")
            self.assertEqual(receipt["revision"], 1)

        await publish("demo-1", 0, "Show the conversion.")
        partial = await self.call(results)
        self.assertEqual((partial["marked"], partial["score"]), (1, None))
        await publish("demo-4", 2, "Both differences explained.")
        final = await self.call(results)
        self.assertEqual((final["marked"], final["score"], final["marks"]), (2, 2, 5))
        self.assertEqual({i["question_id"]: (i["source"], i["score"], i["feedback"]) for i in final["items"]},
                         {"demo-1": ("teacher", 0, "Show the conversion."),
                          "demo-4": ("teacher", 2, "Both differences explained.")})
        self.assertEqual(await self.call(results, teacher), final)
        self.assertEqual(await self.call("teacher/queue", who="teacher"), [])
        self.assertEqual(await self.counts(), (2, 2, 2))

    async def test_ai_denial_checks_all_answers_before_queuing_any(self):
        results = await self.paper({1: "10", 4: "Canary Person"}) + "/results"
        ai = dict(mode="ai")
        self.key.return_value = "fixture-only"
        await self.call(results, ai, status=403)
        await set_permissions(self.db, *self.me, ["grading"])
        self.key.return_value = None
        self.assertFalse((await self.call(results))["ai_available"])
        await self.call(results, ai, status=403)
        self.key.return_value = "fixture-only"
        denial = await self.call(results, ai, status=422)
        self.assertIn("Q4", denial["detail"])
        email = await self.paper({1: "10", 2: "fixture@example.invalid"}) + "/results"
        self.assertIn("Q2", (await self.call(email, ai, status=422))["detail"])
        self.assertEqual(await self.counts(), (0, 0, 0))
        fallback = await self.call(results, dict(mode="teacher"))
        self.assertEqual(fallback["mode"], "teacher")
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_jobs WHERE state='manual'"), 2)

    async def test_no_tasks_for_a_blank_paper_or_changed_question(self):
        blank = await self.paper({1: "  \n"})
        await self.call(blank+"/results", dict(mode="teacher"), status=409)
        changed = await self.paper({1: "10", 2: "8"})
        await self.db.execute("UPDATE school_questions SET fingerprint='new' WHERE id='demo-2'")
        await self.call(changed+"/results", dict(mode="teacher"), status=409)
        self.assertEqual(await self.counts(), (0, 0, 0))

    async def test_ai_release_requires_original_permission_and_never_enters_teacher_queue(self):
        results = await self.paper({1: "10"}) + "/results"
        await set_permissions(self.db, *self.me, ["grading"])
        self.key.return_value = "fixture-only"
        self.assertTrue((await self.call(results))["ai_available"])
        for _ in range(2):
            receipt = await self.call(results, dict(mode="ai"))
            self.assertEqual((receipt["mode"], receipt["marked"], receipt["score"]), ("ai", 0, None))
        self.assertEqual(await self.counts(), (1, 1, 1))
        self.assertEqual(await self.call("teacher/queue", who="teacher"), [])
        self.assertTrue(await self.db.fetchval("""SELECT a.ai_grading_consent AND a.practice_only
            AND j.state='pending' AND a.ai_grading_grant_version=g.grant_version
            FROM school_attempts a JOIN school_jobs j ON j.attempt_id=a.id
            JOIN school_ai_permissions g ON g.tenant_id=a.tenant_id AND g.subject_id=a.learner_id
            AND g.purpose='grading'"""))
        # Simulate a completed job locally. Only the validated learner projection may be returned.
        result = dict(assessor="openai_responses_rubric_v2", validation_code="ok", evidence="hidden-evidence",
                      learner=dict(score=1, feedback="Correct.", points=[
                          dict(awarded=1, part="(a)", feedback="Correct conversion.")]))
        await self.db.execute("UPDATE school_jobs SET state='complete',result=$1", json.dumps(result))
        released = await self.call(results)
        self.assertEqual((released["score"], released["items"][0]["source"]), (1, "ai"))
        self.assertEqual(released["items"][0]["points"], result["learner"]["points"])
        await set_permissions(self.db, *self.me, [])
        await set_permissions(self.db, *self.me, ["grading"])
        withdrawn = await self.call(results)
        self.assertIsNone(withdrawn["score"])
        self.assertIsNone(withdrawn["items"][0]["feedback"])
        self.assertEqual(withdrawn["items"][0]["points"], [])
