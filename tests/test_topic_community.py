"""Topic-scoped peer work uses exactly the same grade and moderation gates as the feed."""
import unittest

if __package__:
    from . import test_community as fixtures
else:
    import test_community as fixtures


AUTHOR, READER = "writer-private", "peer-private"
THEORY, PROGRAMMING = "数制与单位", "Stepwise refinement"


@unittest.skipUnless(fixtures.local_test_db(), "Requires the local validation PostgreSQL database")
class TopicCommunity(unittest.IsolatedAsyncioTestCase):
    # Share the same intentionally tiny class, exam paper and permissions as
    # the feed tests, without discovering or running those tests twice.
    asyncSetUp = fixtures.Community.asyncSetUp
    call = fixtures.Community.call
    attempt = fixtures.Community.attempt
    review = fixtures.Community.review
    action = fixtures.Community.action

    async def by_topic(self,topic,*,who=READER,group="test-group",expected=None):
        options = dict(path="/by-topic",topic=topic,group=group)
        data = await self.call(who,**options)
        self.assertEqual(set(data),{"items","topic","total"})
        self.assertEqual(data["topic"],topic)
        self.assertLessEqual(data["total"],12)
        self.assertEqual(data["total"],len(data["items"]))
        self.assertEqual(await self.call(who,**options,count_only=True),dict(topic=topic,total=data["total"]))
        if expected is not None:
            self.assertEqual([item["id"] for item in data["items"]], expected)
        for item in data["items"]:
            self.assertEqual(item["status"],"published")
            self.assertFalse(item["starter"])
            self.assertFalse(item["mine"])
            self.assertIsNone(item["created_at"])
            self.assertIsNone(item["reason"])
        return data["items"]

    async def post(self,**fields):
        fields.setdefault('topic',THEORY)
        body = fixtures.card(**fields)
        return (await self.call(data=body))["id"]

    async def test_count_and_content_require_live_grade_even_for_saved_or_featured_items(self):
        await self.attempt(AUTHOR,teacher=True)
        # A false flashcard tag attached to a solution must not control routing.
        key = await self.post(kind="solution",question_id=fixtures.Q,topic=THEORY)
        await self.review(key,"approve")
        await self.review(key,"feature")
        await self.by_topic(PROGRAMMING,expected=[])
        await self.attempt(READER)
        await self.by_topic(PROGRAMMING,expected=[])
        grant = await self.db.fetchval("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES('test-group',$1,'grading') RETURNING grant_version""",READER)
        await self.attempt(READER,grant=grant)
        await self.by_topic(THEORY,expected=[])
        await self.by_topic(PROGRAMMING,expected=[key])
        await self.action(key,"save")
        saved = await self.by_topic(PROGRAMMING,expected=[key])
        self.assertTrue(saved[0]["saved"])
        await self.by_topic(PROGRAMMING,group="other",expected=[])
        await self.by_topic(PROGRAMMING,who="new-student",expected=[])
        await self.db.execute("DELETE FROM school_ai_permissions")
        await self.by_topic(PROGRAMMING,expected=[])
        # An effective zero is still a teacher grade.
        await self.attempt(READER,teacher=True)
        await self.by_topic(PROGRAMMING,expected=[key])
        await self.review(key,"remove",reason="核对例子")
        await self.by_topic(PROGRAMMING,expected=[])

    async def test_moderation_and_interactions_are_live(self):
        first = await self.post()
        await self.by_topic(THEORY,expected=[])
        await self.review(first,"approve")
        await self.by_topic(THEORY,group="other",expected=[])
        await self.by_topic("补码运算",expected=[])
        await self.by_topic(THEORY,expected=[first])
        await self.action(first,"helpful")
        result = await self.by_topic(THEORY,expected=[first])
        self.assertTrue(result[0]["helpful"])
        self.assertEqual(result[0]["helpful_count"],1)
        await self.action(first,"report")
        await self.by_topic(THEORY,expected=[])
        await self.review(first,"approve")
        await self.by_topic(THEORY,expected=[first])
        await self.action(first,"withdraw",who=AUTHOR)
        await self.by_topic(THEORY,expected=[])
        another = await self.post(title="A different problem")
        await self.review(another,"reject",reason="请修改")
        await self.by_topic(THEORY,expected=[])

    async def test_bounded_featured_first_without_echoing_other_posts_or_counts(self):
        keys = []
        for n in range(14):
            key = await self.post(title=f"Write {n} in binary")
            await self.review(key,"approve")
            keys.append(key)
        await self.review(keys[0],"feature")
        items = await self.by_topic(THEORY)
        self.assertEqual(len(set(row["id"] for row in items)),12)
        self.assertEqual(items[0]["id"],keys[0])
        self.assertTrue(items[0]["featured"])
        await self.review(keys[0],"remove")
        remaining = await self.by_topic(THEORY)
        self.assertEqual(len(remaining),12)
        self.assertNotIn(keys[0],[row["id"] for row in remaining])

    async def test_teacher_rejected_unknown_topic_rejected_and_unrelated_id_ignored(self):
        for topic in ("",PROGRAMMING+" extra","a"*41):
            await self.call(READER,path="/by-topic",topic=topic,status=422)
        response = await self.client.get("/v1/community/by-topic",params=dict(topic=THEORY),
                                         headers={"test-user":"teacher-private"})
        self.assertEqual(response.status_code,403)
        await self.attempt(AUTHOR,teacher=True)
        key = await self.post(kind="pitfall",question_id=fixtures.Q)
        await self.review(key,"approve")
        spoof = await self.call(READER,path="/by-topic",topic=PROGRAMMING,
                                learner_id=AUTHOR,question_id=fixtures.Q,tenant_id="test-group")
        self.assertEqual(spoof,dict(topic=PROGRAMMING,total=0,items=[]))
        await self.attempt(READER,teacher=True)
        item = (await self.by_topic(PROGRAMMING,expected=[key]))[0]
        self.assertEqual(item["kind"],"pitfall")
