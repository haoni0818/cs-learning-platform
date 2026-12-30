import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

import metrics

DAY = date(2027, 1, 4)  # Monday, ISO week 2027-W01


def feed(counters, kind, n=1, **fields):
    for _ in range(n):
        counters.record(metrics.validate_event(
            {"type": kind, "day": DAY.isoformat(), **fields}))


class SchemaPrivacyTests(unittest.TestCase):
    def test_every_event_type_validates_with_minimal_fields(self):
        samples = {
            "today_view": {}, "primary_task_click": {"task_type": "daily"},
            "first_action": {"seconds": 42},
            "daily_complete": {"first_try_correct": 2},
            "feedback_open": {}, "correction_start": {}, "correction_complete": {},
            "delayed_check_result": {"lag": "next_week", "outcome": "success"},
            "return_after_gap": {"gap_bucket": "7_13", "returned": True},
            "due_backlog_snapshot": {"backlog_median": 3, "active_students": 9},
        }
        self.assertEqual(set(samples), set(metrics.EVENT_FIELDS))
        for kind, fields in samples.items():
            event = metrics.validate_event({"type": kind, **fields})
            self.assertEqual(event["type"], kind)

    def test_forbidden_and_unknown_fields_are_rejected_not_stripped(self):
        for field in sorted(metrics.FORBIDDEN_FIELDS):
            with self.assertRaises(ValueError, msg=field):
                metrics.validate_event({"type": "today_view", field: "x"})
        with self.assertRaises(ValueError):
            metrics.validate_event({"type": "today_view", "anything_else": 1})
        with self.assertRaises(ValueError):
            metrics.validate_event({"type": "page_view"})
        with self.assertRaises(ValueError):
            metrics.validate_event({"type": "primary_task_click", "task_type": "student-a"})
        with self.assertRaises(ValueError):
            metrics.validate_event({"type": "daily_complete", "first_try_correct": True})
        with self.assertRaises(ValueError):
            metrics.validate_event({"type": "first_action", "seconds": 99999})

    def test_counters_contain_no_identity_or_content(self):
        counters = metrics.Counters()
        feed(counters, "today_view", 5)
        feed(counters, "delayed_check_result", 3, lag="next_week", outcome="success")
        blob = counters.to_json()
        for field in metrics.FORBIDDEN_FIELDS:
            self.assertNotIn(field, blob)
        self.assertNotIn(DAY.isoformat(), blob)  # week granularity only


class DashboardTests(unittest.TestCase):
    def synthetic_week(self):
        c = metrics.Counters()
        feed(c, "today_view", 10)
        feed(c, "primary_task_click", 6, task_type="daily")
        feed(c, "primary_task_click", 2, task_type="correction")
        for seconds in (5, 15, 25, 40, 90):  # median bucket 10-30s
            feed(c, "first_action", seconds=seconds)
        feed(c, "daily_complete", 8, first_try_correct=2)
        feed(c, "feedback_open", 8)
        feed(c, "correction_start", 6)
        feed(c, "correction_complete", 5)
        feed(c, "delayed_check_result", 4, lag="next_week", outcome="success")
        feed(c, "delayed_check_result", 1, lag="next_week", outcome="fail")
        feed(c, "delayed_check_result", 3, lag="later", outcome="success")
        feed(c, "delayed_check_result", 1, lag="later", outcome="fail")
        feed(c, "return_after_gap", 3, gap_bucket="7_13", returned=True)
        feed(c, "return_after_gap", 1, gap_bucket="7_13", returned=False)
        feed(c, "due_backlog_snapshot", backlog_median=4, active_students=7)
        return c

    def test_hand_checked_funnel_and_north_star(self):
        row = metrics.dashboard(self.synthetic_week(), "2027-W02")["weeks"][0]
        self.assertEqual(row["week"], "2027-W01")
        self.assertEqual(row["period"], "baseline")
        self.assertEqual(row["north_star_delayed_wins_per_active_student"], 1.0)  # 7 wins / 7
        self.assertEqual(row["time_to_first_action_median"]["bucket"], "10-30s")
        self.assertEqual(row["daily_completion_rate"], 0.8)
        self.assertEqual(row["feedback_to_correction_rate"], 0.75)
        self.assertEqual(row["next_week_success_rate"], 0.8)
        self.assertEqual(row["return_after_gap_rate"], 0.75)
        self.assertEqual(row["backlog_median"], 4.0)
        self.assertEqual(row["primary_task_mix"], {"daily": 6, "correction": 2})

    def test_small_samples_are_suppressed(self):
        c = metrics.Counters()
        feed(c, "today_view", 2)
        feed(c, "daily_complete", 2, first_try_correct=3)
        feed(c, "due_backlog_snapshot", backlog_median=9, active_students=2)
        row = metrics.dashboard(c)["weeks"][0]
        self.assertIsNone(row["daily_completion_rate"])
        self.assertIsNone(row["north_star_delayed_wins_per_active_student"])
        self.assertIsNone(row["active_students"])
        self.assertIsNone(row["backlog_median"])

    def test_backlog_median_matches_p0_8_semantics(self):
        self.assertEqual(metrics.backlog_median([0, 3, 40]), 3)
        self.assertIsNone(metrics.backlog_median([]))

    def test_store_roundtrip_and_disabled_by_default(self):
        self.assertFalse(metrics.enabled({}))
        self.assertTrue(metrics.enabled({"CS_METRICS_ENABLED": "1"}))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "counters.json"
            store = metrics.FileStore(path)
            store.record_many([metrics.validate_event(
                {"type": "today_view", "day": DAY.isoformat()})])
            reloaded = metrics.FileStore(path)
            self.assertEqual(reloaded.counters.get("2027-W01", "count:today_view"), 1)
            json.loads(path.read_text())  # valid JSON, aggregates only

    def test_only_exact_1_enables_collection(self):
        # Privacy gate: anything but the exact string "1" stays off, so a
        # truthy-looking deployment value cannot start collection.
        for value in ("0", "true", "True", "yes", "01", " 1", "1 ", ""):
            self.assertFalse(
                metrics.enabled({"CS_METRICS_ENABLED": value}), value)
        self.assertFalse(metrics.enabled({"OTHER_SETTING": "1"}))


if __name__ == "__main__":
    unittest.main()
