"""Pure test reinforcement 2026-12-31 05:55 (tests only, no product change).

Covers boundaries not exercised before: agent harness record loading and
diagnoser validation, class_dashboard roster validation, and
network_papers term/choice answer normalization. All data is synthetic.
"""
import json
import tempfile
import unittest
from datetime import timezone
from pathlib import Path

import agent
import network_papers as papers
from agent import Attempt, ConservativeBaseline, Diagnosis, evaluate, load, run
from class_dashboard import overview

BASE = dict(attempt_id="a1", learner_id="l1", question_id="q1",
            submitted_at="2026-01-01T10:00:00Z", question="q", answer="")


class AgentTimestamp(unittest.TestCase):
    def test_offset_converts_to_utc(self):
        dt = agent.timestamp("2026-01-01T10:00:00+08:00")
        self.assertEqual(dt.tzinfo, timezone.utc)
        self.assertEqual(dt.hour, 2)

    def test_z_suffix_and_fractional_seconds(self):
        self.assertEqual(agent.timestamp("2026-01-01T10:00:00.500Z").microsecond,
                         500000)

    def test_naive_and_garbage_rejected(self):
        for value in ("2026-01-01T10:00:00", "not-a-time", ""):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    agent.timestamp(value)


class AgentAttemptRecord(unittest.TestCase):
    def test_empty_answer_allowed_extra_keys_ignored(self):
        a = Attempt.from_dict({**BASE, "extra": {"nested": True}})
        self.assertEqual(a.answer, "")
        self.assertIsNone(a.gold_label)

    def test_non_dict_and_blank_fields_rejected(self):
        for record in (None, [], "x", {**BASE, "question": "  "},
                       {**BASE, "learner_id": ""}, {**BASE, "answer": None},
                       {k: v for k, v in BASE.items() if k != "attempt_id"}):
            with self.subTest(record=repr(record)[:40]):
                with self.assertRaises(ValueError):
                    Attempt.from_dict(record)

    def test_gold_label_and_source_must_pair(self):
        for mod in ({"gold_label": "index_value"},
                    {"gold_source": "synthetic"},
                    {"gold_label": "bogus", "gold_source": "synthetic"},
                    {"gold_label": "index_value", "gold_source": "bogus"}):
            with self.subTest(mod=mod):
                with self.assertRaises(ValueError):
                    Attempt.from_dict({**BASE, **mod})
        ok = Attempt.from_dict({**BASE, "gold_label": "needs_review",
                                "gold_source": "ai_generated"})
        self.assertEqual(ok.gold_source, "ai_generated")


class AgentLoad(unittest.TestCase):
    def write(self, data):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = Path(tmp.name) / "rows.jsonl"
        if isinstance(data, bytes):
            path.write_bytes(data)
        else:
            path.write_text(data)
        return path

    def test_blank_lines_skipped_and_sorted_by_time(self):
        later = json.dumps(BASE)
        earlier = json.dumps({**BASE, "attempt_id": "a0",
                              "submitted_at": "2025-12-31T10:00:00Z"})
        rows = load(self.write(f"\n{later}\n\n{earlier}\n"))
        self.assertEqual([a.attempt_id for a in rows], ["a0", "a1"])

    def test_duplicate_attempt_id_reports_line(self):
        line = json.dumps(BASE)
        with self.assertRaisesRegex(ValueError, "line 2: duplicate"):
            load(self.write(f"{line}\n{line}\n"))

    def test_invalid_utf8_and_json_report_line(self):
        with self.assertRaisesRegex(ValueError, "line 2: file is not valid UTF-8"):
            load(self.write(json.dumps(BASE).encode() + b"\n\xff\xfe\n"))
        with self.assertRaisesRegex(ValueError, "line 1:"):
            load(self.write("not json\n"))


class AgentRunAndEvaluate(unittest.TestCase):
    def attempt(self, **kw):
        return Attempt.from_dict({**BASE, **kw})

    def test_negative_history_limit_rejected(self):
        with self.assertRaises(ValueError):
            run([], ConservativeBaseline(), history_limit=-1)

    def test_invalid_diagnoser_output_rejected(self):
        bad = [Diagnosis("bogus", "evidence", "teacher_review"),
               Diagnosis("needs_review", "evidence", "ask_diagnostic_question"),
               Diagnosis("index_value", "  ", "ask_diagnostic_question"),
               Diagnosis("index_value", "evidence", "bogus_action")]
        for decision in bad:
            class Stub:
                def diagnose(self, current, history, _d=decision):
                    return _d
            with self.subTest(decision=decision):
                with self.assertRaises(ValueError):
                    run([self.attempt()], Stub())

    def test_baseline_abstains_without_explicit_phrasing(self):
        d = ConservativeBaseline().diagnose(
            {"question": "What does range(5) produce?", "answer": "0 1 2 3 4"}, [])
        self.assertEqual(d.label, "needs_review")
        self.assertEqual(d.next_action, "teacher_review")

    def test_evaluate_empty_and_ai_source_rejected(self):
        result = evaluate([])
        self.assertEqual(result["evaluated"], 0)
        self.assertIsNone(result["coverage"])
        self.assertIsNone(result["precision_on_non_abstained"])
        with self.assertRaises(ValueError):
            evaluate([], "ai_generated")

    def test_evaluate_all_abstained_precision_is_none(self):
        rows = [(self.attempt(gold_label="index_value",
                               gold_source="teacher_reviewed"),
                 Diagnosis("needs_review", "e", "teacher_review"))]
        result = evaluate(rows)
        self.assertEqual(result["coverage"], 0)
        self.assertIsNone(result["precision_on_non_abstained"])
        self.assertEqual(result["recall_on_diagnosable_examples"], 0)


class ClassDashboardRoster(unittest.TestCase):
    def test_invalid_roster_rejected_before_any_read(self):
        for roster in ((), [], None, ("a", ""), ("a", 1), ("a", None)):
            with self.subTest(roster=roster):
                with self.assertRaisesRegex(ValueError, "explicit unique roster"):
                    overview("unused-path", roster)


class NetworkPaperAnswers(unittest.TestCase):
    def test_chosen_accepts_only_exact_option_strings(self):
        self.assertEqual([papers.chosen(v) for v in ("1", "2", "3")], [1, 2, 3])
        for value in ("0", "4", " 1", "1 ", 1, None, ""):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    papers.chosen(value)

    def test_term_normalizes_dotted_abbreviation_and_spacing(self):
        self.assertEqual(papers._term(" L.A.N. "), "lan")
        self.assertEqual(papers._term("local   area network"),
                         "local area network")
        drill = papers.catalog()[0]
        self.assertTrue(papers.check(drill, "t", "l", "l.a.n"))
        self.assertTrue(papers.check(drill, "t", "l", "LAN."))

    def test_term_rejects_empty_and_control_characters(self):
        for value in ("", "   ", ".", "lan\twan", "lan\x00"):
            with self.subTest(value=repr(value)):
                with self.assertRaises(ValueError):
                    papers._term(value)


if __name__ == "__main__":
    unittest.main()
