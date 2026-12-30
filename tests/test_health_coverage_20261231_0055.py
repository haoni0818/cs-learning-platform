"""Boundary coverage for thinly tested pure-logic modules (health round
2026-12-31 00:55). Synthetic inputs only; no production code changes.

Modules: lesson_plan.draft (previously 2 tests), interaction_policy
.scripted_response (a handful of utterances), paper_literal.literals/agrees
(only exercised indirectly via teacher-assist). These pin current intended
behaviour at the edges: phase minutes always sum to the lesson length,
only whole-utterance explicit requests trigger a scripted reply, and an
uncertain literal never generates or vetoes credit.
"""
import unittest

from interaction_policy import DEMO_ACTIONS, scripted_response
from lesson_plan import draft
from paper_literal import agrees, literals


def _row(type_id, not_assessed=0, review_due=0, needs=0, available=1):
    return {
        "type_id": type_id,
        "title": type_id.upper(),
        "topic": "Topic",
        "available_variants": available,
        "counts": {"not_assessed": not_assessed, "needs_practice": needs},
        "review_due": review_due,
        "inventory_gaps": 0,
    }


class LessonPlanBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.overview = {
            "types": [
                _row("b", not_assessed=5, review_due=2),
                _row("a", not_assessed=5, review_due=9),
                _row("c", not_assessed=9, review_due=9),
                _row("d", available=0),
            ],
            "reteach_priorities": ["c", "b", "a"],
            "roster": [1, 2, 3],
        }

    def test_phase_minutes_sum_to_lesson_length_at_every_valid_length(self):
        for minutes in range(15, 121):
            plan = draft(self.overview, minutes)
            self.assertEqual(
                sum(phase["minutes"] for phase in plan["phases"]), minutes
            )
            self.assertTrue(all(phase["minutes"] >= 0 for phase in plan["phases"]))

    def test_invalid_lengths_rejected_including_bool_and_float(self):
        for bad in (14, 121, 40.0, True, "40", None):
            with self.subTest(minutes=bad):
                with self.assertRaises(ValueError):
                    draft(self.overview, bad)

    def test_focus_capped_at_two_in_priority_order(self):
        plan = draft(self.overview, 40)
        self.assertEqual([row["type_id"] for row in plan["focus"]], ["c", "b"])
        self.assertTrue(all(row["roster_size"] == 3 for row in plan["focus"]))

    def test_diagnostic_and_due_candidates_sort_with_id_tiebreak(self):
        plan = draft(self.overview, 40)
        # Most not-assessed first; the 5/5 tie breaks by type_id, and the
        # type with no available variants is never a diagnostic candidate.
        self.assertEqual(
            [row["type_id"] for row in plan["diagnostic_candidates"]], ["c", "a"]
        )
        # Most overdue first; the 9/9 tie breaks by type_id.
        self.assertEqual(
            [row["type_id"] for row in plan["spaced_review_candidates"]],
            ["a", "c"],
        )

    def test_empty_overview_collects_evidence_instead_of_inventing_focus(self):
        plan = draft({"types": [], "reteach_priorities": [], "roster": []}, 15)
        self.assertEqual(plan["focus"], [])
        self.assertEqual(plan["diagnostic_candidates"], [])
        self.assertEqual(plan["phases"][1]["title"], "Evidence collection")


class ScriptedResponseBoundaryTests(unittest.TestCase):
    def test_every_registered_utterance_produces_a_reply(self):
        for utterance in DEMO_ACTIONS:
            with self.subTest(utterance=utterance):
                self.assertIsNotNone(scripted_response("demo-n1", utterance))

    def test_case_whitespace_and_terminal_punctuation_normalised(self):
        self.assertIn("Take your time", scripted_response("demo-n1", "  WAIT A SECOND!! "))
        self.assertIn("small step", scripted_response("demo-n1", "Please slow down..."))
        self.assertIn("stop here", scripted_response("demo-n1", "STOP TUTORING!"))
        self.assertIsNotNone(scripted_response("demo-n1", "换个例子。"))

    def test_embedded_negated_or_quoted_requests_do_not_trigger(self):
        # Deliberately narrow: whole utterances only, no tone/negation parsing.
        for message in (
            "do not slow down",
            "slow down please",
            '"slow down"',
            "I said wait a second ago",
            "",
            "   ",
        ):
            with self.subTest(message=message):
                self.assertIsNone(scripted_response("demo-n1", message))

    def test_explain_and_example_share_the_worked_example(self):
        direct = scripted_response("demo-d1", "explain directly")
        example = scripted_response("demo-d1", "another example")
        self.assertEqual(direct, example)
        self.assertIn("1010 is 8 + 2 = 10", direct)

    def test_unknown_question_falls_back_without_inventing_an_explanation(self):
        reply = scripted_response("no-such-question", "explain directly")
        self.assertIn("does not have a worked explanation", reply)


class PaperLiteralBoundaryTests(unittest.TestCase):
    def test_only_single_mark_parts_with_unambiguous_values_are_kept(self):
        rubric = (
            "1(a) | 0A 1f | 1\n"
            "1(b) | 1 mark for a correct answer: | 1\n-27\n"
            "1(c) | 42 | 2\n"
            "Verified marks: sample\n"
        )
        self.assertEqual(
            literals(rubric, {"(a)": 1, "(b)": 1, "(c)": 2}),
            {"(a)": "0A1F", "(b)": "-27"},
        )

    def test_label_mismatch_or_duplicate_labels_yield_no_keys(self):
        rubric = "1(a) | 10 | 1\n1(b) | 20 | 1\n"
        self.assertEqual(literals(rubric, {"(a)": 1}), {})
        self.assertEqual(literals(rubric, {"(a)": 1, "(c)": 1}), {})
        duplicate = "1(a) | 10 | 1\n1(a) | 11 | 1\n"
        self.assertEqual(literals(duplicate, {"(a)": 1}), {})

    def test_non_numeric_and_overlong_values_are_not_literals(self):
        self.assertEqual(literals("1(a) | ABC | 1\n", {"(a)": 1}), {})
        self.assertEqual(literals("1(a) | 12 words | 1\n", {"(a)": 1}), {})
        self.assertEqual(literals("1(a) | " + "1" * 41 + " | 1\n", {"(a)": 1}), {})

    def test_unicode_minus_and_space_variants_normalise(self):
        self.assertEqual(literals("1(a) | \u221227 | 1\n", {"(a)": 1}), {"(a)": "-27"})
        self.assertEqual(
            literals("1(a) | 1\u20090\u00a01 | 1\n", {"(a)": 1}), {"(a)": "101"}
        )

    def test_rows_after_verified_marks_header_are_ignored(self):
        rubric = "1(a) | 10 | 1\nVerified marks:\n1(b) | 99 | 1\n"
        self.assertEqual(literals(rubric, {"(a)": 1}), {"(a)": "10"})

    def _record(self, answer):
        return {
            "parts": {"(a)": 1, "(b)": 1},
            "rubric": "1(a) | 10 | 1\n1(b) | 20 | 1\n",
            "answer": answer,
        }

    def test_agrees_rejects_award_mismatch_in_both_directions(self):
        record = self._record("(a) : 10\n(b) 21")
        self.assertTrue(
            agrees(record, [{"part": "(a)", "awarded": 1},
                            {"part": "(b)", "awarded": 0}])
        )
        self.assertFalse(
            agrees(record, [{"part": "(a)", "awarded": 0},
                            {"part": "(b)", "awarded": 0}])
        )
        self.assertFalse(
            agrees(record, [{"part": "(a)", "awarded": 1},
                            {"part": "(b)", "awarded": 1}])
        )

    def test_empty_section_cannot_earn_a_mark(self):
        record = self._record("(a)\n(b) 20")
        self.assertFalse(
            agrees(record, [{"part": "(a)", "awarded": 1},
                            {"part": "(b)", "awarded": 1}])
        )
        self.assertTrue(
            agrees(record, [{"part": "(a)", "awarded": 0},
                            {"part": "(b)", "awarded": 1}])
        )

    def test_non_literal_answer_and_unlabelled_answer_do_not_veto(self):
        # An uncertain interpretation never generates or removes credit:
        # only a parseable literal that contradicts the award fails.
        record = self._record("(a) 10\n(b) twenty")
        self.assertTrue(
            agrees(record, [{"part": "(a)", "awarded": 1},
                            {"part": "(b)", "awarded": 1}])
        )
        self.assertTrue(
            agrees(self._record("no labels here"),
                   [{"part": "(a)", "awarded": 1}])
        )

    def test_unknown_part_in_points_is_rejected(self):
        record = self._record("(a) 10\n(b) 20")
        self.assertFalse(agrees(record, [{"part": "(c)", "awarded": 0}]))


if __name__ == "__main__":
    unittest.main()
