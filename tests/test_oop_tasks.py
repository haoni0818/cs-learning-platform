"""Check the authored Paper 4 exercises with fixed local examples only."""

import ast
import json
from pathlib import Path
import unittest


SOURCE = Path(__file__).resolve().parents[1] / "deploy/vercel/oop-tasks.js"
PREFIX = "window.OOPTasks = "
DATA = SOURCE.read_text(encoding="utf-8").strip()
TASKS = json.loads(DATA.removeprefix(PREFIX).removesuffix(";"))

# These solutions belong to the test suite and stay out of the browser bundle.
SOLUTIONS = {
    "constructor": """\
class Book:
    def __init__(self, title, year):
        self.__title = title
        self.__year = year

    def get_title(self):
        return self.__title

    def get_year(self):
        return self.__year

    def label(self):
        return f"{self.__title} ({self.__year})"
""",
    "setter": """\
class ReadingLog:
    def __init__(self, pages):
        self.__pages = pages
        self.__page = 0

    def get_page(self):
        return self.__page

    def set_page(self, page):
        if 0 <= page <= self.__pages:
            self.__page = page
            return True
        return False

    def pages_left(self):
        return self.__pages - self.__page
""",
    "collection": """\
class Issue:
    def __init__(self, year):
        self.__year = year

    def get_year(self):
        return self.__year


def count_since(issues, year):
    count = 0
    for issue in issues:
        if issue.get_year() >= year:
            count += 1
    return count


def newest(issues):
    best = None
    for issue in issues:
        if best is None or issue.get_year() > best.get_year():
            best = issue
    return best
""",
    "aggregation": """\
class Article:
    def __init__(self, minutes):
        self.__minutes = minutes

    def get_minutes(self):
        return self.__minutes

    def set_minutes(self, minutes):
        self.__minutes = minutes


class ReadingList:
    def __init__(self):
        self.__articles = []

    def add(self, article):
        self.__articles.append(article)

    def at(self, index):
        return self.__articles[index]

    def total_minutes(self):
        total = 0
        for article in self.__articles:
            total += article.get_minutes()
        return total
""",
    "inheritance": """\
class LibraryItem:
    def __init__(self, code):
        self.__code = code

    def get_code(self):
        return self.__code


class EBook(LibraryItem):
    def __init__(self, code, size_kb):
        super().__init__(code)
        self.__size_kb = size_kb

    def get_size_kb(self):
        return self.__size_kb

    def fits(self, free_kb):
        return self.__size_kb <= free_kb
""",
    "polymorphism": """\
class Loan:
    def fee(self, days):
        return 4 * days


class StudentLoan(Loan):
    def fee(self, days):
        return super().fee(max(0, days - 2))


class StaffLoan(Loan):
    def fee(self, days):
        return min(30, super().fee(days))


def total_fees(loans, days):
    total = 0
    for loan in loans:
        total += loan.fee(days)
    return total
""",
}


def namespace(source):
    scope = {"__name__": "__main__"}
    exec(compile(source, "<exercise>", "exec", optimize=0), scope)
    return scope


def check_code(test):
    return compile(test["code"], test["name"], "exec", optimize=0)


class OOPTasks(unittest.TestCase):
    def test_exercise_contract(self):
        self.assertTrue(DATA.startswith(PREFIX) and DATA.endswith(";"))
        self.assertEqual([task["id"] for task in TASKS], list(SOLUTIONS))
        for task in TASKS:
            with self.subTest(task=task["id"]):
                self.assertEqual(set(task), {
                    "id", "title", "skill", "brief", "requirements",
                    "starter", "hint", "example", "tests",
                })
                self.assertIn("# TODO", task["starter"])
                self.assertIn("pass", task["starter"])
                self.assertTrue(task["requirements"])
                self.assertTrue(3 <= len(task["tests"]) <= 5)
                self.assertEqual(len({t["name"] for t in task["tests"]}), len(task["tests"]))
                for test in task["tests"]:
                    self.assertEqual(set(test), {"name", "code", "hint"})
                    self.assertTrue(all(value.strip() for value in test.values()))
                    assertions = [n for n in ast.walk(ast.parse(test["code"])) if isinstance(n, ast.Assert)]
                    self.assertTrue(assertions)
                    self.assertTrue(all(n.msg is not None for n in assertions))

    def test_reference_passes_every_check_independently(self):
        for task in TASKS:
            for test in task["tests"]:
                with self.subTest(task=task["id"], check=test["name"]):
                    exec(check_code(test), namespace(SOLUTIONS[task["id"]]))

    def test_starters_receive_no_marks(self):
        for task in TASKS:
            for test in task["tests"]:
                with self.subTest(task=task["id"], check=test["name"]):
                    scope = namespace(task["starter"])
                    with self.assertRaises((AssertionError, AttributeError)):
                        exec(check_code(test), scope)

    def test_examples_show_actual_results(self):
        for task in TASKS:
            scope = namespace(SOLUTIONS[task["id"]])
            for line in task["example"].splitlines():
                with self.subTest(task=task["id"], line=line):
                    expression, marker, value = line.partition("#")
                    if marker:
                        self.assertEqual(eval(expression.strip(), scope), ast.literal_eval(value.strip()))
                    else:
                        exec(expression, scope)

    def test_only_the_targeted_mark_is_lost(self):
        cases = (
            ("constructor", "__title", "_title", "Private fields"),
            ("setter", "0 <= page", "0 < page", "Both endpoints"),
            ("collection", "> best", ">= best", "First in a tie"),
            ("inheritance", "super().__init__(code)", "LibraryItem.__init__(self, code)", "Parent constructor"),
            ("polymorphism", "loan.fee(days)", "loan.fee(days) if type(loan) in (Loan, StaffLoan, StudentLoan) else 0", "New loan type"),
        )
        for key, old, new, expected in cases:
            with self.subTest(task=key):
                task = next(t for t in TASKS if t["id"] == key)
                code = SOLUTIONS[key].replace(old, new)
                failures = []
                for test in task["tests"]:
                    try:
                        exec(check_code(test), namespace(code))
                    except AssertionError:
                        failures.append(test["name"])
                self.assertEqual(failures, [expected])


if __name__ == "__main__":
    unittest.main()
