"""Patrol 2026-12-30 16:25 regressions (pure guards, no student data)."""
import math
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import retention

try:
    import paper_assist
    import practice_marking
except ModuleNotFoundError:  # httpx absent in the bare patrol env
    paper_assist = practice_marking = None

ROOT = Path(__file__).resolve().parent.parent


def event(created, ratio, variant, independent=True):
    return {"created": created, "attempt_id": variant, "ratio": ratio,
            "independent": independent, "variant_id": variant}


class RetentionGuardTests(unittest.TestCase):
    def test_non_positive_goal_fails_fast_instead_of_hanging(self):
        for goal in (0, -1, True, 2.0, "2"):
            with self.assertRaises(ValueError):
                retention.daily_progress([], 0, goal=goal)

    def test_nan_ratio_is_not_a_pass(self):
        events = [event(0, 1.0, "a"), event(10, math.nan, "b"),
                  event(20, 1.0, "c")]
        result = retention.schedule(events, 30)
        # The NaN event resets the streak, so only one distinct pass
        # remains and no interval starts.
        self.assertEqual(result["stage"], -1)
        self.assertIsNone(result["due_at"])

    def test_two_real_passes_still_start_interval(self):
        events = [event(0, 1.0, "a"), event(10, 0.9, "b")]
        result = retention.schedule(events, 20)
        self.assertEqual(result["stage"], 0)
        self.assertEqual(result["due_at"], 10 + 3 * retention.DAY)


@unittest.skipIf(paper_assist is None, "httpx absent")
class UsageBoundTests(unittest.TestCase):
    def test_absurd_provider_usage_cannot_overflow_ledger(self):
        self.assertEqual(
            paper_assist._tokens({"input_tokens": 10 ** 30}, "input_tokens"), 0)
        self.assertEqual(
            paper_assist._tokens({"input_tokens": 1234}, "input_tokens"), 1234)
        self.assertEqual(practice_marking.estimate(
            practice_marking.SOL, {"input": 10 ** 30, "output": 10}, 65000), 65000)
        self.assertEqual(practice_marking.estimate(
            practice_marking.SOL, {"input": 1000, "output": 300}, 65000), 5000)


class MetricsAndMeshyTests(unittest.TestCase):
    def test_damaged_counters_never_reach_dashboard(self):
        import json as jsonlib
        import metrics
        text = jsonlib.dumps({"version": 1, "counters": {
            "2027-W01|count:daily_complete": 10 ** 400,
            "2027-W01|count:today_view": -5,
            "2027-W01|backlog_snapshots": -1,
            "2027-W01|backlog_median_sum": 10,
            "2027-W01|active_students_max": 5,
            "2027-W01|count:correction_start": 7,
        }})
        counters = metrics.Counters.from_json(text)
        row = metrics.dashboard(counters)["weeks"][0]
        self.assertEqual(row["counts"]["today_view"], 0)
        self.assertEqual(row["counts"]["correction_start"], 7)
        self.assertIsNone(row["backlog_median"])
        jsonlib.dumps(row, allow_nan=False)

    def test_meshy_retry_after_is_clamped(self):
        src = (ROOT / "scripts" / "meshy_asset.py").read_text("utf-8")
        self.assertIn("min(300, max(5, int(delay)))", src)


class EncodingAndCliTests(unittest.TestCase):
    def test_text_outputs_name_utf8(self):
        for rel in ("production_admin.py", "scripts/adaptive_teaching_smoke.py"):
            self.assertIn("encoding='utf-8'", (ROOT / rel).read_text("utf-8"), rel)

    def test_import_notes_rejects_out_of_range_chapter(self):
        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "import_notes.py"),
             "--chapter", "99", "--docx", "x.docx", "--revisions", "r.json"],
            capture_output=True, text=True, timeout=30)
        self.assertEqual(proc.returncode, 2)
        self.assertIn("invalid choice", proc.stderr)

    def test_import_notes_requires_chapter_and_docx_without_all(self):
        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "import_notes.py"),
             "--revisions", "r.json"],
            capture_output=True, text=True, timeout=30)
        self.assertEqual(proc.returncode, 2)
        self.assertIn("--chapter and --docx are required", proc.stderr)


if __name__ == "__main__":
    unittest.main()
