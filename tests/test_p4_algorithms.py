"""Fixed local fixtures through the same Python checks as the practice editor."""

import json
from pathlib import Path
import unittest

from tests.test_oop_diagnostics import attempt
from tests.test_oop_tasks import TASKS as OOP

ASSETS = Path(__file__).resolve().parents[1] / "deploy/vercel"
PREFIX = "window.OOPTasks = window.OOPTasks.concat("
SOURCE = (ASSETS / "p4-algorithms.js").read_text("utf-8").strip()
TASKS = json.loads(SOURCE.split(PREFIX, 1)[1].removesuffix(");"))
REFERENCE = {
    "insertpasses": """
def rank_passes(entries):
    work = entries[:]
    passes = []
    for i in range(1, len(work)):
        pair = work[i]
        j = i
        while j > 0 and work[j - 1][0] > pair[0]:
            work[j] = work[j - 1]
            j -= 1
        work[j] = pair
        passes.append(work[:])
    return passes
""",
    "recursefind": """
class Search:
    def locate(self, values, target, low, high):
        if low > high:
            return -1
        mid = (low + high) // 2
        if values[mid] == target:
            return mid
        if values[mid] > target:
            return self.locate(values, target, low, mid - 1)
        return self.locate(values, target, mid + 1, high)
""",
    "unlink": """
def remove_first(data, links, head, free, target):
    prev = -1
    pos = head
    while pos != -1:
        if data[pos] == target:
            if prev == -1:
                head = links[pos]
            else:
                links[prev] = links[pos]
            links[pos] = free
            return head, pos
        prev, pos = pos, links[pos]
    return head, free
""",
    "treeinsert": """
def insert(keys, left, right, value):
    new = len(keys)
    if new:
        node = 0
        while True:
            if value == keys[node]:
                return -1
            branch = left if value < keys[node] else right
            if branch[node] == -1:
                branch[node] = new
                break
            node = branch[node]
    keys.append(value)
    left.append(-1)
    right.append(-1)
    return new
""",
    "collision": """
def reserve(slots, key):
    index = key % len(slots)
    for i in range(len(slots)):
        if slots[index] is None or slots[index] == key:
            slots[index] = key
            return index
        index = (index + 1) % len(slots)
    return -1
""",
    "readrecords": """
def copy_readings(source, target):
    written = skipped = 0
    while True:
        line = source.readline()
        if line == '':
            return written, skipped
        try:
            value = int(line)
        except ValueError:
            skipped += 1
            continue
        if 0 <= value <= 100:
            target.write(str(value) + '\\n')
            written += 1
        else:
            skipped += 1
"""
}


def run(task, source):
    return attempt(source, [case["code"] for case in task["tests"]])["rows"]


class AlgorithmTasks(unittest.TestCase):
    def test_preserve_existing_routes_and_use_checker(self):
        self.assertEqual([t["id"] for t in TASKS], list(REFERENCE))
        self.assertFalse(set(REFERENCE).intersection(t["id"] for t in OOP))
        for task in TASKS:
            with self.subTest(task=task["id"]):
                self.assertEqual(task["group"], "Algorithms and files")
                self.assertEqual(len(task["follow"]), 2)
                self.assertTrue(all(t["hint"] for t in task["tests"]))
                self.assertEqual(run(task, REFERENCE[task["id"]]), [{"ok": True}] * 5)
                self.assertFalse(all(r["ok"] for r in run(task, task["starter"])))

    def test_misconceptions_are_detected(self):
        changes = {
            "insertpasses": ("> pair[0]", ">= pair[0]", "Tie order"),
            "recursefind": ("self.locate(values,", "Search.locate(self, values,", "Right then left"),
            "unlink": ("links[pos] = free", "links[pos] = -1", "Middle node"),
            "treeinsert": ("return -1", "return node", "Repeated key"),
            "collision": ("slots[index] is None", "not slots[index]", "Zero key"),
            "readrecords": ("if line == '':", "if not line.strip():", "Blank line"),
        }
        for task in TASKS:
            with self.subTest(task=task["id"]):
                source = REFERENCE[task["id"]]
                before, after, label = changes[task["id"]]
                rows = run(task, source.replace(before, after))
                row = rows[[t["name"] for t in task["tests"]].index(label)]
                self.assertFalse(row["ok"])
                self.assertTrue(row.get("evidence") or row.get("message"))
