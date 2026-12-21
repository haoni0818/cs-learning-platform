"""Paper 1 link audit. SCHOOL_TEST_9618_CATALOG may point to the local SQLite catalogue."""
from collections import defaultdict
from contextlib import closing
import os
from pathlib import Path
import re
import sqlite3
import unittest

from links_software import CHAPTERS, FAMILIES, TARGETS


CATALOG = os.getenv("SCHOOL_TEST_9618_CATALOG")
QUESTION = re.compile(r"9618_[sw][0-9]{2}_1[123]_q([1-9][0-9]?)")
LABEL = re.compile(r"\(([a-h])\)(?:\(([ivx]+)\))?(?:–\(([a-z]+)\))?")
KEYS = {qid for entries in TARGETS.values() for qid,_ in entries}
FAMILY = {qid:group[0] for group in FAMILIES for qid in group}


def parts(scope):
    """Expand (c)(i)–(iii) and (a)–(b), preserving the parent of every roman numeral."""
    if scope=="Full question":
        return [""]
    output = []
    for span in scope.split("、"):
        match = LABEL.fullmatch(span)
        if not match:
            raise ValueError(span)
        parent, child, end = match.groups()
        order = ("i","ii","iii","iv","v","vi") if child else tuple("abcdefgh")
        start = order.index(child or parent)
        stop = order.index(end) if end else start
        if end and stop<=start:
            raise ValueError(span)
        prefix = f"({parent})" if child else ""
        output.extend(prefix+f"({part})" for part in order[start:stop+1])
    return output


def paper_parts(text):
    # The stem often has a paragraph between its parent letter and its
    # numbered children. A roman numeral elsewhere is not enough evidence.
    parent = None
    found = set()
    for token in re.findall(r"\((?:[a-h]|[ivx]+)\)",text):
        if re.fullmatch(r"\([a-h]\)",token):
            parent = token
            found.add(token)
        elif parent:
            found.add(parent+token)
    return found


class SoftwareLinks(unittest.TestCase):
    def test_unique_scopes_and_transfer_choices(self):
        self.assertEqual(set(TARGETS),set(CHAPTERS))
        self.assertEqual(set(CHAPTERS.values()),{5,6,7,8})
        seen = defaultdict(set)
        for topic,entries in TARGETS.items():
            self.assertRegex(topic,"[一-龥]")
            self.assertIsInstance(entries,tuple)
            self.assertGreaterEqual(len(entries),2)
            self.assertEqual(len(entries),len({FAMILY.get(q,q) for q,_ in entries}))
            for qid,note in entries:
                with self.subTest(topic=topic,question=qid):
                    self.assertTrue(QUESTION.fullmatch(qid))
                    self.assertLessEqual(len(note),60)
                    scope,skill = note.split(" · ")
                    self.assertRegex(skill, r"[A-Za-z]{2,}")
                    self.assertNotRegex(skill, r"[\u4e00-\u9fff]")
                    self.assertNotRegex(skill,r"(?i)[0-9=<>→]|\b(?:answers?|hints?|solutions?)\b|答案|提示|解法")
                    for part in parts(scope):
                        self.assertNotIn(part,seen[qid])
                        seen[qid].add(part)

    def test_one_representative_per_variant_family(self):
        self.assertEqual(len(FAMILY),sum(map(len,FAMILIES)))
        self.assertNotIn("9618_w24_11_q4",KEYS | FAMILY.keys())
        for group in FAMILIES:
            self.assertGreaterEqual(len(group),2)
            self.assertEqual(KEYS.intersection(group),{group[0]})
        # This subpart's scheme label is malformed in the source extraction.
        for entries in TARGETS.values():
            for qid,note in entries:
                if qid=="9618_s22_13_q5":
                    self.assertNotIn("(b)(iii)",parts(note.split(" · ")[0]))


@unittest.skipUnless(CATALOG,"Requires SCHOOL_TEST_9618_CATALOG")
class SoftwareCatalog(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if str(CATALOG).startswith(("//","\\\\")):
            raise ValueError("A local question catalogue is required")
        path = Path(CATALOG).resolve(strict=True)
        if str(path).startswith(("//","\\\\")):
            raise ValueError("A local question catalogue is required")
        with closing(sqlite3.connect(path.as_uri()+"?mode=ro&immutable=1",uri=True)) as db:
            db.execute("PRAGMA query_only=ON")
            db.row_factory = sqlite3.Row
            cls.rows = {r["id"]:r for r in db.execute("""
                SELECT id,topic,prompt,rubric,max_marks FROM questions WHERE paper=1
            """)}

    def test_question_number_and_exact_subparts_in_both_documents(self):
        for topic,entries in TARGETS.items():
            for qid,note in entries:
                with self.subTest(topic=topic,question=qid):
                    row = self.rows[qid]
                    self.assertTrue(row["topic"].startswith(f"Chapter {CHAPTERS[topic]} · "))
                    self.assertGreater(row["max_marks"],0)
                    number = QUESTION.fullmatch(qid)[1]
                    for text in (row["prompt"],row["rubric"]):
                        self.assertRegex(text,rf"^\s*{number}(?!\d)")
                    prompt = paper_parts(row["prompt"])
                    scheme = row["rubric"]
                    for part in parts(note.split(" · ")[0]):
                        if not part:
                            self.assertNotIn("(a)",prompt)
                            self.assertIsNone(re.search(rf"(?<!\d){number}\s*\(a\)",scheme))
                            continue
                        self.assertIn(part,prompt)
                        suffix = r"\s*".join(map(re.escape,re.findall(r"\([a-z]+\)",part)))
                        pattern = rf"(?<!\d){number}\s*{suffix}(?!\s*\([ivx]+\))"
                        self.assertIsNotNone(re.search(pattern,scheme),number+part)

    def test_no_unaccounted_for_duplicate_or_other_chapter(self):
        by_stem = defaultdict(set)
        for qid,row in self.rows.items():
            by_stem["".join(row["prompt"].split()).casefold()].add(qid)
        for group in by_stem.values():
            if group.intersection(KEYS):
                self.assertEqual(len({FAMILY.get(q,q) for q in group}),1,group)
        for group in FAMILIES:
            self.assertEqual(len({self.rows[q]["topic"] for q in group}),1)
            self.assertEqual(len({self.rows[q]["max_marks"] for q in group}),1)
            self.assertEqual(len({"".join(self.rows[q]["prompt"].split()) for q in group}),1)
            self.assertEqual(len({"".join(self.rows[q]["rubric"].split()) for q in group}),1)
