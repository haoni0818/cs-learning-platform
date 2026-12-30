"""Patrol 2026-12-30 21:55 regressions (Python).

teacher_knowledge/misconception_mining ID shape guards and corrupt-row
isolation, identity corrupt salt/digest failing like a wrong password,
platform_core.review independent type check, eval_harness shape guards,
deep-nesting RecursionError fallbacks, revision snapshot read guard.
"""
import sqlite3
import tempfile
import unittest
from pathlib import Path

import eval_harness
import misconception_mining as mining
import platform_core as pc
import student_feedback
import teacher_knowledge as knowledge
from identity import Identity

ROOT = Path(__file__).resolve().parent.parent
PW = "correct horse battery"


class KnowledgeShapeTest(unittest.TestCase):
    def test_text_rejects_surrogate(self):
        with self.assertRaises(ValueError):
            knowledge.text("\ud800", 500)

    def test_annotate_unannotate_id_types(self):
        for args in [(10 ** 400, "m"), ([], "m"), ("a", {})]:
            with self.assertRaises(ValueError, msg=repr(args)):
                knowledge.annotate("unused.db", args[0], args[1], "ev", 1, "teacher")
        for args in [("a", "t", 10 ** 400, "m"), ("a", "t", [], "m"),
                     ("a", "t", "1", "m"), ([], "t", 1, "m")]:
            with self.assertRaises(ValueError, msg=repr(args)):
                knowledge.unannotate("unused.db", *args)

    def test_mining_discard_publish_id_types(self):
        for tid, draft in [(10 ** 400, "d"), ("t", []), ("t", {})]:
            with self.assertRaises(ValueError, msg=repr((tid, draft))):
                mining.discard("unused.db", tid, draft)
            with self.assertRaises(ValueError, msg=repr((tid, draft))):
                mining.publish("unused.db", tid, draft, {}, "teacher", confirmed=True)

    def test_dashboard_isolates_corrupt_rows(self):
        with tempfile.TemporaryDirectory() as tmp:
            ident = Identity(Path(tmp) / "pilot")
            ident.create_class("g11", ROOT / "demo_questions.json", ROOT / "taxonomy_demo.json")
            path = ident.class_path("g11")
            card = knowledge.seeds()["compare-lan-wan"]
            knowledge.publish(path, "compare-lan-wan", card, 0, "teacher-a")
            with pc.db(path) as c:
                c.execute("UPDATE knowledge_cards SET payload='[]' WHERE type_id='compare-lan-wan'")
                c.execute(
                    "INSERT INTO mining_drafts VALUES('compare-lan-wan','d1',1,1,'{bad','[1,2]','m','teacher-a',0)")
                c.execute(
                    "INSERT INTO mining_publications VALUES('compare-lan-wan',1,'d0','not json','m','teacher-a',0)")
            dash = knowledge.dashboard(path)
            row = next(r for r in dash["types"] if r["type_id"] == "compare-lan-wan")
            self.assertIsNone(row["published"])
            self.assertIsNone(row["mined_draft"])
            self.assertEqual(row["mining_history"][0]["evidence"], [])
            # tutor_context also degrades instead of raising on the bad row.
            with pc.db(path) as c:
                self.assertIsNone(knowledge.tutor_context(c, "learner-a", "q-any"))


class IdentityCorruptRowTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.ident = Identity(Path(self.tmp.name) / "pilot")
        self.ident.create_class("g11")
        self.ident.add_account("learner-a", "g11", "student", PW)

    def corrupt(self, column, value):
        with sqlite3.connect(self.ident.path) as c:
            c.execute(f"UPDATE accounts SET {column}=? WHERE username='learner-a'", (value,))

    def test_bad_salt_fails_like_wrong_password_and_counts(self):
        for salt in ["zz" * 16, "abc", "", 123]:
            self.corrupt("salt", salt)
            before = len(self.ident.failures)
            self.assertIsNone(self.ident.login("learner-a", PW), msg=repr(salt))
            self.assertEqual(len(self.ident.failures), before + 1, msg=repr(salt))

    def test_bad_digest_and_enabled_fail_closed(self):
        self.corrupt("digest", "not-hex")
        self.assertIsNone(self.ident.login("learner-a", PW))
        self.corrupt("digest", "")
        self.assertIsNone(self.ident.login("learner-a", PW))

    def test_surrogate_username_returns_none(self):
        self.assertIsNone(self.ident.login("\ud800", PW))


class ReviewIndependentTest(unittest.TestCase):
    def test_non_bool_independent_rejected_before_binding(self):
        for value in [float("inf"), float("nan"), 1.5, 2, "x", None]:
            with self.assertRaises(ValueError, msg=repr(value)):
                pc.review("unused.db", "attempt", 1, "", value, actor="teacher-a")
        with self.assertRaises(ValueError):
            pc.review("unused.db", 10 ** 400, 1, "", True, actor="teacher-a")


class EvalHarnessShapeTest(unittest.TestCase):
    def test_compare_shape_guards(self):
        for base, cand in [([], {}), ({"schema": 1}, {"schema": 1}),
                           ({"schema": 1, "memory": [], "tutor_cases": [],
                             "grading": {"cases": [], "overall": {}},
                             "fixture_fingerprint": "x"}, {"schema": 1})]:
            with self.assertRaises(ValueError, msg=repr(base)):
                eval_harness.compare(base, cand)

    def test_score_blind_shape_guards(self):
        with self.assertRaises(ValueError):
            eval_harness.score_blind(["a"], {"a": {}})
        with self.assertRaises(ValueError):
            eval_harness.score_blind({"a": {"left": "A", "right": "B"}}, ["a"])
        with self.assertRaises(ValueError):
            eval_harness.score_blind({"a": ["A", "B"]}, {"a": {"A": {}, "B": {}}})


class DeepNestingFallbackTest(unittest.TestCase):
    def test_teacher_points_deep_json_returns_empty(self):
        deep = "[" * 20000 + "]" * 20000
        row = {"part_scores": deep, "fingerprint": "f", "question_id": "q",
               "max_marks": 2, "score": 1}
        self.assertEqual(student_feedback._teacher_points(row), [])

    def test_feedback_and_revision_source_guards(self):
        # feedback_checks/revision need fastapi (absent locally); CI imports
        # them. Pin the guard text so the fallback cannot silently regress.
        fb = (ROOT / "feedback_checks.py").read_text(encoding="utf-8")
        self.assertIn("except (TypeError, ValueError, RecursionError):", fb)
        rev = (ROOT / "revision.py").read_text(encoding="utf-8")
        self.assertIn("def _valid_snapshot(data):", rev)
        self.assertIn("if not _valid_snapshot(data):", rev)
        server = (ROOT / "server.py").read_text(encoding="utf-8")
        self.assertIn("OverflowError,RecursionError", server)


if __name__ == "__main__":
    unittest.main()
