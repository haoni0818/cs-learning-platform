"""Small, deterministic version and arithmetic checks. No live services or data."""
from datetime import date
from hashlib import sha256
from random import Random
import unittest
from unittest.mock import AsyncMock, patch
from uuid import UUID

from pydantic import ValidationError

import chapter_run as chapter
import daily_items as original
import daily_path as daily
import daily_quick as quick


SEAT = ("school-demo", "seat-x")
DAY = date(2026, 10, 6)
REQUEST = UUID(int=1)
PLAN = dict(topics=chapter.TOPICS[4:]+chapter.TOPICS[:1], reasons=["practice"]*3, persisted=True)


class QuickPractice(unittest.TestCase):
    def test_skill_slots_units_and_fresh_answers(self):
        self.assertEqual(quick.BASE, 1 << 30)
        self.assertEqual(tuple(quick.BUILDERS), chapter.TOPICS)
        for unit, topic in enumerate(chapter.TOPICS, 1):
            for skill in range(4):
                with self.subTest(topic=topic, skill=skill):
                    items = [quick.BUILDERS[topic](Random(i), skill) for i in range(6)]
                    self.assertGreaterEqual(len({item.answer for item in items}), 3)
                    expected = original._BUILDERS[topic](Random(0), skill)
                    for item in items:
                        self.assertEqual((item.unit, item._notation), (expected.unit, expected._notation))
                        self.assertTrue(original.check(item, item.answer))
                        self.assertIn(item.answer, item.explanation)
                    # Both versions use the same skill and unversioned seed.
                    seed = f"9618-chapter-v1:11:school-demo:seat-x:{unit}:{skill}:{skill}:3"
                    self.assertEqual(chapter.item_for(*SEAT, unit, skill, quick.BASE+3),
                                     quick.BUILDERS[topic](Random(seed), skill))

    def test_smaller_operands_for_the_same_concept(self):
        # Independent calculations for this seat's original and replacement prompts.
        for unit, skill, old, new, fragment in (
            (1, 0, 79*(1024**2 - 1000**2), 6*(1024 - 1000), "6 KiB"),
            (4, 2, 96 + 64*208*8//8, 24 + 8*4*1//8, "8 × 4 pixels"),
            (5, 2, 36*12000*2*16//8, 10*10000*2*16//8000, "10 ms"),
        ):
            with self.subTest(unit=unit):
                previous = chapter.item_for(*SEAT, unit, skill)
                short = chapter.item_for(*SEAT, unit, skill, quick.BASE)
                self.assertEqual(previous.answer, str(old))
                self.assertEqual((short.unit, short.answer), ("bytes", str(new)))
                self.assertIn(fragment, short.prompt)
                self.assertLess(new, 1000)
                self.assertFalse(original.check(short, str(old)))

    def test_short_tasks_outside_chapter_one(self):
        for topic, seed, unit, answer in (
            ("处理器结构与总线", "5", "cycles", (13*8+31)//32),
            ("处理器性能", "2", "ns", 1 + 3*8),
            ("表达式求值", "3", "integer", 33//6 + 33%6),
            ("输入检查与校验", "4", "digit", -(3*2 + 6 + 3*3) % 10),
            ("日期与时间运算", "53", "hour", (22 + (50+75)//60) % 24),
            ("日期与时间运算", "13", "seconds", (25-35) % 60),
        ):
            with self.subTest(topic=topic, seed=seed):
                item = quick.make(topic, seed)
                self.assertEqual(item.unit, unit)
                self.assertTrue(original.check(item, str(answer)))
        # The Boolean expression variant still has its original bit-width and prompt.
        self.assertEqual(quick.make("表达式求值", "0"), original.make("表达式求值", "0"))

    def test_mixed_challenge_uses_missed_skill_and_preserves_old_solution(self):
        rows = {(u, s): dict(unit=u, step=s, attempt=3 if s == 2 else 1, variant=0,
                              correct=True, checked_at=0) for u in range(1, 7) for s in range(4)}
        old = chapter.item_for(*SEAT, 1, 2)
        view = chapter._snapshot(*SEAT, rows, 1, quick=True)
        self.assertEqual(view["steps"][2]["worked"], old.explanation)
        current = chapter._snapshot(*SEAT, rows, 7, quick=True)["current"]
        self.assertEqual((current["skill"], current["format"]), (2, "hex"))
        self.assertGreaterEqual(current["variant"], quick.BASE)
        new = chapter.item_for(*SEAT, 7, 0, current["variant"], current["skill"])
        self.assertEqual(current["prompt"], new.prompt)
        self.assertNotEqual((new.prompt, new.answer), (old.prompt, old.answer))

    def test_first_retry_keeps_its_version_even_if_client_changes(self):
        topic = PLAN["topics"][0]
        self.assertEqual(daily.item_seed(*SEAT, DAY, topic, 0),
                         daily.item_seed(*SEAT, DAY, topic, quick.BASE))
        seed = daily.item_seed(*SEAT, DAY, topic)
        self.assertEqual(original.skill_for(topic, seed), 2)
        for initial in (False, True):
            variant = quick.BASE if initial else 0
            last = dict(variant=variant, attempt=1, correct=False, guide_code=None)
            item = (quick if initial else original).make(topic, seed)
            args = (*SEAT, DAY, topic)
            self.assertEqual(daily._current(*args, last, quick=not initial), (variant, item))
            view = daily._render(*SEAT, DAY, PLAN, {0: last}, quick=not initial)
            self.assertEqual(view.get("quick", False), not initial)
            self.assertEqual(view["steps"][0]["hint"], item.hint)
            self.assertIsNone(view["steps"][0]["worked"])
            prior = chapter.item_for(*SEAT, 1, 0, variant)
            current = chapter._current(*SEAT, {(1, 0): last}, 1, 0, quick=not initial)
            self.assertEqual(current[:2], (prior, variant))
            last["attempt"] = 2
            next_variant, fresh = daily._current(*args, last, quick=True)
            self.assertGreaterEqual(next_variant, quick.BASE)
            self.assertNotEqual(fresh.prompt, item.prompt)
            self.assertNotEqual(fresh.answer, item.answer)
            new, _, _, previous = chapter._current(*SEAT, {(1, 0): last}, 1, 0, quick=True)
            self.assertEqual(previous, prior)
            self.assertNotEqual(new.answer, prior.answer)


class ReceiptReplay(unittest.IsolatedAsyncioTestCase):
    async def test_replay_reconstructs_each_version_without_writing_again(self):
        for enabled in (False, True):
            variant = quick.BASE if enabled else 0
            fields = dict(tries=0, request_id=REQUEST)
            if enabled:
                fields["quick"] = True
            for mod, args, item in (
                (chapter, dict(unit=1, step=0), chapter.item_for(*SEAT, 1, 0, variant)),
                (daily, dict(day=DAY, index=0, topic=PLAN["topics"][0]),
                 daily.item_for(*SEAT, DAY, PLAN["topics"][0], variant)),
            ):
                with self.subTest(module=mod.__name__, quick=enabled):
                    body = mod.Check(**args, answer=item.answer, **fields)
                    self.assertEqual(body.quick, enabled)
                    with self.assertRaises(ValidationError):
                        mod.Check(**args, answer=item.answer, tries=0, request_id=REQUEST, quick="true")
                    db = AsyncMock()
                    digest = sha256(REQUEST.bytes + item.answer.encode()).digest()
                    last = dict(attempt=1, variant=variant, correct=True, guide_code=None)
                    if mod is chapter:
                        db.fetchrow.return_value = dict(last, unit=1, step=0, answer_digest=digest)
                        db.fetch.return_value = [db.fetchrow.return_value]
                        result = await chapter._check(db, *SEAT, body)
                        self.assertEqual(result["worked"], item.explanation)
                    else:
                        db.fetchval.return_value = DAY
                        db.fetchrow.return_value = (DAY, 0, 1, digest)
                        with patch.object(daily, "_state", return_value=(PLAN, {0: last})) as read:
                            result = await daily._check(db, *SEAT, body)
                        read.assert_awaited_once_with(db, *SEAT, DAY, 0, 1)
                        self.assertEqual(result["explanation"], item.explanation)
                        self.assertEqual(result["path"]["steps"][0]["prompt"], item.prompt)
                    self.assertTrue(result["correct"])
                    db.execute.assert_awaited_once()
                    self.assertIn("pg_advisory_xact_lock", db.execute.await_args.args[0])
