"""Fresh short questions must practise the same distinction as the feedback."""

from random import Random
import unittest

import daily_items
import daily_quick
import feedback_items
import homework_skills
import network_items


class HomeworkSkills(unittest.TestCase):
    def part(self, question, part):
        key = feedback_items.choose("9618_" + question, {part: (0, 1)}, "fixture")
        self.assertIsNotNone(key)
        return homework_skills.target(key)

    def test_same_paper_different_operations(self):
        # The topic alone cannot distinguish units, unsigned, hex and BCD.
        cases = [
            ("s24_13_q1", "(a)", 1, 0, "KiB"),
            ("s24_13_q1", "(b)", 1, 2, "hexadecimal"),
            ("w23_12_q3", "(b)(ii)", 1, 3, "BCD"),
            ("w23_12_q3", "(b)(iii)", 1, 1, "unsigned"),
            ("s23_12_q4", "(b)", 2, 0, "one's complement"),
            ("s22_11_q1", "(b)", 2, 1, "two's complement"),
            ("s23_13_q3", "(c)(ii)", 5, 0, "amplitude levels"),
            ("w22_11_q1", "(d)(i)", 5, 1, "samples"),
            ("w21_11_q7", "(a)(ii)", 5, 2, "uncompressed audio"),
        ]
        for q, part, unit, skill, cue in cases:
            with self.subTest(question=q, part=part):
                topic, slot = self.part(q, part)
                self.assertEqual((topic, slot), (daily_items.TOPICS[unit - 1], skill))
                item = daily_quick.BUILDERS[topic](Random("lesson"), slot)
                self.assertIn(cue, item.prompt)
                self.assertTrue(daily_items.check(item, item.answer))

    def test_hardware_and_wireless_choices_fit_the_part(self):
        cases = [
            ("w21_11_q8", "(b)", (4, 0, 0), "port 3"),
            ("w21_11_q8", "(c)", (4, 1, 1), "wireless network interface card"),
            ("s24_13_q5", "(c)(ii)", (6, 2, 1), "random backoff"),
            ("s25_12_q6", "(d)", (3, 1, 0), "central switch"),
        ]
        for q, part, expected, cue in cases:
            with self.subTest(question=q, part=part):
                topic, slot = self.part(q, part)
                self.assertEqual((topic, slot), (network_items.TOPICS[expected[0] - 1], expected))
                item = network_items.item_for(*slot, "fixture")
                self.assertIn(cue, item.options[item.key])

    def test_mapped_network_scenarios_do_not_repeat_the_check(self):
        for key, entry in feedback_items._index()[0].items():
            target = homework_skills.target(key)
            if entry.chapter != 2 or not target:
                continue
            with self.subTest(key=key):
                topic, (unit, skill, variant) = target
                self.assertEqual(topic, network_items.TOPICS[unit - 1])
                self.assertNotEqual(unit, 7)
                original = feedback_items.make(key, "fixture", 1)
                for case in (0, 1) if variant is None else (variant,):
                    self.assertNotEqual((unit, skill, case), feedback_items._NETWORK.get(entry.skill))
                    follow = network_items.item_for(unit, skill, case, "repeat")
                    self.assertNotEqual(original.stem, follow.prompt)
                    self.assertEqual(len(set(follow.options)), 3)

    def test_no_inference_from_neighbouring_skills_or_unknown_keys(self):
        # Signed overflow cannot stand in for unsigned subtraction. The
        # second wireless scenario tests congestion, unrelated to mobility.
        for q, part in [("s24_12_q7", "(b)"), ("s23_13_q2", "(d)"),
                        ("s24_11_q8", "(b)(ii)"), ("s26_12_q1", "(b)")]:
            self.assertIsNone(self.part(q, part))
        for key in (None, [], "", "retired", "wnic", "f1-part-unknown-wnic"):
            self.assertIsNone(homework_skills.target(key))
