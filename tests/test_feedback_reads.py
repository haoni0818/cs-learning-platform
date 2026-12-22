"""Teacher feedback receipts in the disposable PostgreSQL follow-up fixture."""
import asyncio
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi import HTTPException, Request

import feedback_reads
import practice_sets
from student_presence import scope_id

if __package__:
    from . import test_followups as fixture
else:
    import test_followups as fixture

A, B, T = fixture.A, fixture.B, fixture.T
CLASS, OTHER = fixture.CLASS, fixture.OTHER
Q, SECOND = fixture.Q, fixture.SECOND


def unread(aid, revision=1, question=Q):
    return dict(attempt_id=str(aid), question_id=question, revision=revision)


class FeedbackReads(unittest.IsolatedAsyncioTestCase):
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

        self.app.include_router(feedback_reads.routes(student, AsyncMock()))

    async def acknowledge(self, aid, revision=1, *, user=A, tenant=CLASS, status=200):
        reply = await self.client.put("/v1/feedback-read",
            json=dict(attempt_id=str(aid), revision=revision),
            headers={"fixture-user":user, "fixture-class":tenant})
        self.assertEqual(reply.status_code, status)
        self.assertNotIn("private-", reply.text)
        if status == 200:
            self.assertEqual(reply.json(), {"ok":True})

    async def snapshot(self, user=A, *, tenant=CLASS):
        data = await self.call(user, tenant=tenant, path=fixture.PERSONAL + "?checks=true")
        return data["unread_feedback"]

    async def test_owner_only_exact_revision_and_no_attempt_sync(self):
        await self.call(data=fixture.assignment(A, B))
        first = await self.mark(0)
        peer = await self.mark(1, learner=B)
        self.assertEqual(await self.snapshot(), [unread(first)])
        self.assertEqual(await self.snapshot(B), [unread(peer)])
        self.assertEqual(await self.snapshot(tenant=OTHER), [])
        for user in (A, T):
            self.assertNotIn("unread_feedback", await self.call(user))
        await self.acknowledge(first, user=B, status=404)
        await self.acknowledge(first, tenant=OTHER, status=404)
        await self.acknowledge(first, user=T, status=403)
        await self.acknowledge(first, True, status=422)
        await self.acknowledge(first, 2, status=409)
        self.assertFalse(await self.db.fetchval("SELECT 1 FROM school_feedback_reads"))

        # Receipts must not cause an attempt stream refresh on this learner's
        # other screens. A separate barrier channel flushes earlier notices.
        notices = []
        barrier = asyncio.Event()
        tag = uuid4().hex
        def watch(conn, pid, channel, payload):
            if scope_id(CLASS, A) in payload:
                notices.append(payload)
        def flush(conn, pid, channel, payload):
            if payload == tag:
                barrier.set()
        await self.db.add_listener("school_attempt_changed", watch)
        await self.db.add_listener("test_receipt_barrier", flush)
        try:
            await asyncio.gather(self.acknowledge(first), self.acknowledge(first))
            stamp = await self.db.fetchval("SELECT read_at FROM school_feedback_reads")
            await self.acknowledge(first)
            self.assertEqual(await self.db.fetchval("SELECT read_at FROM school_feedback_reads"), stamp)
            await self.db.execute("SELECT pg_notify('test_receipt_barrier',$1)", tag)
            await asyncio.wait_for(barrier.wait(), timeout=3)
            self.assertFalse(notices)
        finally:
            await self.db.remove_listener("test_receipt_barrier", flush)
            await self.db.remove_listener("school_attempt_changed", watch)
        self.assertEqual(await self.snapshot(), [])
        self.assertEqual(await self.snapshot(B), [unread(peer)])

        # A comment-only change and a later score change both reopen feedback.
        await self.db.execute("""
            INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
            VALUES ($1,2,0,'private-second-comment','private-reviewer')
        """, first)
        await self.acknowledge(first, 1, status=409)
        self.assertEqual(await self.snapshot(), [unread(first, 2)])
        await self.acknowledge(first, 2)
        self.assertEqual(await self.snapshot(), [])
        await self.review(first, 4)
        await self.acknowledge(first, 2, status=409)
        self.assertEqual(await self.snapshot(), [unread(first, 3)])
        await self.acknowledge(first, 3)
        self.assertEqual(await self.snapshot(), [])
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_feedback_reads"), 1)

    async def test_only_current_scored_teacher_work(self):
        await self.mark(3)
        assignment = await self.call(data=fixture.assignment(A))
        self.assertEqual(await self.snapshot(), [])
        pending = await self.mark()
        await self.acknowledge(pending, status=404)
        ai = await self.mark(2, ai=True)
        await self.acknowledge(ai, status=404)
        self.assertEqual(await self.snapshot(), [])
        await self.review(ai, 3)
        self.assertEqual(await self.snapshot(), [unread(ai)])
        newer = await self.mark(5)
        self.assertEqual(await self.snapshot(), [unread(newer)])
        await self.review(ai, 4)
        self.assertEqual(await self.snapshot(), [unread(newer)])
        await self.call(data=fixture.assignment(A))
        self.assertEqual(await self.snapshot(), [])
        await self.call(cancel=assignment["id"])
        self.assertEqual(await self.snapshot(), [])

    async def test_required_set_and_followup_share_the_displayed_attempt(self):
        await practice_sets.publish(self.db, CLASS, A, dict(
            key="loops", title="Loops", intro="Trace first.",
            items=[dict(question_id=q, title="Work", guide="Try it", optional=q == SECOND)
                   for q in (Q, SECOND)]))
        original = await self.mark(2)
        await self.mark(5, question=SECOND)
        self.assertEqual(await self.snapshot(), [unread(original)])
        await self.call(data=fixture.assignment(A))
        self.assertEqual(await self.snapshot(), [])
        required = await self.mark()
        self.assertEqual(await self.snapshot(), [])
        await self.review(required, 3)
        self.assertEqual(await self.snapshot(), [unread(required)])
        task = await self.call(data=fixture.assignment(A, question=SECOND))
        extra = await self.mark(4, question=SECOND)
        self.assertEqual(await self.snapshot(), [unread(extra, question=SECOND), unread(required)])
        await self.review(required, 6)
        self.assertEqual(await self.snapshot(), [unread(required, 2), unread(extra, question=SECOND)])
        await self.call(cancel=task["id"])
        self.assertEqual(await self.snapshot(), [unread(required, 2)])
