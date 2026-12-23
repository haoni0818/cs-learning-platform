"""Public Chapter 2 checks use only the authored cases and browser keys."""
import json
import re
import unittest

import network_items
from scripts.guest_networks import network_topics, FIRST, LAST


class PublicNetworks(unittest.TestCase):
    def test_mail_scenario_states_the_network_and_explains_imap_up_front(self):
        item = network_topics()[8]["skills"][0]["items"][0]
        self.assertIn("over the Internet", item["prompt"])
        self.assertIn("IMAP, a mail retrieval protocol", item["prompt"])

    def test_the_right_answer_follows_the_choice_when_positions_change(self):
        topics = network_topics()
        prompts = set()
        self.assertEqual([t["name"] for t in topics], list(network_items.TITLES))
        self.assertEqual(network_topics(), topics)
        for unit, topic in enumerate(topics, 1):
            self.assertEqual(tuple(s["name"] for s in topic["skills"]), network_items.SKILLS[unit-1])
            self.assertEqual(len(topic["cards"]), 4)
            for card in topic["cards"]:
                self.assertEqual(set(card), {"front", "back"})
                self.assertTrue(card["front"] and card["back"])
            for skill, spec in enumerate(topic["skills"]):
                self.assertEqual(len(spec["items"]), 4)
                self.assertEqual({q["key"] for q in spec["items"]}, {0, 1, 2})
                for index, q in enumerate(spec["items"]):
                    self.assertNotIn(q["prompt"], prompts)
                    prompts.add(q["prompt"])
                    self.assertEqual(len(set(q["options"])), 3)
                    self.assertEqual(q["format"], "choice")
                    if index < 2:
                        old = network_items.item_for(unit, skill, index, "test")
                        expected = old.options[old.key]
                        self.assertEqual(q["prompt"], old.prompt)
                        self.assertEqual(q["explanation"], old.worked)
                    else:
                        expected = (FIRST if unit <= 5 else LAST)[unit, skill][index-2][1]
                    self.assertEqual(q["answer"], expected)
                    self.assertEqual(q["options"][q["key"]], expected)
        self.assertEqual(len(prompts), 108)
        text = json.dumps(topics, ensure_ascii=False)
        self.assertNotRegex(text, re.compile(r"[\u3400-\u9fff]|@|</script|CS-[0-9A-Z]{8}", re.I))
        self.assertNotIn("question_id", text)
        self.assertNotIn("mark_scheme", text)
