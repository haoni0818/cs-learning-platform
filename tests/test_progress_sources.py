"""Current 9618 marks by question, independent of spaced topic checks."""
from datetime import timedelta
from unittest import IsolatedAsyncioTestCase

import test_student_path as school
from test_student_path import ME, OTHER, PEER, Q, TENANT


class ProgressSources(IsolatedAsyncioTestCase):
    asyncSetUp = school.StudentPath.asyncSetUp
    attempt = school.StudentPath.attempt
    review = school.StudentPath.review

    async def papers(self):
        response = await self.client.get("/v1/transfer?activity=true",
            headers={"fixture-user": ME, "fixture-group": TENANT})
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        # These questions have no topic links in the synthetic bank.
        self.assertEqual(payload["topics"], [])
        self.assertEqual(payload["summary"]["total"], 0)
        return payload["papers"]

    def latest(self, number, source, score, days=0):
        return dict(question_id=Q[number], source=source, score=score, max_marks=10,
                    day=(self.today - timedelta(days=days)).isoformat())

    async def test_teacher_zero_supersedes_ai_and_new_answer_suspends_old_mark(self):
        await self.attempt(15, 9, learner=PEER)
        await self.attempt(16, 10, tenant=OTHER)
        self.assertEqual(await self.papers(), dict(teacher=0, ai=0, unmarked=0, latest=None))
        first = await self.attempt(14, 8, days=1, ai=True)
        self.assertEqual(await self.papers(), dict(teacher=0, ai=1, unmarked=0,
                         latest=self.latest(14, "ai", 8, days=1)))
        await self.review(first, 0)
        self.assertEqual(await self.papers(), dict(teacher=1, ai=0, unmarked=0,
                         latest=self.latest(14, "teacher", 0, days=1)))
        retry = await self.attempt(14)
        self.assertEqual(await self.papers(), dict(teacher=0, ai=0, unmarked=1, latest=None))
        for score in (6, 9):
            await self.review(retry, score)
            self.assertEqual(await self.papers(), dict(teacher=1, ai=0, unmarked=0,
                             latest=self.latest(14, "teacher", score)))

    async def test_revoked_ai_grant_cannot_be_restored_by_a_new_grant(self):
        await self.attempt(11, 7, days=2)
        await self.attempt(12, 10, days=1, ai=True)
        await self.attempt(13)
        self.assertEqual(await self.papers(), dict(teacher=1, ai=1, unmarked=1,
                         latest=self.latest(12, "ai", 10, days=1)))
        withdrawn = dict(teacher=1, ai=0, unmarked=2, latest=self.latest(11, "teacher", 7, days=2))
        await self.db.execute("""DELETE FROM school_ai_permissions
            WHERE tenant_id=$1 AND subject_id=$2 AND purpose='grading'""", TENANT, ME)
        self.assertEqual(await self.papers(), withdrawn)
        await self.db.execute("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES($1,$2,'grading')""", TENANT, ME)
        self.assertEqual(await self.papers(), withdrawn)
