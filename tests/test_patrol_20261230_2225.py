"""Patrol 2026-12-30 22:25 regressions (Python).

Mining draft evidence shape (missing fields / empty evidence must read as
not fresh instead of crashing the teacher dashboard or publishing), and
non-string ID guards at submit/tutor/decide/finish entry points (a
list/dict ID bound into SQL raised sqlite3.ProgrammingError -> 503
instead of the 400 every other bad input gets).
"""
import json
import tempfile
import unittest
from pathlib import Path

import adaptive_teaching
import drafts
import misconception_mining as mining
import platform_core as pc
import teacher_knowledge as knowledge
import tutor
from identity import Identity

ROOT = Path(__file__).resolve().parent.parent


class MiningFreshShapeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        ident = Identity(Path(self.tmp.name) / "pilot")
        ident.create_class("g11", ROOT / "demo_questions.json",
                           ROOT / "taxonomy_demo.json")
        self.path = ident.class_path("g11")
        card = knowledge.seeds()["compare-lan-wan"]
        knowledge.publish(self.path, "compare-lan-wan", card, 0, "teacher-a")

    def tearDown(self):
        self.tmp.cleanup()

    def _draft(self, draft_id, evidence):
        with pc.db(self.path) as c:
            c.execute(
                "INSERT INTO mining_drafts VALUES('compare-lan-wan',?,1,1,?,?,"
                "'m','teacher-a',0)",
                (draft_id,
                 json.dumps({"misconceptions": []}),
                 json.dumps(evidence)))

    def test_missing_evidence_fields_not_fresh_and_dashboard_survives(self):
        # One draft per type: swap the evidence shape between checks.
        for evidence in ([{"attempt_id": "a1", "quote": "answer"}],
                         [],
                         [{"attempt_id": "a1", "quote": "q",
                           "review_updated": "soon", "score": []}]):
            with pc.db(self.path) as c:
                c.execute("DELETE FROM mining_drafts")
            self._draft("d1", evidence)
            dash = knowledge.dashboard(self.path)  # must not raise
            row = next(r for r in dash["types"]
                       if r["type_id"] == "compare-lan-wan")
            self.assertIsNotNone(row)
            with pc.db(self.path) as c:
                drafts_out = mining.drafts_for_dashboard(c)
            self.assertFalse(drafts_out["compare-lan-wan"]["fresh"],
                             msg=repr(evidence))

    def test_empty_evidence_cannot_publish(self):
        self._draft("d-empty", [])
        card = knowledge.seeds()["compare-lan-wan"]
        with self.assertRaises(ValueError):
            mining.publish(self.path, "compare-lan-wan", "d-empty", card,
                           "teacher-a", confirmed=True)


class IdTypeGuardTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "demo.db"
        pc.init(self.path, ROOT / "demo_questions_editors.json",
                ROOT / "taxonomy_demo.json")

    def tearDown(self):
        self.tmp.cleanup()

    def test_non_string_ids_raise_value_error(self):
        for bad in ([], {}, 10 ** 400, None):
            with self.assertRaises(ValueError, msg=repr(bad)):
                pc.submit(self.path, "student-a", bad, "10")
            with self.assertRaises(ValueError, msg=repr(bad)):
                tutor.history(self.path, "student-a", bad)
            with self.assertRaises(ValueError, msg=repr(bad)):
                tutor.ask(self.path, "student-a", bad, "help")
            with self.assertRaises(ValueError, msg=repr(bad)):
                adaptive_teaching.decide(self.path, bad, "confirmed",
                                         "teacher-a")
            with self.assertRaises(ValueError, msg=repr(bad)):
                drafts.finish(self.path, "student-a", bad)

    def test_non_string_activity_id_rejected(self):
        with self.assertRaises(ValueError):
            pc.submit(self.path, "student-a", "demo-d1", "10",
                      activity_id=[])
