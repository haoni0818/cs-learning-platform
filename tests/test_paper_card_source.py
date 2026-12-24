"""The merged student contribution is a teacher review source, not a daily deck."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import as_cards
import learning_links
from scripts import build_cloud_teacher, paper_card_pack as pack


class PaperCardSource(unittest.TestCase):
    def test_source_archive_yields_the_original_review_pack(self):
        with TemporaryDirectory() as folder:
            output = Path(folder) / "Paper-3-PR-1.json"
            pack.teacher_pack(output)
            data = json.loads(output.read_text("utf-8"))
        self.assertEqual(data["commit"], pack.COMMIT)
        cards = data["cards"]
        self.assertEqual(pack.manifest(cards), json.loads(pack.DIGESTS.read_text("utf-8")))
        self.assertEqual(len(cards), 380)
        self.assertEqual(len({c["topic"] for c in cards}), 67)
        self.assertEqual((len(as_cards.CARDS), len(as_cards.TOPICS)), (388, 97))
        self.assertTrue(set(as_cards.BY_ID).isdisjoint(c["id"] for c in cards))
        self.assertTrue(set(learning_links.CHAPTERS).isdisjoint(c["topic"] for c in cards))
        for page in (pack.client(), build_cloud_teacher.render()):
            self.assertNotIn(cards[0]["back"].splitlines()[0], page)

    def test_edited_answer_cannot_reuse_a_review_id(self):
        cards = pack.read_cards()
        cards[-1]["back"] += " Changed answer."
        with patch.object(pack, "read_cards", return_value=cards):
            with self.assertRaises(ValueError):
                pack.client()
            with TemporaryDirectory() as folder:
                output = Path(folder) / "changed.json"
                with self.assertRaises(ValueError):
                    pack.teacher_pack(output)
                self.assertFalse(output.exists())
