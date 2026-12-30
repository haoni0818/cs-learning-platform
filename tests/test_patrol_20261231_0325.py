"""Patrol 2026-12-31 03:25 (Python): corrupt exam-points data degrades
feedback checks instead of 500ing, failed bank-data loads are not pinned
in cache, practice-marking cleanup cannot mask results, and the memory
exchange future-date window uses the Shanghai date."""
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
    def test_cleanup_failure_cannot_mask_result(self):
        source = (ROOT / "practice_marking.py").read_text("utf8")
        self.assertIn("except sqlite3.Error:", source)
        self.assertIn("Corrupt cached feedback: treat as a miss.", source)


class ShanghaiFutureWindow(unittest.TestCase):
    def test_observed_window_uses_shanghai_date(self):
        source = (ROOT / "student_memory_exchange.py").read_text("utf8")
        self.assertIn("datetime.now(timezone(timedelta(hours=8))).date()", source)
        self.assertNotIn("date.today()", source)


if __name__ == "__main__":
    unittest.main()
