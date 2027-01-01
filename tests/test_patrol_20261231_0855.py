"""Patrol 2026-12-31 08:55 (Python): corrupt/oversized stored data
degrades instead of expanding without bound, surrogates in the image
grading branch raise the classified provider error, the PDF validator
bounds its stack before extending, malformed provider output raises the
gateway error, and study-growth date/stage edges cannot overflow or
negative-index. No rule, privacy, or switch changes."""
import ast
import base64
import json
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def extract(module, name, namespace):
    tree = ast.parse((ROOT / module).read_text())
    node = next(n for n in tree.body
                if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == name)
    code = ast.Module(body=[node], type_ignores=[])
    exec(compile(code, module, "exec"), namespace)
    return namespace[name]


class Patrol0855Tests(unittest.TestCase):
    def test_revision_snapshot_bounds(self):
        valid = extract("revision.py", "_valid_snapshot", {"json": json})
        good = {"records": [{"items": [{"id": "a"}]}], "topics": [], "materials": 0}
        self.assertTrue(valid(good))
        huge = {"records": [{"items": [{"id": str(i)} for i in range(5001)]}],
                "topics": [], "materials": 0}
        self.assertFalse(valid(huge))
        many = {"records": [{"items": []}] * 201, "topics": [], "materials": 0}
        self.assertFalse(valid(many))

    def test_student_feedback_released_bounds(self):
        from student_feedback import _released
        good = json.dumps({"score": 1, "feedback": "ok", "points": [
            {"part": "a", "awarded": 1, "feedback": "fine"}]})
        self.assertEqual(_released(good, 5)["ai_score"], 1)
        many = json.dumps({"score": 0, "feedback": "ok", "points": [
            {"part": "a", "awarded": 0, "feedback": "x"}] * 65})
        self.assertIsNone(_released(many, 5))
        long_fb = json.dumps({"score": 0, "feedback": "x" * 10001, "points": []})
        self.assertIsNone(_released(long_fb, 5))
        self.assertIsNone(_released("x" * 200001, 5))

    def test_openai_image_text_surrogate_is_provider_error(self):
        class ProviderError(Exception):
            pass
        check = extract("openai_responses.py", "_check_grading_images",
                        {"ProviderError": ProviderError, "REQUEST_BYTES": 100000,
                         "base64": base64})
        payload = {"text": {"format": {"name": "practice_marks_v2"}}, "input": [1]}
        content = [{"type": "input_text", "text": "bad\ud800"},
                   {"type": "input_image", "image_url": "data:image/png;base64,xx"}]
        with self.assertRaises(ProviderError):
            check(payload, content)

    def test_course_materials_stack_bounded_before_extend(self):
        src = (ROOT / "course_materials.py").read_text()
        bound = src.index("len(stack) + len(item) > 500000")
        extend = src.index("stack.extend(item.values())")
        self.assertLess(bound, extend)
        self.assertEqual(src.count("len(stack) + len(item) > 500000"), 2)

    def test_model_gateway_malformed_output_guards(self):
        src = (ROOT / "model_gateway.py").read_text()
        self.assertIn("if not isinstance(output,list):raise GatewayError", src)
        self.assertIn("isinstance(item,dict)", src)
        self.assertIn("isinstance(p,dict)", src)

    def test_study_growth_calendar_extreme_dates(self):
        calendar = extract("study_growth.py", "calendar",
                           {"date": date, "timedelta": timedelta,
                            "_week_goal": lambda monday: 5})
        result = calendar([], date.min)
        self.assertEqual(result["streak"], 0)
        self.assertEqual(len(result["week"]), 7)
        result = calendar([date(2026, 12, 30), date(2026, 12, 31)], date(2026, 12, 31))
        self.assertEqual(result["streak"], 2)
        self.assertTrue(result["done"])
        self.assertEqual(result["last28"], 2)

    def test_study_growth_schedule_negative_stage_clamped(self):
        schedule = extract("study_growth.py", "_schedule",
                           {"date": date, "timedelta": timedelta,
                            "INTERVALS": (1, 3, 7, 14, 30)})
        today = date(2026, 12, 31)
        stage, due = schedule({"stage": -1, "due_on": today - timedelta(days=1)},
                              today, True)
        self.assertEqual(stage, 1)
        self.assertEqual(due, today + timedelta(days=1))
        stage, due = schedule({"stage": "x", "due_on": today - timedelta(days=1)},
                              today, True)
        self.assertEqual(stage, 1)

    def test_teacher_knowledge_bounded_json_parse(self):
        src = (ROOT / "teacher_knowledge.py").read_text()
        self.assertIn("len(entry['evidence'])<=200000", src)
        self.assertIn("len(r['payload'])>200000", src)
        mining = (ROOT / "misconception_mining.py").read_text()
        self.assertIn("len(r['evidence'])>200000", mining)


if __name__ == "__main__":
    unittest.main()
