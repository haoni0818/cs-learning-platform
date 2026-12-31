"""Patrol 2026-12-31 06:55 (Python): corrupt stored rows degrade instead of
crashing plan/capture/planner/history/mining, roster string is not a roster,
draft payload cannot forge its revision, JSON output never emits Infinity/NaN,
and a corrupt stored answer format fails with the clean stored-format error.
No rule/privacy/switch changes."""
import json
import math
import tempfile
import time
import unittest
from pathlib import Path

from platform_core import db, init, review, submit

ROOT = Path(__file__).resolve().parents[1]


class Patrol0655Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "test.db"
        init(self.path, ROOT / "demo_questions.json", ROOT / "taxonomy_demo.json")

    def corrupt(self, sql, args=()):
        with db(self.path) as c:
            c.execute(sql, args)

    def test_roster_string_is_not_a_roster(self):
        from class_dashboard import overview
        for bad in ("ab", "student-a", b"ab"):
            with self.assertRaises(ValueError):
                overview(self.path, bad)
        self.assertEqual(overview(self.path, ("student-a",))["roster"], ["student-a"])

    def test_plan_skips_corrupt_score_marks_and_created(self):
        from learning_memory import plan
        a = submit(self.path, "student-a", "demo-d1", "wrong", "none_reported")
        review(self.path, a, 0, "no")
        self.corrupt("UPDATE questions SET max_marks='x' WHERE id='demo-d1'")
        state = next(t for t in plan(self.path, "student-a")["types"]
                     if t["type_id"] == "binary-to-denary")
        self.assertEqual(state["reviewed_variants"], 0)
        self.corrupt("UPDATE questions SET max_marks=1 WHERE id='demo-d1'")
        self.corrupt("UPDATE attempts SET created='soon' WHERE id=?", (a,))
        state = next(t for t in plan(self.path, "student-a")["types"]
                     if t["type_id"] == "binary-to-denary")
        self.assertEqual(state["reviewed_variants"], 0)

    def test_adaptive_capture_skips_corrupt_marks(self):
        import adaptive_teaching
        a = submit(self.path, "student-a", "demo-d1", "wrong", "none_reported")
        review(self.path, a, 0, "no", True)
        self.corrupt("UPDATE questions SET max_marks='x' WHERE id='demo-d1'")
        with db(self.path) as c:
            adaptive_teaching.capture(
                c, "student-a", "demo-d1", 1,
                {"strategy": "hint_first", "source": "test"}, time.time() + 60)
            self.assertEqual(
                c.execute("SELECT COUNT(*) FROM teaching_episodes").fetchone()[0], 0)

    def test_weak_source_and_deadline_corruption_degrade(self):
        import study_planner
        a = submit(self.path, "student-a", "demo-d1", "wrong", "none_reported")
        review(self.path, a, 0, "no")
        self.corrupt("UPDATE questions SET max_marks='x' WHERE id='demo-d1'")
        with db(self.path) as c:
            self.assertIsNone(
                study_planner._weak_source(c, "student-a", "binary-to-denary"))
            c.execute(
                "INSERT INTO study_sessions VALUES(?,?,?,?,?,?,?,?,?,?)",
                ("s1", "student-a", "balanced", None, 15, 1.0, "soon", None,
                 None, study_planner.POLICY))
        summary = study_planner.class_summary(self.path, ("student-a",))
        self.assertEqual(summary["sessions"], {"ended_or_expired": 1})

    def test_question_history_bounded_and_skips_corrupt_created(self):
        from tutor import question_history
        with db(self.path) as c:
            for i in range(205):
                c.execute(
                    "INSERT INTO question_tutor_turns VALUES(?,?,?,?,?,?)",
                    ("student-a", "demo-d1", i + 1, f"q{i}", "r", float(i)))
            c.execute(
                "INSERT INTO voice_sessions(session_id,learner,question_id,created,transcript)"
                " VALUES(?,?,?,?,?)",
                ("v1", "student-a", "demo-d1", "soon", "hello"))
        turns = question_history(self.path, "student-a", "demo-d1")
        self.assertEqual(len(turns), 200)
        self.assertEqual(turns[-1]["question"], "q204")

    def test_mining_scan_skips_blob_answer(self):
        import misconception_mining
        a = submit(self.path, "student-a", "demo-n1", "LAN is bigger")
        review(self.path, a, 0, "no")
        self.corrupt("UPDATE attempts SET answer=? WHERE id=?", (b"\x00\x01", a))
        result = misconception_mining.scan(self.path, "compare-lan-wan")
        self.assertEqual(result["eligible_sample"], 0)

    def test_draft_payload_cannot_forge_revision(self):
        import drafts
        with db(self.path) as c:
            c.execute(
                "INSERT INTO answer_drafts VALUES(?,?,?,?,?,?)",
                ("student-a", "", "demo-d1",
                 json.dumps({"answer": "10", "structured": None,
                             "help_report": "unknown", "revision": 999,
                             "extra": "x"}),
                 3, time.time()))
        got = drafts.get(self.path, "student-a")
        self.assertEqual(got["demo-d1"]["revision"], 3)
        self.assertNotIn("extra", got["demo-d1"])

    def test_json_safe_nulls_non_finite(self):
        from server import _json_safe
        payload = {"a": math.inf, "b": [math.nan, 1.5], "c": {"d": -math.inf}}
        encoded = json.dumps(_json_safe(payload), allow_nan=False)
        self.assertEqual(json.loads(encoded),
                         {"a": None, "b": [None, 1.5], "c": {"d": None}})

    def test_multimodal_corrupt_config_clean_error(self):
        import multimodal
        with db(self.path) as c:
            c.execute("INSERT INTO answer_formats VALUES(?,?)",
                      ("demo-d1", "not json"))
            with self.assertRaisesRegex(ValueError, "Invalid stored answer format"):
                multimodal.snapshot(c, "demo-d1", "prompt",
                                    {"kind": "working", "working": "", "result": ""})


if __name__ == "__main__":
    unittest.main()
