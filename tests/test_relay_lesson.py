"""A real peer is never required to start, and a worked example is never a peer."""
from datetime import timedelta
import os
import unittest
from uuid import uuid4

import asyncpg
from fastapi import HTTPException
from pydantic import ValidationError

from as_cards import BY_ID, TOPICS
import class_relay
from production_store import migrate
from relay_lesson import Selection, lesson, eligible, EXAMPLES, publish
from test_community import local_test_db


class Examples(unittest.TestCase):
    def test_covers_every_chapter_and_rejects_sibling_prompts(self):
        self.assertEqual(set(EXAMPLES), set(range(1, 13)))
        for chapter, ids in EXAMPLES.items():
            self.assertTrue(eligible(chapter, ids))
            self.assertFalse(eligible(chapter % 12 + 1, ids))
            sibling = next(i for i in TOPICS[BY_ID[ids[0]]["topic"]] if i != ids[0])
            self.assertFalse(eligible(chapter, [ids[0], sibling, ids[-1]]))
            self.assertFalse(eligible(chapter, [ids[0], str(uuid4()), ids[-1]]))

    def test_request_never_accepts_identity_content_or_grade(self):
        fields = dict(start="2026-12-14", revision=0, request_id=uuid4(), card_ids=list(EXAMPLES[1]))
        for name, value in (("revision", True), ("revision", -1), ("revision", "0"),
                            ("start", 0), ("card_ids", [0]), ("card_ids", None),
                            ("author_id", "test"), ("xp", 2), ("title", "test"), ("body", "test")):
            with self.subTest(name=name), self.assertRaises(ValidationError):
                Selection(**{**fields, name: value})


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class WeeklyExamples(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        db = self.db = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"])
        self.addAsyncCleanup(db.close)
        schema = "examples_" + uuid4().hex
        await db.execute("CREATE SCHEMA " + schema)
        self.addAsyncCleanup(db.execute, "DROP SCHEMA " + schema + " CASCADE")
        await db.execute("SET search_path TO " + schema)
        await migrate(db)

    async def test_preview_entire_12_week_cycle(self):
        catalogue = []
        for i in range(12):
            day = class_relay.ANCHOR + timedelta(weeks=i, days=6)
            view = await lesson(self.db, "a", None, today=day)
            self.assertEqual(view["chapter"], i + 1)
            self.assertEqual(view["source"], "system")
            self.assertEqual([c["id"] for c in view["cards"]], list(EXAMPLES[i + 1]))
            for choice in view["choices"]:
                self.assertEqual(set(choice), {"id","topic","title","body","starter"})
                self.assertTrue(choice["starter"])
                catalogue.append(choice["id"])
        self.assertCountEqual(catalogue, BY_ID.keys())
        self.assertEqual(await self.db.fetchval("SELECT count(*) FROM school_relay_lessons"), 0)

    async def test_end_of_week_and_next_rotation(self):
        db = self.db
        view = await lesson(db, "a", None)
        body = Selection(start=view["start"].isoformat(), revision=0,
                         request_id=uuid4(), card_ids=list(reversed(EXAMPLES[view["chapter"]])))
        async with db.transaction():
            original = await publish(db, "a", body)
        self.assertEqual(original, {"revision":1,"replayed":False})
        sunday = view["start"] + timedelta(days=6)
        self.assertEqual((await lesson(db,"a",None,today=sunday))["source"], "teacher")
        for days in [7, 84]:
            later = await lesson(db,"a",None,today=view["start"]+timedelta(days=days))
            self.assertEqual((later["source"], later["revision"]), ("system", 0))
        with self.assertRaises(HTTPException) as stale:
            async with db.transaction():
                await publish(db,"a",Selection(start=sunday.isoformat(), revision=1,
                                              request_id=uuid4(), card_ids=[]))
        self.assertEqual(stale.exception.status_code, 409)
        self.assertEqual((await lesson(db,"b",None))["revision"], 0)
        self.assertFalse(await db.fetchval("SELECT EXISTS(SELECT FROM school_community_posts)"))
