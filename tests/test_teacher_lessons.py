"""Original, classroom-safe starter coverage. No database or real accounts."""
from random import Random
import unittest

import chapter_run
import daily_items
import daily_quick
from teacher_lessons import lesson


class TeacherLessons(unittest.TestCase):
    def test_every_daily_skill_has_an_independent_english_starter(self):
        prompts = set()
        for topic in daily_items.PRACTICE_TOPICS:
            chapter = topic in chapter_run.TOPICS
            for skill in range(4) if chapter else [4]:
                with self.subTest(topic=topic, skill=skill):
                    row = lesson(topic, skill)
                    self.assertEqual(set(row), {"prompt", "solution", "unit", "options"})
                    self.assertIsInstance(row["options"], list)
                    self.assertEqual(len(set(row["options"])), len(row["options"]))
                    self.assertTrue(row["prompt"] and row["solution"])
                    self.assertLessEqual(len(row["prompt"]), 180)
                    self.assertLessEqual(len(row["solution"]), 180)
                    self.assertNotIn(row["prompt"], prompts)
                    prompts.add(row["prompt"])
                    for text in [row["prompt"], row["solution"], row["unit"], *row["options"]]:
                        self.assertNotRegex(text, r"[\u3400-\u9fff]|https?://|@")
                    if chapter:
                        for builders in (daily_items._BUILDERS, daily_quick.BUILDERS):
                            item = builders[topic](Random(101), skill)
                            self.assertNotEqual(row["prompt"], item.stem or item.prompt)
                    row.pop("solution")
                    row["options"].append("changed")
                    clean = lesson(topic, skill)
                    self.assertTrue(clean["solution"])
                    self.assertNotIn("changed", clean["options"])

    def test_worked_answers_follow_the_chapter_skill_order(self):
        expected = (
            ("4 bytes", "00010010", "5E", "0010 0101"),
            ("Negative zero", "1111 1011", "−127", "Signed overflow only"),
            ("1000011", "Lowercase e", "5 bytes", "1 bit"),
            ("5 bits per pixel", "16 bytes", "4 bytes", "4 bits per pixel"),
            ("4 levels", "10 samples", "16 bytes", "3 seconds"),
            ("(3,B) (2,W) (1,B)", "3 pairs", "3 uses", "75% saved"),
        )
        for topic, skills, answers in zip(chapter_run.TOPICS, chapter_run.SKILLS, expected, strict=True):
            for step, (name, answer) in enumerate(zip(skills, answers, strict=True)):
                with self.subTest(skill=name):
                    self.assertTrue(lesson(topic, step)["solution"].startswith(answer))

    def test_invalid_requests_do_not_fall_back_to_another_skill(self):
        first = chapter_run.TOPICS[0]
        for key in [(first, -1), (first, 4), (first, False), (first, "0"), ("Stack", 0),
                    ("Linked list", 5), ("unknown", 4), (None, 1), ([], 4)]:
            self.assertIsNone(lesson(*key))
