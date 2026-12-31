"""Patrol 2026-12-31 09:25 (Python): malformed stored/index data must
degrade as ValueError/None/empty instead of leaking unpacking, format
or calendar errors."""
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

import due_queue
import exam_points
import mastery
import retention
import scan_cache


class ExamPointsShapeTest(unittest.TestCase):
    def read(self, payload):
        with tempfile.NamedTemporaryFile(
                "w", suffix=".json", delete=False, encoding="utf-8") as f:
            json.dump(payload, f)
            name = f.name
        self.addCleanup(Path(name).unlink, missing_ok=True)
        return exam_points._read(Path(name))

    def test_malformed_shapes_raise_value_error(self):
        for payload in (
            {"topics": [5], "links": {}, "conditional": {}},
            {"topics": [[2, "x", "ab"]], "links": {}, "conditional": {}},
            {"topics": [], "links": {"9618_s25_11_q1": [5, {"": 5}]},
             "conditional": {}},
            {"topics": [], "links": {},
             "conditional": {"9618_s25_11_q1": [5, {"": [[1]]}]}},
            {"topics": [], "links": {"9618_s25_11_q1": [5, {"": "ab"}]},
             "conditional": {}},
        ):
            with self.subTest(payload=payload):
                with self.assertRaises(ValueError):
                    self.read(payload)


class DueQueueCopyTest(unittest.TestCase):
    def test_deferral_copy_rejects_bad_counts_and_dates(self):
        self.assertEqual(due_queue.deferral_copy(-3), "")
        self.assertEqual(due_queue.deferral_copy(1.5), "")
        self.assertEqual(due_queue.deferral_copy(True), "")
        self.assertIn("over the next few days",
                      due_queue.deferral_copy(2, next_on="tomorrow"))
        self.assertIn("from 02 Jan",
                      due_queue.deferral_copy(2, next_on=date(2027, 1, 2)))

    def test_backlog_median_tolerates_non_iterable(self):
        self.assertIsNone(due_queue.backlog_median(None))
        self.assertIsNone(due_queue.backlog_median(5))
        self.assertEqual(due_queue.backlog_median([1, 3]), 2)


class RetentionGuardTest(unittest.TestCase):
    def test_non_iterable_events_raise_value_error(self):
        with self.assertRaises(ValueError):
            retention.schedule(None, 0)
        with self.assertRaises(ValueError):
            retention.daily_progress(None, 0)

    def test_streak_at_calendar_floor_does_not_crash(self):
        # 0001-01-01 00:00 Shanghai, in Unix seconds.
        base = -719162 * 86400 - 8 * 3600
        events = [
            {"created": base + 3600, "ratio": 1, "independent": True,
             "type_id": "t", "variant_id": v} for v in (1, 2)
        ] + [
            {"created": base + 86400 + 3600, "ratio": 1, "independent": True,
             "type_id": "t", "variant_id": v} for v in (3, 4)
        ]
        result = retention.daily_progress(events, base + 86400 + 7200)
        self.assertGreaterEqual(result["goal_streak_days"], 1)
        self.assertTrue(result["goal_met"])


class MasteryGuardTest(unittest.TestCase):
    def test_non_list_inputs_degrade_to_empty_map(self):
        self.assertEqual(mastery.build_map(None, None, None, None), [])
        self.assertEqual(mastery.build_map("x", 5, {}, None), [])


class ScanCacheGuardTest(unittest.TestCase):
    def test_accepts_webp_rejects_non_string(self):
        self.assertFalse(scan_cache.accepts_webp(None))
        self.assertFalse(scan_cache.accepts_webp(5))
        self.assertTrue(scan_cache.accepts_webp("image/webp"))


if __name__ == "__main__":
    unittest.main()
