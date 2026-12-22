"""Targeted Chapter 2 daily cases and existing IPv4 receipt compatibility."""

import unittest

import daily_items
import daily_network
import daily_quick
import network_items


class DailyNetwork(unittest.TestCase):
    def test_v1_slots_replay_the_source_choices_and_grade_the_displayed_index(self):
        # One frozen seed for each (skill, case) in 00, 01, 10, 11, 20, 21 order.
        samples = {
            1: (4, 7, 0, 1, 2, 5), 2: (7, 22, 9, 1, 5, 0),
            3: (5, 0, 7, 3, 1, 2), 4: (0, 1, 8, 10, 14, 3),
            5: (7, 4, 1, 9, 2, 0), 6: (3, 1, 5, 2, 0, 8),
            8: (0, 6, 1, 19, 4, 5), 9: (5, 4, 12, 2, 3, 0),
        }
        topics = tuple(network_items.TOPICS[u - 1] for u in samples)
        self.assertTrue(set(topics).isdisjoint(daily_items.PRACTICE_TOPICS))
        self.assertEqual(daily_items.SUPPORTED_TOPICS, daily_items.PRACTICE_TOPICS + topics)
        for unit, seeds in samples.items():
            topic = network_items.TOPICS[unit - 1]
            for slot, number in enumerate(seeds):
                with self.subTest(unit=unit, slot=slot):
                    seed = f"daily-{number}"
                    expected = unit, slot // 2, slot % 2
                    self.assertEqual(daily_network.scope(topic, seed), expected)
                    source = network_items.item_for(*expected, seed)
                    item = daily_items.make(topic, seed)
                    self.assertEqual(item, daily_quick.make(topic, seed))
                    self.assertEqual(daily_items.skill_for(topic, seed), 4)
                    self.assertEqual((item.hint, item.explanation), (source.hint, source.worked))
                    self.assertEqual((item.stem, item.options), (source.prompt, source.options))
                    for i, choice in enumerate(item.options, 1):
                        self.assertIn(f"{i}. {choice}", item.prompt)
                        self.assertEqual(daily_items.check(item, str(i)), i == source.key + 1)
                    with self.assertRaises(ValueError):
                        daily_items.check(item, "4")

    def test_ip_keeps_its_original_daily_generator(self):
        topic = network_items.TOPICS[6]
        self.assertIn(topic, daily_items.PRACTICE_TOPICS)
        with self.assertRaises(ValueError):
            daily_network.scope(topic, "replay")
        item = daily_items.make(topic, "replay")
        self.assertIn("/26", item.prompt)
        self.assertEqual((item.unit, item.options, item.answer), ("hosts", (), "62"))
        self.assertEqual(daily_quick.make(topic, "replay"), item)
