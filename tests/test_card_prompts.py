"""Standalone checks for the public 9618 flashcard writing catalog."""
import json
import unittest

import card_prompts
from learning_links import CHAPTERS, LINKS
from starter_cards import CARDS


class CardPromptsTest(unittest.TestCase):
    def test_map_order_and_starter_compatibility(self):
        rows = card_prompts.catalog()
        expected = sorted(LINKS, key=CHAPTERS.__getitem__)
        self.assertEqual(len(rows), 97)
        self.assertEqual(set(card_prompts._GUIDES), set(LINKS))
        self.assertEqual([r["topic"] for r in rows], expected)
        self.assertEqual([r["chapter"] for r in rows], [CHAPTERS[t] for t in expected])
        self.assertEqual({r["chapter"] for r in rows}, set(range(1, 13)))
        starters = list(dict.fromkeys(card["topic"] for card in CARDS))
        self.assertEqual([r["topic"] for r in rows if r["chapter"] == 1], starters)
        # A writing prompt can be useful even before a matching exam item is linked.
        self.assertIn("Algorithm definition", [r["topic"] for r in rows])

    def test_only_short_public_prompts_and_search_terms(self):
        rows = card_prompts.catalog()
        self.assertEqual(json.loads(json.dumps(rows, ensure_ascii=False)), rows)
        self.assertEqual(len({r["prompt"] for r in rows}), len(rows))
        self.assertEqual(len({r["label"] for r in rows}), len(rows))
        for row in rows:
            with self.subTest(topic=row["topic"]):
                self.assertEqual(set(row), {"topic", "chapter", "label", "prompt", "aliases"})
                # English uses roughly two narrow characters per former full-width slot.
                self.assertRegex(row["label"], r"[A-Za-z]{2,}")
                self.assertNotRegex(row["label"], r"[\u4e00-\u9fff]")
                self.assertLessEqual(len(row["label"]), 2 * 20)
                self.assertRegex(row["prompt"], r"[A-Za-z]{2,}")
                self.assertNotRegex(row["prompt"], r"[\u4e00-\u9fff]")
                self.assertTrue(2 * 30 <= len(row["prompt"]) <= 2 * 65)
                aliases = row["aliases"]
                self.assertIsInstance(aliases, list)
                self.assertTrue(1 <= len(aliases) <= 4)
                self.assertEqual(len({a.casefold() for a in aliases}), len(aliases))
                for text in [row["topic"], row["label"], row["prompt"], *aliases]:
                    self.assertTrue(text and text == text.strip() and text.isprintable())
                    self.assertNotRegex(text, r"9618_[sw]\d|@|https?://|[<>]")

    def test_adt_and_database_search(self):
        rows = card_prompts.catalog()

        def matches(term):
            return {r["topic"] for r in rows
                    if term.casefold() in " ".join([r["topic"], r["label"], *r["aliases"]]).casefold()}

        self.assertEqual(matches("AdT"), {"Stack", "Linked list", "Circular queue"})
        self.assertEqual(matches("fifo"), {"Circular queue"})
        self.assertEqual(matches("lifo"), {"Stack"})
        self.assertEqual(matches("linked list"), {"Linked list"})
        self.assertIn("SQL 多表查询", matches("join"))
        self.assertEqual(matches("sql"), {topic for topic in LINKS if topic.startswith("SQL ")})

    def test_caller_changes_do_not_propagate(self):
        rows = card_prompts.catalog()
        modified = card_prompts.catalog()
        modified[0]["aliases"].append("temporary")
        modified[0]["prompt"] = "temporary"
        modified.pop()
        self.assertEqual(card_prompts.catalog(), rows)
