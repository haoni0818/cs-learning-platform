"""Patrol 2026-12-30 15:25 regressions.

- due_queue.plan spun forever on an unknown item kind or a non-positive
  cap (the item could never be presented on any day); the JS twin in
  web/school-ui/due-queue.js had the same hang. Both now fail fast.
- backlog_median counted booleans and infinity as backlog counts.
- Several scripts read/wrote UTF-8 text with the platform default
  encoding, which breaks or mojibakes on Windows (GBK/cp1252 default).
- Docs linked to eval_data/*.json records that are not in the
  repository, so every such link was broken for readers.
"""
import unittest
from datetime import date
from pathlib import Path

import due_queue

ROOT = Path(__file__).resolve().parent.parent
TODAY = date(2026, 12, 30)


class DueQueueGuards(unittest.TestCase):
    def test_unknown_kind_fails_fast_instead_of_hanging(self):
        item = dict(kind="quiz", due_on=TODAY, skill=1, id=1)
        with self.assertRaises(ValueError):
            due_queue.plan([item], TODAY)

    def test_non_positive_or_bool_cap_fails_fast(self):
        item = dict(kind="mistake", due_on=TODAY, skill=1, id=1)
        for caps in ({"mistake": 0}, {"mistake": -1}, {"mistake": True},
                     {"mistake": 1.5}):
            with self.assertRaises(ValueError):
                due_queue.plan([item], TODAY, caps=caps)

    def test_valid_custom_cap_still_paces(self):
        items = [dict(kind="mistake", due_on=TODAY, skill=i, id=i)
                 for i in range(3)]
        result = due_queue.plan(items, TODAY, caps={"mistake": 1})
        self.assertEqual(len(result["today"]), 1)
        self.assertEqual(result["deferred_count"], 2)

    def test_backlog_median_ignores_bools_and_non_finite(self):
        self.assertIsNone(due_queue.backlog_median([True, float("inf")]))
        self.assertEqual(due_queue.backlog_median([True, 3, float("nan")]), 3)


class EncodingAndDocs(unittest.TestCase):
    def test_text_io_pins_utf8(self):
        for name in ("backup.py", "eval_dashboard.py",
                     "scripts/metrics_report.py", "scripts/preview_desk.py",
                     "scripts/tool_agent_smoke.py",
                     "scripts/workspace_browser_smoke.py"):
            source = (ROOT / name).read_text(encoding="utf-8")
            self.assertNotIn(".read_text()", source, name)
            for line in source.splitlines():
                if ".write_text(" in line:
                    self.assertIn("encoding", line, name)

    def test_docs_do_not_link_missing_eval_records(self):
        for name in ("OPENAI_GRADING.md", "OPENAI_TEXT.md", "VOICE.md"):
            source = (ROOT / name).read_text(encoding="utf-8")
            self.assertNotIn("](eval_data/", source, name)


if __name__ == "__main__":
    unittest.main()
