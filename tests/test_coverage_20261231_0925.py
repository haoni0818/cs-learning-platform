"""Pure test reinforcement 2026-12-31 09:25 (tests only, no product change).

Structural invariants for authored data modules with no direct test
references yet: network_feedback_a/b/c, network_transfer_a/b,
paper_three_a/b and paper_three_feedback_a/b. Coordinates are stable
IDs for the public build (scripts/guest_advanced.py attaches feedback
by (topic, skill, variant); network_papers._followup picks the transfer
table by unit), so exact grids and exact distractor wording matter.
All modules import with the standard library only, so these run locally
and in CI alike. No real student data; content is the authored bank.
"""
import re
import unittest

import network_feedback_a
import network_feedback_b
import network_feedback_c
import network_papers_a
import network_papers_b
import network_transfer_a
import network_transfer_b
import paper_three_a
import paper_three_b
import paper_three_feedback_a
import paper_three_feedback_b
from scripts.guest_networks import network_topics

NET_FEEDBACK = (
    network_feedback_a.FEEDBACK,
    network_feedback_b.FEEDBACK,
    network_feedback_c.FEEDBACK,
)
PAPER3_TOPICS = paper_three_a.TOPICS + paper_three_b.TOPICS
PAPER3_FEEDBACK = (
    paper_three_feedback_a.FEEDBACK,
    paper_three_feedback_b.FEEDBACK,
)


def _paper3_items():
    return [
        (13 + ti, si, ii, item)
        for ti, topic in enumerate(PAPER3_TOPICS)
        for si, skill in enumerate(topic["skills"])
        for ii, item in enumerate(skill["items"])
    ]


class NetworkFeedback(unittest.TestCase):
    def test_modules_partition_topics_1_to_9_without_overlap(self):
        # guest_advanced merges the three tables with |, so any overlap
        # would silently drop a topic's feedback.
        for table, first in zip(NET_FEEDBACK, (1, 4, 7)):
            self.assertEqual(
                set(table),
                {(t, s, v) for t in range(first, first + 3)
                 for s in range(3) for v in range(4)},
            )
        merged = {}
        for table in NET_FEEDBACK:
            merged.update(table)
        self.assertEqual(len(merged), 108)

    def test_keys_are_in_coordinate_order(self):
        # Source order is the reading order reviewers scan; a stray
        # out-of-order entry usually means a mis-keyed coordinate.
        for table in NET_FEEDBACK:
            self.assertEqual(list(table), sorted(table))

    def test_every_row_has_two_distinct_tips_and_a_two_option_check(self):
        for table in NET_FEEDBACK:
            for key, (tips, prompt, answer, other, why) in table.items():
                with self.subTest(key=key):
                    self.assertEqual(len(tips), 2)
                    self.assertEqual(len(set(tips.values())), 2)
                    self.assertNotEqual(answer, other)
                    for text in (*tips, *tips.values(), prompt, answer, other, why):
                        self.assertTrue(text.strip())

    def test_tips_are_keyed_by_the_exact_source_distractors(self):
        # Feedback attaches by distractor wording after shuffling; a
        # reworded option without a matching tip edit must fail here.
        merged = {}
        for table in NET_FEEDBACK:
            merged.update(table)
        for n, topic in enumerate(network_topics(), 1):
            for s, skill in enumerate(topic["skills"]):
                for v, item in enumerate(skill["items"]):
                    with self.subTest(topic=n, skill=s, variant=v):
                        self.assertEqual(
                            set(merged[(n, s, v)][0]),
                            set(item["options"]) - {item["answer"]},
                        )

    def test_check_prompts_are_new_and_globally_unique(self):
        source = {
            item["prompt"]
            for topic in network_topics()
            for skill in topic["skills"]
            for item in skill["items"]
        }
        checks = [row[1] for table in NET_FEEDBACK for row in table.values()]
        self.assertEqual(len(checks), len(set(checks)))
        self.assertTrue(source.isdisjoint(checks))


class NetworkTransfer(unittest.TestCase):
    def test_tables_cover_exactly_the_paper_drills_in_their_unit_range(self):
        # network_papers._followup selects table a for units 1-5 and b
        # for units 6-9, then indexes by question_id; a missing key is
        # a KeyError at review time, an extra key is dead content.
        for drills, table, units in (
            (network_papers_a.DRILLS, network_transfer_a.TRANSFER, range(1, 6)),
            (network_papers_b.DRILLS, network_transfer_b.TRANSFER, range(6, 10)),
        ):
            self.assertTrue(all(d.unit in units for d in drills))
            self.assertEqual(
                {d.question_id.removeprefix("9618_") for d in drills},
                set(table),
            )

    def test_shared_question_ids_mean_different_skills_per_table(self):
        # The same past-paper question can exercise different skills in
        # different units; the overlap is intentional and the two
        # entries must not collapse into one another.
        shared = set(network_transfer_a.TRANSFER) & set(network_transfer_b.TRANSFER)
        self.assertEqual(shared, {"s21_11_q4", "s23_13_q2"})
        for key in shared:
            self.assertNotEqual(
                network_transfer_a.TRANSFER[key][0],
                network_transfer_b.TRANSFER[key][0],
            )
            self.assertTrue(
                {e[0] for e in network_transfer_a.TRANSFER[key][1]}.isdisjoint(
                    e[0] for e in network_transfer_b.TRANSFER[key][1]
                )
            )

    def test_every_entry_has_a_label_and_four_examples(self):
        # Slots 0-2 are the spaced reviews, slot 3 the spare; make()
        # indexes cases[slot] directly.
        entries = [
            *network_transfer_a.TRANSFER.items(),
            *network_transfer_b.TRANSFER.items(),
        ]
        self.assertEqual(len(entries), 18)
        self.assertEqual(len({label for _, (label, _) in entries}), 18)
        for key, (label, examples) in entries:
            with self.subTest(key=key):
                self.assertTrue(re.fullmatch(r"[ws]\d{2}_\d{2}_q\d+", key))
                self.assertTrue(label.strip())
                self.assertEqual(len(examples), 4)

    def test_examples_have_distinct_options_and_nonempty_fields(self):
        for table in (network_transfer_a.TRANSFER, network_transfer_b.TRANSFER):
            for key, (_, examples) in table.items():
                for example in examples:
                    with self.subTest(key=key, prompt=example[0][:40]):
                        self.assertEqual(len(example), 6)
                        self.assertEqual(len({example[1], example[2], example[3]}), 3)
                        self.assertTrue(all(text.strip() for text in example))

    def test_example_prompts_are_globally_unique(self):
        prompts = [
            example[0]
            for table in (network_transfer_a.TRANSFER, network_transfer_b.TRANSFER)
            for _, examples in table.values()
            for example in examples
        ]
        self.assertEqual(len(prompts), 72)
        self.assertEqual(len(prompts), len(set(prompts)))


class PaperThreeTopics(unittest.TestCase):
    def test_chapters_13_to_18_in_order_with_stable_shape(self):
        # guest_advanced enumerates chapters from 13, so topic order is
        # the chapter number; each topic needs 3 skills x 4 items and
        # 4 cards or the public build raises.
        self.assertEqual(len(paper_three_a.TOPICS), 3)
        self.assertEqual(len(paper_three_b.TOPICS), 3)
        for ti, topic in enumerate(PAPER3_TOPICS):
            with self.subTest(topic=topic["name"]):
                self.assertTrue(topic["name"].startswith(f"{13 + ti} · "))
                self.assertEqual(len(topic["skills"]), 3)
                self.assertEqual(len(topic["cards"]), 4)
                for skill in topic["skills"]:
                    self.assertEqual(len(skill["items"]), 4)

    def test_skill_names_unique_within_each_chapter(self):
        for topic in PAPER3_TOPICS:
            names = [skill["name"] for skill in topic["skills"]]
            self.assertEqual(len(names), len(set(names)))
            self.assertTrue(all(name.strip() for name in names))

    def test_items_have_distinct_options_and_nonempty_fields(self):
        for chapter, s, v, item in _paper3_items():
            with self.subTest(chapter=chapter, skill=s, variant=v):
                self.assertEqual(len(item), 6)
                # First option is the key before shuffling.
                self.assertEqual(len({item[1], item[2], item[3]}), 3)
                self.assertTrue(all(text.strip() for text in item))

    def test_item_prompts_globally_unique(self):
        prompts = [item[0] for *_, item in _paper3_items()]
        self.assertEqual(len(prompts), 72)
        self.assertEqual(len(prompts), len(set(prompts)))

    def test_card_fronts_unique_and_backs_nonempty(self):
        cards = [card for topic in PAPER3_TOPICS for card in topic["cards"]]
        self.assertEqual(len(cards), 24)
        self.assertEqual(len({front for front, _ in cards}), 24)
        for front, back in cards:
            self.assertTrue(front.strip())
            self.assertTrue(back.strip())


class PaperThreeFeedback(unittest.TestCase):
    def test_modules_partition_chapters_13_to_18_without_overlap(self):
        for table, first in zip(PAPER3_FEEDBACK, (13, 16)):
            self.assertEqual(
                set(table),
                {(c, s, v) for c in range(first, first + 3)
                 for s in range(3) for v in range(4)},
            )
            self.assertEqual(list(table), sorted(table))

    def test_tips_are_keyed_by_the_exact_source_distractors(self):
        merged = {}
        for table in PAPER3_FEEDBACK:
            merged.update(table)
        for chapter, s, v, item in _paper3_items():
            with self.subTest(chapter=chapter, skill=s, variant=v):
                tips = merged[(chapter, s, v)][0]
                self.assertEqual(set(tips), {item[2], item[3]})
                self.assertNotIn(item[1], tips)

    def test_checks_are_new_unique_and_two_option(self):
        source = {item[0] for *_, item in _paper3_items()}
        rows = [row for table in PAPER3_FEEDBACK for row in table.values()]
        checks = [row[1] for row in rows]
        self.assertEqual(len(checks), 72)
        self.assertEqual(len(checks), len(set(checks)))
        self.assertTrue(source.isdisjoint(checks))
        for tips, prompt, answer, other, why in rows:
            self.assertEqual(len(set(tips.values())), 2)
            self.assertNotEqual(answer, other)
            self.assertTrue(all(
                text.strip()
                for text in (*tips.values(), prompt, answer, other, why)
            ))


if __name__ == "__main__":
    unittest.main()
