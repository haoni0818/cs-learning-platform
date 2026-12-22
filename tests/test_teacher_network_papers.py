"""Chapter 2 drill counts remain separate from lessons and full-paper marks."""
import unittest
from uuid import uuid4

import network_papers
import paper_drills
from production_store import import_questions
import test_chapter_class as fixture
from test_chapter_class import A, B, C, D, CLASS, OTHER, PATH


class TeacherNetworkPapers(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixture.TeacherRoute.asyncSetUp

    async def test_drill_only_class(self):
        d = network_papers.catalog()[0]
        stale = paper_drills.DRILLS[0]
        await import_questions(self.db, [dict(id=q.question_id, topic=q.topic, max_marks=1,
                                             prompt="private prompt", rubric="private rubric")
                                         for q in (d, stale)])
        for group, learner, check, attempt, passed in [
            (CLASS, A, d, 1, True),
            (CLASS, B, d, 1, False), (CLASS, B, d, 2, True),
            (CLASS, C, d, 1, False), (CLASS, C, d, 2, False),
            (CLASS, D, stale, 1, False),  # Chapter 1 key with a Chapter 2 unit.
            (CLASS, "extra", d, 1, False), (OTHER, A, d, 1, False),
        ]:
            await self.db.execute("""
                INSERT INTO school_paper_checks
                    (tenant_id,learner_id,request_id,drill_key,question_id,unit,attempt,correct,answer_digest)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
            """, group, learner, uuid4(), check.key, check.question_id, 100 + d.unit,
                                  attempt, passed, bytes(32))

        headers = {"role": "teacher", "group": CLASS}
        reply = await self.client.get(PATH, headers=headers, params=dict(networks=True, checks=True, tenant_id=OTHER))
        self.assertEqual(reply.status_code, 200)
        for key in ("learner_id", "private-", "answer_digest", "request_id", "private prompt",
                    "private rubric", "extra", d.key, d.question_id):
            self.assertNotIn(key, reply.text)
        data = reply.json()
        n = data["networks"]
        self.assertEqual(n["papers"], dict(first=1, retry=1, pending=1))
        self.assertEqual((n["started"], n["finished"], n["waiting"], n["focus"]), (0, 0, 0, []))
        members = data["members"]
        self.assertTrue(all(not m["papers"] for m in members))
        self.assertEqual(members[0]["networks"]["papers"]["first"], 1)
        self.assertEqual(members[1]["networks"]["papers"], dict(first=0, retry=1, pending=0, needs=[]))
        self.assertEqual(members[2]["networks"]["papers"], dict(
            first=0, retry=0, pending=1, needs=[network_papers.label(d)]))
        self.assertNotIn("papers", members[3]["networks"])
        legacy = await self.client.get(PATH, headers=headers)
        self.assertNotIn("networks", legacy.json())
        self.assertTrue(all(not m["papers"] for m in legacy.json()["members"]))
