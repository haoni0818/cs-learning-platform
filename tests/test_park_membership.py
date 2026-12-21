"""Isolated, synthetic tests for the park pilot. No production routes or data."""
import asyncio
import os
import unittest
from uuid import uuid4

import asyncpg
from fastapi import HTTPException
from pydantic import ValidationError

from docs.park_preview import OBJECTS
import park_membership as park
from production_store import migrate
from revision import save_snapshot
from test_community import local_test_db


def student(subject="a", tenant="t"):
    return dict(tenant_id=tenant, subject_id=subject, role="student")


def teacher(tenant="t"):
    return dict(tenant_id=tenant, subject_id="teacher", role="teacher")


def placement(asset="bench", chapter=1):
    return park.Placement(chapter=chapter, object=asset, request_id=uuid4())


class ParkInput(unittest.TestCase):
    def test_assets_match_preview_and_no_other_content_is_accepted(self):
        self.assertEqual(park.OBJECTS, OBJECTS)
        for key in OBJECTS:
            self.assertEqual(placement(key).object, key)
        for change in (dict(object="unknown"), dict(chapter=True), dict(chapter=13),
                       dict(name="a"), dict(prompt="x"), dict(tenant_id="elsewhere"),
                       dict(learner_id="b"), dict(earned=True), dict(seat=1)):
            with self.subTest(change=change), self.assertRaises(ValidationError):
                park.Placement(**(placement().model_dump() | change))


@unittest.skipUnless(local_test_db(), "Requires isolated local test PostgreSQL")
class Park(unittest.IsolatedAsyncioTestCase):
    async def connect(self):
        conn = await asyncpg.connect(os.environ["SCHOOL_TEST_DATABASE_URL"],
                                     server_settings={"search_path": self.schema})
        self.addAsyncCleanup(conn.close)
        return conn

    async def asyncSetUp(self):
        self.schema = "park_" + uuid4().hex
        self.db = await self.connect()
        await self.db.execute("CREATE SCHEMA " + self.schema)
        self.addAsyncCleanup(self.db.execute, "DROP SCHEMA " + self.schema + " CASCADE")
        await migrate(self.db)
        await self.db.execute(park.SCHEMA)
        for tenant, learner in (("t", "a"), ("t", "b"), ("u", "a")):
            await save_snapshot(self.db, tenant, learner, {"xp": 10000})

    async def receipts(self, who, start=0, end=30, *, correct=True, attempt=1):
        steps = [(unit, step) for unit in range(1, 8)
                 for step in range(6 if unit == 7 else 4)]
        await self.db.executemany("""
            INSERT INTO school_chapter_checks
                (tenant_id,learner_id,request_id,unit,step,attempt,variant,correct,answer_digest)
            VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8)
        """, [(who["tenant_id"], who["subject_id"], uuid4(), unit, step, attempt,
               correct, b"x"*32) for unit, step in steps[start:end]])

    async def refused(self, status, operation):
        with self.assertRaises(HTTPException) as err:
            await operation
        self.assertEqual(err.exception.status_code, status)

    async def test_only_personal_passes_in_all_30_positions_count(self):
        db, me = self.db, student()
        await self.receipts(me, end=24)
        self.assertFalse((await park.chapter_status(db, me, 1))["earned"])
        await self.receipts(me, 24, 29)
        await self.receipts(me, 29, correct=False)
        await self.receipts(student("b"), 29)
        await self.receipts(student(tenant="u"), 29)
        await self.refused(403, park.add(db, me, placement()))
        await self.receipts(me, 29, attempt=2)
        self.assertTrue((await park.chapter_status(db, me, 1))["can_submit"])
        for n in range(2, 13):
            gate = await park.chapter_status(db, me, n)
            self.assertFalse(gate["available"] or gate["earned"] or gate["can_submit"])
            await self.refused(409, park.add(db, me, placement(chapter=n)))
        await self.refused(403, park.add(db, me, placement(), allowed=["b"]))
        await self.refused(403, park.add(db, teacher(), placement()))
        self.assertEqual(await park.read(db, me), {"objects": []})

    async def test_anonymous_visibility_and_versioned_moderation(self):
        db, me, peer = self.db, student(), student("b")
        body = placement("kite")
        await self.receipts(me)
        await park.add(db, me, body)
        self.assertEqual(await park.read(db, peer), {"objects": ["kite"]})
        self.assertEqual(await park.read(db, peer, allowed=["b"]), {"objects": []})
        self.assertEqual(await park.read(db, student(tenant="u")), {"objects": []})
        await self.refused(403, park.read(db, student("unknown")))
        await self.refused(403, park.teacher_view(db, me))
        self.assertEqual(await park.teacher_view(db, teacher()), {
            "items": [dict(object="kite", revision=1, approved=True)]})
        hide = park.Moderation(object="kite", action="hide", revision=1)
        await self.refused(403, park.moderate(db, me, hide))
        await self.refused(409, park.moderate(db, teacher("u"), hide))
        await park.moderate(db, teacher(), hide)
        await park.add(db, me, body)  # Replay cannot publish the hidden object.
        self.assertEqual(await park.read(db, peer), {"objects": []})
        self.assertFalse((await park.chapter_status(db, me, 1))["can_submit"])
        await self.refused(409, park.add(db, me, placement("tent")))
        await park.moderate(db, teacher(),
                            park.Moderation(object="kite", action="restore", revision=2))
        await self.refused(409, park.moderate(db, teacher(), hide))
        self.assertEqual(await park.read(db, peer), {"objects": ["kite"]})

    async def test_concurrent_replays_and_class_wide_object_reservation(self):
        db, other = self.db, await self.connect()
        a, b, c = student(), student("b"), student(tenant="u")
        for who in (a, b, c):
            await self.receipts(who)
        key = placement()
        results = await asyncio.gather(park.add(db, a, key), park.add(other, b, key),
                                       return_exceptions=True)
        self.assertEqual(results.count({"saved": True}), 1)
        self.assertEqual([r.status_code for r in results if isinstance(r, HTTPException)], [409])
        winner = [a, b][results.index({"saved": True})]
        self.assertEqual(await asyncio.gather(park.add(db, winner, key),
                                              park.add(other, winner, key)),
                         [{"saved": True}] * 2)
        self.assertEqual(await park.add(db, c, key), {"saved": True})
        self.assertEqual(await park.read(db, c), {"objects": ["bench"]})

    async def test_concurrent_different_choices_spend_one_chapter_once(self):
        db, other, me = self.db, await self.connect(), student()
        await self.receipts(me)
        results = await asyncio.gather(park.add(db, me, placement("boat")),
                                       park.add(other, me, placement("swing")),
                                       return_exceptions=True)
        self.assertEqual(results.count({"saved": True}), 1)
        self.assertEqual([r.status_code for r in results if isinstance(r, HTTPException)], [409])
        self.assertEqual(len((await park.read(db, me))["objects"]), 1)
