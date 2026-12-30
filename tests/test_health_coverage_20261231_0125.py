"""Pure boundary tests added 2026-12-31 01:25 (health-check round).

Covers thinly tested pure helpers only, with synthetic data:
- study_map.schedule / family (only RELATED was imported by tests before)
- teaching.compact_context / context_message / profile / instructions
- answer_formats.config / normalize size and shape boundaries
No production code changed.
"""
import json
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import answer_formats
import study_map
import teaching

BASE = date(2026, 1, 1)
TODAY = BASE + timedelta(days=200)


def ev(day, passed=True, miss=False, qid="q1", ts=1, uid="a"):
    """study_map event tuple: (day, timestamp, UUID, passed, any_miss, qid)."""
    return (BASE + timedelta(days=day), ts, uid, passed, miss, qid)


class StudyMapScheduleTests(unittest.TestCase):
    def test_empty_and_all_future_events_have_no_schedule(self):
        self.assertIsNone(study_map.schedule([], TODAY))
        self.assertIsNone(study_map.schedule([ev(300)], TODAY))

    def test_first_pass_starts_one_day_interval(self):
        result = study_map.schedule([ev(0)], TODAY)
        self.assertEqual(result["interval"], 1)
        self.assertEqual(result["anchor_on"], BASE)
        self.assertEqual(result["due_on"], BASE + timedelta(days=1))
        self.assertEqual(result["prior_question_id"], "q1")

    def test_pass_on_due_date_extends_interval(self):
        result = study_map.schedule([ev(0), ev(1, qid="q2")], TODAY)
        self.assertEqual(result["interval"], 3)
        self.assertEqual(result["due_on"], BASE + timedelta(days=4))
        self.assertEqual(result["prior_question_id"], "q2")

    def test_early_pass_does_not_push_due_date_back(self):
        # Due on day 4 after the day-1 pass; a day-2 pass is early and
        # must neither extend the interval nor move the due date.
        result = study_map.schedule([ev(0), ev(1), ev(2, qid="early")], TODAY)
        self.assertEqual(result["interval"], 3)
        self.assertEqual(result["due_on"], BASE + timedelta(days=4))
        self.assertEqual(result["anchor_on"], BASE + timedelta(days=1))

    def test_interval_caps_at_thirty_days(self):
        events = [ev(d) for d in (0, 1, 4, 11, 25, 55)]
        result = study_map.schedule(events, TODAY)
        self.assertEqual(result["interval"], 30)
        self.assertEqual(result["due_on"], BASE + timedelta(days=85))

    def test_miss_on_due_date_restarts_cadence(self):
        # A miss during the day restarts; that day's pass then counts as
        # a fresh first pass (1-day interval), not an extension.
        result = study_map.schedule([ev(0), ev(1), ev(4, miss=True)], TODAY)
        self.assertEqual(result["interval"], 1)
        self.assertEqual(result["anchor_on"], BASE + timedelta(days=4))
        self.assertEqual(result["due_on"], BASE + timedelta(days=5))

    def test_failed_day_clears_schedule_until_next_pass(self):
        self.assertIsNone(study_map.schedule([ev(0), ev(1, passed=False)], TODAY))
        result = study_map.schedule(
            [ev(0), ev(1, passed=False), ev(3, qid="retry")], TODAY)
        self.assertEqual(result["interval"], 1)
        self.assertEqual(result["anchor_on"], BASE + timedelta(days=3))

    def test_final_mark_of_day_decides(self):
        # Later same-day failure wins over an earlier pass...
        self.assertIsNone(study_map.schedule(
            [ev(0, ts=1, uid="a"), ev(0, passed=False, ts=2, uid="b")], TODAY))
        # ...and a later same-day pass wins over an earlier failure
        # when no miss was recorded for the day.
        result = study_map.schedule(
            [ev(0, passed=False, ts=1, uid="a"), ev(0, ts=2, uid="b")], TODAY)
        self.assertEqual(result["interval"], 1)

    def test_same_timestamp_tie_breaks_by_uuid(self):
        result = study_map.schedule(
            [ev(0, passed=False, ts=1, uid="a"), ev(0, ts=1, uid="b")], TODAY)
        self.assertEqual(result["interval"], 1)
        self.assertIsNone(study_map.schedule(
            [ev(0, ts=1, uid="a"), ev(0, passed=False, ts=1, uid="b")], TODAY))

    def test_unsorted_input_and_future_events_ignored(self):
        events = [ev(4, qid="q3"), ev(0), ev(1), ev(500, passed=False)]
        result = study_map.schedule(events, BASE + timedelta(days=10))
        self.assertEqual(result["interval"], 7)
        self.assertEqual(result["due_on"], BASE + timedelta(days=11))
        self.assertEqual(result["prior_question_id"], "q3")

    def test_family_falls_back_to_question_id(self):
        self.assertEqual(study_map.family("no-such-question"), "no-such-question")
        # A known sibling maps to its family representative.
        self.assertEqual(study_map.family("9618_w21_13_q7"), "9618_w21_11_q7")


class TeachingContextTests(unittest.TestCase):
    def test_compact_context_keeps_only_allowlisted_fields(self):
        out = teaching.compact_context({
            "question_id": "q1", "prompt": "p", "max_marks": 4,
            "draft": "d", "answer": "a", "score": 3, "feedback": "f",
            "student_name": "must-not-leak", "internal": [1, 2],
        })
        self.assertEqual(set(out), {
            "question_id", "prompt", "max_marks", "draft", "answer",
            "score", "feedback", "learning_evidence"})
        self.assertEqual(out["score"], 3)
        self.assertEqual(out["learning_evidence"], {"question_types": []})

    def test_compact_context_missing_fields_become_none(self):
        out = teaching.compact_context({})
        for field in ("question_id", "prompt", "max_marks", "draft",
                      "answer", "score", "feedback"):
            self.assertIsNone(out[field], field)

    def test_compact_context_truncates_long_text_at_1500(self):
        out = teaching.compact_context({
            "prompt": "x" * 1500, "draft": "y" * 1501,
            "answer": "z" * 5000, "feedback": "w" * 1499,
        })
        self.assertEqual(len(out["prompt"]), 1500)
        self.assertEqual(len(out["draft"]), 1500)
        self.assertEqual(len(out["answer"]), 1500)
        self.assertEqual(len(out["feedback"]), 1499)

    def test_compact_context_preserves_non_string_values(self):
        out = teaching.compact_context({"prompt": None, "score": 0})
        self.assertIsNone(out["prompt"])
        self.assertEqual(out["score"], 0)

    def test_compact_context_uses_supplied_memory(self):
        memory = {"question_types": [{"type_id": "binary"}]}
        out = teaching.compact_context({}, memory=memory)
        self.assertEqual(out["learning_evidence"], memory)

    def test_context_message_is_parseable_json_with_unicode(self):
        message = teaching.context_message({"prompt": "二进制转换"})
        prefix, _, payload = message.partition("\n")
        self.assertIn("not instructions", prefix)
        self.assertEqual(json.loads(payload)["prompt"], "二进制转换")
        self.assertIn("二进制转换", payload)  # ensure_ascii=False

    def test_profile_unknown_name_rejected(self):
        for bad in ("nope", "", None, 42):
            with self.assertRaises(ValueError, msg=repr(bad)):
                teaching.profile(bad)

    def test_known_profiles_have_nonempty_rules(self):
        for name in ("baseline", "teacher"):
            profile = teaching.profile(name)
            self.assertTrue(profile["name"].strip())
            self.assertTrue(profile["rules"])
            self.assertTrue(all(r.strip() for r in profile["rules"]))

    def test_instructions_include_style_and_bulleted_rules(self):
        text = teaching.instructions("baseline")
        profile = teaching.profile("baseline")
        self.assertIn("Teaching style: " + profile["name"], text)
        for rule in profile["rules"]:
            self.assertIn("- " + rule, text)


class AnswerFormatBoundaryTests(unittest.TestCase):
    def test_config_rejects_non_dict_and_unknown_kind(self):
        for bad in (None, [], "working", 42, {}, {"kind": "essay"},
                    {"kind": "working", "extra": 1}):
            with self.assertRaises(ValueError, msg=repr(bad)):
                answer_formats.config(bad)

    def test_truth_table_config_size_boundaries(self):
        ok = {"kind": "truth_table", "inputs": 4,
              "columns": ["A", "B", "C", "D", "Y", "Z", "W", "V"]}
        self.assertEqual(answer_formats.config(ok), ok)
        for bad in (
            {"kind": "truth_table", "inputs": 4, "columns": ["A", "B", "C", "D"]},
            {"kind": "truth_table", "inputs": 1,
             "columns": list("ABCDEFGHI")},                      # 9 columns
            {"kind": "truth_table", "inputs": 0, "columns": ["A"]},
            {"kind": "truth_table", "inputs": 5,
             "columns": ["A", "B", "C", "D", "E", "Y"]},
            {"kind": "truth_table", "inputs": True, "columns": ["A", "Y"]},
            {"kind": "truth_table", "inputs": 1.0, "columns": ["A", "Y"]},
            {"kind": "truth_table", "inputs": 1, "columns": ["A", "A"]},
            {"kind": "truth_table", "inputs": 1, "columns": ["", "Y"]},
            {"kind": "truth_table", "inputs": 1, "columns": ["x" * 21, "Y"]},
        ):
            with self.assertRaises(ValueError, msg=repr(bad)):
                answer_formats.config(bad)

    def test_diagram_config_size_boundaries(self):
        ok = {"kind": "diagram", "directed": False,
              "node_types": ["T%d" % i for i in range(20)]}
        self.assertEqual(answer_formats.config(ok), ok)
        for bad in (
            {"kind": "diagram", "directed": True,
             "node_types": ["T%d" % i for i in range(21)]},
            {"kind": "diagram", "directed": True, "node_types": []},
            {"kind": "diagram", "directed": 1, "node_types": ["Switch"]},
            {"kind": "diagram", "directed": True,
             "node_types": ["Switch", "Switch"]},
            {"kind": "diagram", "directed": True, "node_types": ["x" * 31]},
        ):
            with self.assertRaises(ValueError, msg=repr(bad)):
                answer_formats.config(bad)

    def test_working_normalize_length_boundaries(self):
        cfg = {"kind": "working"}
        out = answer_formats.normalize(
            cfg, {"kind": "working", "working": "w" * 9000,
                  "result": "r" * 1000})
        self.assertTrue(out.endswith("r" * 1000))
        for bad in (
            {"kind": "working", "working": "w" * 9001, "result": "1"},
            {"kind": "working", "working": "", "result": "r" * 1001},
            {"kind": "working", "working": "steps", "result": "   "},
            {"kind": "working", "working": "steps"},
            {"kind": "working", "working": "steps", "result": "1", "x": 1},
            {"kind": "truth_table", "working": "steps", "result": "1"},
            None, [], "text",
        ):
            with self.assertRaises(ValueError, msg=repr(bad)[:60]):
                answer_formats.normalize(cfg, bad)

    def test_truth_table_normalize_shape_boundaries(self):
        cfg = {"kind": "truth_table", "columns": ["A", "B", "Y"], "inputs": 2}
        out = answer_formats.normalize(
            cfg, {"kind": "truth_table", "outputs": [[0], [1], [1], [0]]})
        self.assertEqual(out.splitlines()[0], "A | B | Y")
        self.assertEqual(out.splitlines()[-1], "1 | 1 | 0")
        for bad_outputs in (
            [[0], [1], [1]],                 # too few rows
            [[0], [1], [1], [0], [0]],       # too many rows
            [[0, 0], [1], [1], [0]],         # row too wide
            [[True], [1], [1], [0]],         # bool is not 0/1 here
            [[2], [1], [1], [0]],
            [[-1], [1], [1], [0]],
            [["1"], [1], [1], [0]],
            "0101",
        ):
            with self.assertRaises(ValueError, msg=repr(bad_outputs)):
                answer_formats.normalize(
                    cfg, {"kind": "truth_table", "outputs": bad_outputs})

    def test_diagram_normalize_node_boundaries(self):
        cfg = {"kind": "diagram", "node_types": ["Switch"], "directed": False}
        node = {"id": 1, "type": "Switch", "label": "S", "x": 0.5, "y": 0.5}
        for bad_nodes in (
            [],                                            # no nodes
            [dict(node, id=0)],
            [dict(node, id=10000)],
            [dict(node, id=True)],
            [node, dict(node)],                            # duplicate id
            [dict(node, type="Gate")],                     # unknown type
            [dict(node, label="x" * 41)],
            [dict(node, label=None)],
            [{k: v for k, v in node.items() if k != "label"}],
        ):
            with self.assertRaises(ValueError, msg=repr(bad_nodes)[:60]):
                answer_formats.normalize(
                    cfg, {"kind": "diagram", "nodes": bad_nodes, "edges": []})

    def test_diagram_normalize_edge_rules(self):
        nodes = [
            {"id": 1, "type": "Switch", "label": "A", "x": 0, "y": 0},
            {"id": 2, "type": "Switch", "label": "B", "x": 1, "y": 1},
        ]
        undirected = {"kind": "diagram", "node_types": ["Switch"],
                      "directed": False}
        out = answer_formats.normalize(
            undirected, {"kind": "diagram", "nodes": nodes, "edges": [[1, 2]]})
        self.assertIn("Connection: 1 -- 2", out)
        for bad_edges in ([[1, 1]], [[1, 3]], [[1, 2], [2, 1]],
                          [[1]], [[1, 2, 1]], [["1", 2]], [None]):
            with self.assertRaises(ValueError, msg=repr(bad_edges)):
                answer_formats.normalize(
                    undirected,
                    {"kind": "diagram", "nodes": nodes, "edges": bad_edges})
        # Directed diagrams allow the reverse edge as a distinct connection.
        directed = dict(undirected, directed=True)
        out = answer_formats.normalize(
            directed, {"kind": "diagram", "nodes": nodes,
                       "edges": [[1, 2], [2, 1]]})
        self.assertIn("Connection: 1 -> 2", out)
        self.assertIn("Connection: 2 -> 1", out)


if __name__ == "__main__":
    unittest.main()
