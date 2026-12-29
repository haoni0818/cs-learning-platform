"""Reviewed scopes, conservative selection and reproducible three-option checks."""
from collections import Counter, defaultdict
import unittest

import feedback_items as checks
import exam_points
import learning_links
import network_papers
import paper_drills
import paper_variants
import part_marks


class FeedbackItems(unittest.TestCase):
    def test_conceptual_losses_target_the_specific_marking_point(self):
        # A calculation from the same topic can miss the question entirely.
        # Check the credited concept after shuffling, including adjacent parts.
        groups = (
            ("66 65 65", ("s21_12_q6(b)", "w25_13_q1(b)")),
            ("01 10 10", ("s26_11_q5(a)", "s26_13_q3(b)(i)")),
            ("Bits used for one pixel's colour", ("w24_12_q7(a)(i)",)),
            ("Use fewer bits per pixel", ("s24_13_q2(c)",)),
            ("48", ("s26_13_q3(b)(ii)",)),
            ("Amplitude codes in time order", ("s23_13_q3(c)(i)",)),
            ("Samples taken each second", ("w22_11_q1(d)(i)", "w23_13_q1(b)")),
            ("There are more amplitude levels", ("w22_11_q1(d)(ii)", "s23_13_q3(c)(ii)")),
            ("It stores twice as many samples", ("w21_11_q7(a)(ii)",)),
            ("The download takes less time", ("s23_11_q1(c)(i)", "w21_11_q7(b)(i)")),
            ("RBRBRB", ("s23_11_q1(c)(ii)",)),
            ("3G 1B 1G", ("s24_13_q2(b)(ii)", "s26_13_q3(c)(i)")),
            ("The sum exceeds the largest positive value", ("w24_11_q1(d)",)),
        )
        for correct, targets in groups:
            for target in targets:
                with self.subTest(target=target):
                    name, _, suffix = target.partition("(")
                    key = checks.choose("9618_" + name, {"(" + suffix: (0, 1)}, "seed")
                    item = checks.make(key, "seed", 1)
                    self.assertEqual(item.options[int(item.answer)-1], correct)

    def test_verified_misses_only(self):
        q = "9618_w23_12_q3"
        caps = {"(a)": 1, "(b)(i)": 1, "(b)(ii)": 1, "(b)(iii)": 1, "(c)": 2}
        scores = part_marks.validated({**caps, "(b)(iii)": 0}, caps, 5)
        parts = {p: (s, caps[p]) for p, s in scores.items()}
        key = checks.choose(q, parts, "one")
        self.assertEqual(checks.describe(key), dict(chapter=1, label="Unsigned place values",
                                                   part="(b)(iii)", related=False))
        # A different child is the exact BCD drill. Only select it if missed.
        parts["(b)(ii)"] = (0, 1)
        self.assertEqual(checks.describe(checks.choose(q, parts, "two"))["label"], "Reading BCD")
        for misses in ({"(b)": (0, 3)}, {"(b)(i)": (0, 1)}, {"(b)(ii)": (1, 1)},
                       {"(a)": (2, 1)}, {"(a)": (False, 1)}, {"(a)": 0}, None):
            self.assertIsNone(checks.choose(q, misses, "one"))

    def test_largest_loss_first_then_exact_drill(self):
        q = "9618_w21_11_q8"
        parts = {"(a)": (2, 3), "(b)": (0, 2), "(c)": (0, 4)}
        key = checks.choose(q, parts, "seed")
        self.assertEqual(checks.describe(key), dict(chapter=2, label="Wireless network cards",
                                                   part="(c)", related=False))
        tied = {"(a)": (2, 3), "(b)": (1, 2), "(c)": (3, 4)}
        self.assertEqual(checks.describe(checks.choose(q, tied, "seed"))["part"], "(a)")
        overall = checks.describe(checks.choose(q, {}, "seed"))
        self.assertEqual(overall, dict(chapter=2, label="Network reach", part=None, related=True))

    def test_network_variants_stay_on_the_assessed_skill(self):
        cases = [
            ("9618_w25_13_q4", "(a)", (0, 1)),
            ("9618_w22_12_q10", "(b)(i)", (3,)),
            ("9618_w25_12_q8", "(a)(i)", (1, 3)),
        ]
        for q, part, slots in cases:
            key = checks.choose(q, {part:(0, 1)}, "seed")
            drill = next(d for d in network_papers.catalog() if d.question_id==q and
                         part_marks.normalize(d.part,q)==part)
            allowed = {network_papers.make(drill, "x", slot=s).stem for s in slots}
            for i in range(6):
                self.assertIn(checks.make(key, str(i), 1).stem, allowed)
        for part, concept in [("(b)", "switch"), ("(c)", "radio signal")]:
            key = checks.choose("9618_w21_11_q8", {part:(0, 1)}, "x")
            item = checks.make(key, "x", 1)
            self.assertIn(concept, item.options[int(item.answer)-1])

    def test_total_marks_do_not_name_a_missed_part(self):
        for q in ("9618_s23_13_q2", "9618_w22_11_q8", "9618_w24_13_q8"):
            key = checks.choose(q, {}, "seed")
            self.assertEqual(key, checks.choose(q, {}, "seed"))
            self.assertTrue(checks.describe(key)["related"])
            self.assertIsNone(checks.describe(key)["part"])
        q = "9618_s23_13_q2"
        for part, label in (("(c)", "Thin-client processing"), ("(e)", "Network and host IDs")):
            key = checks.choose(q, {part: (0, 1)}, "seed")
            self.assertEqual(checks.describe(key), dict(chapter=2, label=label, part=part, related=False))

    def test_coverage_and_replay(self):
        # Their linked fields belong to primary Chapter 5 and Chapter 6 questions.
        excluded = {"9618_w24_11_q4", "9618_w25_12_q6"}
        scope = defaultdict(set)
        for topic, questions in learning_links.LINKS.items():
            chapter = learning_links.CHAPTERS[topic]
            if chapter in (1, 2):
                for q in set(questions) - excluded:
                    scope[q, chapter].update(part_marks.labels(topic, q))
        for ch, drills in enumerate((paper_drills.DRILLS, network_papers.catalog()), 1):
            for drill in drills:
                if drill.question_id not in excluded:
                    scope[drill.question_id, ch].add(part_marks.normalize(drill.part, drill.question_id))
        self.assertEqual(Counter(ch for q, ch in scope), {1: 34, 2: 22})
        self.assertEqual(sum(len(parts - {None}) for parts in scope.values()), 143)
        for q in ("9618_w24_11_q4", "9618_s24_11_q99", "s24_13_q5", None):
            self.assertFalse(checks.available(q))
            self.assertIsNone(checks.choose(q, {}, "seed"))
        # The old Chapter 1 drill for (b) stays excluded. A separately
        # checked Chapter 6 parity link only covers (c)(ii).
        self.assertIsNone(checks.choose("9618_w25_12_q6", {"(b)": (0, 1)}, "seed"))
        self.assertIsNone(checks.choose("9618_w25_12_q6", {}, "seed"))

        for (q, chapter), parts in scope.items():
            self.assertTrue(checks.available(q))
            for part in parts | {None}:
                with self.subTest(question=q, part=part):
                    key = checks.choose(q, {part: (0, 1)} if part else {}, "seed")
                    skill = checks.describe(key)
                    self.assertEqual((skill["chapter"], skill["part"], skill["related"]),
                                     (chapter, part, part is None))
                    item = checks.make(key, "seed", 1)
                    self.assertEqual(item, checks.make(key, "seed", 1))
                    self.assertEqual(len(item.options), 3)
                    self.assertEqual(len(set(item.options)), 3)
                    self.assertIn(item.answer, ("1", "2", "3"))
                    for s in (skill["label"], item.stem, item.hint, item.explanation, *item.options):
                        self.assertTrue(s.strip())
                        self.assertNotRegex(s, r"[\u3400-\u9fff]")
                    self.assertNotIn("Choose option ", item.explanation)

    def test_reduced_choice_sets_preserve_the_key(self):
        # Validate the selected option against the original type-aware grader,
        # including spaced hex pixels, RLE and four-choice source questions.
        for d in paper_drills.DRILLS:
            if d.question_id == "9618_w25_12_q6" or not checks.available(d.question_id):
                continue
            for seed in ("alpha", "beta"):
                key = checks.choose(d.question_id, {d.part: (0, 1)}, seed)
                source = paper_variants.make(d.key, f"feedback-v1:{key}:1:{seed}")
                item = checks.make(key, seed, 1)
                value = item.options[int(item.answer) - 1]
                if source.options:
                    self.assertEqual(value, source.options[int(source.answer) - 1])
                else:
                    self.assertTrue(paper_variants.check(source, value))
        with self.assertRaises(ValueError):
            checks.make("retired", "seed", 1)


class ExamFeedback(unittest.TestCase):
    def test_exact_leaf_and_cap_only(self):
        q = "9618_s23_22_q2"
        for invalid in ({}, {None:(2, 9)}, {"(b)":(1, 1)}, {"(b)":(0, 3)},
                        {"(b)(i)":(0, 2)}, {"(a)":(0, True)}, {"(d)":(0, 6)}):
            self.assertIsNone(checks.choose(q, invalid, "day"))
        key = checks.choose(q, {"(a)":(0, 1), "(b)":(0, 2), "(c)":(6, 6)}, "day")
        self.assertEqual(checks.describe(key), dict(chapter=11, label="Date functions",
                                                   part="(b)", related=False))
        self.assertIn("MONTH", checks.make(key, "day", 1).stem)
        # The longer algorithm has several marking points. Its subtotal
        # alone cannot establish which of those skills needs review.
        self.assertIsNone(checks.choose(q, {"(c)":(3, 6)}, "day"))
        parity = "9618_w25_12_q6"
        self.assertIsNone(checks.choose(parity, {"(c)":(0, 2)}, "day"))
        self.assertIsNone(checks.choose(parity, {"(c)(i)":(0, 1)}, "day"))
        key = checks.choose(parity, {"(c)(ii)":(0, 1)}, "day")
        self.assertEqual((checks.describe(key)["chapter"], checks.describe(key)["part"]), (6, "(c)(ii)"))

    def test_overall_requires_confirmed_unsplit_marks(self):
        q = "9618_s25_32_q10"
        for invalid in ({}, {None:(1, 3)}, {None:(4, 4)}, {"(a)":(3, 4)},
                        {None:(3, 4), "(a)":(3, 4)}):
            self.assertIsNone(checks.choose(q, invalid, "day"))
        key = checks.choose(q, {None:(2, 4)}, "day")
        self.assertEqual(checks.describe(key), dict(chapter=17, label="TLS protocols",
                                                   part=None, related=True))

    def test_legacy_keys_and_priority_survive_expansion(self):
        exact = checks.choose("9618_s22_12_q9", {"(a)":(1, 4)}, "review")
        self.assertEqual(exact, "f1-part-net1-4-s22_12_q9-a")
        shared = checks.choose("9618_s25_12_q6", {"(b)":(1, 4)}, "review")
        self.assertEqual(shared, "f1-part-s25_12_q6-b-mobile")
        overall = "9618_w22_11_q8"
        self.assertEqual(checks.choose(overall, {None:(0, 4)}, "review"),
                         checks.choose(overall, {}, "review"))
        q = "9618_w24_13_q8"
        tie = checks.choose(q, {"(b)":(1, 3), "(c)":(0, 2)}, "review")
        self.assertEqual(tie, "f1-part-w24_13_q8-b-signed")
        higher = checks.choose(q, {"(b)":(2, 3), "(c)":(0, 2)}, "review")
        self.assertEqual(checks.describe(higher)["part"], "(c)")

    def test_all_new_checks_are_reproducible_and_vary_across_publications(self):
        reviewed = set()
        for qid, part, sid, cap in exam_points.links():
            with self.subTest(question=qid, part=part):
                key = checks.choose(qid, {part:(0, cap)}, "first")
                self.assertIsNotNone(key)
                self.assertLessEqual(len(key), 140)
                if key.startswith("f1-"):
                    self.assertEqual(checks.describe(key)["part"], part)
                    continue
                point = exam_points.get(sid)
                self.assertEqual(checks.describe(key), dict(chapter=point.chapter, label=point.label,
                                                           part=part, related=part is None))
                expected = {v[0]: v[1:] for v in exam_points.variants(qid, part)}
                self.assertTrue(expected)
                item = checks.make(key, "first", 1)
                self.assertEqual(item, checks.make(key, "first", 3))
                seen = set()
                for i in range(64):
                    item = checks.make(key, str(i), 1)
                    answer, b, c, hint, why = expected[item.stem]
                    self.assertEqual(item.options[int(item.answer)-1], answer)
                    self.assertCountEqual(item.options, (answer, b, c))
                    self.assertEqual((item.hint, item.explanation), (hint, why))
                    seen.add(item.stem)
                    if len(seen) == len(expected):
                        break
                self.assertEqual(seen, set(expected))
                reviewed.add((qid, part))
        self.assertTrue(reviewed)
        self.assertEqual({(q, p) for q, p, *_ in exam_points.links()} - reviewed, {("9618_s25_12_q6", "(b)")})
