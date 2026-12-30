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
        old = [row for i, skill in enumerate(data["matches"]) for row in skill[:9 if i == 0 else 16]]
        self.assertEqual((len(old), sum(map(bool, old)), sum(map(len, old))), (370, 369, 1042))
        original_sizes = {0: 9, 1: 20, 2: 20, 3: 24, 5: 20, 6: 24, 14: 16}
        previous = [row for i, skill in enumerate(data["matches"]) for row in skill[:original_sizes.get(i)]]
        self.assertEqual((len(previous), sum(map(bool, previous)), sum(map(len, previous))), (398, 389, 1082))
        original_sizes.update({0: 13, 14: 24})
        previous = [row for i, skill in enumerate(data["matches"]) for row in skill[:original_sizes.get(i)]]
        self.assertEqual((len(previous), sum(map(bool, previous)), sum(map(len, previous))), (410, 401, 1106))
        self.assertEqual((total, covered, pairs), (450, 433, 1172))
        self.assertEqual(set(data["guides"]), used)
        for code, guide in data["guides"].items():
            self.assertEqual(set(guide), {"title", "tip", "prompt", "options", "key", "why"})
            self.assertEqual({"code": code, **guide}, mistake_guide.public(code)["guide"])
            self.assertEqual(len(set(guide["options"])), 2)
            self.assertIn(guide["key"], (0, 1))

    def test_raw_units_never_prompt_for_a_header_or_the_old_prefix_difference(self):
        data = coaching()
        for i, size in enumerate((8192, 5120, 6144, 9216, 2048, 3072, 7168, 10240), 9):
            self.assertEqual(data["matches"][0][i], {
                str(size): "kib_unchanged", str(size // 8): "kib_divide_eight"})
        for i, q in enumerate(_examples(TOPICS[3][0], 2)[16:], 16):
            pixels = int(q.prompt.split(" × ")[1].split()[0]) * 8
            other = (str(int(q.answer) // 8), "raw_bitmap_bytes") if q.unit == "bits" else (
                str(int(q.answer) * 8), "raw_bitmap_bits")
            self.assertEqual(data["matches"][14][i], {str(pixels): "raw_pixel_count", other[0]: other[1]})
        for row in data["matches"][0][9:] + data["matches"][14][16:]:
            for code in row.values():
                self.assertNotRegex(str(data["guides"][code]), r"(?i)header|difference")

    def test_bcd_53_has_two_explanations_for_the_same_byte(self):
        item = next(q for q in _examples(TOPICS[0][0], 3) if q.answer == "01010011")
        self.assertEqual(dict(item._mistakes), {"whole_bcd": "00110101", "swapped_bcd": "00110101"})
        self.assertEqual(_matches(item), {})

    def test_twelve_bit_checks_do_not_reuse_incompatible_byte_diagnoses(self):
        matches = coaching()["matches"]
        for row in matches[3][16:20] + matches[6][16:20] + matches[3][24:28] + matches[6][24:28]:
            self.assertEqual(row, {})  # decoding BCD and reading a positive value
        for row in matches[2][16:]:
            self.assertEqual(set(row.values()), {"swapped_nibbles", "reversed_hex"})
        for row in matches[3][20:24] + matches[3][28:]:
            self.assertIn("whole_bcd", row.values())
        self.assertNotIn("swapped_bcd", matches[3][23].values())  # 700 ends in two identical groups
        for row in matches[6][20:24] + matches[6][28:]:
            self.assertEqual(set(row.values()), {"unsigned_register", "sign_only"})
        for row in matches[5][16:]:
            self.assertEqual(set(row.values()), {"missing_one", "sign_magnitude", "positive_bits"})
        # Reversing this pattern produces the correct answer again.
        self.assertNotIn("reverse_byte", matches[1][17].values())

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
