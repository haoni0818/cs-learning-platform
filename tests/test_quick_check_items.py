"""Generated follow-ups use only private, synthetic receipt histories."""
import unittest
from collections import defaultdict
from datetime import date, timedelta
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException

import chapter_run
import daily_items
import daily_path
import daily_quick
import quick_check_items as checks
import recall
import test_student_path as school
from test_student_path import ME, OTHER, PEER, TENANT


class FollowUpItems(unittest.TestCase):
    def test_only_show_work_after_a_well_formed_attempt(self):
        for unit in range(1, 7):
            for step in range(4):
                with self.subTest(unit=unit, step=step):
                    seed = TENANT, ME, unit, step, 0
                    item = checks.item_for(*seed)
                    self.assertEqual(checks.question(*seed), dict(prompt=item.prompt, unit=item.unit,
                                                                 format=item._notation, options=[]))
                    self.assertEqual(checks.grade(*seed, item.answer),
                                     dict(correct=True, worked=item.explanation))
                    with self.assertRaises(HTTPException) as error:
                        checks.grade(*seed, "?")
                    self.assertEqual(error.exception.status_code, 422)
                    self.assertNotIn(item.explanation, error.exception.detail)
        self.assertFalse(checks.grade(TENANT, ME, 1, 0, 0, "0")["correct"])

    def test_finite_pool_and_prioritising_new_answers(self):
        owner = TENANT, ME
        # Nine possible kB / KiB questions. An exhausted bank must not repeat one.
        group = [checks.item_for(*owner, 1, 0, i) for i in range(100)]
        self.assertEqual(len({item.prompt for item in group}), 9)
        self.assertIsNone(checks._choose(owner, 1, 0, group, set()))
        # A different RLE row can give the same size as an older (not recent) row.
        rows = [checks.item_for(*owner, 6, 0, i) for i in range(100)]
        by_size = {item.answer: item for item in rows}
        recent = {rows[0].answer}
        variant = checks._choose(owner, 6, 0, by_size.values(), recent)
        chosen = checks.item_for(*owner, 6, 0, variant)
        self.assertNotIn(chosen.answer, recent)
        self.assertNotIn(chosen.prompt, {item.prompt for item in by_size.values()})

    def test_keep_review_and_mixed_steps_distinct(self):
        owner = TENANT, ME
        day, topic = date(2026, 12, 1), chapter_run.TOPICS[0]
        def chapter(unit, step, attempt, correct):
            return dict(day=day, unit=unit, step=step, variant=daily_quick.BASE,
                        request_id=uuid4(), attempt=attempt, correct=correct)
        base = [chapter(1, 0, 1, False), chapter(1, 0, 2, True)]
        base.extend(chapter(1, i, 1, True) for i in range(1, 4))
        mixed = chapter(7, 0, 1, False)
        prior = dict(source_id=mixed["request_id"], source_day=day, review_day=day+timedelta(days=1),
                     stage=1, variant=0, correct=True)
        daily = next(v for v in range(80)
                     if daily_items.skill_for(topic, daily_path.item_seed(*owner, day, topic, v)) == 0)
        history = defaultdict(list, chapter=base+[mixed], recall=[prior], issued=[dict(variant=0)],
                              daily=[dict(day=day, variant=daily, correct=False, request_id=uuid4())])
        avoid = recall._previous(*owner, topic, 0, dict(mixed, source="chapter"), prior)
        # Natural-week schedule: the reserved check falls due the Monday
        # after the prior review's week, not a fixed interval later.
        due = recall._due(prior["review_day"], prior["stage"])
        reserved, _ = recall._scheduled(*owner, topic, 0, due, avoid)
        with patch.object(checks, "_choose", wraps=checks._choose) as choose:
            checks._select(*owner, 1, 0, prior["review_day"], history)
        seen, recent = choose.call_args.args[-2:]
        for question in [*avoid, reserved, daily_path.item_for(*owner, day, topic, daily),
                         checks.item_for(*owner, 1, 0, 0)]:
            self.assertIn(question, seen)
        self.assertIn(reserved.answer, recent)
        self.assertIn(chapter_run.item_for(*owner, 1, 0, daily_quick.BASE).answer, recent)


class ReceiptSelection(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = school.StudentPath.asyncSetUp

    async def test_batch_scope_and_cancelled_checks(self):
        owner = TENANT, ME
        original = chapter_run.item_for(*owner, 1, 0, daily_quick.BASE)
        async with self.db.transaction():
            for tries, answer in enumerate(("0", original.answer)):
                await chapter_run._check(self.db, *owner, chapter_run.Check(
                    unit=1, step=0, tries=tries, answer=answer, quick=True, request_id=uuid4()))
            result = await checks.select_variants(self.db, TENANT, [PEER, ME], 1, 0)
            self.assertIsNone(result[PEER])
            self.assertIsNone((await checks.select_variants(self.db, OTHER, [ME], 1, 0))[ME])
            first = checks.item_for(*owner, 1, 0, result[ME])
            self.assertNotEqual(first.answer, original.answer)
            await self.db.execute("""INSERT INTO school_quick_checks
                (tenant_id,learner_id,teacher_id,id,batch,request_id,unit,step,variant,created_at,cancelled_at)
                VALUES ($1,$2,'staff',$3,$4,$5,1,0,$6,statement_timestamp(),clock_timestamp())""",
                *owner, uuid4(), uuid4(), uuid4(), result[ME])
            second = (await checks.select_variants(self.db, TENANT, [ME], 1, 0))[ME]
            self.assertNotIn(checks.item_for(*owner, 1, 0, second).answer, {original.answer, first.answer})
