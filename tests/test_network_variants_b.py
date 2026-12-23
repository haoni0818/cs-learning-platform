"""Check the new public scenarios against the existing Chapter 2 skills."""

from datetime import time
from ipaddress import IPv4Address, IPv4Interface, IPv6Address
from itertools import product
import re
import unittest
from urllib.parse import urlsplit

import network_items
from network_variants_b import EXTRA


class NetworkVariantsBTest(unittest.TestCase):
    def test_two_short_distinct_scenarios_for_each_skill(self):
        self.assertEqual(set(EXTRA), set(product(range(6, 10), range(3))))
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
                    self.assertEqual(len({option.casefold() for option in options}), 3)
                    self.assertFalse(any(o.casefold() in hint.casefold() for o in options))

    def test_link_timings_costs_and_backups_have_one_answer(self):
        prompt, *options, _, _ = EXTRA[6, 1][0]
        start, stop, delay = map(int, re.findall(r"\d+", prompt))
        early = [o for o in options if start < int(o.split()[1]) < start + delay]
        self.assertEqual(early, [options[0]])
        for option in options[1:]:
            self.assertIn(int(option.split()[1]), range(start + delay, stop + delay))

        prompt, answer, *_ = EXTRA[8, 1][0]
        fee, included, rate, used = map(int, re.findall(r"\d+", prompt))
        self.assertEqual(answer, f"${fee + max(0, used - included) * rate}")

        prompt, *options, _, _ = EXTRA[8, 2][1]
        self.assertIn("noon on Tuesday", prompt)
        cutoff = time.fromisoformat(re.search(r"daily at (\d\d:\d\d)", prompt)[1])
        eligible = [o for o in options if o.startswith("Monday ") and time.fromisoformat(o.split()[-1]) <= cutoff]
        self.assertEqual(eligible, [options[0]])

        prompt, answer, *_ = EXTRA[9, 2][1]
        bits, rate = map(int, re.findall(r"(\d+) Mbit", prompt))
        self.assertIn("Mbit/s", prompt)
        self.assertEqual(answer, f"{bits // rate} seconds")
        self.assertEqual(bits % rate, 0)

    def test_address_and_url_choices(self):
        self.assertEqual(EXTRA[7, 0][0][1], f"{len(IPv4Address('10.0.0.1').packed)} bytes")
        _, *options, _, _ = EXTRA[7, 0][1]
        self.assertEqual([s for s in options if re.fullmatch(r"[\da-fA-F]{4}", s)], [options[0]])
        self.assertEqual(IPv6Address("::" + options[0]).exploded.split(":")[-1], options[0])

        prompt, answer, *_ = EXTRA[7, 1][1]
        address = re.search(r"\b\d+(?:\.\d+){3}\b", prompt)[0]
        self.assertTrue(IPv4Address(address).is_private)
        self.assertIn("private", answer)

        prompt, answer, *_ = EXTRA[7, 2][0]
        ip, mask = re.findall(r"\b\d+(?:\.\d+){3}\b", prompt)
        interface = IPv4Interface(f"{ip}/{mask}")
        self.assertEqual(interface.network.prefixlen, 16)
        host = int(interface.ip) & int(interface.network.hostmask)
        self.assertEqual(answer, f"{host >> 8}.{host & 255}")

        prompt, answer, *_ = EXTRA[9, 1][0]
        before, after = map(urlsplit, re.findall(r"https://\S*\w", prompt))
        self.assertNotEqual(before.path, after.path)
        self.assertEqual(before._replace(path=after.path), after)
        self.assertEqual(answer, "The path")


if __name__ == "__main__":
    unittest.main()
