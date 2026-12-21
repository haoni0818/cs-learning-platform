"""Set SCHOOL_TEST_9618_CATALOG to audit the local Paper 1 catalog read-only."""

from collections import Counter, defaultdict
from contextlib import closing
import os
from pathlib import Path
import re
import sqlite3
import unittest

from links_systems import CHAPTERS, FAMILIES, TARGETS


CATALOG = os.getenv("SCHOOL_TEST_9618_CATALOG")
SELECTED = {qid for rows in TARGETS.values() for qid, _ in rows}
REPRESENTATIVE = {qid: family[0] for family in FAMILIES for qid in family}


def expand_scope(scope):
    """Yield each printed part. A whole question has the empty suffix."""
    if scope == "Full question":
        yield ""
        return
    for segment in scope.split("、"):
        match = re.fullmatch(r"\(([a-f])\)(?:\(([iv]+)\))?(?:–\(([a-fiv]+)\))?", segment)
        if not match:
            raise ValueError(f"Invalid question scope {scope}")
        letter, roman, end = match.groups()
        choices = ("i", "ii", "iii", "iv", "v", "vi") if roman else tuple("abcdef")
        start = choices.index(roman or letter)
        stop = choices.index(end) if end else start
        if end and stop <= start:
            raise ValueError(f"Invalid range {segment}")
        prefix = f"({letter})" if roman else ""
        for label in choices[start:stop + 1]:
            yield f"{prefix}({label})"


class SystemsLinksTest(unittest.TestCase):
    def test_distinct_practice_for_each_skill(self):
        self.assertEqual(TARGETS.keys(), CHAPTERS.keys())
        counts = Counter(CHAPTERS.values())
        self.assertEqual(set(counts), {2, 3, 4})
        self.assertGreaterEqual(min(counts.values()), 3)
        seen = defaultdict(list)
        for topic, rows in TARGETS.items():
            self.assertRegex(topic, "[一-龥]")
            self.assertIsInstance(rows, tuple)
            self.assertGreaterEqual(len(rows), 2)
            self.assertEqual(len(rows), len({qid for qid, _ in rows}))
            for qid, focus in rows:
                with self.subTest(topic=topic, question=qid):
                    self.assertRegex(qid, r"^9618_[sw]\d{2}_1[123]_q[1-9]\d?$")
                    self.assertLessEqual(len(focus), 60)
                    scope, skill = focus.split(" · ")
                    self.assertRegex(skill, r"[A-Za-z]{2,}")
                    self.assertNotRegex(skill, r"[\u4e00-\u9fff]")
                    self.assertNotRegex(skill, r"(?i)[0-9=<>→]|\b(?:answers?|hints?|solutions?)\b|答案|提示|解法")
                    for part in expand_scope(scope):
                        # Reuse a question only for a disjoint part of it.
                        for previous in seen[qid]:
                            self.assertFalse(previous.startswith(part) or part.startswith(previous))
                        seen[qid].append(part)

    def test_skill_specific_scope(self):
        qid = "9618_w24_12_q2"
        scopes = {topic: note.split(" · ")[0] for topic, rows in TARGETS.items()
                  for question, note in rows if question == qid}
        self.assertEqual(scopes, {"嵌入式系统": "(a)", "静态与动态内存": "(b)", "主存与只读存储器": "(c)"})
        self.assertEqual(list(expand_scope("(a)、(b)(i)–(iii)、(c)–(d)")),
                         ["(a)", "(b)(i)", "(b)(ii)", "(b)(iii)", "(c)", "(d)"])
        # Catalog chapter alone is insufficient for signatures and software.
        self.assertTrue(SELECTED.isdisjoint({"9618_s25_11_q7", "9618_w21_12_q7", "9618_w25_11_q5"}))

    def test_families_are_disjoint_and_only_heads_are_practised(self):
        self.assertEqual(len(REPRESENTATIVE), sum(map(len, FAMILIES)))
        for family in FAMILIES:
            self.assertGreaterEqual(len(family), 2)
            self.assertEqual(SELECTED.intersection(family), {family[0]})
        # Exact variants, parallel assembly tasks, and analogous cloud scenarios.
        self.assertEqual(REPRESENTATIVE["9618_s21_13_q4"], "9618_s21_11_q4")
        self.assertEqual(REPRESENTATIVE["9618_s24_11_q4"], "9618_s24_12_q5")
        self.assertEqual(REPRESENTATIVE["9618_s24_13_q3"], "9618_s24_12_q5")
        self.assertEqual(REPRESENTATIVE["9618_s21_12_q5"], "9618_w25_12_q8")


@unittest.skipUnless(CATALOG, "Requires the local 9618 question catalog")
class SystemsCatalogTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if str(CATALOG).startswith(("//", "\\\\")):
            raise ValueError("Use a local catalog")
        uri = Path(CATALOG).resolve(strict=True).as_uri() + "?mode=ro&immutable=1"
        with closing(sqlite3.connect(uri, uri=True)) as db:
            db.execute("PRAGMA query_only=ON")
            db.row_factory = sqlite3.Row
            cls.bank = {r["id"]: r for r in db.execute(
                "SELECT id, topic, max_marks, prompt, rubric FROM questions "
                "WHERE paper=1 AND id GLOB '9618_*' AND topic GLOB 'Chapter [234] *'")}

    def test_each_part_in_paper_and_mark_scheme(self):
        for topic, rows in TARGETS.items():
            for qid, note in rows:
                with self.subTest(topic=topic, question=qid):
                    row = self.bank[qid]
                    self.assertEqual(int(row["topic"].split()[1]), CHAPTERS[topic])
                    self.assertGreater(row["max_marks"], 0)
                    number = qid.split("_q")[-1]
                    prompt = " ".join(row["prompt"].split())
                    rubric = " ".join(row["rubric"].split())
                    self.assertTrue(re.search(rf"(?<!\d){number} ", prompt), "Missing question number")
                    self.assertTrue(re.match(rf"{number}(?: |\()", rubric), "Wrong mark-scheme number")
                    for part in expand_scope(note.split(" · ")[0]):
                        if not part:
                            self.assertFalse("(a)" in prompt, "Whole question contains subparts")
                            self.assertTrue(rubric.startswith(number + " "))
                            continue
                        # The stem can introduce a topic between (a) and (i).
                        parent = part[:3]
                        self.assertTrue(parent in prompt, f"Missing printed part {parent}")
                        if part[3:]:
                            next_parent = f"({chr(ord(parent[1]) + 1)})"
                            block = prompt.split(parent, 1)[1].split(next_parent, 1)[0]
                            self.assertTrue(part[3:] in block, f"Missing printed part {part}")
                        key = number + part
                        self.assertTrue(re.search(r"(?<!\d)" + re.escape(key), rubric),
                                        f"Missing mark-scheme key {key}")

    def test_variant_members_and_identical_questions(self):
        for family in FAMILIES:
            self.assertEqual(len({self.bank[qid]["topic"] for qid in family}), 1)
        identical = defaultdict(list)
        for qid, row in self.bank.items():
            identical["".join(row["prompt"].split()).casefold()].append(qid)
        for group in identical.values():
            if len(group) > 1 and SELECTED.intersection(group):
                self.assertEqual(len({REPRESENTATIVE.get(q, q) for q in group}), 1, group)
                self.assertEqual(len({"".join(self.bank[q]["rubric"].split()) for q in group}), 1, group)
