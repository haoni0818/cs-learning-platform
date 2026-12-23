"""Representative programming mistakes using only the public exercise fixtures."""

import unittest

if __package__:
    from .test_oop_tasks import SOLUTIONS, TASKS, check_code, namespace
else:
    from test_oop_tasks import SOLUTIONS, TASKS, check_code, namespace


def failures(key, source, tasks=TASKS):
    task = next(t for t in tasks if t["id"] == key)
    failed = []
    for check in task["tests"]:
        try:
            exec(check_code(check), namespace(source))
        except AssertionError:
            failed.append(check["name"])
    return failed


def mistakes():
    # A single shared label can be wrong even when the getters are correct.
    book = SOLUTIONS["constructor"].replace(
        "self.__year = year", "self.__year = year\n        Book.label_text = f'{title} ({year})'"
    ).replace('return f"{self.__title} ({self.__year})"', "return Book.label_text")
    yield "constructor", book, "Catalogue label"
    log = SOLUTIONS["setter"].replace("self.__page", "ReadingLog.__page")
    yield "setter", log.replace("ReadingLog.__pages", "self.__pages"), "Moving the bookmark"
    issues = SOLUTIONS["collection"].split("    best = None")[0]
    yield "collection", issues + "    return issues[1] if issues else None\n", "Newest object"
    group = SOLUTIONS["aggregation"].replace(
        "self.__articles = []", "self.__articles = []\n        self.cached = None"
    ).replace(
        "total = 0", "if self.cached is not None:\n            return self.cached\n        total = 0"
    ).replace("return total", "self.cached = total\n        return total")
    yield "aggregation", group, "Revised times"
    yield "inheritance", SOLUTIONS["inheritance"].replace(
        "self.__size_kb <= free_kb", "128 <= free_kb"
    ), "Space available"
    yield "polymorphism", SOLUTIONS["polymorphism"].replace(
        "return super().fee(max(0, days - 2))", "return min(30, super().fee(max(0, days - 2)))"
    ), "Student grace period"


class OOPBoundaries(unittest.TestCase):
    def test_each_misconception_has_a_specific_failing_check(self):
        for key, source, expected in mistakes():
            with self.subTest(task=key):
                self.assertEqual(failures(key, source), [expected])

    def test_alternative_correct_implementations(self):
        newest = SOLUTIONS["collection"].split("    best = None")[0]
        newest += "    return max(issues, key=Issue.get_year, default=None)\n"
        self.assertEqual(failures("collection", newest), [])
        book = SOLUTIONS["constructor"].replace(
            "class Book:", "class Book:\n    __slots__ = ('__title', '__year')"
        )
        self.assertEqual(failures("constructor", book), [])
