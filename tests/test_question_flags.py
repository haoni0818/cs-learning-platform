"""Question flags in the disposable homework test schema."""

import asyncio
import unittest
from unittest.mock import AsyncMock

from fastapi import HTTPException, Request

import question_flags
try:
    from . import test_followups as fixture
except ImportError:
    import test_followups as fixture


class QuestionFlags(unittest.IsolatedAsyncioTestCase):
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
