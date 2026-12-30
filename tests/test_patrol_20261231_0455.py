"""Patrol 2026-12-31 04:55 (Python): ungraded submissions no longer crash
daily warm-up selection, corrupt stored self-checks degrade instead of
failing the whole page, one grading lane's failure
cannot cancel the others, evaluation output never overwrites history,
bundle reads are bounded, missing tutor turns and corrupt timestamps
degrade, and connection close cannot mask a committed operation.
Synthetic data only."""
import asyncio
import json
import math
import tempfile
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import retention

try:
    import daily_coach
    import practice_sets
except ImportError:  # local box without production deps; CI runs these
    daily_coach = practice_sets = None

ROOT = Path(__file__).resolve().parent.parent


def source(name):
    return (ROOT / name).read_text(encoding="utf-8")


@unittest.skipUnless(daily_coach, 'production deps unavailable')
class DailyCoachUngraded(unittest.TestCase):
    def test_ungraded_attempt_with_weak_card_does_not_crash(self):
        topic = next(iter(__import__("daily_items").PRACTICE_TOPICS))
        marks = SimpleNamespace(cards=lambda: [{
            "question_id": "9618_s23_11_q1", "topic": topic, "weak": True,
            "pending_id": None, "revisited": False, "score": 1,
            "max_marks": 4, "part": "(a)",
        }])
        plan = SimpleNamespace(waiting=set(), schedules={}, topics={})
        attempts = {"9618_s23_11_q1": {"graded_day": None}}
        practice = daily_coach.Practice(
            date(2026, 12, 31), {}, attempts, marks, {}, plan=plan)
        self.assertIn(topic, practice.weak)
        self.assertEqual(practice.weak[topic][1], date.min)


@unittest.skipUnless(practice_sets, 'production deps unavailable')
class PracticeSetsSelfCheck(unittest.TestCase):
    def test_corrupt_self_check_degrades_to_none(self):
        self.assertIsNone(practice_sets._self_check(None))
        self.assertIsNone(practice_sets._self_check("123"))
        self.assertIsNone(practice_sets._self_check('{"prompt": 1}'))
        self.assertIsNone(practice_sets._self_check("[" * 5000 + "]" * 5000))
        good = json.dumps({"prompt": "2+2?", "answers": ["4"],
                           "feedback": "Four."})
        self.assertEqual(practice_sets._self_check(good)["answers"], ["4"])


class RetentionTimestamps(unittest.TestCase):
    def test_corrupt_created_is_skipped(self):
        now = 1798660000.0
        events = [
            {"independent": True, "ratio": 1.0, "created": math.inf,
             "type_id": "a", "variant_id": "v1"},
            {"independent": True, "ratio": 1.0, "created": math.nan,
             "type_id": "a", "variant_id": "v2"},
            {"independent": True, "ratio": 1.0, "created": 10**30,
             "type_id": "a", "variant_id": "v3"},
            {"independent": True, "ratio": 1.0, "created": now,
             "type_id": "a", "variant_id": "v4"},
        ]
        result = retention.daily_progress(events, now)
        self.assertEqual(result["verified_today"], 1)


class SourceGuards(unittest.TestCase):
    def test_grading_lane_isolates_failures(self):
        src = source("production_grading.py")
        self.assertIn("worked = await process_one(pool, client)", src)
        self.assertIn("result = assessor.parse_response(clean, response)", src)
        parse = src.index("result = assessor.parse_response")
        self.assertIn("except (ValueError, TypeError, KeyError, RecursionError):",
                      src[parse:parse + 400])

    def test_assessment_eval_output_is_exclusive(self):
        self.assertIn("open(a.output,'x',encoding='utf8')",
                      source("assessment_eval.py"))

    def test_pilot_bundle_read_is_bounded(self):
        src = source("pilot.py")
        self.assertIn("raw=f.read(50_000_001)", src)
        self.assertNotIn("read_text(encoding='utf-8')", src)

    def test_adaptive_dashboard_missing_turn(self):
        self.assertIn("'reply':t['reply'] if t else None,",
                      source("adaptive_teaching.py"))

    def test_close_does_not_mask_committed_work(self):
        for name in ("production_admin.py", "ai_permissions.py"):
            src = source(name)
            self.assertIn("await conn.close()\n        except Exception:", src, name)

    def test_bounded_guide_and_missing_supplement(self):
        self.assertIn("raw = handle.read(1_000_001)", source("class_assist.py"))
        # 05:25 regression fix: missing supplement fails closed again
        # (04:55 degrade-to-original conflicted with the established
        # fail-closed tests); the degrade branch must stay gone.
        self.assertNotIn("if not path.is_file():\n            return original",
                         source("question_bank.py"))

    def test_deep_nested_supplements_degrade(self):
        for name in ("reading_layout.py", "scan_cache.py"):
            self.assertIn("RecursionError", source(name), name)

    def test_context_memory_age_guard(self):
        self.assertIn("abs(age)<1e15", source("context_memory.py"))


if __name__ == "__main__":
    unittest.main()
