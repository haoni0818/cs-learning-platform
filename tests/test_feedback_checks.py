"""Private teacher feedback practice using only synthetic records and a local test schema."""
import asyncio
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi import HTTPException, Request

import bank_grading
from daily_items import Item
import feedback_checks
import feedback_items
import learning_links
from production_store import import_questions
import study_growth

if __package__:
    from . import test_followups as fixture
else:
    import test_followups as fixture

A, B, T = fixture.A, fixture.B, fixture.T
CLASS, OTHER, Q, RELATED = fixture.CLASS, fixture.OTHER, fixture.Q, fixture.SECOND
PATH = "/v1/feedback-check"
HIDDEN = {"status":"unavailable"}
KEY = "f1-local-check"
SKILL = dict(chapter=1, label="Place value", part="(a)", related=False)
ITEM = Item("internal-only", "", "Look at the next place on the left.",
            "Moving left doubles the value of a place.", "2", "choice",
            "What is the value of the leftmost bit in 100?", ("2", "4", "8"))


def form(aid, page, answer="1", revision=1):
    return dict(attempt_id=str(aid), revision=revision, request_id=str(uuid4()),
                token=page["token"], answer=answer)


class FeedbackChecks(unittest.IsolatedAsyncioTestCase):
    call = fixture.Followups.call
    mark = fixture.Followups.mark
    review = fixture.Followups.review

    async def asyncSetUp(self):
        await fixture.Followups.asyncSetUp(self)

        async def student(request: Request):
            user = request.headers["fixture-user"]
            if user in (T, fixture.U):
                raise HTTPException(403)
            return dict(tenant_id=request.headers["fixture-class"], subject_id=user)

        self.app.include_router(feedback_checks.routes(student, AsyncMock()))
        self.context = self.enterContext(patch.object(bank_grading, "grading_context",
                                         return_value={"parts":{"(a)":3, "(b)":5}}))
        self.enterContext(patch.object(feedback_items, "available", return_value=True))
        self.choice = self.enterContext(patch.object(feedback_items, "choose", return_value=KEY))
        self.enterContext(patch.object(feedback_items, "make", return_value=ITEM))
        self.enterContext(patch.object(feedback_items, "describe", return_value=SKILL))

    async def request(self, aid, revision=1, *, user=A, tenant=CLASS, data=None, status=200):
        reply = await self.client.request("POST" if data else "GET", PATH,
            headers={"fixture-user":user, "fixture-class":tenant}, json=data,
            params=None if data else dict(attempt_id=str(aid), revision=revision))
        for hidden in ("private-", "internal-only", KEY, "answer_digest", "learner_id", "request_id"):
            self.assertNotIn(hidden, reply.text)
        if status is None:
            return reply
        self.assertEqual(reply.status_code, status, reply.text[:100])
        return reply.json()

    async def test_bound_tokens_replays_and_no_change_to_grades_or_xp(self):
        aid = await self.mark(5)
        await self.db.execute("""UPDATE school_reviews SET part_scores='{"(a)":0,"(b)":5}'
                                 WHERE attempt_id=$1""", aid)
        before = await study_growth._week(self.db, CLASS, A)
        checkin = await study_growth._checkin(self.db, CLASS, A)
        first = await self.request(aid)
        self.assertEqual(set(first), {"status", "tries", "skill", "stem", "options", "token", "hint"})
        self.assertEqual((first["status"], first["tries"], first["skill"], first["hint"]), ("ready", 0, SKILL, None))
        self.assertEqual(self.choice.call_args.args[:2], (Q, {"(a)":(0, 3)}))
        self.assertFalse(self.context.call_args.kwargs["with_images"])
        self.assertNotIn(ITEM.explanation, str(first))
        wrong = form(aid, first)
        await self.request(aid, data=dict(wrong, token="0"*64), status=409)
        await self.request(aid, data=dict(wrong, answer="4"), status=422)
        a, b = await asyncio.gather(*(self.request(aid, data=wrong) for _ in range(2)))
        self.assertEqual(a, b)
        self.assertEqual((a["status"], a["tries"], a["hint"]), ("retry", 1, ITEM.hint))
        self.assertNotIn("correct_answer", a)
        self.assertNotIn("explanation", a)
        self.assertNotEqual(a["token"], first["token"])
        await self.request(aid, data=form(aid, first, "2"), status=409)
        await self.request(aid, data=dict(wrong, answer="2"), status=409)
        calls = [self.request(aid, data=form(aid, a, "2"), status=None) for _ in range(2)]
        results = await asyncio.gather(*calls)
        self.assertEqual(sorted(r.status_code for r in results), [200, 409])
        done = await self.request(aid)
        self.assertEqual((done["status"], done["tries"], done["correct_answer"], done["explanation"]),
                         ("passed", 2, "4", ITEM.explanation))
        self.assertNotIn("token", done)
        self.assertEqual(await self.request(aid, data=wrong), done)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_feedback_checks"), 2)
        self.assertEqual(await self.db.fetchval("SELECT score FROM school_reviews"), 5)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_attempts"), 1)
        self.assertFalse(await self.db.fetchval("SELECT 1 FROM school_jobs"))
        self.assertFalse(await self.db.fetchval("SELECT 1 FROM school_feedback_reads"))
        self.assertEqual(await study_growth._week(self.db, CLASS, A), before)
        self.assertEqual(await study_growth._checkin(self.db, CLASS, A), checkin)

    async def test_third_miss_and_changed_teacher_revision(self):
        aid = await self.mark(0)
        page = await self.request(aid)
        first = page
        for i in range(1, 4):
            body = form(aid, page)
            page = await self.request(aid, data=body)
            self.assertEqual(page["tries"], i)
            if i < 3:
                self.assertNotIn("correct_answer", page)
                self.assertNotIn("explanation", page)
        self.assertEqual((page["status"], page["correct_answer"]), ("exhausted", "4"))
        self.assertEqual(await self.request(aid, data=body), page)
        await self.request(aid, data=dict(body, request_id=str(uuid4())), status=409)
        await self.review(aid, 1)
        await self.request(aid, status=409)
        await self.request(aid, data=body, status=409)
        new = await self.request(aid, revision=2)
        self.assertEqual(new["tries"], 0)
        self.assertNotEqual(new["token"], first["token"])
        await self.request(aid, data=form(aid, first, revision=2), status=409)
        await self.review(aid, 8)
        self.assertEqual(await self.request(aid, revision=3), HIDDEN)

    async def test_ownership_marks_and_held_family_checked_before_replay(self):
        pending = await self.mark()
        self.assertEqual(await self.request(pending), HIDDEN)
        ai = await self.mark(3, ai=True)
        self.assertEqual(await self.request(ai), HIDDEN)
        aid = await self.mark(4)
        await self.request(aid, user=B, status=404)
        await self.request(aid, user=T, status=403)
        await self.request(aid, tenant=OTHER, status=404)
        self.context.side_effect = ValueError("unverified release")
        self.assertEqual(await self.request(aid), HIDDEN)
        self.context.side_effect = None
        first = await self.request(aid)
        sent = form(aid, first, "2")
        await self.request(aid, data=sent, user=B, status=404)
        passed = await self.request(aid, data=sent)
        self.enterContext(patch.dict(learning_links.FAMILY, {Q:Q, RELATED:Q}))
        assignment = await self.call(data=fixture.assignment(A, question=RELATED))
        self.assertEqual(await self.request(aid), HIDDEN)
        self.assertEqual(await self.request(aid, data=sent), HIDDEN)
        await self.call(cancel=assignment["id"])
        self.assertEqual(await self.request(aid), passed)
        waiting = await self.mark(question=RELATED)
        self.assertEqual(await self.request(aid), HIDDEN)
        await self.review(waiting, 3)
        self.assertEqual(await self.request(aid), passed)
        await self.db.execute("""
            INSERT INTO school_timed_sessions
                (tenant_id,learner_id,id,request_id,paper_id,title,minutes,marks,started_at,deadline)
            VALUES ($1,$2,$3,$4,'sample','Practice',5,8,now(),now()+interval '5 minutes')
        """, CLASS, A, uuid4(), uuid4())
        self.assertEqual(await self.request(aid), HIDDEN)
        self.assertEqual(await self.request(aid, data=sent), HIDDEN)
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_feedback_checks"), 1)


class PublishedExamChecks(unittest.IsolatedAsyncioTestCase):
    """Exercise the actual selection and presentation with synthetic release records."""

    def test_invalid_parts_never_fall_back_to_a_related_check(self):
        q = "9618_s25_22_q3"
        with patch.object(bank_grading, "grading_context", return_value={"parts": {}}):
            self.assertEqual(feedback_checks._losses(q, "fixture", 8, 3, None), {None:(3, 8)})
            self.assertIsNone(feedback_checks._losses(q, "fixture", 8, 3, '{"(a)":3}'))
        caps = {"(a)": 1, "(b)": 2, "(c)": 6}
        q = "9618_s23_22_q2"
        with patch.object(bank_grading, "grading_context", return_value={"parts": caps}):
            self.assertEqual(feedback_checks._losses(q, "fixture", 9, 3, None), {})
            for bad in ('{"(a)":1,"(b)":2}', '{"(a)":1,"(b)":2,"(c)":6}', 'null', 'not json'):
                self.assertIsNone(feedback_checks._losses(q, "fixture", 9, 3, bad))

    async def test_real_leaf_check_stays_private_and_stable_until_passed(self):
        db, aid = AsyncMock(), uuid4()
        q = "9618_s23_22_q2"
        row = dict(question_id=q, fingerprint="fixture", practice_only=False, max_marks=9)
        review = dict(revision=1, score=7, part_scores='{"(a)":1,"(b)":0,"(c)":6}')
        caps = {"(a)": 1, "(b)": 2, "(c)": 6}
        self.enterContext(patch.object(bank_grading, "grading_context", return_value={"parts":caps}))
        history = []

        async def run(mark, page=None, answer=None, *, timed=False):
            db.fetchrow.side_effect = [row, mark, None]
            db.fetchval.side_effect = [timed, True]
            db.fetch.side_effect = [[], history]
            body = feedback_checks.Answer(**form(aid, page, answer)) if page else None
            return await feedback_checks._check(db, CLASS, A, aid, 1, body)

        self.assertEqual(await run(None), HIDDEN)
        self.assertEqual(await run(dict(review, part_scores=None)), HIDDEN)
        self.assertEqual(await run(dict(review, score=9)), HIDDEN)
        self.assertEqual(await run(review, timed=True), HIDDEN)
        row["practice_only"] = True
        self.assertEqual(await run(review), HIDDEN)
        row["practice_only"] = False
        first = await run(review)
        self.assertEqual(first["skill"]["part"], "(b)")
        self.assertFalse(first["skill"]["related"])
        self.assertIsNone(first["hint"])
        self.assertNotIn("correct_answer", first)
        self.assertNotIn("explanation", first)
        seed = feedback_checks._hash("feedback-v1", CLASS, A, str(aid), 1, q, "fixture")
        key = feedback_items.choose(q, {"(b)": (0, 2)}, seed)
        item = feedback_items.make(key, seed, 1)
        wrong = "1" if item.answer != "1" else "2"
        retry = await run(review, first, wrong)
        self.assertEqual((retry["status"], retry["hint"]), ("retry", item.hint))
        self.assertNotIn("correct_answer", retry)
        self.assertEqual(db.fetchval.await_args.args[6], key)
        history.append(dict(try_no=1, correct=False, check_key=key))
        self.assertEqual(await run(review), retry)
        self.assertEqual(retry["options"], first["options"])
        self.assertEqual(await run(review, timed=True), HIDDEN)
        done = await run(review, retry, item.answer)
        self.assertEqual((done["status"], done["explanation"]), ("passed", item.explanation))
        self.assertEqual(done["correct_answer"], item.options[int(item.answer)-1])


class ExamFeedbackDatabase(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixture.Followups.asyncSetUp
    mark = fixture.Followups.mark
    review = fixture.Followups.review

    async def test_teacher_parts_retries_and_republication(self):
        qid = "9618_s23_22_q2"
        await import_questions(self.db, [dict(id=qid, topic="Functions", prompt="fixture",
                                               rubric="synthetic", max_marks=9)])
        self.enterContext(patch.object(bank_grading, "grading_context",
                                       return_value={"parts":{"(a)":1, "(b)":2, "(c)":6}}))
        aid = await self.mark(7, question=qid)

        async def request(body=None, revision=1):
            async with self.db.transaction():
                return await feedback_checks._check(self.db, CLASS, A, aid, revision, body)

        self.assertEqual(await request(), HIDDEN)
        await self.db.execute("""UPDATE school_reviews SET part_scores='{"(a)":1,"(b)":0,"(c)":6}'
                                 WHERE attempt_id=$1""", aid)
        first = await request()
        self.assertEqual(first["skill"]["part"], "(b)")
        submitted = feedback_checks.Answer(**form(aid, first, "1"))
        result = await request(submitted)
        self.assertEqual(result, await request(submitted))
        self.assertEqual(result, await request())
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_feedback_checks"), 1)
        await self.review(aid, 9)
        with self.assertRaises(HTTPException) as stale:
            await request(submitted)
        self.assertEqual(stale.exception.status_code, 409)
        self.assertEqual(await request(revision=2), HIDDEN)
