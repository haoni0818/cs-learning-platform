"""Patrol 2026-12-30 15:55 regressions (pure guards, no student data)."""
import asyncio
import json
import math
import os
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import agent_runtime
import backup
try:
    import class_relay
except ModuleNotFoundError:  # fastapi absent in the bare patrol env
    class_relay = None
import eval_harness
import marking_policy
import metrics
import reading_layout


class PercentileTests(unittest.TestCase):
    def test_out_of_range_and_generator(self):
        self.assertEqual(eval_harness.percentile([1, 2, 3], 5), 3)
        self.assertEqual(eval_harness.percentile([1, 2, 3], -1), 1)
        self.assertIsNone(eval_harness.percentile([1], math.nan))
        self.assertEqual(agent_runtime._percentile(iter([3, 1, 2]), 2), 3)
        self.assertIsNone(agent_runtime._percentile([], 0.5))


class GuardTests(unittest.TestCase):
    def test_metrics_unhashable_type_is_value_error(self):
        with self.assertRaises(ValueError):
            metrics.validate_event({"type": []})

    def test_reading_layout_non_string_id(self):
        with mock.patch.dict(os.environ, {"SCHOOL_CATALOG": "/tmp/x"}):
            self.assertIsNone(reading_layout.question_pages(None, "fp", 1))
            self.assertIsNone(reading_layout.question_pages(7, "fp", 1))

    def test_marking_non_string_inputs(self):
        self.assertFalse(marking_policy.denies_credit(None))
        self.assertIsNone(marking_policy.evidence_excerpt(
            None, "x", lambda *a: None, lambda x: x))

    def test_backup_manifest_must_be_object(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "src"
            src.mkdir()
            (src / "manifest.json").write_text(json.dumps([1, 2]), encoding="utf-8")
            with self.assertRaises(ValueError):
                backup.restore(src, Path(tmp) / "dest")

    @unittest.skipUnless(class_relay, 'requires fastapi')
    def test_class_relay_empty_rows_is_403_not_index_error(self):
        class EmptyDb:
            async def fetch(self, *args):
                return []

        with self.assertRaises(Exception) as caught:
            asyncio.run(class_relay._snapshot(
                EmptyDb(), "tenant", "subject", None, date(2026, 12, 30)))
        self.assertEqual(getattr(caught.exception, "status_code", None), 403)

    def test_pool_size_validation_present(self):
        src = (Path(__file__).resolve().parent.parent / "production_api.py").read_text(
            encoding="utf-8")
        self.assertIn("def _pool_size():", src)
        self.assertIn("max_size=_pool_size()", src)
        self.assertIn("PG_POOL_SIZE must be an integer of at least 2", src)


if __name__ == "__main__":
    unittest.main()
