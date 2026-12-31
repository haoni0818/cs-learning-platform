"""Pure test reinforcement 2026-12-31 08:55 (tests only, no product change).

Structural invariants for data modules with no test references yet:
g12_review_topics + g12_programming_feedback (positions are stable IDs
for the public build), network_papers_a/b (persisted drill keys), and
cards_paper3 (permanent card IDs; still unpublished teacher drafts).
All modules import with the standard library only, so these run locally
and in CI alike. No real student data; content is the authored bank.
"""
import re
import unittest
from collections import Counter, defaultdict

import cards_paper3
import g12_programming_feedback
import g12_review_topics
import network_papers_a
import network_papers_b


def _items():
    return [
        (ti, si, ii, item)
        for ti, topic in enumerate(g12_review_topics.TOPICS)
        for si, skill in enumerate(topic["skills"])
        for ii, item in enumerate(skill["items"])
    ]


class G12ReviewTopics(unittest.TestCase):
    def test_topic_order_and_shape_are_stable(self):
        topics = g12_review_topics.TOPICS
        self.assertEqual(
            [t["name"] for t in topics],
            ["Python OOP", "Declarative programming", "Assembly language"],
        )
        for topic in topics:
            self.assertEqual(sorted(topic), ["cards", "name", "skills"])
            self.assertEqual(len(topic["skills"]), 3)
            self.assertEqual(len(topic["cards"]), 4)
            for skill in topic["skills"]:
                self.assertEqual(sorted(skill), ["items", "name"])
                self.assertEqual(len(skill["items"]), 4)

    def test_skill_names_unique_within_each_topic(self):
        for topic in g12_review_topics.TOPICS:
            names = [s["name"] for s in topic["skills"]]
            self.assertEqual(len(set(names)), 3)
            self.assertTrue(all(n.strip() for n in names))

    def test_every_item_is_a_six_field_choice_with_distinct_options(self):
        for ti, si, ii, item in _items():
            with self.subTest(at=(ti, si, ii)):
                self.assertEqual(len(item), 6)
                self.assertTrue(all(isinstance(x, str) and x.strip() for x in item))
                # item[1] is correct before shuffling; item[2:4] distractors.
                self.assertEqual(len({item[1], item[2], item[3]}), 3)

    def test_prompts_are_globally_unique(self):
        prompts = [item[0] for *_, item in _items()]
        self.assertEqual(len(prompts), 36)
        self.assertEqual(len(set(prompts)), 36)

    def test_topic_cards_have_unique_nonempty_fronts(self):
        cards = [c for t in g12_review_topics.TOPICS for c in t["cards"]]
        self.assertEqual(len(cards), 12)
        for front, back in cards:  # source cards are (front, back) pairs
            self.assertTrue(front.strip() and back.strip())
        self.assertEqual(len({front for front, _ in cards}), 12)


class G12ProgrammingFeedback(unittest.TestCase):
    def test_feedback_covers_exactly_the_item_coordinates(self):
        self.assertEqual(
            set(g12_programming_feedback.FEEDBACK),
            {(ti, si, ii) for ti, si, ii, _ in _items()},
        )

    def test_tips_are_keyed_by_the_exact_distractor_text(self):
        for ti, si, ii, item in _items():
            tips = g12_programming_feedback.FEEDBACK[(ti, si, ii)][0]
            with self.subTest(at=(ti, si, ii)):
                self.assertEqual(set(tips), {item[2], item[3]})
                self.assertNotIn(item[1], tips)
                self.assertEqual(len(set(tips.values())), 2)
                self.assertTrue(all(v.strip() for v in tips.values()))

    def test_follow_up_is_a_new_two_option_check(self):
        seen = set()
        for ti, si, ii, item in _items():
            _, prompt, answer, other, why = g12_programming_feedback.FEEDBACK[(ti, si, ii)]
            with self.subTest(at=(ti, si, ii)):
                self.assertTrue(all(s.strip() for s in (prompt, answer, other, why)))
                self.assertNotEqual(answer, other)
                self.assertNotEqual(prompt, item[0])
                self.assertNotIn(prompt, seen)
                seen.add(prompt)
        self.assertEqual(len(seen), 36)


class NetworkPaperDrills(unittest.TestCase):
    DRILLS = network_papers_a.DRILLS + network_papers_b.DRILLS

    def test_units_one_to_nine_each_have_exactly_two_drills(self):
        self.assertEqual(len(network_papers_a.DRILLS), 10)
        self.assertEqual(len(network_papers_b.DRILLS), 8)
        self.assertEqual(Counter(d.unit for d in self.DRILLS),
                         {unit: 2 for unit in range(1, 10)})
        self.assertEqual(sorted(d.unit for d in network_papers_a.DRILLS),
                         [1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
        self.assertEqual(sorted(d.unit for d in network_papers_b.DRILLS),
                         [6, 6, 7, 7, 8, 8, 9, 9])

    def test_each_unit_has_one_topic_label(self):
        by_unit = defaultdict(set)
        for drill in self.DRILLS:
            by_unit[drill.unit].add(drill.topic)
        for unit, topics in by_unit.items():
            with self.subTest(unit=unit):
                self.assertEqual(len(topics), 1)
                self.assertTrue(next(iter(topics)).strip())

    def test_keys_are_unique_and_embed_the_question_id(self):
        keys = [d.key for d in self.DRILLS]
        self.assertEqual(len(set(keys)), len(keys))
        for drill in self.DRILLS:
            with self.subTest(key=drill.key):
                self.assertTrue(re.fullmatch(r"9618_[a-z]\d\d_\d\d_q\d+", drill.question_id))
                self.assertIn(drill.question_id.removeprefix("9618_"), drill.key)
                self.assertTrue(drill.key.startswith(f"net1-{drill.unit}-"))

    def test_crop_ranges_and_image_hashes_are_well_formed(self):
        for drill in self.DRILLS:
            with self.subTest(key=drill.key):
                self.assertLessEqual(0, drill.start)
                self.assertLess(drill.start, drill.end)
                self.assertLessEqual(drill.end, 1)
                self.assertTrue(re.fullmatch(r"[0-9a-f]{64}", drill.image_sha256))

    def test_format_skill_and_text_fields(self):
        self.assertEqual(Counter(d.format for d in self.DRILLS),
                         {"term": 11, "choice": 7})
        for drill in self.DRILLS:
            with self.subTest(key=drill.key):
                self.assertIn(drill.skill, (0, 1, 2))
                self.assertTrue(drill.task.strip() and drill.hint.strip())
                self.assertTrue(drill.part.strip())


class Paper3Cards(unittest.TestCase):
    def test_card_ids_are_unique_permanent_and_sequential_per_chapter(self):
        cards = cards_paper3.CARDS
        self.assertEqual(len(cards), 380)
        self.assertEqual(len({c["id"] for c in cards}), 380)
        by_chapter = defaultdict(list)
        for card in cards:
            self.assertTrue(re.fullmatch(r"p3-\d\d-\d\d", card["id"]))
            chapter, number = card["id"].split("-")[1:]
            by_chapter[int(chapter)].append(int(number))
        self.assertEqual(sorted(by_chapter), [13, 14, 15, 16, 17])
        for chapter, numbers in by_chapter.items():
            with self.subTest(chapter=chapter):
                self.assertEqual(numbers, list(range(1, len(numbers) + 1)))

    def test_cards_are_grouped_by_chapter_in_id_order(self):
        chapters = [int(c["id"].split("-")[1]) for c in cards_paper3.CARDS]
        self.assertEqual(chapters, sorted(chapters))

    def test_every_card_topic_is_declared_and_matches_its_chapter(self):
        declared = {t for topics in cards_paper3.CHAPTERS.values() for t in topics}
        self.assertEqual(len(declared), 67)
        for card in cards_paper3.CARDS:
            with self.subTest(card=card["id"]):
                self.assertIn(card["topic"], declared)
                self.assertEqual(int(card["id"].split("-")[1]),
                                 int(card["topic"].split(".")[0]))

    def test_every_declared_topic_has_at_least_one_card(self):
        covered = {c["topic"] for c in cards_paper3.CARDS}
        for chapter, topics in cards_paper3.CHAPTERS.items():
            for topic in topics:
                with self.subTest(chapter=chapter, topic=topic):
                    self.assertIn(topic, covered)
                    self.assertTrue(topic.startswith(f"{chapter}."))

    def test_card_fields_and_unique_fronts(self):
        for card in cards_paper3.CARDS:
            self.assertEqual(sorted(card), ["back", "front", "id", "topic"])
            self.assertTrue(card["front"].strip() and card["back"].strip())
        self.assertEqual(len({c["front"] for c in cards_paper3.CARDS}), 380)

    def test_card_topics_follow_the_declared_chapter_order(self):
        flat = [t for chapter in sorted(cards_paper3.CHAPTERS)
                for t in cards_paper3.CHAPTERS[chapter]]
        index = {topic: i for i, topic in enumerate(flat)}
        sequence = [index[c["topic"]] for c in cards_paper3.CARDS]
        self.assertEqual(sequence, sorted(sequence))


if __name__ == "__main__":
    unittest.main()
