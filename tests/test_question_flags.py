"""Question flags in the disposable homework test schema."""

import asyncio
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi import HTTPException, Request

import learning_links
import question_flags
try:
    from . import test_followups as fixture
except ImportError:
    import test_followups as fixture


class QuestionFlags(unittest.IsolatedAsyncioTestCase):
    call = fixture.Followups.call
    mark = fixture.Followups.mark
    review = fixture.Followups.review

    async def asyncSetUp(self):
        await fixture.Followups.asyncSetUp(self)

        async def student(request: Request):
            subject = request.headers["fixture-user"]
            if subject not in (fixture.A, fixture.B):
                raise HTTPException(403)
            return dict(tenant_id=request.headers["fixture-class"], subject_id=subject)

        self.app.include_router(question_flags.routes(student, AsyncMock()))

    async def flags(self, body=None, *, tenant=fixture.CLASS, user=fixture.A, query="", status=200):
        response = await self.client.request("GET" if body is None else "PUT",
            "/v1/question-flags" + query, json=body,
            headers={"fixture-user":user, "fixture-class":tenant})
        self.assertEqual(response.status_code, status, response.text[:140])
        return response.json()

    async def compare(self, *, user=fixture.A, tenant=fixture.CLASS, query=None, status=200):
        response = await self.client.get("/v1/question-flags/review",
            params={"question_id":fixture.Q} if query is None else query,
            headers={"fixture-user":user, "fixture-class":tenant})
        self.assertEqual(response.status_code, status, response.text[:140])
        for hidden in ("private-rubric", "private-prompt", "private-reviewer", "private-AI",
                       "private-point", "request_id", "attempt_id"):
            self.assertNotIn(hidden, response.text)
        return response.json()

    async def test_compare_requires_one_owned_flag_and_does_not_find_other_answers(self):
        await self.mark(7, learner=fixture.B)
        await self.mark(6, tenant=fixture.OTHER)
        await self.compare(status=404)
        await self.flags(dict(question_id=fixture.Q, flagged=True))
        await self.compare(user=fixture.B, status=404)
        await self.compare(tenant=fixture.OTHER, status=404)
        await self.compare(user=fixture.T, status=403)
        for query in ({}, {"question_id":"non-exam"}, {"question_id":fixture.Q, "learner_id":fixture.B},
                      [("question_id",fixture.Q), ("question_id",fixture.Q)]):
            await self.compare(query=query, status=422)
        self.assertEqual(await self.compare(), dict(question_id=fixture.Q, status="empty", previous=None))
        await self.flags(dict(question_id=fixture.Q, flagged=False))
        await self.compare(status=404)

    async def test_compare_latest_submission_edit_and_publication_without_side_effects(self):
        await self.flags(dict(question_id=fixture.Q, flagged=True))
        await self.mark(7)
        aid = await self.mark()
        answer = "    OUTPUT value\n"
        await self.db.executemany("""
            INSERT INTO school_homework_edits(tenant_id,learner_id,attempt_id,revision,request_id,answer)
            VALUES($1,$2,$3,$4,$5,$6)
        """, [(fixture.CLASS, fixture.A, aid, n, uuid4(), text)
              for n, text in enumerate(("Earlier edit", answer), 1)])
        self.assertEqual(await self.compare(), dict(question_id=fixture.Q, status="held", previous=None))
        await self.review(aid, 4)
        await self.db.execute("""
            INSERT INTO school_reviews(attempt_id,reviewer,revision,score,feedback)
            VALUES ($1,'private-reviewer',2,0,'Check the variable name.')
        """, aid)
        for _ in range(2):
            self.assertEqual(await self.compare(), dict(question_id=fixture.Q, status="ready",
                previous=dict(answer=answer, score=0, max_marks=8, feedback="Check the variable name.")))
        self.assertEqual(await self.flags(), {"question_ids":[fixture.Q]})
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"), 2)
        for table in ("school_feedback_reads", "school_feedback_checks", "school_homework_drafts"):
            self.assertFalse(await self.db.fetchval(f"SELECT EXISTS(SELECT FROM {table})"))

    async def test_compare_shows_only_own_practice_text_never_ai_results(self):
        await self.flags(dict(question_id=fixture.Q, flagged=True))
        await self.mark(8)
        aid = await self.mark(3, ai=True)
        await self.db.execute("UPDATE school_attempts SET practice_only=true WHERE id=$1", aid)
        self.assertEqual(await self.compare(), dict(question_id=fixture.Q, status="ready",
            previous=dict(answer="private-answer", score=None, max_marks=8, feedback=None)))
        await self.db.execute("DELETE FROM school_ai_permissions")
        self.assertEqual(await self.compare(), dict(question_id=fixture.Q, status="held", previous=None))

    async def test_compare_obeys_family_and_timed_holds_and_excludes_timed_submissions(self):
        await self.flags(dict(question_id=fixture.Q, flagged=True))
        await self.mark(5)
        held = dict(question_id=fixture.Q, status="held", previous=None)
        with patch.dict(learning_links.FAMILY, {fixture.Q:fixture.Q, fixture.SECOND:fixture.Q}):
            task = await self.call(data=fixture.assignment(fixture.A, question=fixture.SECOND))
            self.assertEqual(await self.compare(), held)
            await self.call(cancel=task["id"])
            self.assertEqual((await self.compare())["previous"]["score"], 5)
            await self.mark(question=fixture.SECOND)
            self.assertEqual(await self.compare(), held)
        sid = uuid4()
        await self.db.execute("""
            INSERT INTO school_timed_sessions
                (id,tenant_id,learner_id,request_id,paper_id,title,minutes,marks,started_at,deadline)
            VALUES($1,$2,$3,$4,'sample','Paper',5,8,now(),now()+interval '5 minutes')
        """, sid, fixture.CLASS, fixture.A, uuid4())
        self.assertEqual(await self.compare(), held)
        await self.db.execute("UPDATE school_timed_sessions SET status='submitted',closed_at=now() WHERE id=$1", sid)
        await self.db.execute("""INSERT INTO school_timed_items(session_id,number,question_id,max_marks,fingerprint)
            VALUES($1,1,$2,8,'fixture')""", sid, fixture.Q)
        timed = await self.mark(2)
        await self.db.execute("INSERT INTO school_timed_marks VALUES($1,$2,$3)", sid, fixture.Q, timed)
        self.assertEqual((await self.compare())["previous"]["score"], 5)

    async def test_replay_order_and_privacy_without_an_answer(self):
        first = dict(question_id=fixture.Q, flagged=True)
        second = dict(question_id=fixture.SECOND, flagged=True)
        empty = {"question_ids":[]}
        self.assertEqual(await self.flags(), empty)
        self.assertEqual(await asyncio.gather(self.flags(first), self.flags(first)), [first, first])
        self.assertEqual(await self.flags(second), second)
        self.assertEqual(await self.flags(first), first)
        self.assertEqual(await self.flags(), {"question_ids":[fixture.SECOND, fixture.Q]})
        self.assertEqual(await self.flags(user=fixture.B), empty)
        self.assertEqual(await self.flags(tenant=fixture.OTHER), empty)
        await self.flags(first, user=fixture.B)
        await self.flags(first, tenant=fixture.OTHER)
        off = dict(first, flagged=False)
        self.assertEqual(await self.flags(off), off)
        self.assertEqual(await self.flags(off), off)
        self.assertEqual(await self.flags(), {"question_ids":[fixture.SECOND]})
        self.assertEqual(await self.flags(user=fixture.B), {"question_ids":[fixture.Q]})
        self.assertEqual(await self.flags(tenant=fixture.OTHER), {"question_ids":[fixture.Q]})
        self.assertFalse(await self.db.fetchval("SELECT EXISTS(SELECT FROM school_attempts)"))
        self.assertFalse(await self.db.fetchval("SELECT EXISTS(SELECT FROM school_homework_drafts)"))

    async def test_rejects_unpublished_questions_and_caller_supplied_owners(self):
        request = dict(question_id=fixture.Q, flagged=True)
        for body in (None, request):
            await self.flags(body, user=fixture.T, status=403)
            await self.flags(body, query="?learner_id=another", status=422)
        for field in (dict(flagged=1), dict(flagged="false"), dict(learner_id=fixture.B),
                      dict(tenant_id=fixture.OTHER), dict(question_id="non-exam")):
            await self.flags({**request, **field}, status=422)
        for value in (False, True):
            await self.flags(dict(question_id="9618_w25_13_q9", flagged=value), status=404)
        self.assertEqual(await self.flags(), {"question_ids":[]})
