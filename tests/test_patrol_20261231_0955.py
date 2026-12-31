"""Patrol 2026-12-31 09:55 (Python): malformed stored/report data must
degrade as ValueError/None/empty instead of leaking TypeError/KeyError/
AttributeError/OverflowError or emitting non-finite JSON values."""
import tempfile
import unittest
from datetime import date
from pathlib import Path

import activity
import agent
import card_studio
import class_dashboard
import eval_harness
import interaction_policy
import learning_progress
import lesson_plan
import marking_policy
import mistake_guide
import paper_literal
import study_map
import teaching


class AgentInputTest(unittest.TestCase):
    def test_duplicate_json_keys_rejected_not_folded(self):
        with tempfile.NamedTemporaryFile(
                "w", suffix=".jsonl", delete=False, encoding="utf-8") as f:
            f.write('{"attempt_id":"a1","attempt_id":"a2","learner_id":"l",'
                    '"question_id":"q","submitted_at":"2026-01-01T00:00:00Z",'
                    '"question":"?","answer":"x"}\n')
            name = f.name
        self.addCleanup(Path(name).unlink, missing_ok=True)
        with self.assertRaises(ValueError):
            agent.load(name)

    def test_bad_timestamp_limit_diagnoser_and_source_are_value_error(self):
        attempt = agent.Attempt("a1", "l", "q", "2026-01-01T00:00:00Z", "?", "x")
        with self.assertRaises(ValueError):
            agent.timestamp(None)
        for limit in (1.5, True, "3"):
            with self.subTest(limit=limit), self.assertRaises(ValueError):
                agent.run([attempt], agent.ConservativeBaseline(), limit)

        class Empty:
            def diagnose(self, current, history):
                return None

        with self.assertRaises(ValueError):
            agent.run([attempt], Empty())
        with self.assertRaises(ValueError):
            agent.evaluate([], [])


class ClassDashboardRosterTest(unittest.TestCase):
    def test_unhashable_roster_entry_is_value_error(self):
        with self.assertRaises(ValueError):
            class_dashboard.overview("/tmp/unused.db", roster=[["student-a"]])


class CardStudioSuggestTest(unittest.TestCase):
    def test_corrupt_progress_and_miss_rows_degrade(self):
        topics = [{"topic": "t", "state": "new"}]
        progress = [
            {"topic": "t", "stage": "retry", "latest": None},
            {"topic": "t", "stage": "history", "history": None},
            {"topic": [], "stage": "pending"},
            "junk",
        ]
        misses = [{"source": "card", "card_id": [], "topic": "t", "day": "2026-01-01"}]
        result = card_studio.suggest(topics, progress, misses)
        self.assertEqual([r["topic"] for r in result], ["t"])
        self.assertEqual(card_studio.suggest(None, None, None), [])


class MarkingShapeTest(unittest.TestCase):
    def test_sections_and_literals_reject_bad_shapes(self):
        self.assertEqual(marking_policy.sections(None, {"(a)": 1}), {})
        self.assertEqual(marking_policy.sections("(a) x", ["(a)"]), {})
        self.assertEqual(paper_literal.literals(None, {"(a)": 1}), {})
        self.assertEqual(paper_literal.literals("x", ["(a)"]), {})
        self.assertEqual(paper_literal.confirmed_matches(None), {})
        self.assertEqual(paper_literal.confirmed_matches({"parts": {"(a)": 1}}), {})
        self.assertTrue(paper_literal.agrees(None, []))
        self.assertFalse(paper_literal.agrees(
            {"parts": {"(a)": 1}, "answer": "(a) 5", "rubric": ""},
            [{"part": [], "awarded": 1}]))


class InteractionPolicyTest(unittest.TestCase):
    def test_non_text_message_and_question_degrade(self):
        self.assertIsNone(interaction_policy.scripted_response("demo-n1", None))
        reply = interaction_policy.scripted_response([], "explain directly")
        self.assertIn("Which specific term", reply)


class LearningProgressSummaryTest(unittest.TestCase):
    def test_corrupt_records_and_warmup_counts_degrade(self):
        records = [
            {"chapter": 1},
            "junk",
            {"chapter": True, "question_id": "q", "score": 1,
             "max_marks": 1, "source": "teacher"},
            {"chapter": 2, "question_id": [], "score": 1,
             "max_marks": 1, "source": "teacher"},
        ]
        self.assertEqual(learning_progress._summary(records, 99)["warmup_passed"],
                         len(learning_progress.WARMUPS))
        self.assertEqual(learning_progress._summary(None, None)["percent"], 0)
        self.assertGreaterEqual(learning_progress._summary([], -5)["percent"], 0)


class EvalHarnessShapeTest(unittest.TestCase):
    def test_summarize_skips_corrupt_and_non_finite_latency(self):
        rows = [
            {"check_required": True},
            {"check_required": False, "status": "responded",
             "literal_check": None, "elapsed_ms": float("nan")},
            "junk",
        ]
        result = eval_harness.summarize_tutor(rows)
        self.assertEqual(result["n"], 2)
        self.assertIsNone(result["response_latency_ms"]["p50"])
        with self.assertRaises(ValueError):
            eval_harness.summarize_tutor(None)

    def test_blind_packet_and_score_blind_bad_shapes_are_value_error(self):
        case = {"id": "c1", "context": {"prompt": "p"}, "history": [],
                "message": "m", "criteria": "c"}
        with self.assertRaises(ValueError):
            eval_harness.blind_packet([case], {"c1": "x"}, {"c1": "y"},
                                      labels=("A",))
        with self.assertRaises(ValueError):
            eval_harness.blind_packet([case, case], {"c1": "x"}, {"c1": "y"})
        ratings = {"c1": {"left": list(eval_harness.RUBRIC),
                          "right": {k: 1 for k in eval_harness.RUBRIC}}}
        with self.assertRaises(ValueError):
            eval_harness.score_blind({"c1": {"left": "A", "right": "B"}}, ratings)

    def test_digest_deep_nesting_is_value_error(self):
        value = current = []
        for _ in range(20000):
            child = []
            current.append(child)
            current = child
        with self.assertRaises(ValueError):
            eval_harness.digest(value)


class MistakeGuideTest(unittest.TestCase):
    def test_unhashable_code_and_missing_item_degrade(self):
        self.assertEqual(mistake_guide.public([]), {})
        self.assertIsNone(mistake_guide.identify(None, "10"))


class TeachingContextTest(unittest.TestCase):
    def test_profile_name_and_context_shapes(self):
        with self.assertRaises(ValueError):
            teaching.profile([])
        self.assertEqual(teaching.compact_context(None)["prompt"], None)
        self.assertEqual(
            teaching.compact_context({}, memory=[])["learning_evidence"],
            {"question_types": []})
        with self.assertRaises(ValueError):
            teaching.context_message({"max_marks": float("nan")})
        with self.assertRaises(ValueError):
            teaching.context_message({"prompt": "\ud800"})


class ActivityDeadlineTest(unittest.TestCase):
    def test_corrupt_deadline_rows_have_no_deadline(self):
        self.assertIsNone(activity.deadline(None))
        self.assertIsNone(activity.deadline(
            {"started": 1000, "duration_seconds": -60}))
        self.assertIsNone(activity.deadline(
            {"started": 10 ** 400, "duration_seconds": 60}))
        self.assertEqual(activity.deadline(
            {"started": 1000, "duration_seconds": 60}), 1060)


class StudyMapGuardTest(unittest.TestCase):
    def test_family_and_schedule_malformed_inputs(self):
        self.assertIsNone(study_map.family([]))
        self.assertIsNone(study_map.schedule(None, date(2026, 1, 1)))
        self.assertIsNone(study_map.schedule([("x",)], date(2026, 1, 1)))
        result = study_map.schedule(
            [(date(9999, 12, 31), 1, 1, True, False, "q")], date(9999, 12, 31))
        self.assertEqual(result["due_on"], date.max)


class LessonPlanShapeTest(unittest.TestCase):
    def test_corrupt_overview_is_value_error(self):
        for overview in (None, {"types": []},
                         {"types": [5], "reteach_priorities": [], "roster": []},
                         {"types": [], "reteach_priorities": ["missing"],
                          "roster": []}):
            with self.subTest(overview=overview), self.assertRaises(ValueError):
                lesson_plan.draft(overview)

    def test_duplicate_priorities_do_not_duplicate_focus(self):
        row = {"type_id": "t1", "title": "T", "topic": "Topic",
               "available_variants": 2, "inventory_gaps": 0, "review_due": 0,
               "counts": {"needs_practice": 1, "not_assessed": 0}}
        overview = {"types": [row], "reteach_priorities": ["t1", "t1"],
                    "roster": ["student-a"]}
        self.assertEqual(len(lesson_plan.draft(overview)["focus"]), 1)


if __name__ == "__main__":
    unittest.main()
