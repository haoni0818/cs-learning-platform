"""Patrol 2026-12-30 20:55 regressions (Python).

Malformed-record guards: zero/invalid marks in learning progress,
non-mapping due-queue items/caps and unhashable skills, percentile
inputs, and non-string attempt-update payloads.
"""
import unittest
from datetime import date

import agent_runtime
import due_queue
import eval_harness
from learning_progress import _summary


def record(score, maximum, chapter=1):
    return dict(chapter=chapter, question_id="q1", score=score,
                max_marks=maximum, source="ai")


class LearningProgressGuards(unittest.TestCase):
    def test_zero_max_marks_does_not_crash(self):
        result = _summary([record(0, 0)], 0)
        self.assertEqual(result["chapters"][0]["attempted"], 0)
        self.assertEqual(result["percent"], 0)

    def test_invalid_scores_are_ignored_not_counted(self):
        for bad in [record(5, 2), record(-1, 10), record(None, 10),
                    record(1.5, 10), record(True, 10), record(5, "10")]:
            with self.subTest(bad=bad):
                result = _summary([bad], 0)
                self.assertEqual(result["chapters"][0]["attempted"], 0)

    def test_valid_record_still_counts(self):
        result = _summary([record(10, 10)], 0)
        self.assertEqual(result["chapters"][0]["attempted"], 1)
        self.assertEqual(result["chapters"][0]["percent"], 16)


class DueQueueGuards(unittest.TestCase):
    def test_non_mapping_items_raise_value_error(self):
        with self.assertRaises(ValueError):
            due_queue.plan([None], date(2026, 12, 30))
        with self.assertRaises(ValueError):
            due_queue.plan(["card"], date(2026, 12, 30))

    def test_non_mapping_caps_raise_value_error(self):
        with self.assertRaises(ValueError):
            due_queue.plan([], date(2026, 12, 30), caps=[("card", 3)])

    def test_unhashable_skill_raises_value_error(self):
        item = dict(kind="card", due_on=date(2026, 12, 30), skill=["x"], id=1)
        with self.assertRaises(ValueError):
            due_queue.plan([item], date(2026, 12, 30))

    def test_valid_plan_unchanged(self):
        item = dict(kind="card", due_on=date(2026, 12, 30), skill="s", id=1)
        result = due_queue.plan([item], date(2026, 12, 30))
        self.assertEqual(result["today"], [item])
        self.assertEqual(result["deferred_count"], 0)


class PercentileGuards(unittest.TestCase):
    def test_malformed_inputs_return_none(self):
        for fn in (agent_runtime._percentile, eval_harness.percentile):
            with self.subTest(fn=fn.__module__):
                self.assertIsNone(fn([1, 2], "x"))
                self.assertIsNone(fn([1, 2], True))
                self.assertIsNone(fn(None, 0.5))
                self.assertIsNone(fn([], 0.5))
                self.assertIsNone(fn([float("nan")], 0.5))

    def test_non_numeric_values_are_ignored(self):
        for fn in (agent_runtime._percentile, eval_harness.percentile):
            with self.subTest(fn=fn.__module__):
                self.assertEqual(fn([1, "a", None, 3], 1), 3)
                self.assertEqual(fn([1, 2, 3], 0.5), 2)


class AttemptUpdateGuards(unittest.TestCase):
    def test_non_string_payload_is_ignored(self):
        # attempt_updates needs asyncpg/fastapi at import; skip where absent.
        try:
            import attempt_updates
        except ImportError:
            self.skipTest("attempt_updates dependencies unavailable")
        updates = attempt_updates.AttemptUpdates("dsn")
        for bad in (None, 42, b"a:b", ["a"]):
            updates.changed(None, None, "school_attempt_changed", bad)
            updates.changed(None, None, "school_daily_changed", bad)
        self.assertEqual(dict(updates.watchers), {})


if __name__ == "__main__":
    unittest.main()
