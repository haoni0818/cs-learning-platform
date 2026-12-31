"""Patrol 2026-12-31 10:55 (Python): damaged rows and malformed values
must degrade (skip / pending / ValueError / empty) instead of wrapping
onto another skill, double-counting, leaking past a limit, emitting NaN
totals, or crashing the teacher queue / unread list."""
import unittest
from datetime import date

import card_path
import chapter_class
import chapter_run
import diagnostics
import exam_badges
import feedback_reads
import past_hint
import quick_checks
import recall
import skill_progress
import timed_marking
from graded_feedback import StudentAssessor


class ExcerptTest(unittest.TestCase):
    def test_tiny_or_bad_limit_never_leaks_full_text(self):
        self.assertEqual(past_hint._excerpt("abcdef", 0), "")
        self.assertEqual(past_hint._excerpt("abcdef", -3), "")
        self.assertEqual(past_hint._excerpt("abcdef", 1), "a")
        self.assertEqual(past_hint._excerpt(None, 10), "")
        self.assertEqual(past_hint._excerpt("abcdef", True), "")

    def test_normal_excerpt_unchanged(self):
        self.assertEqual(past_hint._excerpt("a" * 100, 30),
                         "a" * 10 + "\n[…]\n" + "a" * 20)
        self.assertEqual(past_hint._excerpt("short", 30), "short")


class DuplicatePartTest(unittest.TestCase):
    def _validate(self, parts):
        grader = StudentAssessor("fixture", lambda: None)
        record = dict(answer="(a) invalid", prompt="p", rubric="r",
                      question_id="9618_s20_12_q2", parts=parts, max_marks=5)
        draft = dict(suggested_score=3, evidence="private",
                     mark_points=[dict(part="(a)", criterion="status",
                                       awarded=3, quote="invalid")],
                     study_tip="add_detail", student_feedback="x")
        return grader.validate_draft(record, draft, set())["validation_code"]

    def test_duplicate_normalised_part_rejected_either_order(self):
        self.assertEqual(self._validate({"a": 5, "(a)": 1}), "invalid_points")
        self.assertEqual(self._validate({ "(a)": 1, "a": 5}), "invalid_points")

    def test_single_part_still_ok_and_bad_parts_rejected(self):
        self.assertEqual(self._validate({"(a)": 5}), "ok")
        self.assertEqual(self._validate({"(a)": "5"}), "invalid_points")
        self.assertEqual(self._validate([("(a)", 5)]), "invalid_points")


class ProgressCountTest(unittest.TestCase):
    def test_mistakes_never_negative(self):
        rows = {(1, 0): dict(unit=1, step=0, attempt=0, correct=True),
                (1, 1): dict(unit=1, step=1, attempt=-2, correct=False),
                (1, 2): dict(unit=1, step=2, attempt="x", correct=False)}
        self.assertEqual(chapter_run._progress(rows)[0]["mistakes"], 0)

    def test_duplicate_result_counted_once_unseen_not_negative(self):
        roster = {"s1": {"name": "A", "view": "student"}}
        row = dict(learner_id="s1", unit=1, step=0, first_try=True,
                   passed=True, initial_guide=None)
        bad = dict(learner_id="ghost", unit=9, step=-1, first_try=True,
                   passed=True, initial_guide=None)
        skill = chapter_class._summary(
            roster, date(2026, 12, 31), set(), [row, dict(row), bad])["skills"][0]
        self.assertEqual((skill["first"], skill["unseen"]), (1, 0))


class PrioritiesReservedTest(unittest.TestCase):
    def test_damaged_history_row_skipped(self):
        rows = [{"stage": "history", "topic": "t", "history": None},
                {"stage": "retry", "topic": ["x"]},
                {"stage": "history", "topic": "u", "history": {"weak": True}}]
        reasons = card_path.priorities(rows, [{"source": "daily", "topic": []}])
        self.assertEqual(list(reasons), ["u"])

    def test_overlong_chain_reserves_nothing(self):
        rows = [{"next_on": date(2027, 1, 4), "due": False,
                 "options": ["q1", "q2", "q3", "q4"], "chain": [1, 2, 3, 4, 5]}]
        self.assertEqual(skill_progress.reserved(rows), set())
        self.assertEqual(skill_progress.reserved([{"next_on": 1, "options": "q1"}]), set())


class TimedScoreTest(unittest.TestCase):
    def _summary(self, score):
        attempt = dict(practice_only=False, revision=1, score=score, ai_score=None,
                       question_id="q", max_marks=5, feedback="", ai_feedback="",
                       status_message="", phase="", ai_points=[])
        return timed_marking._summary({"marks": 5}, [attempt], False)

    def test_nan_and_over_max_are_pending_not_totals(self):
        for score in (float("nan"), float("inf"), 99, -1, True, "3"):
            with self.subTest(score=score):
                summary = self._summary(score)
                self.assertEqual(summary["marked"], 0)
                self.assertIsNone(summary["score"])
                self.assertIsNone(summary["items"][0]["source"])

    def test_valid_score_unchanged(self):
        summary = self._summary(3)
        self.assertEqual((summary["marked"], summary["score"]), (1, 3))


class IndexWrapTest(unittest.TestCase):
    def test_quick_task_out_of_range_is_value_error(self):
        for unit, step in ((0, -1), (7, 0), (1, 4), (True, 0), (1, "0")):
            with self.subTest(unit=unit, step=step), self.assertRaises(ValueError):
                quick_checks._task({"id": "x", "unit": unit, "step": step,
                                    "created_at": None, "correct": None})

    def test_quick_task_valid_unchanged(self):
        task = quick_checks._task({"id": "x", "unit": 1, "step": 0,
                                   "created_at": None, "correct": None})
        self.assertEqual(task["label"], "Storage units")

    def test_label_negative_or_bool_skill_falls_back_to_topic(self):
        topic = chapter_run.TOPICS[0]
        self.assertEqual(recall._label(topic, -1), topic)
        self.assertEqual(recall._label(topic, True), topic)
        self.assertEqual(recall._label(topic, 0), "Storage units")
        self.assertEqual(recall._label(None, 0), "")

    def test_unknown_badge_topic_is_empty_view(self):
        view = exam_badges._view(date(2026, 12, 31), {}, {}, [], [],
                                 evidence=[], only="nope")
        self.assertEqual(view["topics"], [])
        view = exam_badges._view(date(2026, 12, 31), {}, {}, [], [],
                                 evidence=[], only=["nope"])
        self.assertEqual(view["topics"], [])


class ClassifyDisplayedPointTest(unittest.TestCase):
    def test_classify_missing_due_date_is_due_not_crash(self):
        entry = {"last_correct": None, "status": "due", "due_on": None}
        self.assertEqual(recall.classify(entry, date(2026, 12, 31)), "due")
        entry["due_on"] = "2026-12-01"
        self.assertEqual(recall.classify(entry, date(2026, 12, 31)), "due")
        entry["due_on"] = date(2026, 12, 1)
        self.assertEqual(recall.classify(entry, date(2026, 12, 31)), "overdue")

    def test_displayed_skips_unhashable_and_bad_uuid(self):
        good = "12345678-1234-5678-1234-567812345678"
        work = {"items": [
            {"cancelled": False, "superseded": False, "question_id": [],
             "attempted": True, "score": 1, "attempt_id": good},
            {"cancelled": False, "superseded": False, "question_id": "q1",
             "attempted": True, "score": 1, "attempt_id": "not-a-uuid"},
            {"cancelled": False, "superseded": False, "question_id": "q2",
             "attempted": True, "score": 1, "attempt_id": good},
        ]}
        self.assertEqual([str(u) for u in feedback_reads._displayed(work)], [good])
        self.assertEqual(feedback_reads._displayed(None), [])

    def test_point_damaged_max_marks_returns_none(self):
        for cap in (None, "5", True, 0, -1):
            with self.subTest(cap=cap):
                self.assertIsNone(diagnostics._point(
                    {"part": "(a)", "score": "1/2", "max_marks": cap}))
        self.assertIsNone(diagnostics._point(
            {"part": None, "score": "1/2", "max_marks": 5}))
        self.assertEqual(diagnostics._point(
            {"part": "(a)", "score": "1/2", "max_marks": 5})["score"], "1/2")


if __name__ == "__main__":
    unittest.main()
