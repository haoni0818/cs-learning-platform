"""Pure test reinforcement 2026-12-31 10:55 (tests only, no product change).

Cross-module invariants for the authored AS card decks
(cards_systems/software/programming via as_cards), the Chapter 2
network variant tables (network_variants_a/b against network_items and
the systems deck), and the daily_theory/daily_programming generators
(determinism, Item shape, option-index integrity, gate truth tables).
All inputs are synthetic; every module imported here is standard-library
only, so the file runs locally and in CI without stubs.
"""
import re
import unittest
from collections import defaultdict
from random import Random

import as_cards
import cards_programming
import cards_software
import cards_systems
import daily_items
import daily_logic
import daily_programming
import daily_theory
import network_items
import network_variants_a
import network_variants_b
import starter_cards

DECKS = (
    ("systems", cards_systems.CARDS, (2, 3, 4)),
    ("software", cards_software.CARDS, (5, 6, 7, 8)),
    ("programming", cards_programming.CARDS, (9, 10, 11, 12)),
)
ID_RE = re.compile(r"as-(\d\d)-(\d\d)-([1-4])\Z")


def _prefix(card_id):
    return card_id.rsplit("-", 1)[0]


class CardDeckCrossInvariants(unittest.TestCase):
    def test_chapter_partition_is_contiguous_and_disjoint(self):
        seen = []
        for _name, cards, chapters in DECKS:
            found = sorted({int(ID_RE.fullmatch(c["id"]).group(1)) for c in cards})
            self.assertEqual(found, list(chapters))
            seen.extend(found)
        # Chapters 2..12 exactly once across the three decks: no gap that
        # would strand a chapter without cards, no overlap double-counting
        # a chapter in the AS progress total.
        self.assertEqual(sorted(seen), list(range(2, 13)))

    def test_topic_numbering_is_sequential_within_each_chapter(self):
        for _name, cards, _chapters in DECKS:
            by_chapter = defaultdict(set)
            for card in cards:
                match = ID_RE.fullmatch(card["id"])
                by_chapter[int(match.group(1))].add(int(match.group(2)))
            for chapter, numbers in by_chapter.items():
                self.assertEqual(
                    sorted(numbers), list(range(1, max(numbers) + 1)),
                    f"chapter {chapter} topic numbers have a gap")

    def test_each_prefix_is_one_topic_with_slots_1_to_4_in_order(self):
        total_prefixes = 0
        for _name, cards, _chapters in DECKS:
            groups = defaultdict(list)
            for card in cards:
                groups[_prefix(card["id"])].append(card)
            total_prefixes += len(groups)
            for prefix, group in groups.items():
                self.assertEqual([c["id"][-1] for c in group],
                                 ["1", "2", "3", "4"], prefix)
                self.assertEqual(len({c["topic"] for c in group}), 1, prefix)
        self.assertEqual(total_prefixes, 91)

    def test_topics_are_disjoint_across_all_four_decks(self):
        topic_sets = [{c["topic"] for c in cards} for _n, cards, _c in DECKS]
        topic_sets.append({c["topic"] for c in starter_cards.CARDS})
        union = set().union(*topic_sets)
        self.assertEqual(len(union), sum(len(s) for s in topic_sets))
        self.assertEqual(len(union), 97)

    def test_ids_fronts_and_backs_are_globally_unique_and_clean(self):
        cards = as_cards.CARDS
        for field in ("id", "front", "back"):
            values = [c[field] for c in cards]
            self.assertEqual(len(values), len(set(values)), field)
        for card in cards:
            self.assertEqual(sorted(card), ["back", "front", "id", "topic"])
            for field in ("front", "back", "topic"):
                self.assertTrue(card[field].strip(), card["id"])
                self.assertEqual(card[field], card[field].strip(), card["id"])
            self.assertNotEqual(card["front"], card["back"], card["id"])

    def test_as_cards_index_and_grouping_match_the_decks(self):
        expected = (starter_cards.CARDS + cards_systems.CARDS
                    + cards_software.CARDS + cards_programming.CARDS)
        self.assertEqual(as_cards.CARDS, expected)
        self.assertEqual(len(as_cards.BY_ID), len(expected))
        for card in expected:
            self.assertIs(as_cards.BY_ID[card["id"]], card)
        grouped = defaultdict(list)
        for card in expected:
            grouped[card["topic"]].append(card["id"])
        self.assertEqual(as_cards.TOPICS,
                         {topic: tuple(ids) for topic, ids in grouped.items()})


class NetworkVariantInvariants(unittest.TestCase):
    def test_variant_tables_form_a_complete_9_by_3_grid(self):
        first, last = network_variants_a.EXTRA, network_variants_b.EXTRA
        self.assertFalse(set(first) & set(last))
        self.assertEqual(set(first) | set(last),
                         {(unit, skill) for unit in range(1, 10)
                          for skill in range(3)})
        self.assertEqual({unit for unit, _s in first}, {1, 2, 3, 4, 5})
        self.assertEqual({unit for unit, _s in last}, {6, 7, 8, 9})

    def test_each_key_holds_exactly_variants_2_and_3(self):
        for table in (network_variants_a.EXTRA, network_variants_b.EXTRA):
            for key, pair in table.items():
                self.assertEqual(len(pair), 2, key)

    def test_every_case_has_six_clean_fields_and_distinct_options(self):
        for table in (network_variants_a.EXTRA, network_variants_b.EXTRA):
            for key, pair in table.items():
                for case in pair:
                    self.assertEqual(len(case), 6, key)
                    prompt, correct, wrong_a, wrong_b, hint, solution = case
                    for field in case:
                        self.assertIsInstance(field, str, key)
                        self.assertTrue(field.strip(), key)
                    # First option is the correct one before shuffling, so
                    # all three options must differ or grading is ambiguous.
                    self.assertEqual(len({correct, wrong_a, wrong_b}), 3, key)
                    self.assertNotEqual(hint, solution, key)

    def test_prompts_are_unique_across_both_tables(self):
        prompts = [case[0]
                   for table in (network_variants_a.EXTRA,
                                 network_variants_b.EXTRA)
                   for pair in table.values() for case in pair]
        self.assertEqual(len(prompts), 54)
        self.assertEqual(len(prompts), len(set(prompts)))

    def test_grid_aligns_with_network_items_skills(self):
        self.assertEqual(len(network_items.TOPICS), 9)
        self.assertEqual(len(network_items.TITLES), 9)
        self.assertEqual([len(skills) for skills in network_items.SKILLS],
                         [3] * 9)
        for skills in network_items.SKILLS:
            self.assertEqual(len(set(skills)), 3)

    def test_unit_topics_match_the_systems_card_deck(self):
        # scripts/guest_networks.py joins these two sources by unit number;
        # a drift here would pair network cases with the wrong deck topic.
        for unit, topic in enumerate(network_items.TOPICS, 1):
            rows = [c for c in cards_systems.CARDS
                    if c["id"].startswith(f"as-02-{unit:02d}-")]
            self.assertEqual(len(rows), 4, unit)
            self.assertEqual({c["topic"] for c in rows}, {topic}, unit)


class DailyGeneratorInvariants(unittest.TestCase):
    BUILDERS = {**daily_theory.BUILDERS, **daily_programming.BUILDERS}

    def test_builder_topics_do_not_collide_with_other_daily_sources(self):
        self.assertFalse(set(daily_theory.BUILDERS)
                         & set(daily_programming.BUILDERS))
        self.assertFalse(set(self.BUILDERS) & set(daily_logic.BUILDERS))
        self.assertFalse(set(self.BUILDERS) & set(daily_items.TOPICS))
        self.assertEqual(len(self.BUILDERS), 24)

    def test_every_builder_is_deterministic_for_a_given_seed(self):
        for topic, build in self.BUILDERS.items():
            for seed in range(10):
                self.assertEqual(build(Random(f"det-{seed}")),
                                 build(Random(f"det-{seed}")), topic)

    def test_generated_items_are_well_formed_across_seeds(self):
        for topic, build in self.BUILDERS.items():
            for seed in range(20):
                item = build(Random(f"shape-{seed}"))
                for field in (item.prompt, item.unit, item.hint,
                              item.explanation, item.answer):
                    self.assertIsInstance(field, str, topic)
                    self.assertTrue(field.strip(), topic)
                self.assertEqual(item.answer, item.answer.strip(), topic)

    def test_option_items_point_at_a_real_distinct_option(self):
        seen_option_topics = set()
        for topic, build in self.BUILDERS.items():
            for seed in range(30):
                item = build(Random(f"opt-{seed}"))
                if not item.options:
                    continue
                seen_option_topics.add(topic)
                self.assertEqual(len(item.options), len(set(item.options)),
                                 topic)
                index = int(item.answer)
                self.assertTrue(1 <= index <= len(item.options), topic)
                self.assertTrue(item.stem.strip(), topic)
                self.assertIn(item.stem, item.prompt, topic)
        # Both generator families must actually exercise the option path.
        self.assertTrue(seen_option_topics & set(daily_theory.BUILDERS))
        self.assertTrue(seen_option_topics & set(daily_programming.BUILDERS))

    def test_builders_vary_their_prompts_across_seeds(self):
        for topic, build in self.BUILDERS.items():
            prompts = {build(Random(f"vary-{seed}")).prompt
                       for seed in range(30)}
            self.assertGreaterEqual(len(prompts), 5, topic)

    def test_gate_truth_tables_match_independent_logic(self):
        logic = {
            "AND": lambda a, b: a & b,
            "OR": lambda a, b: a | b,
            "XOR": lambda a, b: a ^ b,
            "NAND": lambda a, b: 1 - (a & b),
            "NOR": lambda a, b: 1 - (a | b),
        }
        self.assertEqual(set(daily_theory._GATES), set(logic))
        self.assertEqual(set(daily_theory._RULES), set(logic))
        for gate, fn in logic.items():
            expected = "".join(str(fn(a, b))
                               for a in (0, 1) for b in (0, 1))
            self.assertEqual(daily_theory._GATES[gate], expected, gate)
            self.assertEqual(daily_theory._apply(gate, "0011", "0101"),
                             expected, gate)
            # Complement pairs must stay complements.
        self.assertEqual(
            "".join("1" if bit == "0" else "0"
                    for bit in daily_theory._GATES["AND"]),
            daily_theory._GATES["NAND"])
        self.assertEqual(
            "".join("1" if bit == "0" else "0"
                    for bit in daily_theory._GATES["OR"]),
            daily_theory._GATES["NOR"])

    def test_number_helper_choice_stem_extraction_and_guard(self):
        item = daily_theory._number(
            "Which gate?\n1 AND, 2 OR. Give its number.", "option",
            "hint", "work", 2, choices=["AND", "OR"])
        self.assertEqual(item.stem, "Which gate?")
        self.assertEqual(item.options, ("AND", "OR"))
        self.assertEqual(item.answer, "2")
        plain = daily_theory._number("How many?", "hosts", "h", "w", 62)
        self.assertEqual((plain.answer, plain.options, plain.stem),
                         ("62", (), ""))
        with self.assertRaises(ValueError):
            daily_theory._number("1 AND, 2 OR", "option", "h", "w", 1,
                                 choices=["AND", "OR"])

    def test_bits_csv_and_records_helpers(self):
        item = daily_theory._bits("Give bits.", "h", "w", "0101")
        self.assertEqual((item.unit, item.answer, item._notation),
                         ("4 bits", "0101", "binary"))
        self.assertEqual(daily_theory._csv([1, "NULL", 3]), "1, NULL, 3")
        self.assertEqual(daily_theory._csv([]), "")
        self.assertEqual(daily_theory._records([(1, 5), (2, 7)]),
                         "(1,5) (2,7)")
        self.assertEqual(daily_theory._records([]), "")

    def test_programming_choose_answer_index_tracks_the_right_option(self):
        for seed in range(40):
            item = daily_programming._choose(
                Random(seed), "Pick one?", "RIGHT",
                ["wrong-a", "wrong-b", "wrong-c"], "hint", "Because.")
            self.assertEqual(sorted(item.options),
                             ["RIGHT", "wrong-a", "wrong-b", "wrong-c"])
            index = int(item.answer)
            self.assertEqual(item.options[index - 1], "RIGHT")
            self.assertIn(f"Choose option {index} (RIGHT).",
                          item.explanation)
            self.assertEqual(item.stem, "Pick one?")
            self.assertTrue(item.prompt.startswith("Pick one?\n1. "))


if __name__ == "__main__":
    unittest.main()
