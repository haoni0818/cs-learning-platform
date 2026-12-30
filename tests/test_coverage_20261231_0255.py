"""Pure boundary coverage 2026-12-31 02:55 (no product-code change).

Modules: mastery.build_map (no direct tests before) and load_catalog_data
duplicate/conflict/idempotence edges, multimodal.inspect/public_observations/
worked_example guards, eval_transport.ObservedTransport budget/report edges,
reading_layout.question_pages fail-closed guards. Synthetic inputs only.
"""
import copy
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import mastery
import multimodal
import reading_layout
from eval_transport import ObservedTransport


def _topic(tid="t1"):
    return {"id": tid, "title": tid.upper()}


def _type(kid="k1", topic="t1"):
    return {"id": kid, "topic_id": topic, "title": kid.upper()}


def _q(qid, variant, marks=10, type_id="k1"):
    return {"id": qid, "type_id": type_id, "variant_id": variant,
            "max_marks": marks}


def _a(aid, qid, created, score):
    return {"id": aid, "question_id": qid, "created": created, "score": score}


def _only_type(result):
    return result[0]["types"][0]


class MasteryBuildMap(unittest.TestCase):
    def build(self, questions, attempts, topics=None, types=None):
        return mastery.build_map(topics or [_topic()], types or [_type()],
                                 questions, attempts)

    def test_two_recent_variants_at_eighty_percent_meet_target(self):
        result = self.build(
            [_q("q1", "v1"), _q("q2", "v2", marks=5)],
            [_a("a1", "q1", 100, 8), _a("a2", "q2", 200, 4)])
        row = _only_type(result)
        self.assertEqual(row["state"], "target_met")
        self.assertEqual(row["reviewed_variants"], 2)
        self.assertEqual([e["variant_id"] for e in row["recent_evidence"]],
                         ["v2", "v1"])  # newest first
        self.assertEqual(result[0]["target_met_types"], 1)
        self.assertEqual(result[0]["covered_types"], 1)

    def test_latest_attempt_per_variant_wins_not_best(self):
        # A later weak retry on the same variant replaces the earlier pass.
        result = self.build([_q("q1", "v1")],
                            [_a("a1", "q1", 100, 10), _a("a2", "q1", 200, 2)])
        row = _only_type(result)
        self.assertEqual(row["state"], "needs_practice")
        self.assertEqual(row["reviewed_variants"], 1)
        self.assertEqual(row["recent_evidence"][0]["ratio"], 0.2)

    def test_same_timestamp_tie_breaks_on_attempt_id(self):
        result = self.build([_q("q1", "v1")],
                            [_a("a1", "q1", 100, 10), _a("a9", "q1", 100, 0)])
        self.assertEqual(_only_type(result)["recent_evidence"][0]["ratio"], 0.0)

    def test_unscored_latest_does_not_hide_earlier_grade(self):
        result = self.build([_q("q1", "v1")],
                            [_a("a1", "q1", 100, 9), _a("a2", "q1", 200, None)])
        row = _only_type(result)
        self.assertEqual(row["state"], "more_evidence")
        self.assertEqual(row["recent_evidence"][0]["ratio"], 0.9)

    def test_zero_score_is_evidence_not_missing(self):
        row = _only_type(self.build([_q("q1", "v1")], [_a("a1", "q1", 1, 0)]))
        self.assertEqual(row["state"], "needs_practice")
        self.assertEqual(row["reviewed_variants"], 1)

    def test_single_pass_needs_more_evidence(self):
        row = _only_type(self.build([_q("q1", "v1")], [_a("a1", "q1", 1, 10)]))
        self.assertEqual(row["state"], "more_evidence")

    def test_older_weak_variant_outside_last_two_is_ignored(self):
        result = self.build(
            [_q("q1", "v1"), _q("q2", "v2"), _q("q3", "v3")],
            [_a("a1", "q1", 100, 1), _a("a2", "q2", 200, 9),
             _a("a3", "q3", 300, 9)])
        row = _only_type(result)
        self.assertEqual(row["state"], "target_met")
        self.assertEqual(row["reviewed_variants"], 3)
        self.assertEqual(len(row["recent_evidence"]), 2)

    def test_weak_inside_last_two_blocks_target(self):
        result = self.build(
            [_q("q1", "v1"), _q("q2", "v2"), _q("q3", "v3")],
            [_a("a1", "q1", 100, 9), _a("a2", "q2", 200, 9),
             _a("a3", "q3", 300, 7)])  # 0.7 < 0.8, most recent
        self.assertEqual(_only_type(result)["state"], "needs_practice")

    def test_no_questions_vs_not_assessed(self):
        result = mastery.build_map(
            [_topic()], [_type("k1"), _type("k2")], [_q("q1", "v1")], [])
        states = {t["id"]: t["state"] for t in result[0]["types"]}
        self.assertEqual(states, {"k1": "not_assessed", "k2": "no_questions"})
        self.assertEqual(result[0]["covered_types"], 0)

    def test_available_variants_deduplicated_question_count_not(self):
        row = _only_type(self.build(
            [_q("q1", "v1"), _q("q2", "v1"), _q("q3", "v2")], []))
        self.assertEqual(row["question_count"], 3)
        self.assertEqual(row["available_variants"], 2)

    def test_untyped_questions_give_no_evidence(self):
        row = _only_type(self.build(
            [_q("q1", "v1"), _q("q2", "v9", type_id=None)],
            [_a("a1", "q2", 100, 10)]))
        self.assertEqual(row["state"], "not_assessed")
        self.assertEqual(row["question_count"], 1)

    def test_topic_and_type_input_order_preserved(self):
        result = mastery.build_map(
            [_topic("tb"), _topic("ta")],
            [_type("k2", "ta"), _type("k1", "tb"), _type("k3", "ta")],
            [], [])
        self.assertEqual([t["id"] for t in result], ["tb", "ta"])
        self.assertEqual([t["id"] for t in result[1]["types"]], ["k2", "k3"])
        self.assertEqual(result[0]["total_types"], 1)

    def test_type_for_unknown_topic_is_omitted(self):
        result = mastery.build_map([_topic()], [_type("k9", "ghost")], [], [])
        self.assertEqual(result[0]["types"], [])
        self.assertEqual(result[0]["total_types"], 0)

    def test_empty_inputs(self):
        self.assertEqual(mastery.build_map([], [], [], []), [])


class MasteryCatalogEdges(unittest.TestCase):
    GOOD = {"topics": [{"id": "t", "title": "T",
                        "types": [{"id": "k", "title": "K"}]}],
            "question_tags": [{"question_id": "q1", "type_id": "k",
                               "variant_id": "v1"}]}

    def _db(self):
        conn = sqlite3.connect(":memory:")
        conn.execute("CREATE TABLE questions(id TEXT PRIMARY KEY)")
        conn.executemany("INSERT INTO questions VALUES(?)", [("q1",), ("q2",)])
        conn.executescript(mastery.SCHEMA)
        return conn

    def test_reloading_identical_catalog_is_idempotent(self):
        conn = self._db()
        mastery.load_catalog_data(conn, copy.deepcopy(self.GOOD))
        mastery.load_catalog_data(conn, copy.deepcopy(self.GOOD))
        for table in ("taxonomy_topics", "taxonomy_types", "question_tags"):
            count = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
            self.assertEqual(count, 1, table)

    def test_conflicting_redefinition_rejected(self):
        conn = self._db()
        mastery.load_catalog_data(conn, copy.deepcopy(self.GOOD))
        changed = copy.deepcopy(self.GOOD)
        changed["topics"][0]["title"] = "Renamed"
        with self.assertRaises(ValueError):
            mastery.load_catalog_data(conn, changed)

    def test_duplicate_ids_rejected(self):
        mutations = [
            lambda d: d["topics"].append({"id": "t", "title": "T2", "types": []}),
            lambda d: d["topics"].append(
                {"id": "t2", "title": "T2",
                 "types": [{"id": "k", "title": "K2"}]}),
            lambda d: d["question_tags"].append(
                {"question_id": "q1", "type_id": "k", "variant_id": "v2"}),
        ]
        for mutate in mutations:
            data = copy.deepcopy(self.GOOD)
            mutate(data)
            with self.assertRaises(ValueError):
                mastery.load_catalog_data(self._db(), data)

    def test_unknown_type_and_unknown_question_rejected(self):
        for field, value in (("type_id", "nope"), ("question_id", "qx")):
            data = copy.deepcopy(self.GOOD)
            data["question_tags"][0][field] = value
            with self.assertRaises(ValueError):
                mastery.load_catalog_data(self._db(), data)

    def test_type_id_may_equal_topic_id(self):
        data = {"topics": [{"id": "same", "title": "T",
                            "types": [{"id": "same", "title": "K"}]}],
                "question_tags": []}
        conn = self._db()
        mastery.load_catalog_data(conn, data)
        self.assertEqual(
            conn.execute("SELECT COUNT(*) FROM taxonomy_types").fetchone()[0], 1)

    def test_empty_catalog_loads_and_title_length_boundary(self):
        mastery.load_catalog_data(self._db(), {"topics": [], "question_tags": []})
        data = copy.deepcopy(self.GOOD)
        data["topics"][0]["title"] = "x" * 500
        mastery.load_catalog_data(self._db(), data)  # exactly at the cap


class MultimodalEdges(unittest.TestCase):
    WORKING_PROMPT = ("Convert the binary number 110101 to denary. "
                      "Show your working.")

    def test_findings_capped_at_sixteen(self):
        cfg = {"kind": "truth_table", "inputs": 2,
               "columns": ["A", "B"] + [f"X{i}" for i in range(10)]}
        out = multimodal.inspect(cfg, {"outputs": [[None] * 10] * 4}, "other")
        self.assertEqual(len(out), 16)

    def test_exact_prompt_required_for_semantic_checks(self):
        cfg = {"kind": "truth_table", "inputs": 2, "columns": ["A", "B", "X"]}
        wrong = {"outputs": [[0], [0], [0], [1]]}
        exact = multimodal.inspect(
            cfg, wrong, "Complete the truth table for X = A AND NOT B.")
        near = multimodal.inspect(
            cfg, wrong, "Complete the truth table for X = A AND NOT B")
        self.assertEqual(len(exact), 2)
        self.assertEqual(near, [])  # structure-only for any other prompt

    def test_working_result_variants(self):
        cfg = {"kind": "working"}
        for result in ("53", "053", " 53 "):
            self.assertEqual(multimodal.inspect(
                cfg, {"working": "w", "result": result}, self.WORKING_PROMPT), [])
        wrong = multimodal.inspect(
            cfg, {"working": "w", "result": "52"}, self.WORKING_PROMPT)
        self.assertEqual([f["kind"] for f in wrong], ["check"])

    def test_working_non_plain_integer_not_flagged(self):
        # Only a plain decimal integer can be checked; anything else is left
        # alone rather than guessed at.
        cfg = {"kind": "working"}
        for result in ("-53", "53.0", "5" * 21, "fifty-three"):
            self.assertEqual(multimodal.inspect(
                cfg, {"working": "w", "result": result}, self.WORKING_PROMPT),
                [], result)

    def test_working_both_fields_blank_gives_two_findings(self):
        out = multimodal.inspect({"kind": "working"},
                                 {"working": "  ", "result": ""}, "other")
        self.assertEqual([f["target"]["field"] for f in out],
                         ["working", "result"])

    def test_unknown_kind_and_empty_diagram(self):
        self.assertEqual(multimodal.inspect({"kind": "mystery"}, {}, "x"), [])
        out = multimodal.inspect({"kind": "diagram", "directed": False},
                                 {"nodes": [], "edges": []}, "other")
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["target"], {"type": "diagram"})

    def test_diagram_isolated_node_flagged_connected_not(self):
        cfg = {"kind": "diagram", "directed": False}
        nodes = [{"id": "n1", "type": "Computer", "label": "C"},
                 {"id": "n2", "type": "Computer", "label": "D"}]
        out = multimodal.inspect(cfg, {"nodes": nodes, "edges": []}, "other")
        self.assertEqual([f["target"]["id"] for f in out], ["n1", "n2"])
        linked = multimodal.inspect(
            cfg, {"nodes": nodes, "edges": [["n1", "n2"]]}, "other")
        self.assertEqual(linked, [])

    def test_public_observations_defaults_empty(self):
        self.assertEqual(multimodal.public_observations({}), [])
        self.assertEqual(
            multimodal.public_observations({"structured_context": None}), [])
        snap = {"structured_context": {"observations": [{"kind": "check"}]}}
        self.assertEqual(multimodal.public_observations(snap),
                         [{"kind": "check"}])

    def test_worked_example_only_for_exact_working_context(self):
        self.assertIsNone(multimodal.worked_example({}))
        self.assertIsNone(multimodal.worked_example(
            {"prompt": self.WORKING_PROMPT,
             "structured_context": {"format": {"kind": "diagram"}}}))
        example = multimodal.worked_example(
            {"prompt": self.WORKING_PROMPT,
             "structured_context": {"format": {"kind": "working"}}})
        self.assertEqual(example["result"], 22)  # 10110, not the asked 110101
        self.assertEqual(sum(example["contributions"]), 22)


class ObservedTransportEdges(unittest.TestCase):
    def test_call_limit_must_be_plain_int_in_range(self):
        for bad in (0, 101, -1, True, 1.0, "3", None):
            with self.assertRaises(ValueError, msg=repr(bad)):
                ObservedTransport(lambda *a: {}, max_calls=bad)
        ObservedTransport(lambda *a: {}, max_calls=1)
        ObservedTransport(lambda *a: {}, max_calls=100)

    def test_wrong_endpoint_rejected_without_consuming_budget(self):
        calls = []
        observer = ObservedTransport(
            lambda ep, p: calls.append(ep) or {"status": "completed"},
            max_calls=1)
        with self.assertRaises(ValueError):
            observer("/v1/files", {})
        self.assertEqual(calls, [])
        observer("/v1/responses", {})  # budget still intact
        self.assertEqual(observer.report()["calls"], 1)

    def test_budget_exhaustion_does_not_call_transport_again(self):
        calls = []
        observer = ObservedTransport(
            lambda ep, p: calls.append(ep) or {"status": "completed"},
            max_calls=1)
        observer("/v1/responses", {})
        with self.assertRaises(RuntimeError):
            observer("/v1/responses", {})
        self.assertEqual(len(calls), 1)

    def test_transport_exception_propagates_and_is_recorded(self):
        def boom(ep, p):
            raise RuntimeError("net down")
        observer = ObservedTransport(boom, max_calls=1)
        with self.assertRaises(RuntimeError):
            observer("/v1/responses", {})
        report = observer.report()
        self.assertEqual(report["calls"], 1)
        self.assertEqual(report["completed"], 0)
        self.assertIsNone(report["latency_p50_ms"])

    def test_non_dict_and_incomplete_responses_not_completed(self):
        for response in (["x"], None, {"status": "incomplete"},
                         {"status": "completed-ish"}):
            observer = ObservedTransport(lambda ep, p, r=response: r,
                                         max_calls=1)
            observer("/v1/responses", {})
            self.assertEqual(observer.report()["completed"], 0, repr(response))

    def test_empty_report_is_honest(self):
        report = ObservedTransport(lambda *a: {}, max_calls=3).report()
        self.assertEqual(report["calls"], 0)
        self.assertIsNone(report["estimated_cost_usd"])
        self.assertIsNone(report["known_cost_subtotal_usd"])
        self.assertIsNone(report["latency_p95_ms"])

    def test_partial_cost_keeps_subtotal_but_no_estimate(self):
        prices = {"input": 2, "cached_input": 0.5, "output": 8}
        usage = {"input_tokens": 1000, "output_tokens": 100,
                 "input_tokens_details": {"cached_tokens": 500}}
        responses = iter([{"status": "completed", "usage": usage},
                          {"status": "completed"}])  # no usage: cost unknown
        observer = ObservedTransport(lambda ep, p: next(responses),
                                     max_calls=2, prices=prices)
        observer("/v1/responses", {})
        observer("/v1/responses", {})
        report = observer.report()
        self.assertEqual(report["calls_with_cost"], 1)
        self.assertIsNone(report["estimated_cost_usd"])
        self.assertAlmostEqual(report["known_cost_subtotal_usd"], 0.00205)


class ReadingLayoutGuards(unittest.TestCase):
    def test_no_catalog_configured_returns_none(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertIsNone(
                reading_layout.question_pages("9618_s24_11_q1", "fp", 5))

    def test_missing_catalog_file_returns_none(self):
        with patch.dict(os.environ,
                        {"SCHOOL_CATALOG": "/nonexistent/catalog.json"}):
            self.assertIsNone(
                reading_layout.question_pages("9618_s24_11_q1", "fp", 5))

    def test_malformed_question_ids_rejected_before_file_access(self):
        with patch.dict(os.environ,
                        {"SCHOOL_CATALOG": "/nonexistent/catalog.json"}):
            for qid in ("bad", "", "9618_s24_11_q1\n", "9618_x24_11_q1",
                        "9618_s24_11_q0", None, 7):
                self.assertIsNone(
                    reading_layout.question_pages(qid, "fp", 5), repr(qid))

    def test_unrecognised_reading_edition_fails_closed(self):
        # A sibling .reading.json whose digest is not the pinned layout must
        # leave the original view intact (None), never raise.
        with tempfile.TemporaryDirectory() as tmp:
            catalog = Path(tmp) / "catalog.json"
            catalog.write_text("{}", encoding="utf-8")
            Path(tmp, "catalog.reading.json").write_text(
                '{"version": 1, "items": {}}', encoding="utf-8")
            with patch.dict(os.environ, {"SCHOOL_CATALOG": str(catalog)}):
                self.assertIsNone(
                    reading_layout.question_pages("9618_s24_11_q1", "fp", 5))


if __name__ == "__main__":
    unittest.main()
