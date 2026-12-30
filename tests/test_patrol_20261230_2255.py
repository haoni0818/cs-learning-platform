"""Patrol 2026-12-30 22:55 regressions (Python).

Corrupted active knowledge card payloads must fail cleanly (ValueError /
empty known patterns) instead of crashing annotate/mining with
JSONDecodeError/KeyError/TypeError, and an oversized notes chapter file
must read as unavailable (503 via ValueError) without being loaded whole.
"""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import misconception_mining as mining
import notes
import platform_core as pc
import teacher_knowledge as knowledge

ROOT = Path(__file__).resolve().parent.parent


class CorruptActiveCardTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "class.db"
        pc.init(self.path, ROOT / "demo_questions.json",
                ROOT / "taxonomy_networks_2027.json")
        self.attempt = pc.submit(self.path, "student-a", "demo-n1",
                                 "LAN covers a larger area than WAN.",
                                 "none_reported")
        pc.review(self.path, self.attempt, 0, "Reviewed")
        card = knowledge.seeds()["compare-lan-wan"]
        knowledge.publish(self.path, "compare-lan-wan", card, 0, "teacher-a")

    def tearDown(self):
        self.tmp.cleanup()

    def _corrupt(self, payload):
        with pc.db(self.path) as c:
            c.execute("UPDATE knowledge_cards SET payload=?", (payload,))

    def test_annotate_corrupt_active_raises_value_error(self):
        for payload in ("not json", "[]", "{}", '{"misconceptions": "x"}',
                        '{"misconceptions": [null]}'):
            self._corrupt(payload)
            with self.assertRaises(ValueError, msg=payload):
                knowledge.annotate(self.path, self.attempt, "scope-reversed",
                                   "larger area", 1, "teacher-a")

    def test_mining_snapshot_and_card_survive_corrupt_active(self):
        self._corrupt("not json")
        with pc.db(self.path) as c:
            packet, rows, version, active = mining._snapshot(
                c, "compare-lan-wan")
            self.assertEqual(packet["known_patterns"], [])
            with self.assertRaises(ValueError):
                mining._card(c, "compare-lan-wan", packet, active,
                             {"id": "candidate-x", "pattern": "p",
                              "hint": "h", "explanation": "e",
                              "transfer_check": "t"})

    def test_dashboard_still_offers_withdraw_for_corrupt_active(self):
        self._corrupt("{}")
        dash = knowledge.dashboard(self.path)
        row = next(r for r in dash["types"]
                   if r["type_id"] == "compare-lan-wan")
        self.assertIsNone(row["published"])
        self.assertEqual(row["active_version"], 1)


class OversizedNotesTest(unittest.TestCase):
    def test_oversized_chapter_is_unavailable_not_loaded(self):
        with tempfile.TemporaryDirectory() as tmp:
            big = Path(tmp) / "chapter15.json"
            big.write_text(json.dumps(
                {"chapter": 15, "sections": [{"pad": "x" * 4096}]}), "utf-8")
            with patch.dict(os.environ, {"NOTES_DATA_DIR": tmp}), \
                    patch.object(notes, "MAX_BYTES", 1024):
                with self.assertRaises(ValueError):
                    notes.load(15)

    def test_missing_chapter_still_none(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.dict(os.environ, {"NOTES_DATA_DIR": tmp}):
                self.assertIsNone(notes.load(15))


if __name__ == "__main__":
    unittest.main()
