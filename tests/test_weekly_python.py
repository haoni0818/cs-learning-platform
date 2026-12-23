"""Run the published Python checks against fixed teaching examples only."""
import json
from pathlib import Path
import subprocess
import unittest

from tests.test_oop_diagnostics import attempt
from tests.test_oop_tasks import SOLUTIONS as ORIGINAL

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    **ORIGINAL,
    "bookmark": """\
def set_page(self, page):
    if 0 <= page <= self.pages:
        self.page = page
        return True
    return False
""",
    "counter": """\
class Counter:
    def __init__(self):
        self.value = 0

    def add(self, n):
        self.value += n

a, b = Counter(), Counter()
a.add(3)
print(a.value, b.value)
""",
    "queue": """\
class PrintQueue:
    def __init__(self, size):
        self.jobs = [None] * size
        self.front = 0
        self.count = 0

    def put(self, job):
        if self.count == len(self.jobs):
            return False
        rear = (self.front + self.count) % len(self.jobs)
        self.jobs[rear] = job
        self.count += 1
        return True

    def take(self):
        if self.count == 0:
            return None
        job = self.jobs[self.front]
        self.front = (self.front + 1) % len(self.jobs)
        self.count -= 1
        return job
""",
    "stack": """\
class Stack:
    def __init__(self, size):
        self.size = size
        self.items = []

    def push(self, item):
        if len(self.items) == self.size:
            return False
        self.items.append(item)
        return True

    def pop(self):
        return self.items.pop() if self.items else None

    def peek(self):
        return self.items[-1] if self.items else None
""",
    "walk": """\
def traverse(data, link, head):
    out = []
    while head != -1:
        out.append(data[head])
        head = link[head]
    return out
""",
    "binary": """\
def search(values, target):
    low, high = 0, len(values) - 1
    visited = []
    while low <= high:
        mid = (low + high) // 2
        visited.append(mid)
        if target == values[mid]:
            return mid, visited
        if target < values[mid]:
            high = mid - 1
        else:
            low = mid + 1
    return -1, visited
""",
    "recursive": """\
def total(n, start):
    if n == 0:
        return start
    return n + total(n - 1, start)
""",
}


def published():
    js = """
    global.window={};
    for(const name of ['oop-tasks','weekly-python'])require('./deploy/vercel/'+name+'.js');
    const p=window.WeeklyPython;
    console.log(JSON.stringify(Object.fromEntries(p.tasks.map(t=>[t.id,{
      code:p.checks(t,t.starter),plain:p.checks(t,'class ReadingLog:'),starter:t.starter,
      names:t.tests.map(c=>c.name)
    }]))));
    """
    return json.loads(subprocess.check_output(["node", "-e", js], cwd=ROOT))


class WeeklyPython(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tasks = published()

    def test_every_exercise_has_working_and_incomplete_examples(self):
        self.assertEqual(set(self.tasks), set(SOURCES))
        for key, task in self.tasks.items():
            with self.subTest(key=key):
                passed = attempt(SOURCES[key], task["code"])
                self.assertEqual(passed["rows"], [{"ok": True}] * 5, passed)
                if key == "counter":
                    self.assertEqual(passed["output"], "3 0\n")
                result = attempt(task["starter"], task["code"])
                self.assertTrue(any(not row["ok"] for row in result["rows"]))

    def test_legacy_method_accepts_the_whole_class_too(self):
        source = """\
class ReadingLog:
    def __init__(self, pages):
        self.pages = pages
        self.page = 0

    def set_page(self, page):
        if page < 0 or page > self.pages:
            return False
        self.page = page
        return True
"""
        rows = attempt(source, self.tasks["bookmark"]["plain"])["rows"]
        self.assertEqual(rows, [{"ok": True}] * 5)

    def test_common_mistakes_produce_specific_evidence(self):
        cases = [
            ("bookmark", "0 <= page", "0 < page", "Move back to zero"),
            ("counter", "self.value += n", "self.value = n", "Several updates"),
            ("stack", "self.items[-1]", "self.items.pop()", "Peek twice"),
            ("queue", "(self.front + self.count) % len(self.jobs)",
             "self.front + self.count\n        if rear >= len(self.jobs):\n            return False",
             "Reuse the first slot"),
            ("binary", "low <= high", "low < high", "First element and final interval"),
            ("walk", "out.append(data[head])", "out.append(head)", "Follow the links"),
            ("recursive", "return start", "return 0", "Base case"),
        ]
        for key, before, after, name in cases:
            with self.subTest(key=key):
                task = self.tasks[key]
                wrong = SOURCES[key].replace(before, after)
                rows = attempt(wrong, task["code"])["rows"]
                failed = rows[task["names"].index(name)]
                self.assertFalse(failed["ok"])
                evidence = failed["evidence"]
                self.assertNotEqual(evidence["expected"], evidence["actual"])
                if key == "queue":
                    self.assertEqual(sum(row["ok"] for row in rows), 4)
                    self.assertEqual(evidence["call"], "q.put(14)")
                    self.assertEqual(evidence["expected"], "True")
                    self.assertEqual(evidence["actual"], "False")
