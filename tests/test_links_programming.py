"""Offline checks for the Chapter 11–12 practice map. No school data is required."""
from collections import defaultdict
from contextlib import closing
import json
import os
from pathlib import Path
import re
import sqlite3
import unittest

from links_programming import CHAPTERS, FAMILIES, TARGETS


CATALOG = os.getenv("SCHOOL_TEST_9618_CATALOG")
SELECTED = {qid for group in TARGETS.values() for qid, _ in group}
FAMILY = {qid: group[0] for group in FAMILIES for qid in group}


def parts(scope):
    """Expand the concise printed scope into the actual ordered mark-scheme labels."""
    for span in scope.split("、"):
        label, _, end = span.partition("–")
        match = re.fullmatch(r"\(([a-f])\)(?:\((i|ii|iii|iv|v)\))?", label)
        if not match:
            raise ValueError("Invalid scope")
        if not end:
            yield label
            continue
        outer, inner = match.groups()
        labels = ("i","ii","iii","iv","v") if inner else tuple("abcdef")
        start = labels.index(inner or outer)
        stop = labels.index(end.strip("()"))
        if end != f"({labels[stop]})" or stop <= start:
            raise ValueError("Invalid range")
        for suffix in labels[start:stop+1]:
            yield (f"({outer})" if inner else "") + f"({suffix})"


class ProgrammingLinks(unittest.TestCase):
    def test_unique_families_and_focus_contract(self):
        self.assertEqual(set(CHAPTERS), set(TARGETS))
        self.assertEqual(set(CHAPTERS.values()), {11,12})
        self.assertEqual(len(FAMILY), sum(map(len, FAMILIES)))
        for group in FAMILIES:
            self.assertGreaterEqual(len(group), 2)
            self.assertEqual(SELECTED.intersection(group), {group[0]})
        coverage = defaultdict(set)
        for chapter in (11,12):
            self.assertGreaterEqual(sum(v == chapter for v in CHAPTERS.values()), 2)
        for topic, group in TARGETS.items():
            self.assertRegex(topic, r"^[一-龥]{2,16}$")
            self.assertIsInstance(group, tuple)
            self.assertGreaterEqual(len(group), 2)
            self.assertEqual(len(group), len({FAMILY.get(q,q) for q,_ in group}))
            for qid, focus in group:
                self.assertRegex(qid, r"^9618_[sw]\d{2}_2[123]_q[1-9]\d?$")
                self.assertLessEqual(len(focus), 60)
                scope, wording = focus.split(" · ")
                self.assertRegex(wording, r"[A-Za-z]{2,}")
                self.assertNotRegex(wording, r"[\u4e00-\u9fff]")
                self.assertNotRegex(wording, r"(?i)[0-9=<>→]|\b(?:answers?|hints?|solutions?)\b|答案|提示|解法")
                labels = {scope} if scope == "Full question" else set(parts(scope))
                self.assertTrue(labels)
                self.assertFalse(coverage[qid] & labels)
                coverage[qid].update(labels)

    def test_no_collision_with_existing_topics(self):
        from learning_links import FAMILY as existing_family, LINKS
        others = {q for topic, group in LINKS.items() if topic not in TARGETS for q in group}
        self.assertFalse((SELECTED | set(FAMILY)) & others)
        self.assertFalse({existing_family.get(q,q) for q in SELECTED}.intersection(others))


@unittest.skipUnless(CATALOG, "Set SCHOOL_TEST_9618_CATALOG to the local immutable bank")
class ProgrammingCatalog(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if str(CATALOG).startswith(("//", "\\\\")):
            raise ValueError("A local catalog is required")
        uri = Path(CATALOG).resolve(strict=True).as_uri() + "?mode=ro&immutable=1"
        with closing(sqlite3.connect(uri, uri=True)) as db:
            db.execute("PRAGMA query_only=ON")
            db.row_factory = sqlite3.Row
            cls.rows = {r["id"]: r for r in db.execute(
                "SELECT id,topic,paper,max_marks,prompt,rubric,provenance FROM questions WHERE paper=2")}

    def test_paper_component_question_and_sibling_identity(self):
        normalized = defaultdict(set)
        for q, row in self.rows.items():
            normalized["".join(row["prompt"].split()).casefold()].add(q)
        for siblings in normalized.values():
            if siblings & SELECTED:
                self.assertEqual(len({FAMILY.get(q,q) for q in siblings}), 1, siblings)
        for qid in SELECTED | set(FAMILY):
            with self.subTest(qid=qid):
                row = self.rows[qid]
                self.assertEqual(row["paper"], 2)
                self.assertRegex(row["topic"], r"^Chapter 1[12] · ")
                self.assertGreater(row["max_marks"], 0)
                _, session, variant, question = qid.split("_")
                n = question[1:]
                provenance = json.loads(row["provenance"])
                season = "M/J" if session[0] == "s" else "O/N"
                self.assertEqual(provenance["paper"], f"9618/{variant}/{season}/20{session[1:]}")
                self.assertEqual(provenance["question_number"], int(n))
                for kind, field in (("qp","prompt"),("ms","rubric")):
                    self.assertEqual(provenance[kind]["file"], f"9618_{session}_{kind}_{variant}.pdf")
                    self.assertRegex(row[field], rf"^\s*{n}(?:\s|\()")

    def test_subparts_in_correct_chapter_both_sources(self):
        for topic, targets in TARGETS.items():
            for qid, focus in targets:
                with self.subTest(topic=topic, qid=qid):
                    row = self.rows[qid]
                    self.assertTrue(row["topic"].startswith(f"Chapter {CHAPTERS[topic]} · "))
                    prompt = "".join(row["prompt"].split())
                    n = qid.rsplit("_q",1)[1]
                    labels = set(re.findall(rf"(?m)^\s*{n}((?:\([a-z]+\)){{1,2}})",row["rubric"]))
                    span = focus.split(" · ")[0]
                    if span == "Full question":
                        self.assertFalse(labels)
                        self.assertNotIn("(a)",prompt)
                        continue
                    for label in parts(span):
                        self.assertIn(label, labels)
                        outer, inner = label[:3], label[3:]
                        self.assertIn(outer, prompt)
                        if inner:
                            after = prompt.split(outer,1)[1]
                            next_outer = f"({chr(ord(outer[1])+1)})"
                            self.assertIn(inner, after.split(next_outer,1)[0])
