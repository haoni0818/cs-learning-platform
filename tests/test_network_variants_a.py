"""Check the new LAN, hardware and media examples for Chapter 2."""

from itertools import combinations, product
import re
import unittest

import network_items
from network_variants_a import EXTRA


class NetworkVariantsATest(unittest.TestCase):
    def test_two_new_mobile_questions_for_every_skill(self):
        self.assertEqual(set(EXTRA), set(product(range(1, 6), range(3))))
        prompts = {
            network_items.item_for(unit, skill, variant, "original").prompt.casefold()
            for unit, skill, variant in product(range(1, 10), range(3), range(2))
        }
        explanations = set()
        for (unit, skill), pair in EXTRA.items():
            self.assertIsInstance(pair, tuple)
            self.assertEqual(len(pair), 2)
            for variant, row in enumerate(pair, 2):
                with self.subTest(skill=network_items.SKILLS[unit - 1][skill], variant=variant):
                    self.assertIsInstance(row, tuple)
                    self.assertEqual(len(row), 6)
                    for text in row:
                        self.assertIsInstance(text, str)
                        self.assertTrue(text and text == text.strip())
                        self.assertNotRegex(text, r"[\r\n\u4e00-\u9fff]")
                    prompt, *options, hint, worked = row
                    self.assertNotIn(prompt.casefold(), prompts)
                    prompts.add(prompt.casefold())
                    self.assertNotIn(worked, explanations)
                    explanations.add(worked)
                    self.assertLessEqual(len(prompt), 160)
                    self.assertLessEqual(max(map(len, options)), 64)
                    self.assertEqual(len({o.casefold() for o in options}), 3)
                    self.assertFalse(any(o.casefold() in hint.casefold() for o in options))

    def test_mesh_links_and_switch_ports(self):
        prompt, correct, *rest = EXTRA[3, 2][0]
        links = {"".join(pair) for pair in combinations("ABCD", 2)}
        existing = set(re.findall(r"\b[A-D]{2}\b", prompt))
        self.assertEqual(links - existing, {correct})
        self.assertTrue(set(rest[:2]) <= existing)

        prompt, correct, *_ = EXTRA[3, 2][1]
        self.assertIn("Six routers", prompt)
        self.assertIn("One router and its links are removed", prompt)
        remaining = 6 - 1
        self.assertEqual(correct, f"{remaining - 1} links")

        prompt, correct, *_ = EXTRA[4, 0][1]
        self.assertIn("four active ports", prompt)
        incoming = int(re.search(r"arrives on port (\d+)", prompt)[1])
        self.assertEqual(set(map(int, re.findall(r"\d+", correct))), set(range(1, 5)) - {incoming})

    def test_media_limits_and_signal_delay(self):
        prompt, correct, *_ = EXTRA[5, 0][0]
        length, copper, fibre = map(int, re.findall(r"(\d+) m", prompt))
        self.assertLess(copper, length)
        self.assertLessEqual(length, fibre)
        self.assertEqual(correct, "One fibre link")

        prompt, correct, *_ = EXTRA[5, 2][0]
        direct, satellite = map(int, re.findall(r"(\d+) km", prompt.replace(",", "")))
        self.assertIn("same signal speed", prompt)
        self.assertLess(direct, satellite)
        self.assertEqual(correct, "The direct microwave link")


if __name__ == "__main__":
    unittest.main()
