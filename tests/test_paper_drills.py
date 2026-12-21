"""Chapter 1 paper self-checks use no school data, network or AI."""
from collections import Counter
from dataclasses import FrozenInstanceError, replace
import unittest

from chapter_run import TOPICS
from paper_drills import DRILLS, check


def drill(qid):
    return next(d for d in DRILLS if d.question_id == "9618_" + qid)


class PaperDrillTests(unittest.TestCase):
    def test_all_topics_have_multiple_distinct_published_fields(self):
        counts = Counter(d.topic for d in DRILLS)
        self.assertEqual(set(counts), set(TOPICS))
        self.assertGreaterEqual(min(counts.values()), 4)
        self.assertEqual(len({d.key for d in DRILLS}), len(DRILLS))
        self.assertEqual(len({d.question_id for d in DRILLS}), len(DRILLS))
        for d in DRILLS:
            with self.subTest(key=d.key):
                self.assertRegex(d.key, r"^[!-~]{1,128}$")
                self.assertRegex(d.image_sha256, r"^[0-9a-f]{64}$")
                self.assertRegex(d.part, r"^(?:\([a-z]+\))+$")
                self.assertTrue(0 <= d.start < d.end <= 1)
                self.assertTrue(all(x.strip() for x in (d.task, d.hint, d.explanation)))
                self.assertIn(d.format, {"integer", "binary", "hex", "word"})
                self.assertIs(check(d, d.answer), True)
                self.assertNotIn("answer=", repr(d))
                self.assertNotIn("explanation=", repr(d))
                with self.assertRaises(FrozenInstanceError):
                    d.answer = ""

    def test_differentiate_signed_values_and_data_units(self):
        for qid, value in [
            ("s24_13_q1", "3,072 bytes"), ("s24_13_q1", "３　０７２ 字节"),
            ("w25_11_q1", "− 68"), ("w25_11_q1", "－６８"), ("w25_11_q1", "–68"),
            ("s25_11_q3", "１０，０９４"), ("s26_13_q6", "+1 713"),
            ("s26_12_q4", "44\u202f100 Hz"), ("s26_12_q4", "44100 samples/s"),
            ("s26_13_q3", "16 bits"), ("w23_13_q2", "4096 KiB"),
            ("s24_13_q2", "48MB"), ("w22_13_q1", "120 megabytes"),
        ]:
            with self.subTest(qid=qid, value=value):
                self.assertIs(check(drill(qid), value), True)
        for qid, value in [
            ("s24_13_q1", "3000 B"), ("w25_11_q1", "68"), ("s26_12_q4", "4410"),
            ("s26_13_q3", "2"), ("w24_13_q6", "255"), ("w23_13_q2", "4194304"),
        ]:
            with self.subTest(qid=qid):
                self.assertIs(check(drill(qid), value), False)

    def test_reject_wrong_units_and_non_integer_syntax(self):
        for qid, value in [
            ("s24_13_q1", "3072 b"), ("s24_13_q1", "3072 bits"),
            ("w23_13_q2", "4096 KB"), ("s24_13_q2", "48Mb"),
            ("s26_13_q3", "16 B"), ("s26_12_q4", "44100 kHz"),
            ("s26_12_q4", "441,00"), ("s26_12_q4", "44.1e3"),
            ("s26_12_q4", "４４１０⁰"), ("s24_13_q2", "6 × 8"),
            ("s24_13_q2", "4 8"), ("w25_11_q1", "--68"),
        ]:
            with self.subTest(qid=qid, value=value), self.assertRaises(ValueError):
                check(drill(qid), value)

    def test_width_digit_grouping_and_complement(self):
        self.assertTrue(check(drill("s25_12_q2"), "０ｂ００１０ ００１０ １１１０"))
        self.assertTrue(check(drill("s22_11_q1"), "1001 1100"))
        self.assertFalse(check(drill("s22_11_q1"), "1001 1011"))
        self.assertTrue(check(drill("s23_12_q4"), "0B10000111"))
        self.assertFalse(check(drill("s23_12_q4"), "1000 1000"))
        self.assertTrue(check(drill("s26_11_q1"), "  0x38f "))
        self.assertFalse(check(drill("s26_11_q1"), "38E"))
        for qid, value in [
            ("s25_12_q2", "1000101110"), ("s25_12_q2", "001000101112"),
            ("s26_11_q1", "0x038f"), ("s26_11_q1", "38g"),
        ]:
            with self.subTest(qid=qid), self.assertRaises(ValueError):
                check(drill(qid), value)

    def test_rle_conventions_order_and_hex_pairs(self):
        self.assertTrue(check(drill("s22_12_q1"), "b 10"))
        d = drill("s26_12_q1")
        for variant in ("2r 4w", "R2W4", "Ｒ２，Ｗ４", "2 R, 4 W"):
            self.assertTrue(check(d, variant))
        self.assertFalse(check(d, "W4 R2"))
        self.assertFalse(check(d, "2R 2W 2W"))
        for bad in ("2R W4", "0R4W", "R2,,W4", "R2W4,"):
            with self.assertRaises(ValueError):
                check(d, bad)
        d = drill("w22_12_q8")
        self.assertTrue(check(d, "ab, ab, FF, ff, 1d, 67"))
        self.assertTrue(check(d, "ABABFFFF1D67"))
        self.assertFalse(check(d, "ab ff ff ff 1d 67"))
        with self.assertRaises(ValueError):
            check(d, "AB AB FF FF D 67")

    def test_terms_and_dictionary_punctuation(self):
        self.assertTrue(check(drill("s26_11_q5"), "Property"))
        self.assertTrue(check(drill("s25_13_q1"), "SAMPLING    Resolution"))
        self.assertFalse(check(drill("s25_13_q1"), "sampling rate"))
        d = drill("w25_12_q6")
        self.assertTrue(check(d, "science is  AMAZING！"))
        self.assertFalse(check(d, "Science is Amazing"))
        self.assertFalse(check(d, "Amazing! is Science"))
        with self.assertRaises(ValueError):
            check(d, "Science")

    def test_never_grade_malformed_values(self):
        for d in DRILLS:
            for value in (None, 0, [], "", "　 ", "1" * 65, d.answer + "\n",
                          "\t" + d.answer, d.answer + "\u200b", "\x00"):
                with self.subTest(key=d.key, value=value), self.assertRaisesRegex(ValueError, r"^(?:Enter|Use) [^\u4e00-\u9fff]+\.$"):
                    check(d, value)
        with self.assertRaises(ValueError):
            check(replace(DRILLS[0], format="unknown"), "4")
