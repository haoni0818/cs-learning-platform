"""Patrol 2026-12-31 03:25 (Python): corrupt exam-points data degrades
feedback checks instead of 500ing, failed bank-data loads are not pinned
in cache, practice-marking cleanup cannot mask results, and the memory
exchange future-date window uses the Shanghai date."""
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import feedback_items
import paper_chapters

ROOT = Path(__file__).resolve().parent.parent


class ExamPointsDegrade(unittest.TestCase):
    def setUp(self):
        self.saved = feedback_items._INDEX
        feedback_items._INDEX = None

    def tearDown(self):
        feedback_items._INDEX = self.saved

    def test_corrupt_exam_points_degrades_and_is_not_cached(self):
        with mock.patch.object(feedback_items.exam_points, "links",
                               side_effect=TypeError("unhashable type: 'list'")):
            checks, by_question = feedback_items._index()
            self.assertTrue(checks)  # f1 checks still available
            self.assertFalse(any(k.startswith("f2-") for k in checks))
            self.assertIsNone(feedback_items._INDEX)  # degraded index uncached
        # Once the file is fixed the full index loads and caches.
        checks, _ = feedback_items._index()
        self.assertTrue(any(k.startswith("f2-") for k in checks))
        self.assertIsNotNone(feedback_items._INDEX)


class FailedLoadNotCached(unittest.TestCase):
    def tearDown(self):
        paper_chapters._reviews.cache_clear()

    def test_paper_chapters_retries_after_failure(self):
        paper_chapters._reviews.cache_clear()
        with mock.patch.object(paper_chapters, "_load",
                               side_effect=[None, {"q": {"chapters": [2]}}]) as load:
            self.assertEqual(paper_chapters._reviews(), {})
            self.assertEqual(paper_chapters._reviews(), {"q": {"chapters": [2]}})
            self.assertEqual(load.call_count, 2)
            # Success is cached: no third load.
            self.assertEqual(paper_chapters._reviews(), {"q": {"chapters": [2]}})
            self.assertEqual(load.call_count, 2)

    def test_screenshot_reviews_failure_not_pinned(self):
        source = (ROOT / "production_bank.py").read_text("utf8")
        self.assertIn("_SCREENSHOT_CACHE", source)
        self.assertNotIn("@lru_cache", source)


class PracticeMarkingCleanup(unittest.TestCase):
    def setUp(self):
        from practice_marking import Practice
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.tutor = mock.Mock(return_value={"hint": "Trace one step.",
                                             "usage": {"input": 10, "output": 3, "cached": 0}})
        self.desk = Practice(Path(folder.name) / "test.sqlite", [], tutor=self.tutor)
        self.body = {"id": "9618_s26_21_q1", "answer": "FOR i = 1 TO 5"}

    def test_cleanup_failure_cannot_mask_result(self):
        with mock.patch.object(self.desk, "_settle", side_effect=sqlite3.Error("locked")) as settle:
            self.assertEqual(self.desk.handle("a", "hint", self.body), "Trace one step.")
            self.tutor.side_effect = RuntimeError("tutor failed")
            with self.assertRaisesRegex(RuntimeError, "tutor failed"):
                self.desk.handle("b", "hint", self.body)
            self.assertEqual(settle.call_count, 2)

    def test_corrupt_cached_hint_is_a_miss(self):
        self.desk.handle("a", "hint", self.body)
        for bad in ("{", "{}"):
            with self.subTest(bad=bad), self.desk.locked() as db:
                self.assertEqual(db.execute("UPDATE feedback SET result=?", (bad,)).rowcount, 1)
            self.tutor.reset_mock()
            self.assertEqual(self.desk.handle("a", "hint", self.body), "Trace one step.")
            self.tutor.assert_called_once()


class ShanghaiFutureWindow(unittest.TestCase):
    def test_observed_window_uses_shanghai_date(self):
        source = (ROOT / "student_memory_exchange.py").read_text("utf8")
        self.assertIn("datetime.now(timezone(timedelta(hours=8))).date()", source)
        self.assertNotIn("date.today()", source)


if __name__ == "__main__":
    unittest.main()
