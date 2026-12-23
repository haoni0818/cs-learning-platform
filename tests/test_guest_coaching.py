"""The public browser must offer help only for unambiguous, valid misses."""
from dataclasses import replace
import json
import unittest

import daily_items
import mistake_guide
from scripts.build_vercel import TOPICS, _examples
from scripts.guest_coaching import _matches, coaching


class GuestCoaching(unittest.TestCase):
    def test_matches_follow_the_public_variants_and_the_original_diagnoses(self):
        data = json.loads(json.dumps(coaching()))
        self.assertEqual(set(data), {"matches", "guides"})
        variants = [_examples(topic, step) for topic, _, labels in TOPICS for step in range(len(labels))]
        self.assertEqual(len(variants), 24)
        used = set()
        total = covered = pairs = 0
        for items, rows in zip(variants, data["matches"], strict=True):
            for item, row in zip(items, rows, strict=True):
                expected = {value: code for code, value in item._mistakes
                            if mistake_guide.identify(item, value) == code}
                self.assertEqual(row, expected, item.prompt)
                for value in row:
                    self.assertFalse(daily_items.check(item, value))
                used.update(row.values())
                total += 1
                covered += bool(row)
                pairs += len(row)
        self.assertEqual((total, covered, pairs), (370, 369, 1042))
        self.assertEqual(set(data["guides"]), used)
        for code, guide in data["guides"].items():
            self.assertEqual(set(guide), {"title", "tip", "prompt", "options", "key", "why"})
            self.assertEqual({"code": code, **guide}, mistake_guide.public(code)["guide"])
            self.assertEqual(len(set(guide["options"])), 2)
            self.assertIn(guide["key"], (0, 1))

    def test_bcd_53_has_two_explanations_for_the_same_byte(self):
        item = next(q for q in _examples(TOPICS[0][0], 3) if q.answer == "01010011")
        self.assertEqual(dict(item._mistakes), {"whole_bcd": "00110101", "swapped_bcd": "00110101"})
        self.assertEqual(_matches(item), {})

    def test_collisions_are_checked_after_canonicalisation(self):
        item = daily_items.Item("", "%", "", "", "25", _mistakes=(
            ("remaining_percent", "０２５.０ %"), ("saved_bytes", "0"),
            ("remaining_percent", "−0.0"), ("missing_rule", "80"),
            ("changed_base", "080"), ("saved_bytes", "9" * 33),
            ("saved_bytes", "1 00"), ("missing_rule", "42"),
            ("saved_bytes", "01,000.0 %"), ("remaining_percent", "+075 %")))
        self.assertEqual(_matches(item), {"1000": "saved_bytes", "75": "remaining_percent"})

    def test_bit_width_leading_zeros_and_letter_case(self):
        item = daily_items.Item("", "", "", "", "0011", "binary", _mistakes=(
            ("reverse_byte", "0b11 00"), ("whole_bcd", "011"), ("swapped_bcd", "00 11")))
        self.assertEqual(_matches(item), {"1100": "reverse_byte"})
        hex_item = replace(item, answer="B0", _notation="hex", _mistakes=(
            ("swapped_nibbles", "0x0b"), ("reversed_hex", "0B"), ("reversed_hex", "B")))
        self.assertEqual(_matches(hex_item), {})
        letter = replace(item, answer="d", _notation="letter", _mistakes=(
            ("ascii_upper", "D"), ("ascii_before", "d"), ("ascii_before", "ab")))
        self.assertEqual(_matches(letter), {"D": "ascii_upper"})
