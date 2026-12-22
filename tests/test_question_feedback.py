"""Question feedback uses only synthetic attempts and the isolated local database."""
import asyncio
import unittest
from uuid import uuid4

from production_store import import_questions

if __package__:
    from . import test_community as fixture
else:
    import test_community as fixture

AUTHOR, PEER, TEACHER = "writer-private", "peer-private", "teacher-private"
Q = fixture.Q


def comment(**fields):
    return fixture.card(**(dict(kind="solution", question_id=Q, title="Trace the loop",
                                body="Check the counter before each iteration.") | fields))


@unittest.skipUnless(fixture.local_test_db(), "Requires the local validation PostgreSQL database")
class QuestionFeedback(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixture.Community.asyncSetUp
    call = fixture.Community.call
    action = fixture.Community.action
    review = fixture.Community.review
    attempt = fixture.Community.attempt

    async def rate(self, who, stars, *, group="test-group", status=200, **extra):
        result = await self.client.post("/v1/community/rating", json=dict(question_id=Q, stars=stars, **extra),
                                        headers={"test-class": group, "test-user": who})
        self.assertEqual(result.status_code, status, result.text[:180])
        if status == 200:
            self.assertEqual(set(result.json()), {"mine", "average", "count"})
            return result.json()

    async def mark(self, group, qid):
        attempt = uuid4()
        await self.db.execute("""
            INSERT INTO school_attempts(id,tenant_id,learner_id,request_id,question_id,answer,ai_grading_consent)
            VALUES ($1,$2,$3,$4,$5,'private-answer',false)
        """, attempt, group, PEER, uuid4(), qid)
        await self.db.execute("""
            INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer)
            VALUES ($1,1,1,'private-feedback','teacher-private')
        """, attempt)

    async def test_rating_is_one_live_vote_per_graded_learner(self):
        await self.attempt(AUTHOR)
        self.assertIsNone((await self.call(question_id=Q))["rating"])
        await self.rate(AUTHOR, 5, status=403)
        await self.rate(TEACHER, 4, status=403)
        await self.attempt(AUTHOR, teacher=True)
        await self.attempt(AUTHOR, teacher=True)
        self.assertEqual((await self.call(question_id=Q))["rating"], dict(mine=None, average=None, count=0))
        for stars in (True, 0, 6, 2.5, "3"):
            await self.rate(AUTHOR, stars, status=422)
        await self.rate(AUTHOR, 4, learner_id=PEER, status=422)
        votes = await asyncio.gather(*(self.rate(AUTHOR, 5) for _ in range(3)))
        self.assertEqual(votes, [dict(mine=5, average=5, count=1)] * 3)
        stamp = await self.db.fetchval("SELECT changed_at FROM school_question_ratings")
        await self.rate(AUTHOR, 5)
        self.assertEqual(stamp, await self.db.fetchval("SELECT changed_at FROM school_question_ratings"))
        grant = await self.db.fetchval("""
            INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES('test-group',$1,'grading') RETURNING grant_version
        """, PEER)
        await self.attempt(PEER, grant=grant)
        self.assertEqual(await self.rate(PEER, 2), dict(mine=2, average=3.5, count=2))
        self.assertEqual(await self.rate(AUTHOR, 4), dict(mine=4, average=3, count=2))
        await self.mark("other", Q)
        self.assertEqual(await self.rate(PEER, 1, group="other"), dict(mine=1, average=1, count=1))
        self.assertEqual((await self.call(PEER, question_id=Q))["rating"], dict(mine=2, average=3, count=2))
        await self.db.execute("DELETE FROM school_ai_permissions WHERE tenant_id='test-group'")
        self.assertIsNone((await self.call(PEER, question_id=Q))["rating"])
        await self.rate(PEER, 3, status=403)
        self.assertEqual((await self.call(question_id=Q))["rating"], dict(mine=4, average=4, count=1))

    async def test_reply_target_and_revision_cannot_change_thread(self):
        await self.attempt(AUTHOR, teacher=True)
        root = (await self.call(data=comment()))["id"]
        reply = comment(reply_to=root, title="One more check", body="Test the empty list too.")
        await self.call(PEER, data=reply, status=403)
        await self.attempt(PEER, teacher=True)
        await self.call(PEER, data=reply, status=404)
        await self.review(root, "approve")
        await self.mark("other", Q)
        await self.call(PEER, data=reply, group="other", status=404)
        other = Q[:-1] + "3"
        await import_questions(self.db, [dict(id=other, topic="Loops", prompt="private-question",
                                             max_marks=2, rubric="private-rubric")])
        await self.mark("test-group", other)
        await self.call(PEER, data=dict(reply, question_id=other), status=404)
        await self.call(PEER, data=fixture.card(reply_to=root), status=422)
        await self.call(PEER, data=dict(reply, body="Visit www.example.com"), status=422)
        await self.call(PEER, data=dict(reply, reply_to=None, parent_id=root), status=404)
        copies = await asyncio.gather(*(self.call(PEER, data=reply) for _ in range(3)))
        self.assertEqual(len({c["id"] for c in copies}), 1)
        key = copies[0]["id"]
        await self.call(PEER, data=dict(reply, reply_to=None), status=409)
        self.assertEqual((await self.call(question_id=Q))["total"], 1)
        pending = (await self.call(TEACHER))["items"][0]
        self.assertEqual((pending["reply_to"], pending["reply_title"]), (root, comment()["title"]))
        await self.review(key, "reject", reason="Give an example.")
        edit = comment(parent_id=key, body="Trace the case with a zero-length list.")
        await self.call(PEER, data=dict(edit, reply_to=str(uuid4())), status=422)
        latest = (await self.call(PEER, data=edit))["id"]
        await self.review(latest, "approve")
        visible = next(p for p in (await self.call(question_id=Q))["items"] if p["id"] == latest)
        self.assertEqual((visible["reply_to"], visible["reply_title"]), (root, comment()["title"]))
        self.assertFalse({"author_id", "parent_id", "previous"} & visible.keys())
        await self.call(data=comment(reply_to=latest, body="Nested reply"), status=404)

    async def test_unavailable_original_hides_replies_and_prevents_approval(self):
        for who in (AUTHOR, PEER):
            await self.attempt(who, teacher=True)
        root = (await self.call(data=comment()))["id"]
        await self.review(root, "approve")
        body = comment(reply_to=root, body="Trace the final index before returning.")
        reply = (await self.call(PEER, data=body))["id"]
        await self.review(reply, "approve")
        await self.action(reply, "save", AUTHOR)
        pending = (await self.call(PEER, data=comment(reply_to=root, body="Check the starting index.")))["id"]
        await self.action(root, "report")
        for view in ("feed", "saved"):
            page = await self.call(view=view, question_id=Q)
            self.assertEqual((page["items"], page["total"], page["saved_count"]), ([], 0, 0))
        self.assertEqual((await self.call(PEER, view="mine"))["items"], [])
        self.assertEqual((await self.call(PEER))["reputation"], 0)
        self.assertEqual((await self.call(path="/by-topic", topic="Stepwise refinement"))["items"], [])
        await self.action(reply, "helpful", AUTHOR, status=404)
        await self.review(pending, "approve", status=409)
        await self.review(root, "approve")
        self.assertEqual((await self.call(view="saved"))["items"][0]["id"], reply)
        await self.action(root, "withdraw", AUTHOR)
        await self.review(pending, "approve", status=409)
        await self.review(pending, "reject")
        self.assertEqual((await self.call(PEER, question_id=Q))["items"], [])
        await self.action(reply, "withdraw", PEER)
