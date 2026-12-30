"""Patrol 2026-12-30 21:25 regressions (Python).

platform_core.init question-file shape guard, demo GET views surviving
malformed stored JSON rows, baseline assessor accepted-shape guard.
"""
import json
import tempfile
import unittest
from pathlib import Path

import adaptive_teaching
import agent_runtime
import drafts
import eval_harness
import platform_core as pc


class InitShapeTest(unittest.TestCase):
    def test_non_list_top_level_is_value_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name, content in [
                ("dict", '{"id": "q1"}'),
                ("null", "null"),
                ("str", '"hi"'),
                ("num", "42"),
            ]:
                questions = Path(tmp, name + ".json")
                questions.write_text(content, encoding="utf-8")
                with self.assertRaises(ValueError, msg=name):
                    pc.init(str(Path(tmp, name + ".db")), str(questions))

    def test_non_dict_rows_are_value_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            questions = Path(tmp, "rows.json")
            questions.write_text('["q1", null, 7]', encoding="utf-8")
            with self.assertRaises(ValueError):
                pc.init(str(Path(tmp, "rows.db")), str(questions))


class MalformedStoredRowsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        questions = root / "qs.json"
        questions.write_text(json.dumps([{
            "id": "q1", "topic": "t", "prompt": "p", "rubric": "r",
            "max_marks": 2, "accepted_exact": ["10"],
        }]), encoding="utf-8")
        self.db = str(root / "demo.db")
        pc.init(self.db, str(questions))
        self.aid = pc.submit(self.db, "student-a", "q1", "10")

    def test_student_view_skips_malformed_answer_format(self):
        with pc.db(self.db) as c:
            c.execute("INSERT INTO answer_formats VALUES('q1', '{bad json')")
        view = pc.student_view(self.db, "student-a")
        self.assertEqual(len(view["questions"]), 1)
        self.assertNotIn("answer_format", view["questions"][0])

    def test_student_view_skips_non_object_answer_format(self):
        with pc.db(self.db) as c:
            c.execute("INSERT INTO answer_formats VALUES('q1', '5')")
        view = pc.student_view(self.db, "student-a")
        self.assertNotIn("answer_format", view["questions"][0])

    def test_teacher_view_skips_malformed_structured_payload(self):
        with pc.db(self.db) as c:
            c.execute("INSERT INTO structured_answers VALUES(?, '{oops')",
                      (self.aid,))
        rows = pc.teacher_view(self.db)
        self.assertEqual(len(rows), 1)
        self.assertNotIn("structured", rows[0])

    def test_assessor_survives_malformed_accepted(self):
        assessor = pc.BaselineAssessor()
        for accepted in ("{bad", '{"10": 1}', '"10"', "[10, null]"):
            result = assessor.assess(
                {"accepted": accepted, "answer": "10", "max_marks": 2})
            self.assertIsNone(result["suggested_score"], accepted)


DEEP = "[" * 20000 + "]" * 20000


class DeepNestedJsonTest(unittest.TestCase):
    def test_stored_json_skips_deep_nesting(self):
        self.assertIsNone(pc._stored_json(DEEP))

    def test_assessor_survives_deep_nested_accepted(self):
        result = pc.BaselineAssessor().assess(
            {"accepted": DEEP, "answer": "10", "max_marks": 2})
        self.assertIsNone(result["suggested_score"])

    def test_drafts_get_skips_deep_nested_payload(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = str(Path(tmp, "demo.db"))
            pc.init(db)
            with pc.db(db) as c:
                c.execute("INSERT INTO questions VALUES('q1','t','p','r',1,'[]')")
                c.execute(
                    "INSERT INTO answer_drafts VALUES(?,?,?,?,?,?)",
                    ("student-a", "", "q1", DEEP, 1, 0.0))
            self.assertEqual(drafts.get(db, "student-a"), {})

    def test_provider_and_bank_guards_present(self):
        # openai_responses / production_bank / notes need fastapi+httpx,
        # absent on this host; assert the guards textually (CI imports).
        root = Path(__file__).resolve().parent.parent
        provider = (root / "openai_responses.py").read_text(encoding="utf-8")
        self.assertIn("except (TypeError, ValueError, AttributeError, RecursionError)", provider)
        self.assertIn("except (ValueError, UnicodeError, RecursionError)", provider)
        bank = (root / "production_bank.py").read_text(encoding="utf-8")
        self.assertIn('{"question_fingerprint": "", "png_sha256": ""}', bank)
        notes = (root / "notes.py").read_text(encoding="utf-8")
        self.assertIn("if not isinstance(card_id, str):", notes)


class PercentileOverflowTest(unittest.TestCase):
    def test_huge_int_values_and_p(self):
        huge = 10 ** 400
        self.assertEqual(agent_runtime._percentile([huge, 1, 2], 0.5), 1)
        self.assertIsNone(agent_runtime._percentile([1, 2], huge))
        self.assertIsNone(eval_harness.percentile([huge], 0.5))
        self.assertEqual(eval_harness.percentile([1, 2, 3], 0.5), 2)
        self.assertIsNone(eval_harness.percentile([1, 2], huge))


class RequestedShapeTest(unittest.TestCase):
    def test_non_string_message(self):
        for bad in (None, 123, ["explain"], {"x": 1}):
            self.assertIsNone(adaptive_teaching.requested(bad))


if __name__ == "__main__":
    unittest.main()
