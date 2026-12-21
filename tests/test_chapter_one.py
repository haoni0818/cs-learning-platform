import unittest

from chapter_one import exercises, grade


class ChapterOneTests(unittest.TestCase):
    answers = {
        "ch1-binary": str(int("10110110", 2)),
        "ch1-denary": format(77, "08b"),
        "ch1-hex": format(int("11011010", 2), "02X"),
        "ch1-signed": str(int("11101001", 2) - 2**8),
        "ch1-depth": str((40 - 1).bit_length()),
        "ch1-bitmap": str(160 * 96 * 4 // 8),
        "ch1-sound": str(2 * 2 * 8000 * 16 // 8),
    }

    def test_public_records_are_fresh_and_contain_no_grading_fields(self):
        items = exercises()
        self.assertEqual([q["id"] for q in items], list(self.answers))
        for item in items:
            self.assertEqual(set(item), {"id", "topic", "prompt", "unit"})
            self.assertTrue(all(isinstance(v, str) and v.strip() for v in item.values()))
        items[0]["prompt"] = "changed"
        self.assertNotEqual(exercises()[0]["prompt"], "changed")

    def test_independently_calculated_answers(self):
        for key, answer in self.answers.items():
            with self.subTest(key=key):
                result = grade(id=key, answer=answer)
                self.assertEqual(set(result), {"correct", "feedback"})
                self.assertIs(result["correct"], True)
                self.assertTrue(result["feedback"].strip())
                self.assertEqual(result, grade(key, answer))

    def test_common_notation(self):
        for key, value in (("ch1-hex", " da "), ("ch1-denary", "0100 1101"),
                           ("ch1-signed", "−23"), ("ch1-bitmap", "7,680"),
                           ("ch1-sound", "64,000"), ("ch1-binary", "0182")):
            with self.subTest(key=key):
                self.assertTrue(grade(key, value)["correct"])

    def test_wrong_answers_only_hint(self):
        for key, answer in zip(self.answers, ("181", "11001101", "AD", "233", "5", "61440", "32000")):
            with self.subTest(key=key):
                result = grade(key, answer)
                self.assertEqual(set(result), {"correct", "feedback"})
                self.assertIs(result["correct"], False)
                self.assertTrue(result["feedback"].strip())
                text = result["feedback"].replace(",", "").replace("−", "-")
                self.assertNotIn(self.answers[key], text)
        self.assertIn("both channels", grade("ch1-sound", "32000")["feedback"])
        for key, answer in (("ch1-bitmap", "61440"), ("ch1-sound", "512000")):
            self.assertIn("Convert to bytes", grade(key, answer)["feedback"])

    def test_invalid_formats_are_not_marked_as_incorrect(self):
        invalid = {
            "ch1-hex": ("D", "0xDA", "DZ", "da\n"),
            "ch1-denary": ("1001101", "01001102", "0100  1101", "0b01001101"),
            "ch1-signed": ("--23", "− 23", "-23.0"),
            "ch1-sound": ("64,00", "64,000 bytes", "6.4e4", "2*2*8000*2", "64\n000"),
            "ch1-binary": ("", "  ", "1_82", "1" * 49, "１８２", 182, True, None, []),
        }
        for key, values in invalid.items():
            for value in values:
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    grade(key, value)

    def test_unknown_question_id(self):
        for key in ("", "ch1-unknown", None, [], 1):
            with self.subTest(key=key), self.assertRaises(ValueError):
                grade(key, "1")
