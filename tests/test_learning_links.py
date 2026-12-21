"""Link contracts and optional local question/mark-scheme checks.

Set SCHOOL_TEST_9618_CATALOG to a local catalog.sqlite3 for the corpus audit.
The audit reads only the Paper 1 and 2 rows in the questions table.
"""
from collections import defaultdict
from contextlib import closing
import os
from pathlib import Path
import re
import sqlite3
import unittest

from daily_items import TOPICS
from learning_links import FAMILY, FOCUS, LINKS, CHAPTERS
from study_map import RELATED


PROGRAMMING = {
    "Linked list", "Circular queue", "Stack", "Stepwise refinement", "Arrays", "Files",
    "Records", "Constructs and loops", "Abstraction", "Decomposition", "Meaningful identifiers",
    "Algorithm definition",
}
CATALOG = os.getenv("SCHOOL_TEST_9618_CATALOG")


def labels(scope):
    """Expand the short labels, e.g. (b)(ii)–(iii)、(c) or (a)–(d)."""
    for segment in scope.split("、"):
        first, _, last = segment.partition("–")
        start = re.findall(r"\(([a-z]+)\)", first)
        if not last:
            yield "".join(f"({s})" for s in start)
            continue
        options = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"] if len(start) == 2 else list("abcdefgh")
        low, high = options.index(start[-1]), options.index(last.strip("()"))
        if high <= low:
            raise ValueError("Subpart range out of order")
        prefix = f"({start[0]})" if len(start) == 2 else ""
        for sub in options[low:high+1]:
            yield f"{prefix}({sub})"


class LinkTest(unittest.TestCase):
    def test_contract_and_paper_boundaries(self):
        self.assertEqual(set(LINKS), set(CHAPTERS))
        self.assertEqual(set(CHAPTERS.values()),set(range(1,13)))
        self.assertEqual({k for k,v in CHAPTERS.items() if v in (1,9,10)},set(TOPICS) | PROGRAMMING)
        for key,(related,explanation) in RELATED.items():
            self.assertTrue(LINKS[key] and LINKS[related] and explanation)
            self.assertNotEqual(key,related)
        self.assertEqual(LINKS["Algorithm definition"], ())
        self.assertEqual(set(FOCUS), {(t,q) for t,qs in LINKS.items() for q in qs})
        for topic, group in LINKS.items():
            self.assertIsInstance(group, tuple)
            if topic != "Algorithm definition":
                self.assertGreaterEqual(len(group), 2)
            paper = 1 if CHAPTERS[topic]<=8 else 2
            self.assertEqual(len({FAMILY.get(q,q) for q in group}), len(group))
            for qid in group:
                self.assertRegex(qid, rf"^9618_[sw][0-9]{{2}}_{paper}[123]_q[1-9][0-9]?$")
                note = FOCUS[topic,qid]
                self.assertLessEqual(len(note), 60)
                scope, skill = note.split(" · ")
                self.assertTrue(scope == "Full question" or scope.startswith("("))
                self.assertRegex(skill, r"[A-Za-z]{2,}")
                self.assertNotRegex(skill, r"[\u4e00-\u9fff]")
                self.assertNotRegex(skill, r"(?i)[0-9=<>→]|\b(?:answers?|hints?|solutions?)\b|答案|提示|解法")

    def test_focus_changes_with_topic(self):
        qid = "9618_s25_12_q2"
        self.assertEqual(FOCUS["数制与单位",qid].split()[0], "(a)、(c)")
        self.assertEqual(FOCUS["补码运算",qid].split()[0], "(b)(i)–(ii)")
        self.assertEqual(FOCUS["Circular queue","9618_s26_21_q7"].split()[0], "(b)(i)–(iii)、(c)")
        self.assertTrue(FOCUS["Records","9618_s26_21_q9"].startswith("(c)"))
        self.assertTrue(FOCUS["Arrays","9618_s26_21_q9"].startswith("(a)–(b)"))
        # The file-search problem itself does not test the choice of loop.
        self.assertNotIn("9618_s22_21_q5", LINKS["Constructs and loops"])

    def test_seen_siblings_collapse_to_one_recommendation(self):
        targets = {qid for topic,qid in FOCUS}
        for qid, representative in FAMILY.items():
            self.assertEqual(FAMILY[representative], representative)
            self.assertIn(representative, targets)
            if qid != representative:
                self.assertNotIn(qid, targets)
        self.assertEqual(FAMILY["9618_s21_23_q6"], "9618_s21_21_q6")
        self.assertEqual(FAMILY["9618_w22_21_q2"], "9618_s26_22_q2")
        self.assertEqual(FAMILY["9618_w25_23_q2"], "9618_s24_23_q2")


@unittest.skipUnless(CATALOG, "Requires the optional local 9618 question catalog")
class CatalogTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if str(CATALOG).startswith(("//", "\\\\")):
            raise ValueError("The catalog must be a local file")
        uri = Path(CATALOG).resolve(strict=True).as_uri() + "?mode=ro&immutable=1"
        with closing(sqlite3.connect(uri, uri=True)) as db:
            db.execute("PRAGMA query_only=ON")
            db.row_factory = sqlite3.Row
            cls.bank = {r["id"]:r for r in db.execute(
                "SELECT id, paper, max_marks, prompt, rubric FROM questions WHERE paper IN (1,2)")}

    def test_subparts_in_papers_and_mark_schemes(self):
        self.assertFalse(set(FAMILY) - self.bank.keys())
        for (topic, qid), focus in FOCUS.items():
            with self.subTest(topic=topic, question=qid):
                row = self.bank[qid]
                self.assertEqual(row["paper"], 1 if CHAPTERS[topic]<=8 else 2)
                self.assertGreater(row["max_marks"], 0)
                prompt = re.sub(r"\s+", "", row["prompt"])
                rubric = re.sub(r"\s+", "", row["rubric"])
                self.assertTrue(prompt and rubric)
                scope = focus.split(" · ")[0]
                if scope == "Full question":
                    self.assertNotIn("(a)", prompt)
                    continue
                parts = list(labels(scope))
                self.assertTrue(parts)
                for part in parts:
                    # The question can interleave prose between (a) and (i).
                    for label in re.findall(r"\([a-z]+\)", part):
                        self.assertTrue(label in prompt, f"Missing paper label {label}")
                    key = qid.split("_q")[-1] + part
                    self.assertTrue(key in rubric, f"Missing marking label {key}")

    def test_identical_siblings_do_not_escape_families(self):
        groups = defaultdict(list)
        for qid, row in self.bank.items():
            groups["".join(row["prompt"].split()).casefold()].append(qid)
        targets = {qid for topic,qid in FOCUS}
        for group in groups.values():
            if targets.intersection(group):
                self.assertEqual(len({FAMILY.get(q,q) for q in group}), 1, group)
