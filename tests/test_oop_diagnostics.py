"""Exercise the browser checker with local examples, through its JSON boundary."""

import ast
import json
from pathlib import Path
import unittest

from tests.test_oop_tasks import SOLUTIONS, TASKS


CHECKER = Path(__file__).resolve().parents[1] / "deploy/vercel/oop-check.py"
TREE = ast.parse(CHECKER.read_text(encoding="utf-8"))
# Pyodide returns the value of the last expression. Capture the same string.
TREE.body[-1] = ast.Assign([ast.Name("result", ast.Store())], TREE.body[-1].value)
RUNTIME = compile(ast.fix_missing_locations(TREE), str(CHECKER), "exec")
TASK = {task["id"]: task for task in TASKS}


def attempt(source, checks):
    scope = {"_payload": json.dumps(dict(source=source, tests=checks))}
    exec(RUNTIME, scope)
    return json.loads(scope["result"])


def rows(key, source):
    return attempt(source, [c["code"] for c in TASK[key]["tests"]])["rows"]


class Diagnostics(unittest.TestCase):
    def test_type_builtin_and_user_method_are_distinct(self):
        result = attempt("class Lamp:\n    def Type(self):\n        return 'LED'\nprint(type(3) is int, Lamp().Type())", [])
        self.assertEqual(result["output"], "True LED\n")
        self.assertIn("NameError", attempt("Type(3)", [])["message"])

    def test_syntax_trace_shows_the_current_line_and_caret_without_host_frames(self):
        source = "class Book:\r\n    def get_title(self)\r\n        pass\r\n"
        result = attempt(source, [])
        self.assertEqual(result["line"], 2)
        lines = result["trace"].splitlines()
        self.assertEqual(lines[:2], ['  File "solution.py", line 2', '    def get_title(self)'])
        self.assertEqual(lines[2], ' ' * len(lines[1]) + '^')
        self.assertEqual(lines[3], result["message"])
        self.assertTrue(lines[3].startswith("SyntaxError:"))
        self.assertNotIn("trace", attempt("import os", []))

    def test_runtime_trace_preserves_order_output_and_the_innermost_line(self):
        source = "def divide(n):\n    return 4 / n\n\ndef run():\n    divide(0)\nprint('start')\nrun()"
        result = attempt(source, [])
        self.assertEqual(result["output"], "start\n")
        self.assertEqual(result["line"], 2)
        self.assertEqual(result["trace"].splitlines(), [
            "Traceback (most recent call last):",
            '  File "solution.py", line 7, in <module>',
            "    run()",
            '  File "solution.py", line 5, in run',
            "    divide(0)",
            '  File "solution.py", line 2, in divide',
            "    return 4 / n",
            "ZeroDivisionError: division by zero",
        ])

    def test_checker_calls_hide_arguments_locals_and_non_solution_frames(self):
        source = "def inner(value):\n    raise ValueError(value)\ndef outer(x):\n    inner(x)"
        result = attempt(source, ["assert outer('test-only-value') == 1", "assert 1 == 2"])
        failed, assertion = result["rows"]
        self.assertFalse(failed["ok"])
        self.assertEqual(failed["line"], 2)
        self.assertEqual(failed["trace"].count('File "solution.py"'), 2)
        self.assertIn('line 4, in outer', failed["trace"])
        self.assertIn('line 2, in inner', failed["trace"])
        self.assertNotIn("trace", assertion)
        for private in ("checks.py", "test-only-value", "oop-check.py", "_checked_", "exec("):
            self.assertNotIn(private, json.dumps(failed))

    def test_error_reporting_does_not_invoke_student_formatters_or_emit_markup(self):
        source = """\
class Failure(Exception):
    def __str__(self):
        print("called str")
        return "unexpected"
    def __repr__(self):
        print("called repr")
        return "unexpected"
"""
        for line in ["raise Failure()", "raise ValueError(Failure())", "raise ValueError('<b>oops</b>')"]:
            with self.subTest(line=line):
                result = attempt(source + line, [])
                self.assertEqual(result["output"], "")
                self.assertNotIn("<b>", json.dumps(result))
                self.assertIn('File "solution.py"', result["trace"])

    def test_long_lines_and_deep_calls_are_bounded(self):
        long_line = "x = '" + "x" * 8000 + "' +"
        syntax = attempt(long_line, [])
        self.assertIn("^", syntax["trace"])
        self.assertLess(len(syntax["trace"]), 550)
        recursive = attempt("def f(n):\n    if n:\n        return f(n - 1)\n    return 1 / n\nf(50)", [])
        self.assertEqual(recursive["line"], 4)
        self.assertEqual(recursive["trace"].count('File "solution.py"'), 5)
        self.assertIn("earlier calls omitted", recursive["trace"])
        self.assertLessEqual(len(recursive["trace"]), 1800)
        self.assertTrue(recursive["trace"].endswith(recursive["message"]))

    def test_every_reference_passes_without_publishing_any_observed_values(self):
        for key, source in SOLUTIONS.items():
            with self.subTest(task=key):
                self.assertEqual(rows(key, source), [{"ok": True}] * len(TASK[key]["tests"]))
                failures = rows(key, TASK[key]["starter"])
                self.assertTrue(all(not row["ok"] for row in failures))
                for row in failures:
                    if row["message"].startswith("AssertionError"):
                        self.assertEqual(set(row["evidence"]) - {"setup"}, {"call", "expected", "actual"})
                        setup = row["evidence"].get("setup", "")
                        self.assertNotIn("assert ", setup)
                        self.assertLessEqual(len(setup), 320)
                        self.assertLessEqual(len(setup.splitlines()), 8)

    def test_getter_and_guard_report_the_value_even_when_comparison_is_skipped(self):
        source = SOLUTIONS["constructor"].replace("return self.__title", "print(self.__title)")
        source = source.replace("return self.__year", "return str(self.__year)")
        _, title, year, pair, _ = rows("constructor", source)
        self.assertEqual(title["evidence"], {
            "call": "book.get_title()", "expected": "'An Ocean of Stars'", "actual": "None",
            "setup": "book = Book('An Ocean of Stars', 2019)"})
        self.assertIn("def get_title", source.splitlines()[title["line"] - 1])
        self.assertEqual(year["evidence"], {
            "call": "book.get_year()", "expected": "1984", "actual": "'1984'",
            "setup": "book = Book('Street Trees', 1984)"})
        self.assertIn("def get_year", source.splitlines()[year["line"] - 1])
        self.assertEqual(pair["evidence"]["actual"], "(None, '2008')")
        self.assertIsNone(pair["line"])

    def test_boundary_and_identity_checks(self):
        source = SOLUTIONS["setter"].replace("0 <= page", "0 < page")
        edge = rows("setter", source)[2]
        self.assertEqual(edge["evidence"], {
            "call": "log.set_page(0)", "expected": "True", "actual": "False",
            "setup": "log = ReadingLog(16)\nlog.set_page(16)\nlog.get_page()"})
        self.assertIn("def set_page", source.splitlines()[edge["line"] - 1])
        source = SOLUTIONS["collection"].replace("> best", ">= best")
        tie = rows("collection", source)[2]
        self.assertEqual(tie["evidence"]["expected"], "first")
        self.assertEqual(tie["evidence"]["actual"], "other")
        self.assertIn("def newest", source.splitlines()[tie["line"] - 1])

    def test_setup_keeps_the_first_read_that_triggers_a_stale_result(self):
        source = SOLUTIONS["aggregation"].replace(
            "self.__articles = []", "self.__articles = []\n        self.cached = None"
        ).replace("total = 0", "if self.cached is not None:\n            return self.cached\n        total = 0"
        ).replace("return total", "self.cached = total\n        return total")
        data = rows("aggregation", source)[3]["evidence"]
        self.assertIn("group.total_minutes()\nstory.set_minutes(3)", data["setup"])
        self.assertEqual((data["actual"], data["expected"]), ("15", "9"))

    def test_previous_rejected_setter_is_visible_without_assertions_or_learner_data(self):
        source = SOLUTIONS["setter"].replace("return False", "self.__page = -328\n        return False")
        failure = rows("setter", source)[3]["evidence"]
        self.assertEqual(failure["setup"], "log = ReadingLog(22)\nlog.set_page(8)\nlog.set_page(-1)")
        self.assertEqual(failure["call"], "log.get_page()")
        self.assertEqual(failure["actual"], "-328")
        self.assertEqual(failure["expected"], "8")
        complex_case = rows("polymorphism", SOLUTIONS["polymorphism"].replace(
            "total += loan.fee(days)", "total += 0"))[-1]
        self.assertNotIn("setup", complex_case["evidence"])

    def test_side_effects_are_never_replayed_and_short_circuiting_is_preserved(self):
        source = """\
def save(value):
    print(value)
    return value
"""
        result = attempt(source, ['assert save(1) == 1 and save(2) == 3 and save(4) == 4, "Check"'])
        self.assertEqual(result["output"], "1\n2\n")
        self.assertEqual(result["rows"][0]["evidence"], {
            "call": "save(2)", "expected": "3", "actual": "2"})

    def test_student_exceptions_and_unrelated_conditions_do_not_fabricate_evidence(self):
        source = "def run():\n    assert False, 'Try again'\n"
        result = attempt(source, ["assert run() == 1", "assert 1 == 1 and 4 < 2"])
        self.assertEqual(result["rows"][0]["line"], 2)
        self.assertEqual(result["rows"][0]["message"], "AssertionError: Try again")
        for row in result["rows"]:
            self.assertNotIn("evidence", row)
        syntax = attempt("class MissingColon\n    pass", [])
        self.assertEqual(syntax["line"], 1)
        self.assertNotIn("evidence", syntax)

    def test_formatting_is_bounded_and_never_calls_user_repr(self):
        source = """\
class Mystery:
    def __repr__(self):
        print('repr called')
        raise ValueError('unexpected')

def values():
    loop = []
    loop.append(loop)
    return [Mystery(), loop, 'a' * 2000, 10 ** 5000]
"""
        result = attempt(source, ["assert values() == []", "assert 10 ** 5000 == 0"])
        self.assertEqual(result["output"], "")
        self.assertIn("A different object", result["rows"][0]["evidence"]["actual"])
        for row in result["rows"]:
            for field in row["evidence"].values():
                self.assertIsInstance(field, str)
                self.assertLessEqual(len(field), 96)
