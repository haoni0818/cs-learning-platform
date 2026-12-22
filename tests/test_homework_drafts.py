"""Private working copies in the isolated follow-up fixture, with no grading provider."""
import asyncio
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi import HTTPException, Request
from fastapi.exceptions import RequestValidationError

import homework_drafts
import practice_sets
import production_api as api

if __package__:
    from . import test_followups as fixture
else:
    import test_followups as fixture

A, B, T = fixture.A, fixture.B, fixture.T
CLASS, OTHER, Q, SECOND = fixture.CLASS, fixture.OTHER, fixture.Q, fixture.SECOND
PATH = "/v1/homework-draft"


class HomeworkDrafts(unittest.IsolatedAsyncioTestCase):
    call = fixture.Followups.call

    async def asyncSetUp(self):
        await fixture.Followups.asyncSetUp(self)

        async def student(request: Request):
            user = request.headers["fixture-user"]
            if user == T:
                raise HTTPException(403)
            return dict(tenant_id=request.headers["fixture-class"], subject_id=user)

        self.app.state.redis = SimpleNamespace(eval=AsyncMock(return_value=1))
        self.app.dependency_overrides[api.student] = student
        self.app.add_exception_handler(RequestValidationError, api.invalid_input)
        self.app.include_router(homework_drafts.routes(student, api.budget))
        self.app.post("/v1/attempts")(api.submit)

    async def request(self, method, body=None, *, who=A, tenant=CLASS, qid=Q, status=200):
        response = await self.client.request(
            method, "/v1/attempts" if method == "POST" else PATH,
            params={"question_id":qid} if method == "GET" else None,
            json=body, headers={"fixture-user":who, "fixture-class":tenant})
        if status is None:
            return response
        self.assertEqual(response.status_code, status)
        if status != 200:
            self.assertNotIn("private-answer", response.text)
        return response.json()

    async def save(self, current, answer, **kw):
        return await self.request("PUT", dict(question_id=current["question_id"],
                                  version=current["version"], answer=answer), **kw)

    async def resumed(self, who=A, tenant=CLASS):
        page = await self.call(who, tenant=tenant, path=fixture.PERSONAL + "?checks=true")
        self.assertNotIn("answer", page)
        return page["draft_ids"]

    async def test_continue_homework_lists_only_accessible_nonempty_copies(self):
        first = await self.call(data=fixture.assignment(A, B))
        await self.call(data=fixture.assignment(A, question=SECOND))
        self.assertEqual(await self.resumed(), [])
        await self.save(await self.request("GET"), "private-answer one")
        blank = await self.save(await self.request("GET", qid=SECOND), "   \n\t")
        self.assertEqual(await self.resumed(), [Q])
        other = await self.save(blank, "private-answer two")
        self.assertEqual(await self.resumed(), [SECOND, Q])
        self.assertEqual(await self.resumed(B), [])
        self.assertEqual(await self.resumed(tenant=OTHER), [])
        for who in (A, T):
            self.assertNotIn("draft_ids", await self.call(who))
        await self.call(cancel=first["id"])
        await self.call(data=fixture.assignment(A))
        self.assertEqual(await self.resumed(), [SECOND])
        await self.save(other, "")
        self.assertEqual(await self.resumed(), [])

    async def test_private_edit_conflicts_clear_and_no_grading(self):
        self.assertEqual(await self.request("GET"), {"active":False})
        await self.call(data=fixture.assignment(A, B))
        await self.request("GET", who=T, status=403)
        opening = await self.request("GET")
        self.assertEqual(set(opening), {"active", "question_id", "version", "answer"})
        self.assertTrue(opening["active"])
        self.assertEqual(opening["answer"], "")
        self.assertRegex(opening["version"], homework_drafts.VERSION)
        self.assertNotEqual((await self.request("GET", who=B))["version"], opening["version"])
        self.assertEqual(await self.request("GET", tenant=OTHER), {"active":False})
        await self.save(opening, "private-answer", who=T, status=403)
        await self.save(opening, "private-answer", who=B, status=409)
        await self.save(opening, "private-answer" + "x"*12000, status=422)
        await self.save(opening, "private-answer\x00", status=422)
        text = "    private-answer\n\t  OUTPUT X  \r\n"
        saved = await self.save(opening, text)
        self.assertEqual(saved["answer"], text)
        self.assertEqual(await self.save(opening, text), saved)
        self.assertEqual(await self.request("GET"), saved)
        self.assertEqual((await self.request("GET", who=B))["answer"], "")
        for who in (A, T):
            task = (await self.call(who))["items"][0]
            self.assertFalse(task["attempted"])
            self.assertIsNone(task["score"])
        competing = await asyncio.gather(*(self.save(saved, value, status=None) for value in ("one", "two")))
        self.assertEqual(sorted(r.status_code for r in competing), [200, 409])
        current = await self.request("GET")
        again = await self.save(current, text)
        self.assertNotEqual(saved["version"], again["version"])
        await self.save(opening, text, status=409)
        await self.save(saved, "old tab", status=409)
        clear = await self.save(again, "")
        self.assertEqual(clear["answer"], "")
        self.assertNotEqual(clear["version"], opening["version"])
        self.assertEqual(await self.save(again, ""), clear)
        for table in ("school_attempts", "school_jobs", "school_reviews"):
            self.assertFalse(await self.db.fetchval("SELECT 1 FROM " + table))

    async def test_teacher_submit_is_atomic_and_replay_preserves_reassigned_work(self):
        task = await self.call(data=fixture.assignment(A))
        opening = await self.request("GET")
        answer = "    private-answer\n  OUTPUT X\n"
        current = await self.save(opening, answer)
        data = dict(question_id=Q, request_id=str(uuid4()), answer=answer,
                    homework_version=current["version"])
        await self.request("POST", dict(data, homework_version=opening["version"]), status=409)
        await self.request("POST", dict(data, answer=answer.strip()), status=409)
        await self.request("POST", dict(data, homework_version=None), status=409)
        await self.request("POST", dict(data, ai_grading_consent=True), status=422)
        await self.request("POST", dict(data, practice_only=True), status=422)
        self.assertFalse(await self.db.fetchval("SELECT 1 FROM school_attempts"))
        await self.request("POST", dict(question_id=Q, request_id=str(uuid4()),
                                       answer="private copy", practice_only=True))
        self.assertEqual(await self.request("GET"), current)
        a, b = await asyncio.gather(self.request("POST", data), self.request("POST", data))
        self.assertEqual(a, b)
        row = await self.db.fetchrow("""
            SELECT a.answer,a.ai_grading_consent,j.state FROM school_attempts a
            JOIN school_jobs j ON j.attempt_id=a.id WHERE NOT a.practice_only
        """)
        self.assertEqual(tuple(row), (answer, False, "pending"))
        self.assertEqual(await self.db.fetchval("SELECT answer FROM school_homework_drafts"), "")
        self.assertEqual(await self.resumed(), [])
        self.assertEqual(await self.request("GET"), {"active":False})
        self.assertEqual(await self.save(current, "stale edit"), {"active":False})
        await self.request("POST", dict(data, request_id=str(uuid4())), status=409)
        await self.call(cancel=task["id"])
        await self.call(data=fixture.assignment(A))
        new = await self.request("GET")
        self.assertEqual(new["answer"], "")
        self.assertNotEqual(new["version"], opening["version"])
        await self.save(current, answer, status=409)
        replacement = await self.save(new, "Next exercise")
        self.assertEqual(await self.request("POST", data), a)
        await self.request("POST", dict(data, answer="changed"), status=409)
        self.assertEqual(await self.request("GET"), replacement)

    async def test_cancel_optional_required_and_republish(self):
        task = await self.call(data=fixture.assignment(A))
        old = await self.save(await self.request("GET"), "first draft")
        await self.call(cancel=task["id"])
        self.assertEqual(await self.request("GET"), {"active":False})
        self.assertEqual(await self.save(old, "late"), {"active":False})
        spec = dict(key="required", title="Personal set", intro="Start here",
                    items=[dict(question_id=q, title="Task", guide="Try it", optional=q == SECOND)
                           for q in (Q, SECOND)])
        await practice_sets.publish(self.db, CLASS, A, spec)
        self.assertEqual(await self.request("GET", qid=SECOND), {"active":False})
        current = await self.request("GET")
        self.assertEqual(current["answer"], "")
        await self.save(old, "late", status=409)
        saved = await self.save(current, "x"*12000)
        self.assertEqual(await self.resumed(), [Q])
        self.assertFalse(await practice_sets.publish(self.db, CLASS, A, spec))
        self.assertEqual(await self.request("GET"), saved)
        await practice_sets.publish(self.db, CLASS, A, dict(spec, intro="Try again"))
        await practice_sets.publish(self.db, CLASS, A, spec)
        fresh = await self.request("GET")
        self.assertEqual(await self.resumed(), [])
        self.assertEqual(fresh["answer"], "")
        self.assertNotEqual(fresh["version"], current["version"])
        await self.save(saved, "late", status=409)
        # Legacy hand-in remains possible before the current assignment has a draft.
        await self.request("POST", dict(question_id=Q, request_id=str(uuid4()), answer="Ordinary answer"))
        self.assertEqual(await self.request("GET"), {"active":False})
