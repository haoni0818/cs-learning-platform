"""Synthetic post-submission edits and teacher queue concurrency."""

import asyncio
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch
from uuid import UUID, uuid4

from fastapi import HTTPException, Request
from fastapi.exceptions import RequestValidationError

import homework_edits
import practice_sets
import production_api as api
import production_tutor

if __package__:
    from . import test_followups as fixture
else:
    import test_followups as fixture


A, B, T = fixture.A, fixture.B, fixture.T
CLASS, OTHER, Q, SECOND = fixture.CLASS, fixture.OTHER, fixture.Q, fixture.SECOND
PATH, ATTEMPTS, QUEUE = "/v1/homework-edit", "/v1/attempts", "/v1/teacher/queue"
ORIGINAL = "Original synthetic answer"
EDITED = "\tOUTPUT x\n    OUTPUT y  \r\n"


def edit(aid, revision=0, text=EDITED):
    return dict(attempt_id=aid, revision=revision, answer=text, request_id=str(uuid4()))


def grade(revision=0):
    return dict(answer_revision=revision, previous_revision=0, score=3, feedback="Synthetic mark")


class HomeworkEdits(unittest.IsolatedAsyncioTestCase):
    call = fixture.Followups.call

    async def asyncSetUp(self):
        await fixture.Followups.asyncSetUp(self)

        async def principal(request: Request):
            subject = request.headers["fixture-user"]
            return dict(tenant_id=request.headers["fixture-class"], subject_id=subject,
                        role="teacher" if subject == T else "student")

        self.app.state.redis = SimpleNamespace(eval=AsyncMock(return_value=1))
        self.app.dependency_overrides[api.principal] = principal
        self.app.add_exception_handler(RequestValidationError, api.invalid_input)
        self.app.include_router(homework_edits.routes(api.student, api.budget))
        self.app.include_router(api.history_router(api.student, api.ATTEMPT_VIEW))
        self.app.post(ATTEMPTS)(api.submit)
        self.app.get(ATTEMPTS)(api.history)
        self.app.get(QUEUE)(api.queue)
        self.app.put("/v1/teacher/reviews/{attempt_id}")(api.review)
        self.enterContext(patch.object(api, "release_text", return_value={}))

    async def request(self, path, body=None, *, who=A, tenant=CLASS, status=200):
        method = "GET" if body is None else "POST" if path == ATTEMPTS else "PUT"
        response = await self.client.request(method, path, json=body,
            headers={"fixture-user":who, "fixture-class":tenant})
        if status is None:
            return response.status_code
        self.assertEqual(response.status_code, status, response.text[:80])
        if status != 200:
            self.assertNotIn("OUTPUT", response.text)
        return response.json()

    async def submit(self, question=Q, **extra):
        data = dict(question_id=question, request_id=str(uuid4()), answer=ORIGINAL, **extra)
        return (await self.request(ATTEMPTS, data))["attempt_id"]

    async def test_one_attempt_latest_text_private_and_versioned_marking(self):
        await self.call(data=fixture.assignment(A))
        original = dict(request_id=str(uuid4()), question_id=Q, answer=ORIGINAL)
        receipt = await self.request(ATTEMPTS, original)
        aid = receipt["attempt_id"]
        review = "/v1/teacher/reviews/" + aid
        self.assertTrue((await self.request(ATTEMPTS))[0]["can_edit"])
        self.assertEqual((await self.request(QUEUE, who=T))[0]["answer_revision"], 0)
        first = edit(aid)
        a, b = await asyncio.gather(*(self.request(PATH, first) for _ in range(2)))
        self.assertEqual(a, dict(attempt_id=aid, answer_revision=1))
        self.assertEqual(a, b)
        await self.request(PATH, dict(first, answer="wrong reuse"), status=409)
        await self.request(PATH, edit(aid), status=409)
        self.assertEqual(await self.request(ATTEMPTS, original), receipt)
        await self.request(ATTEMPTS, dict(original, answer=EDITED), status=409)
        self.assertEqual(await self.db.fetchval("SELECT answer FROM school_attempts"), ORIGINAL)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_jobs"), 1)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_homework_edits"), 1)
        page = await self.request(ATTEMPTS + "/history")
        for row in (page["rows"][0], (await self.request(ATTEMPTS))[0], (await self.request(QUEUE, who=T))[0]):
            self.assertEqual((row["answer"], row["answer_revision"]), (EDITED, 1))
            self.assertNotIn(ORIGINAL, str(row))
        self.assertNotIn("OUTPUT", str(await self.request(ATTEMPTS + "/overview")))
        self.assertFalse(await self.request(ATTEMPTS, who=B))
        self.assertFalse(await self.request(QUEUE, who=T, tenant=OTHER))
        self.assertNotIn("private-rubric", str(page))
        await self.request(review, dict(previous_revision=0, score=1, feedback="stale"), who=T, status=409)
        self.assertFalse(await self.db.fetchval("SELECT true FROM school_reviews"))
        self.assertEqual((await self.request(PATH, edit(aid, 1, "Second edit")))["answer_revision"], 2)
        self.assertEqual(await self.request(PATH, first), a)
        await self.request(review, grade(1), who=T, status=409)
        for _ in range(2):
            self.assertEqual(await self.request(review, grade(2), who=T), {"revision":1})
        self.assertEqual(await self.request(PATH, first), a)
        await self.request(PATH, edit(aid, 2), status=409)
        final, = await self.request(ATTEMPTS)
        self.assertNotIn("can_edit", final)
        self.assertEqual((final["answer"], final["score"]), ("Second edit", 3))

    async def test_reject_invalid_scope_and_invalid_input(self):
        prior = await self.submit()
        await self.request(PATH, edit(prior), status=409)
        task = await self.call(data=fixture.assignment(A))
        await self.request(PATH, edit(prior), status=409)
        aid = await self.submit()
        for change in [dict(answer=x) for x in ("", "\n ", "a\x00", "x"*12001)] + [
                dict(revision=True), dict(revision=-1), dict(revision="0"), dict(learner_id=B)]:
            await self.request(PATH, dict(edit(aid), **change), status=422)
        await self.request(PATH+"?edit=yes", edit(aid), status=422)
        await self.request(PATH, edit(aid), who=B, status=404)
        await self.request(PATH, edit(aid), tenant=OTHER, status=404)
        await self.request(PATH, edit(aid), who=T, status=403)
        await self.call(cancel=task["id"])
        await self.request(PATH, edit(aid), status=409)
        await self.call(data=fixture.assignment(A))
        await self.request(PATH, edit(aid), status=409)
        newest = await self.submit()
        practice = await self.submit(practice_only=True)
        await self.request(PATH, edit(newest), status=409)
        await self.request(PATH, edit(practice), status=409)
        ai = await fixture.Followups.mark(self, 2, ai=True)
        await self.request(PATH, edit(str(ai)), status=409)
        await self.request(PATH, edit(await self.submit()), status=409)
        self.assertFalse(any(r.get("can_edit") for r in await self.request(ATTEMPTS)))
        self.assertFalse(await self.db.fetchval("SELECT true FROM school_homework_edits"))

    async def test_required_list_only_and_no_answer_attachment_to_tutor(self):
        plan = dict(key="sample", title="Practice", intro="Try it", items=[
            dict(question_id=Q, title="First", guide="Try"),
            dict(question_id=SECOND, title="Optional", guide="Try", optional=True)])
        await practice_sets.publish(self.db, CLASS, A, plan)
        aid = await self.submit()
        await self.request(PATH, edit(await self.submit(SECOND)), status=409)
        await self.request(PATH, edit(aid))
        await self.db.execute("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES($1,$2,'tutor')""", CLASS, A)
        with self.assertRaises(HTTPException) as exc:
            await production_tutor.current_context(self.db, CLASS, A, UUID(aid), True)
        self.assertEqual(exc.exception.status_code, 409)
        await practice_sets.publish(self.db, CLASS, A, dict(plan, title="New assignment"))
        await self.request(PATH, edit(aid, 1), status=409)

    async def test_timed_answers_and_active_paper_are_protected(self):
        await self.call(data=fixture.assignment(A))
        aid = await self.submit()
        sid = uuid4()
        await self.db.execute("""INSERT INTO school_timed_sessions
            (id,tenant_id,learner_id,request_id,paper_id,title,minutes,marks,started_at,deadline)
            VALUES($1,$2,$3,$4,'sample','Paper',5,8,now(),now()+interval '5 minutes')""",
            sid, CLASS, A, uuid4())
        await self.request(PATH, edit(aid), status=409)
        await self.db.execute("UPDATE school_timed_sessions SET status='submitted',closed_at=now()")
        await self.db.execute("""INSERT INTO school_timed_items(session_id,number,question_id,max_marks,fingerprint)
            VALUES($1,1,$2,8,'fixture')""", sid, Q)
        await self.db.execute("INSERT INTO school_timed_marks VALUES($1,$2,$3)", sid, Q, UUID(aid))
        await self.request(PATH, edit(aid), status=409)
        self.assertNotIn("can_edit", (await self.request(ATTEMPTS))[0])

    async def test_concurrent_writers_and_marking_cannot_publish_stale_answer(self):
        await self.call(data=fixture.assignment(A))
        aid = await self.submit()
        codes = await asyncio.gather(*(self.request(PATH, edit(aid, text=s), status=None) for s in ("A","B")))
        self.assertEqual(sorted(codes), [200,409])
        edited, marked = await asyncio.gather(
            self.request(PATH, edit(aid, 1), status=None),
            self.request("/v1/teacher/reviews/"+aid, grade(1), who=T, status=None))
        self.assertEqual(sorted([edited, marked]), [200,409])
        final, = await self.request(ATTEMPTS)
        self.assertEqual(final["answer_revision"], 2 if edited == 200 else 1)
        self.assertEqual(final["score"], 3 if marked == 200 else None)
