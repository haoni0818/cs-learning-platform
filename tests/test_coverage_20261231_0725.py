"""Pure test reinforcement 2026-12-31 07:25 (tests only, no product change).

Boundary coverage for the modules queued last round: today_focus priority
ordering, homework_daily plan insertion / variant picking, feedback_reads
displayed-attempt selection, and homework_skills target mapping invariants.
Existing suites cover these through PostgreSQL integration fixtures; these
lock the pure-function behaviour directly. All data is synthetic.

today_focus / homework_daily / feedback_reads import the production web
stack (fastapi etc.), so their classes skip where those deps are absent
(local health-check machine) and run in CI, which installs
requirements-production.txt. homework_skills has no such dependency and
always runs.
"""
import unittest
from datetime import date
from types import SimpleNamespace
from uuid import UUID, uuid4

import daily_items
import feedback_items
import homework_skills
import network_items

try:
    import feedback_reads
    import homework_daily
    import today_focus
except ImportError:  # production deps not installed on this machine
    feedback_reads = homework_daily = today_focus = None

NEEDS_DEPS = "requires production deps (fastapi/pydantic); runs in CI"


def _deck(due=(), names=None, builtins=None):
    return SimpleNamespace(due=list(due), names=names or {},
                           builtins=builtins or {})


def _row(topic, stage="other", due=False, target=None, next_on=None,
         weak=False):
    return dict(topic=topic, stage=stage, due=due, target=target,
                next_on=next_on, history=dict(weak=weak))


@unittest.skipUnless(today_focus, NEEDS_DEPS)
class TodayFocusPriorities(unittest.TestCase):
    def test_empty_inputs_fall_back_to_chapter_order(self):
        result = today_focus.priorities([], [], _deck())
        self.assertEqual(len(result), 97)
        self.assertEqual(set(result.values()), {"chapter"})
        self.assertEqual(next(iter(result)), "数制与单位")

    def test_full_precedence_chain(self):
        items = [dict(kind="assigned", topic="Arrays"),
                 dict(kind="set", topic="Stack"),
                 dict(kind="daily", topic="Abstraction"),
                 dict(kind="mystery", topic="Decomposition")]
        progress = [_row("Files", stage="retry"),
                    _row("Records", due=True, target=dict(q=1),
                         next_on=date(2026, 1, 1)),
                    _row("Linked list", stage="history", weak=True),
                    _row("Circular queue", stage="pending")]
        deck = _deck(due=["k1"], names={"k1": "字符串处理"},
                     builtins={"跟踪表": dict(seen=1, total=3)})
        result = today_focus.priorities(items, progress, deck)
        self.assertEqual(list(result.items())[:10], [
            ("Arrays", "assigned"), ("Stack", "set"), ("Files", "retry"),
            ("Records", "due"), ("Linked list", "history"),
            ("字符串处理", "cards"), ("Abstraction", "daily"),
            ("Decomposition", "mystery"), ("跟踪表", "resume"),
            ("Circular queue", "pending")])

    def test_best_reason_wins_for_same_topic(self):
        items = [dict(kind="set", topic="Arrays"),
                 dict(kind="daily", topic="Arrays")]
        progress = [_row("Arrays", stage="pending")]
        result = today_focus.priorities(items, progress, _deck())
        self.assertEqual(next(iter(result.items())), ("Arrays", "set"))

    def test_due_rows_ordered_by_next_on(self):
        progress = [_row("Stack", due=True, target=1,
                         next_on=date(2026, 1, 3)),
                    _row("Arrays", due=True, target=1,
                         next_on=date(2026, 1, 1)),
                    _row("Files", due=True, target=1,
                         next_on=date(2026, 1, 2))]
        result = today_focus.priorities([], progress, _deck())
        self.assertEqual(list(result)[:3], ["Arrays", "Files", "Stack"])

    def test_ineligible_signals_do_not_promote(self):
        # Due without a target, non-weak history, unseen/finished decks and
        # unknown topics all stay at the chapter fallback.
        progress = [_row("Arrays", due=True, target=None,
                         next_on=date(2026, 1, 1)),
                    _row("Stack", stage="history", weak=False)]
        items = [dict(kind="assigned", topic="No Such Topic")]
        deck = _deck(builtins={"Files": dict(seen=0, total=3),
                               "Records": dict(seen=3, total=3)})
        result = today_focus.priorities(items, progress, deck)
        for topic in ("Arrays", "Stack", "Files", "Records"):
            self.assertEqual(result[topic], "chapter")
        self.assertNotIn("No Such Topic", result)

    def test_history_retry_daily_kinds_share_rank(self):
        items = [dict(kind="history", topic="Stack"),
                 dict(kind="retry", topic="Arrays"),
                 dict(kind="other", topic="Files")]
        result = today_focus.priorities(items, [], _deck())
        self.assertEqual(list(result.items())[:3],
                         [("Stack", "history"), ("Arrays", "retry"),
                          ("Files", "other")])


@unittest.skipUnless(homework_daily, NEEDS_DEPS)
class HomeworkDailyInsert(unittest.TestCase):
    def test_chapter_one_topic_leads_and_truncates_to_three(self):
        plan = dict(topics=["A", "B", "C"], reasons=["r1", "r2", "r3"])
        out = homework_daily._insert(plan, daily_items.TOPICS[0], 7)
        self.assertEqual(out["topics"], [daily_items.TOPICS[0], "A", "B"])
        self.assertEqual(out["reasons"], ["Homework review", "r1", "r2"])
        self.assertEqual(out["start_variants"], [7, 0, 0])

    def test_other_topic_keeps_existing_lead(self):
        plan = dict(topics=["A", "B", "C"], reasons=["r1", "r2", "r3"])
        out = homework_daily._insert(plan, "网络硬件", 7)
        self.assertEqual(out["topics"], ["A", "网络硬件", "B"])
        self.assertEqual(out["start_variants"], [0, 7, 0])

    def test_duplicate_topic_removed_before_insert(self):
        topic = daily_items.TOPICS[0]
        plan = dict(topics=[topic, "B", "C"], reasons=["r1", "r2", "r3"])
        out = homework_daily._insert(plan, topic, 7)
        self.assertEqual(out["topics"], [topic, "B", "C"])
        self.assertEqual(out["reasons"], ["Homework review", "r2", "r3"])

    def test_short_and_empty_plans(self):
        out = homework_daily._insert(dict(topics=["A"], reasons=["r1"]),
                                     "网络硬件", 7)
        self.assertEqual(out["topics"], ["A", "网络硬件"])
        out = homework_daily._insert(dict(topics=[], reasons=[]),
                                     "网络硬件", 7)
        self.assertEqual(out, dict(topics=["网络硬件"],
                                   reasons=["Homework review"],
                                   start_variants=[7]))


@unittest.skipUnless(homework_daily, NEEDS_DEPS)
class HomeworkDailyPick(unittest.TestCase):
    OWNER = ("tenant-x", "learner-x")
    DAY = date(2026, 1, 2)

    def test_pick_matches_requested_skill_and_is_deterministic(self):
        import daily_path
        import daily_quick
        topic = daily_items.TOPICS[0]
        variant = homework_daily._pick(self.OWNER, self.DAY, topic, 0, None)
        self.assertIsNotNone(variant)
        self.assertTrue(daily_quick.BASE <= variant < daily_quick.BASE + 128)
        self.assertEqual(variant, homework_daily._pick(
            self.OWNER, self.DAY, topic, 0, None))
        seed = daily_path.item_seed(*self.OWNER, self.DAY, topic, variant)
        self.assertEqual(daily_items.skill_for(topic, seed), 0)

    def test_pick_avoids_previous_stem(self):
        import daily_path
        import daily_quick
        topic = daily_items.TOPICS[0]
        first = homework_daily._pick(self.OWNER, self.DAY, topic, 0, None)
        seed = daily_path.item_seed(*self.OWNER, self.DAY, topic, first)
        item = daily_quick.make(topic, seed)
        previous = item.stem or item.prompt
        second = homework_daily._pick(self.OWNER, self.DAY, topic, 0,
                                      previous)
        self.assertIsNotNone(second)
        self.assertNotEqual(second, first)
        seed2 = daily_path.item_seed(*self.OWNER, self.DAY, topic, second)
        item2 = daily_quick.make(topic, seed2)
        self.assertNotEqual(item2.stem or item2.prompt, previous)
        self.assertNotEqual(item2.prompt, previous)

    def test_pick_network_slot_and_impossible_slots(self):
        import daily_network
        import daily_path
        topic = network_items.TOPICS[3]  # unit 4
        variant = homework_daily._pick(self.OWNER, self.DAY, topic,
                                       (4, 1, 1), None)
        self.assertIsNotNone(variant)
        seed = daily_path.item_seed(*self.OWNER, self.DAY, topic, variant)
        self.assertEqual(daily_network.scope(topic, seed), (4, 1, 1))
        self.assertIsNone(homework_daily._pick(
            self.OWNER, self.DAY, daily_items.TOPICS[0], 99, None))
        self.assertIsNone(homework_daily._pick(
            self.OWNER, self.DAY, topic, (4, 9, None), None))


def _work_item(question, attempt_id, **overrides):
    item = dict(question_id=question, attempt_id=attempt_id, cancelled=False,
                superseded=False, attempted=True, score=1, optional=False)
    item.update(overrides)
    return item


@unittest.skipUnless(feedback_reads, NEEDS_DEPS)
class FeedbackReadsDisplayed(unittest.TestCase):
    def test_only_current_marked_attempts_displayed(self):
        a, b, c, d = (str(uuid4()) for _ in range(4))
        work = dict(items=[_work_item("q1", a),
                           _work_item("q2", b, cancelled=True),
                           _work_item("q3", c, superseded=True),
                           _work_item("q4", d, score=0)],
                    practice_set=None)
        self.assertEqual(feedback_reads._displayed(work),
                         [UUID(a), UUID(d)])  # score 0 still counts

    def test_unmarked_or_unattempted_filtered(self):
        a, b = str(uuid4()), str(uuid4())
        work = dict(items=[_work_item("q1", a, score=None),
                           _work_item("q2", b, attempted=False, score=None)],
                    practice_set=None)
        self.assertEqual(feedback_reads._displayed(work), [])

    def test_set_copy_wins_only_when_assignment_marked(self):
        a, b = str(uuid4()), str(uuid4())
        work = dict(items=[_work_item("q1", a)],
                    practice_set=dict(items=[_work_item("q1", b)]))
        self.assertEqual(feedback_reads._displayed(work), [UUID(b)])
        work = dict(items=[_work_item("q1", a, attempted=False, score=None)],
                    practice_set=dict(items=[_work_item("q1", b)]))
        self.assertEqual(feedback_reads._displayed(work), [])

    def test_optional_set_items_and_duplicates(self):
        a, b, c = (str(uuid4()) for _ in range(3))
        work = dict(items=[_work_item("q1", a), _work_item("q1", b)],
                    practice_set=dict(items=[
                        _work_item("q2", c, optional=True)]))
        self.assertEqual(feedback_reads._displayed(work), [UUID(a)])

    def test_missing_attempt_id_and_empty_work(self):
        work = dict(items=[_work_item("q1", None)], practice_set=None)
        self.assertEqual(feedback_reads._displayed(work), [])
        self.assertEqual(feedback_reads._displayed(
            dict(items=[], practice_set=None)), [])

    def test_acknowledgement_validation(self):
        from pydantic import ValidationError
        ok = feedback_reads.Acknowledgement(attempt_id=uuid4(), revision=1)
        self.assertEqual(ok.revision, 1)
        for kwargs in (dict(attempt_id=uuid4(), revision=0),
                       dict(attempt_id=uuid4(), revision=True),
                       dict(attempt_id=uuid4(), revision=2_147_483_648),
                       dict(attempt_id="not-a-uuid", revision=1),
                       dict(attempt_id=uuid4(), revision=1, extra=1)):
            with self.subTest(kwargs=sorted(kwargs)):
                with self.assertRaises(ValidationError):
                    feedback_reads.Acknowledgement(**kwargs)


class HomeworkSkillsBoundaries(unittest.TestCase):
    def test_malformed_keys_return_none(self):
        for key in (None, 123, 1.5, b"binary", [], {}, "", "  ",
                    "BINARY", "binary ", " binary"):
            with self.subTest(key=repr(key)):
                self.assertIsNone(homework_skills.target(key))

    def test_every_mapped_target_has_valid_slot(self):
        mapped = 0
        for key, entry in feedback_items._index()[0].items():
            target = homework_skills.target(key)
            if not target:
                continue
            mapped += 1
            topic, slot = target
            with self.subTest(key=key):
                if entry.chapter == 1:
                    self.assertIn(topic, daily_items.TOPICS)
                    self.assertIsInstance(slot, int)
                    self.assertTrue(0 <= slot <= 3)
                else:
                    self.assertEqual(entry.chapter, 2)
                    unit, skill, case = slot
                    self.assertNotEqual(unit, 7)  # own daily generator
                    self.assertTrue(0 <= skill <= 2)
                    self.assertIn(case, (None, 0, 1))
                    self.assertEqual(topic, network_items.TOPICS[unit - 1])
        self.assertGreater(mapped, 100)

    def test_mapping_tables_internally_consistent(self):
        for identity, (topic, slot) in homework_skills._INFORMATION.items():
            with self.subTest(identity=identity):
                self.assertIn(topic, daily_items.TOPICS)
                self.assertTrue(0 <= slot <= 3)
        for identity, (unit, skill, case) in \
                homework_skills._COMMUNICATION.items():
            with self.subTest(identity=identity):
                self.assertTrue(1 <= unit <= len(network_items.TOPICS))
                self.assertNotEqual(unit, 7)
                self.assertTrue(0 <= skill <= 2)
                self.assertIn(case, (None, 0, 1))

    def test_target_is_deterministic(self):
        keys = [k for k in feedback_items._index()[0]
                if homework_skills.target(k)][:25]
        self.assertTrue(keys)
        for key in keys:
            self.assertEqual(homework_skills.target(key),
                             homework_skills.target(key))


if __name__ == "__main__":
    unittest.main()
