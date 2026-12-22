"""A recall prompt is a companion to a specific published example."""
import re
import unittest

from as_cards import BY_ID
from starter_cards import CARDS, CONCEPT_CARDS


class StarterConceptsTest(unittest.TestCase):
    def test_links_keep_the_school_examples_and_guest_slots(self):
        # The school stores card IDs. Guest browsers store topic and slot numbers.
        expected = [
            ("数制与单位", 4), ("补码运算", 4), ("字符编码", 3),
            ("图像表示", 5), ("声音采样", 4), ("数据压缩", 4),
        ]
        topics = [topic for topic, count in expected for _ in range(count)]
        self.assertEqual([c["topic"] for c in CONCEPT_CARDS], topics)
        self.assertEqual(len(CONCEPT_CARDS), len(CARDS))
        for n, (example, concept) in enumerate(zip(CARDS, CONCEPT_CARDS), 1):
            key = f"ch1-{n:02d}"
            self.assertEqual(example["id"], key)
            self.assertEqual(concept["id"], key)
            self.assertEqual(concept["topic"], example["topic"])
            self.assertIs(BY_ID[key], example)
            self.assertIsNot(concept, example)

    def test_recall_before_calculation(self):
        self.assertEqual(len({c["front"] for c in CONCEPT_CARDS}), 24)
        for card in CONCEPT_CARDS:
            with self.subTest(key=card["id"]):
                self.assertEqual(set(card), {"id", "topic", "front", "back"})
                for value in (card["front"], card["back"]):
                    self.assertTrue(value.isprintable() and value == value.strip())
                    self.assertLessEqual(len(value), 100)
                    self.assertRegex(value, "[A-Za-z]")
                    self.assertNotRegex(value, r"[\u4e00-\u9fff]")
                self.assertTrue(card["front"].endswith("?"))
                self.assertEqual(card["front"].count("?"), 1)
                self.assertNotRegex(card["front"], r"(?i)\b(calculate|convert|encode|decode)\b|[×÷=]|[01]{5}")

    def test_recall_focus_matches_the_linked_example(self):
        # Check each distinct focus within a topic, including the common swaps
        # of rate with resolution and unsigned weight with signed arithmetic.
        anchors = [
            ("MiB", "MiB"), ("unsigned", "leading zeros"), ("hex", "hex"), ("BCD", "BCD"),
            ("one’s", "one’s"), ("−128", "−128"), ("23 − 34", "subtract"), ("overflow", "overflow"),
            ("capital", "capital"), ("extended ASCII", "code pages"), ("UTF-8", "UTF-8"),
            ("colour depth", "colour depth"), ("header", "header"), ("display", "zoom"),
            ("circle", "circle"), ("logo", "photograph"),
            ("quantise", "quantise"), ("sampling rate", "sampling rate"),
            ("resolution", "resolution"), ("stereo", "stereo"),
            ("dictionary", "dictionary"), ("count", "count"), ("alternate", "alternating"),
            ("lossy", "lossy"),
        ]
        self.assertEqual(len(anchors), len(CONCEPT_CARDS))
        for card, (source, focus) in zip(CONCEPT_CARDS, anchors):
            with self.subTest(key=card["id"]):
                for text, term in ((BY_ID[card["id"]], source), (card, focus)):
                    self.assertRegex(text["front"] + " " + text["back"], re.compile(term, re.I))
