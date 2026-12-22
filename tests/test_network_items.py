"""Coverage, receipt replay and answer checks for the Chapter 2 item bank."""

import ipaddress
from itertools import product
import unittest

import card_prompts
import learning_links
import network_items as bank


class NetworkItemsTest(unittest.TestCase):
    def test_course_matches_published_topic_keys_and_has_two_cases_per_skill(self):
        topics = tuple(k for k, v in learning_links.CHAPTERS.items() if v == 2)
        self.assertEqual(bank.TOPICS, topics)
        self.assertEqual(bank.TITLES, tuple(card_prompts._LABELS[k] for k in topics))
        self.assertEqual(len(topics), 9)
        self.assertEqual(len(bank.SKILLS), 9)
        self.assertTrue(all(len(set(row)) == len(row) == 3 for row in bank.SKILLS))
        prompts = set()
        for unit, skill, variant in product(range(1, 10), range(3), range(2)):
            with self.subTest(unit=unit, skill=skill, variant=variant):
                q = bank.item_for(unit, skill, variant, "lesson")
                self.assertNotIn(q.prompt, prompts)
                prompts.add(q.prompt)
                self.assertEqual(len(set(q.options)), 3)
                self.assertEqual(len(q.options), 3)
                self.assertIn(q.key, range(3))
                for text in (q.prompt, *q.options, q.hint, q.worked):
                    self.assertTrue(text.strip())
                    self.assertNotRegex(text, r"[\n\r\u4e00-\u9fff]")
                self.assertFalse(any(option in q.hint for option in q.options))
                other = bank.item_for(unit, skill, 1 - variant, "lesson")
                self.assertNotEqual(q.worked, other.worked)
        self.assertEqual(len(prompts), 54)

    def test_stable_receipts_and_correct_option_after_shuffling(self):
        # Keep the option sequence for a known saved receipt across updates.
        q = bank.item_for(2, 1, 0, "replay-v1")
        self.assertEqual(q.options, (
            "Each laptop connects to the same wireless access point.",
            "Each laptop has the same recording software installed.",
            "Each laptop can serve files as well as request them.",
        ))
        self.assertEqual(q.key, 2)
        for unit, skill, variant in product(range(1, 10), range(3), range(2)):
            row = bank._PAIRS[unit, skill][variant]
            positions = set()
            for seed in ("alpha", "beta", "gamma"):
                q = bank.item_for(unit, skill, variant, seed)
                self.assertEqual(q, bank.item_for(unit, skill, variant, seed))
                self.assertCountEqual(q.options, row.options)
                self.assertEqual(q.options[q.key], row.options[0])
                positions.add(q.key)
            self.assertEqual(positions, {0, 1, 2})

    def test_calculations_and_address_choices(self):
        def answer(unit, skill, variant):
            q = bank.item_for(unit, skill, variant, "numbers")
            return q.options[q.key]

        self.assertEqual(answer(3, 2, 0), f"{4 * 3 // 2} links")
        self.assertEqual(answer(3, 2, 1), f"{6 * 5 // 2 - 5 * 4 // 2} links")
        self.assertEqual(answer(5, 2, 1), f"{2 * 240} ms")
        self.assertEqual(answer(7, 0, 1), f"{ipaddress.ip_address('2001:db8::af').max_prefixlen} bits")
        self.assertEqual(answer(8, 1, 1), f"${4 * 2 + 3}")
        for variant, network in enumerate(("192.168.8.0/24", "10.0.3.0/25")):
            q = bank.item_for(7, 2, variant, "subnets")
            hosts = {str(ip) for ip in ipaddress.ip_network(network).hosts()}
            self.assertEqual(set(q.options) & hosts, {q.options[q.key]})

    def test_unknown_indices_do_not_select_a_different_receipt(self):
        for indices in [(0, 0, 0), (10, 0, 0), (1, -1, 0), (1, 3, 0),
                        (1, 0, -1), (1, 0, 2), (True, 0, 0), (1, 0.0, 0)]:
            with self.subTest(indices=indices), self.assertRaises(ValueError):
                bank.item_for(*indices, "missing")


if __name__ == "__main__":
    unittest.main()
