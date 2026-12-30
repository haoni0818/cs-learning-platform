"""Patrol 2026-12-31 00:25 regression tests (Python fix batch).

Malformed-data guards: duplicate JSON keys at the demo/practice/teacher
entries (matching the production RequestLimits guard), duplicate or
unhashable question IDs in the eval loaders, unhashable due-queue kinds,
unguarded jsonb mark casts in Student Memory retrieval, and unvalidated
CS_DESKTOP_VIEWS shape in the desktop preview. Also covered: duplicate
keys in eval outcome rows and the teacher-assist web config shape.
"""
import ast
import asyncio
import json
import re
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock
from uuid import uuid4

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


def _extract(path, name, namespace):
    """Exec one top-level function without importing its module's deps."""
    tree = ast.parse((ROOT / path).read_text("utf8"))
    node = next(n for n in tree.body
                if isinstance(n, ast.FunctionDef) and n.name == name)
    exec(compile(ast.Module(body=[node], type_ignores=[]), path, "exec"),
         namespace)
    return namespace[name]


class DuplicateJsonKeysAtEntries(unittest.TestCase):
    def test_server_helper_rejects_duplicates(self):
        import server
        with self.assertRaises(ValueError):
            server._loads_no_duplicates(b'{"score":0,"score":5}')
        with self.assertRaises(ValueError):
            server._loads_no_duplicates(b'{"a":{"b":1,"\\u0062":2}}')
        self.assertEqual(server._loads_no_duplicates(b'{"a":1,"b":2}'),
                         {"a": 1, "b": 2})
        source = (ROOT / "server.py").read_text("utf8")
        self.assertIn("d=_loads_no_duplicates(self.rfile.read(n))", source)

    def test_practice_and_teacher_helpers_reject_duplicates(self):
        for path in ("scripts/practice_server.py", "scripts/teacher_assist.py"):
            loads = _extract(path, "_loads_no_duplicates", {"json": json})
            with self.assertRaises(ValueError, msg=path):
                loads('{"ticket":"a","ticket":"b"}')
            with self.assertRaises(ValueError, msg=path):
                loads('[{"x":1,"x":2}]')
            self.assertEqual(loads('{"x":1}'), {"x": 1}, path)
            source = (ROOT / path).read_text("utf8")
            # Every JSON entry in the file goes through the guard: the
            # only bare json.loads left is inside the helper itself.
            self.assertEqual(source.count("json.loads("), 1, path)

    def test_teacher_assets_config_shape_is_value_error(self):
        source = (ROOT / "scripts/teacher_assist.py").read_text("utf8")
        self.assertIn("not isinstance(data, dict)", source)
        self.assertIn("not isinstance(data['key'], str)", source)


class EvalLoaders(unittest.TestCase):
    def _files(self, td, questions, cases):
        q, c = Path(td) / "q.json", Path(td) / "c.jsonl"
        q.write_text(questions if isinstance(questions, str)
                     else json.dumps(questions), encoding="utf8")
        c.write_text(cases if isinstance(cases, str) else json.dumps(cases),
                     encoding="utf8")
        return c, q

    def test_assessment_duplicate_question_rejected(self):
        import assessment_eval
        case = {"id": "c1", "question_id": "q1", "answer": "a",
                "gold_source": "synthetic", "gold_score": 1, "group": "g"}
        dup = [{"id": "q1", "prompt": "p", "rubric": "r", "max_marks": 1},
               {"id": "q1", "prompt": "p2", "rubric": "r2", "max_marks": 5}]
        with tempfile.TemporaryDirectory() as td:
            c, q = self._files(td, dup, case)
            with self.assertRaisesRegex(ValueError, "duplicate question"):
                assessment_eval.load_cases(c, q)

    def test_assessment_unhashable_and_malformed_ids_are_value_error(self):
        import assessment_eval
        good_q = [{"id": "q1", "prompt": "p", "rubric": "r", "max_marks": 1}]
        base = {"id": "c1", "question_id": "q1", "answer": "a",
                "gold_source": "synthetic", "gold_score": 1, "group": "g"}
        with tempfile.TemporaryDirectory() as td:
            for questions, case in (
                    (good_q, {**base, "question_id": ["q1"]}),
                    (good_q, {**base, "question_id": {"id": "q1"}}),
                    ([{"id": ["q1"], "prompt": "p", "rubric": "r",
                       "max_marks": 1}], base),
                    ({"q1": good_q[0]}, base),
                    ([{"id": "q1", "prompt": "p", "rubric": "r",
                       "max_marks": "1"}], base),
                    (good_q, '{"id":"c1","question_id":"q1","answer":"a",'
                             '"gold_source":"synthetic","gold_score":0,'
                             '"gold_score":1,"group":"g"}')):
                c, q = self._files(td, questions, case)
                with self.assertRaises(ValueError, msg=repr((questions, case))):
                    assessment_eval.load_cases(c, q)
            c, q = self._files(td, good_q, base)
            self.assertEqual(len(assessment_eval.load_cases(c, q)), 1)

    def test_tutor_duplicate_question_and_unhashable_id(self):
        import eval_harness
        case = {"id": "c1", "question_id": "q1", "group": "g", "message": "m",
                "history": [], "criteria": "c", "must_contain": [],
                "must_not_contain": []}
        with tempfile.TemporaryDirectory() as td:
            q = Path(td) / "q.json"
            c = Path(td) / "c.jsonl"
            c.write_text(json.dumps(case), encoding="utf8")
            q.write_text(json.dumps(
                [{"id": "q1", "prompt": "p", "max_marks": 1},
                 {"id": "q1", "prompt": "p2", "max_marks": 2}]), encoding="utf8")
            with mock.patch.object(eval_harness, "QUESTIONS", q):
                with self.assertRaisesRegex(ValueError, "duplicate question"):
                    eval_harness.load_tutor_cases(c)
                q.write_text(json.dumps(
                    [{"id": "q1", "prompt": "p", "max_marks": 1}]), encoding="utf8")
                self.assertEqual(len(eval_harness.load_tutor_cases(c)), 1)
                for bad in ({**case, "question_id": ["q1"]}, 42, "text"):
                    c.write_text(json.dumps(bad), encoding="utf8")
                    with self.assertRaises(ValueError, msg=repr(bad)):
                        eval_harness.load_tutor_cases(c)

    def test_eval_outcomes_duplicate_keys_rejected(self):
        import eval_outcomes
        with self.assertRaises(ValueError):
            eval_outcomes._loads_no_duplicates(
                '{"episode_id":"e1","post_score":0,"post_score":3}')
        self.assertEqual(eval_outcomes._loads_no_duplicates('{"a":1}'),
                         {"a": 1})


class DueQueueKind(unittest.TestCase):
    def test_unhashable_kind_is_value_error(self):
        import due_queue
        for kind in (["mistake"], {"kind": "mistake"}):
            with self.assertRaisesRegex(ValueError, "kind"):
                due_queue.plan(
                    [{"kind": kind, "due_on": date(2026, 12, 31), "id": 1}],
                    date(2026, 12, 31))

    def test_non_iterable_items_and_unknown_kind_still_value_error(self):
        import due_queue
        with self.assertRaises(ValueError):
            due_queue.plan(None, date(2026, 12, 31))
        with self.assertRaisesRegex(ValueError, "kind"):
            due_queue.plan(
                [{"kind": "other", "due_on": date(2026, 12, 31), "id": 1}],
                date(2026, 12, 31))
        result = due_queue.plan(
            [{"kind": "mistake", "due_on": date(2026, 12, 31), "id": 1}],
            date(2026, 12, 31))
        self.assertEqual(len(result["today"]), 1)


class MemoryMarkCastGuard(unittest.TestCase):
    def test_marks_query_guards_casts_like_student_path(self):
        import student_memory_exchange as exchange
        queries = []

        class FakeConn:
            async def fetch(self, sql, *args):
                queries.append(sql)
                return []

        result = asyncio.run(exchange.memory_context(
            FakeConn(), str(uuid4()), str(uuid4()), "9618_s22_13_q1"))
        self.assertEqual(result["reviewed_marks"], [])
        self.assertEqual(len(queries), 1)
        # Corrupt legacy marks must be filtered by the digit/range CASE
        # before any ::int cast can raise (mirrors student_path.MEMORY).
        self.assertIn("CASE WHEN evidence->>'awarded_marks' ~ '^[0-9]{1,3}$'",
                      queries[0])
        self.assertIn("evidence->>'max_marks' ~ '^[0-9]{1,3}$'", queries[0])
        self.assertIn("ELSE false END", queries[0])


class DesktopViewsShape(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parse = staticmethod(_extract(
            "desktop/preview.py", "_parse_views", {"json": json, "re": re}))

    def test_valid_views_parse(self):
        key = "A" * 43
        names, slots, credentials = self.parse(json.dumps(
            {"student": ["t1", "s1", "Label", key],
             "a" * 32: ["t1", "s2", "Other", "B" * 43]}))
        self.assertEqual(names, {("t1", "s1"): "Label", ("t1", "s2"): "Other"})
        self.assertEqual(slots[("t1", "s2")], "a" * 32)
        self.assertEqual(credentials["student"], ("Bearer " + key).encode())
        self.assertEqual(self.parse("{}"), ({}, {}, {}))

    def test_malformed_views_are_clear_runtime_error(self):
        key = "A" * 43
        bad = [
            "[]", '"text"', "42", "{broken",
            '{"student":"abc"}',
            '{"student":["t","s","L"]}',
            '{"student":["t","s","L","' + key + '","extra"]}',
            '{"student":[1,"s","L","' + key + '"]}',
            '{"student":[["t"],"s","L","' + key + '"]}',
            '{"student":["","s","L","' + key + '"]}',
            '{"student":["t","s",123,"' + key + '"]}',
            '{"student":["t","s","L",123]}',
            '{"student":["t","s","L","short"]}',
            '{"teacher":["t","s","L","' + key + '"]}',
            # Duplicate slot key must not silently keep the last credential.
            '{"student":["t","s","L","' + key + '"],'
            '"student":["t","s2","L2","' + "B" * 43 + '"]}',
            # Duplicate (tenant, subject) must not silently overwrite.
            json.dumps({"a" * 32: ["t", "s", "L", key],
                        "b" * 32: ["t", "s", "L2", "B" * 43]}),
        ]
        for raw in bad:
            with self.assertRaisesRegex(RuntimeError, "Invalid local student view",
                                        msg=raw):
                self.parse(raw)


if __name__ == "__main__":
    unittest.main()
