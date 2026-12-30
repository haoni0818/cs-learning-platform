"""Pure boundary coverage 2026-12-31 04:55 (no product-code change).

Modules: bank_grading / student_feedback / activity. Synthetic data only.
Note: bank_grading.release_text(non-str qid) currently raises TypeError
instead of degrading to {} when SCHOOL_CATALOG is set; production callers
pass DB strings, so that behaviour is deliberately NOT locked here.
"""
import hashlib
import json
import os
import sqlite3
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import activity
import bank_grading
import student_feedback


def sha(blob):
    return hashlib.sha256(blob).hexdigest()


class BankGradingBoundaries(unittest.TestCase):
    def test_question_id_shape(self):
        for good in ("9618_s22_11_q2", "9618_w25_43_q10", "9618_s09_31_q9"):
            self.assertIsNotNone(bank_grading.QUESTION_ID.fullmatch(good), good)
        for bad in ("9618_s22_11_q0", "9618_s22_51_q2", "9618_S22_11_q2",
                    "9618_s22_11_q2x", " 9618_s22_11_q2", "9618_s2_11_q2",
                    "9618_x22_11_q2", "../9618_s22_11_q2", ""):
            self.assertIsNone(bank_grading.QUESTION_ID.fullmatch(bad), bad)

    def test_read_exact_limit_empty_over_and_wrong_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "blob"
            path.write_bytes(b"abcd")
            self.assertEqual(bank_grading._read(path, sha(b"abcd"), 4), b"abcd")
            with self.assertRaises(ValueError):  # one byte over the limit
                bank_grading._read(path, sha(b"abcd"), 3)
            with self.assertRaises(ValueError):  # hash mismatch
                bank_grading._read(path, sha(b"abce"), 4)
            path.write_bytes(b"")
            with self.assertRaises(ValueError):  # empty never passes, even hashed
                bank_grading._read(path, sha(b""), 4)

    def test_release_text_degrades_to_empty(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(bank_grading.release_text("9618_s22_11_q2", "f" * 64, 4), {})
        with tempfile.TemporaryDirectory() as tmp:
            missing = str(Path(tmp) / "missing.sqlite3")
            with patch.dict(os.environ, SCHOOL_CATALOG=missing):
                self.assertEqual(bank_grading.release_text("not-a-qid", "f" * 64, 4), {})
                # Valid shape but no catalog on disk: optional display, no raise.
                self.assertEqual(
                    bank_grading.release_text("9618_s22_11_q2", "f" * 64, 4), {})

    def test_grading_context_malformed_record_fails_closed_as_value_error(self):
        for record in (None, [], {}, {"question_id": 123},
                       {"question_id": None}, {"question_id": b"9618_s22_11_q2"}):
            with self.subTest(record=record), self.assertRaises(ValueError):
                bank_grading.grading_context(record)

    def test_grading_context_without_catalog_env_fails_closed(self):
        record = {"question_id": "9618_s22_11_q2", "fingerprint": "f" * 64,
                  "max_marks": 4}
        with patch.dict(os.environ, {}, clear=True), self.assertRaises(ValueError):
            bank_grading.grading_context(record)

    def test_manifest_schema_and_entry_count(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "manifest.json"
            for payload in ({"schema": 2, "entries": {str(i): {} for i in range(970)}},
                            {"schema": 1, "entries": {str(i): {} for i in range(969)}},
                            {"schema": 1, "entries": {str(i): {} for i in range(971)}}):
                raw = json.dumps(payload).encode()
                path.write_bytes(raw)
                with self.subTest(schema=payload["schema"],
                                  n=len(payload["entries"])), \
                        self.assertRaises(ValueError):
                    bank_grading._manifest(path, sha(raw))
            raw = json.dumps({"schema": 1,
                              "entries": {str(i): {} for i in range(970)}}).encode()
            path.write_bytes(raw)
            self.assertEqual(len(bank_grading._manifest(path, sha(raw))), 970)


def row(**over):
    base = dict(id="a1", question_id="q1", answer="synthetic", created_at=1.0,
                state="pending", score=3, feedback="teacher words", revision=0,
                max_marks=4, validation_code="ok", ai_grading_consent=0,
                study_tip="add_detail", private_only=0, legacy_invalid=0,
                tries=0, released_ai=None, practice_only=0, self_feedback=None)
    base.update(over)
    return base


class StudentFeedbackBoundaries(unittest.TestCase):
    def test_tip_lookup(self):
        self.assertEqual(student_feedback._tip("check_terms"),
                         student_feedback.TIPS["check_terms"])
        for bad in ("unknown_code", "", None, 3, ["check_terms"]):
            self.assertIsNone(student_feedback._tip(bad), bad)

    def test_released_valid_boundaries_and_strips_extra_keys(self):
        payload = {"score": 4, "feedback": "ok", "points": [
            {"part": "(a)", "awarded": 1, "feedback": "x", "quote": "secret"},
            {"part": "(b)", "awarded": 3, "feedback": "y"}]}
        out = student_feedback._released(json.dumps(payload), 4)
        self.assertEqual(out, {"ai_score": 4, "ai_feedback": "ok", "ai_points": [
            {"part": "(a)", "awarded": 1, "feedback": "x"},
            {"part": "(b)", "awarded": 3, "feedback": "y"}]})
        zero = {"score": 0, "feedback": "", "points": []}
        self.assertEqual(student_feedback._released(zero, 4)["ai_points"], [])

    def test_released_rejects_inconsistent_or_typed_wrong(self):
        def payload(**over):
            base = {"score": 2, "feedback": "ok",
                    "points": [{"part": "(a)", "awarded": 2, "feedback": "x"}]}
            base.update(over)
            return base
        bad = [payload(score=True), payload(score=5), payload(score=-1),
               payload(score=3),  # points sum != score
               payload(feedback=None), payload(points=None),
               payload(points=[{"part": "(a)", "awarded": True, "feedback": "x"}]),
               payload(points=[{"part": 1, "awarded": 2, "feedback": "x"}]),
               payload(points=[{"part": "(a)", "awarded": 2}]),
               "{not json", "[]", 42]
        for item in bad:
            self.assertIsNone(student_feedback._released(item, 4), item)
        # A single part may not exceed the maximum even if the sum matches.
        over = {"score": 10, "feedback": "ok", "points": [
            {"part": "(a)", "awarded": 11, "feedback": "x"},
            {"part": "(b)", "awarded": -1, "feedback": "y"}]}
        self.assertIsNone(student_feedback._released(over, 10))

    def test_released_empty_inputs(self):
        for empty in (None, "", 0, False):
            self.assertIsNone(student_feedback._released(empty, 4), empty)

    def test_unpublished_hides_teacher_score_and_phase_by_state(self):
        out = student_feedback.student_attempt(row(state="pending", tries=0))
        self.assertIsNone(out["score"])
        self.assertIsNone(out["feedback"])
        # Without AI consent the pending state is presented as teacher marking.
        self.assertEqual(out["phase"], "teacher")
        consent = {"ai_grading_consent": 1}
        self.assertEqual(student_feedback.student_attempt(
            row(state="pending", tries=0, **consent))["phase"], "queued")
        self.assertEqual(student_feedback.student_attempt(
            row(state="pending", tries=2, **consent))["phase"], "retry")
        self.assertEqual(student_feedback.student_attempt(
            row(state="running", **consent))["phase"], "grading")

    def test_published_keeps_score_and_ignores_released_ai(self):
        released = json.dumps({"score": 4, "feedback": "ai", "points": [
            {"part": "(a)", "awarded": 4, "feedback": "x"}]})
        out = student_feedback.student_attempt(row(
            revision=1, state="complete", ai_grading_consent=1,
            released_ai=released, current_grant=True))
        self.assertEqual(out["phase"], "published")
        self.assertEqual((out["score"], out["feedback"]), (3, "teacher words"))
        self.assertIsNone(out["ai_score"])
        self.assertEqual(out["ai_points"], [])

    def test_can_edit_and_self_feedback_gating(self):
        self.assertTrue(student_feedback.student_attempt(
            row(can_edit=1))["can_edit"])
        for over in ({"revision": 1}, {"ai_grading_consent": 1},
                     {"practice_only": 1}):
            self.assertNotIn("can_edit", student_feedback.student_attempt(
                row(can_edit=1, **over)), over)
        practice = student_feedback.student_attempt(
            row(practice_only=1, self_feedback="mine"))
        self.assertEqual(practice["self_feedback"], "mine")
        self.assertIsNone(student_feedback.student_attempt(
            row(practice_only=0, self_feedback="mine"))["self_feedback"])


class ActivityBoundaries(unittest.TestCase):
    def test_create_rejects_bad_learner_title_mode_tutor(self):
        cases = [
            ("", "HW", "homework", ["q1"], True, None),
            ("teacher", "HW", "homework", ["q1"], True, None),
            ("x" * 49, "HW", "homework", ["q1"], True, None),
            (123, "HW", "homework", ["q1"], True, None),
            ("student-a", "   ", "homework", ["q1"], True, None),
            ("student-a", "t" * 121, "homework", ["q1"], True, None),
            ("student-a", "HW", "quiz", ["q1"], True, None),
            ("student-a", "HW", "homework", ["q1"], 1, None),  # int is not bool
        ]
        for args in cases:
            with self.subTest(args=args), self.assertRaises(ValueError):
                activity.create("/nonexistent/demo.db", *args)

    def test_create_rejects_bad_questions_and_timer_rules(self):
        cases = [
            ("student-a", "HW", "homework", [], True, None),
            ("student-a", "HW", "homework", ["q1", "q1"], True, None),
            ("student-a", "HW", "homework", [1], True, None),
            ("student-a", "HW", "homework", [f"q{i}" for i in range(101)],
             True, None),
            ("student-a", "Mock", "exam", ["q1"], True, 600),   # tutor in exam
            ("student-a", "Mock", "exam", ["q1"], False, 59),
            ("student-a", "Mock", "exam", ["q1"], False, 10801),
            ("student-a", "Mock", "exam", ["q1"], False, True),  # bool duration
            ("student-a", "HW", "homework", ["q1"], True, 600),  # homework timer
        ]
        for args in cases:
            with self.subTest(args=args), self.assertRaises(ValueError):
                activity.create("/nonexistent/demo.db", *args)

    def test_deadline_needs_both_start_and_duration(self):
        self.assertIsNone(activity.deadline({"started": None, "duration_seconds": 60}))
        self.assertIsNone(activity.deadline({"started": 100.0, "duration_seconds": None}))
        self.assertEqual(activity.deadline({"started": 100.0, "duration_seconds": 60}),
                         160.0)

    def _conn(self):
        conn = sqlite3.connect(":memory:")
        conn.row_factory = sqlite3.Row
        conn.executescript(activity.SCHEMA)
        self.addCleanup(conn.close)
        return conn

    def _insert(self, conn, *, started=None, duration=None, attempt=None):
        conn.execute("INSERT INTO activities VALUES(?,?,?,?,?,?,?,?,?)",
                     ("act1", "student-a", "Mock", "exam", 0, duration,
                      time.time(), started, None))
        conn.execute("INSERT INTO activity_questions VALUES(?,?,?,?)",
                     ("act1", "q1", 0, attempt))

    def test_check_submit_states(self):
        conn = self._conn()
        activity.check_submit(conn, "student-a", "q1", None)  # no activity: ok
        with self.assertRaises(ValueError):
            activity.check_submit(conn, "student-a", "q1", "act1")
        self._insert(conn)  # open but not started
        with self.assertRaises(ValueError):
            activity.check_submit(conn, "student-a", "q1", "act1")
        conn.execute("UPDATE activities SET started=?", (time.time(),))
        activity.check_submit(conn, "student-a", "q1", "act1")  # assigned, open
        with self.assertRaises(ValueError):  # not assigned
            activity.check_submit(conn, "student-a", "q2", "act1")
        conn.execute("UPDATE activity_questions SET attempt_id='att1'")
        with self.assertRaises(ValueError):  # already submitted
            activity.check_submit(conn, "student-a", "q1", "act1")

    def test_check_submit_expired_and_link_attempt(self):
        conn = self._conn()
        self._insert(conn, started=time.time() - 120, duration=60)
        with self.assertRaises(ValueError):
            activity.check_submit(conn, "student-a", "q1", "act1")
        activity.link_attempt(conn, None, "q1", "att1")  # no-op, no raise
        self.assertIsNone(conn.execute(
            "SELECT attempt_id FROM activity_questions").fetchone()[0])
        activity.link_attempt(conn, "act1", "q1", "att1")
        activity.link_attempt(conn, "act1", "other", "att2")  # no matching row
        self.assertEqual(conn.execute(
            "SELECT attempt_id FROM activity_questions").fetchone()[0], "att1")

    def test_current_start_idempotent_and_teacher_list_counts(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "demo.db"
            conn = sqlite3.connect(path)
            conn.executescript(activity.SCHEMA)
            conn.execute("INSERT INTO activities VALUES(?,?,?,?,?,?,?,?,?)",
                         ("act1", "student-a", "HW", "homework", 1, None,
                          100.0, None, None))
            conn.executemany("INSERT INTO activity_questions VALUES(?,?,?,?)",
                             [("act1", "q2", 1, None), ("act1", "q1", 0, "att1")])
            conn.commit()
            conn.close()
            first = activity.start(path, "student-a", "act1")
            self.assertEqual([q["question_id"] for q in first["questions"]],
                             ["q1", "q2"])  # position order, not insert order
            with patch("activity.time.time", return_value=first["started"] + 999):
                again = activity.start(path, "student-a", "act1")
            self.assertEqual(again["started"], first["started"])  # no restart
            listing = activity.teacher_list(path)
            self.assertEqual((listing[0]["total"], listing[0]["submitted"]), (2, 1))
            with self.assertRaises(ValueError):
                activity.start(path, "student-b", "act1")


if __name__ == "__main__":
    unittest.main()
