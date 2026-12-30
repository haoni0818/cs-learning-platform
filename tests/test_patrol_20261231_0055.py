"""Patrol 2026-12-31 00:55 regression tests (Python fix batch).

A persisted Daily plan naming a topic retired by a later deploy used to
500 the student's Daily for the rest of the day (daily_items.make raises
ValueError for unsupported topics). _topics substitutes a supported topic
deterministically so render and check agree.
"""
import ast
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import daily_items  # noqa: E402


def _extract(path, name, namespace):
    """Exec one top-level function without importing its module's deps."""
    tree = ast.parse((ROOT / path).read_text("utf8"))
    node = next(n for n in tree.body
                if isinstance(n, ast.FunctionDef) and n.name == name)
    exec(compile(ast.Module(body=[node], type_ignores=[]), path, "exec"),
         namespace)
    return namespace[name]


class RetiredDailyTopic(unittest.TestCase):
    def setUp(self):
        self.topics = _extract("daily_path.py", "_topics",
                               {"daily_items": daily_items})
        self.supported = daily_items.SUPPORTED_TOPICS

    def test_retired_topics_substituted_deterministically(self):
        plan = {"topics": ["retired-topic", self.supported[0], "also-gone"]}
        out = self.topics(plan)
        self.assertEqual(len(out), 3)
        self.assertEqual(len(set(out)), 3)
        self.assertTrue(all(t in self.supported for t in out))
        self.assertEqual(out[1], self.supported[0])
        # Same plan -> same substitution in render and check.
        self.assertEqual(out, self.topics(plan))
        # Substituted topics can actually build a question.
        for topic in out:
            daily_items.make(topic, "seed")

    def test_supported_plan_unchanged(self):
        plan = {"topics": list(self.supported[:3])}
        self.assertEqual(self.topics(plan), list(self.supported[:3]))

    def test_duplicate_topics_deduped(self):
        plan = {"topics": [self.supported[0]] * 3}
        out = self.topics(plan)
        self.assertEqual(len(set(out)), 3)
        self.assertTrue(all(t in self.supported for t in out))

    def test_render_and_check_share_substitution(self):
        source = (ROOT / "daily_path.py").read_text("utf8")
        self.assertIn("for index,topic in enumerate(_topics(plan)):", source)
        self.assertIn("topics = _topics(plan)", source)
        self.assertIn("tenant,learner,day,topics,plan[\"reasons\"],starts",
                      source)


if __name__ == "__main__":
    unittest.main()
