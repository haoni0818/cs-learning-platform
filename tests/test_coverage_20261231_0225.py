"""Pure boundary coverage 2026-12-31 02:25 (no product-code change).

Modules: marking_policy sections/denies_credit/evidence_excerpt/mark_schema/
guidance/school_policy (previously only non-string guards), identity
slug/token_hash, agent_runtime Lane/bytesize/payload_units/bounded_payload
edges, metrics week_key/store_path, mistake_guide.public unknown/brief.
All inputs are synthetic.
"""
import copy
import os
import unittest
from datetime import date
from unittest.mock import patch

import agent_runtime
import identity
import marking_policy
import metrics
import mistake_guide


class MarkingSections(unittest.TestCase):
    def test_complete_unique_headings_split(self):
        self.assertEqual(
            marking_policy.sections("(a) first\n(b) second", {"(a)": 1, "(b)": 2}),
            {"(a)": "first", "(b)": "second"})

    def test_out_of_order_headings_still_split(self):
        self.assertEqual(
            marking_policy.sections("(b) second\n(a) first", {"(a)": 1, "(b)": 2}),
            {"(b)": "second", "(a)": "first"})

    def test_duplicate_or_missing_heading_returns_empty(self):
        self.assertEqual(
            marking_policy.sections("(a) one\n(a) dup", {"(a)": 1, "(b)": 2}), {})
        self.assertEqual(
            marking_policy.sections("(a) only", {"(a)": 1, "(b)": 2}), {})

    def test_extra_heading_returns_empty(self):
        self.assertEqual(
            marking_policy.sections("(a) x\n(b) y\n(c) z", {"(a)": 1, "(b)": 2}), {})

    def test_no_limits_returns_empty(self):
        self.assertEqual(marking_policy.sections("(a) x", {}), {})
        self.assertEqual(marking_policy.sections("(a) x", None), {})

    def test_subpart_heading_with_roman(self):
        result = marking_policy.sections("(a) x\n(b)(i) y", {"(a)": 1, "(b)(i)": 1})
        self.assertEqual(result, {"(a)": "x", "(b)(i)": "y"})

    def test_heading_inside_line_is_not_a_boundary(self):
        # Headings must start a line; inline mentions do not split.
        self.assertEqual(
            marking_policy.sections("see (a) and (b) inline", {"(a)": 1, "(b)": 1}), {})


class MarkingDeniesCredit(unittest.TestCase):
    def test_direct_denials_match(self):
        for text in ("No valid comparison was made",
                     "does not meet the criterion",
                     "zero marks awarded",
                     "该项未得分",
                     "未满足得分点"):
            with self.subTest(text=text):
                self.assertTrue(marking_policy.denies_credit(text))

    def test_negative_words_alone_do_not_match(self):
        # "invalid input" can be an excellent test case.
        for text in ("invalid input is a valid test case",
                     "meets the criterion",
                     "no marks were lost",
                     ""):
            with self.subTest(text=text):
                self.assertFalse(marking_policy.denies_credit(text))


class MarkingEvidenceExcerpt(unittest.TestCase):
    def setUp(self):
        self.citation = lambda text, key, layout: ("CIT", key)
        self.layout = lambda text: "L"

    def excerpt(self, text, quote):
        return marking_policy.evidence_excerpt(text, quote, self.citation, self.layout)

    def test_standalone_quote_returned_trimmed(self):
        self.assertEqual(self.excerpt("the value 12 is shown", "12"), "12")
        self.assertEqual(self.excerpt("hello world", "  hello  "), "hello")

    def test_quote_cutting_through_word_or_number_rejected(self):
        self.assertIsNone(self.excerpt("the value 12 is shown", "1"))
        self.assertIsNone(self.excerpt("invalid input", "valid"))

    def test_placeholders_and_empty_rejected(self):
        for quote in ("[blank]", "[illegible]", "(b)", "", "   "):
            with self.subTest(quote=quote):
                self.assertIsNone(self.excerpt("hello world", quote))

    def test_missing_quote_falls_back_to_citation(self):
        self.assertEqual(self.excerpt("hello world", "missing phrase"),
                         ("CIT", "missing phrase"))

    def test_overlong_quote_rejected(self):
        self.assertIsNone(self.excerpt("hello", "x" * 1001))


class MarkingSchemaAndGuidance(unittest.TestCase):
    TEMPLATE = {"properties": {"suggested_score": {},
                               "mark_points": {"items": {"properties":
                                                          {"part": {}, "awarded": {}}}}}}

    def test_complete_parts_set_enum_and_cap(self):
        template = copy.deepcopy(self.TEMPLATE)
        schema = marking_policy.mark_schema(
            template, {"max_marks": 5, "parts": {"(a)": 2, "(b)": 3}})
        props = schema["properties"]
        self.assertEqual(props["suggested_score"]["maximum"], 5)
        self.assertEqual(props["mark_points"]["maxItems"], 5)
        point = props["mark_points"]["items"]["properties"]
        self.assertEqual(point["part"]["enum"], ["(a)", "(b)"])
        self.assertEqual(point["awarded"]["maximum"], 3)

    def test_template_not_mutated(self):
        template = copy.deepcopy(self.TEMPLATE)
        marking_policy.mark_schema(template, {"max_marks": 5, "parts": {"(a)": 5}})
        self.assertEqual(template, self.TEMPLATE)

    def test_incomplete_parts_leave_part_open_and_cap_at_total(self):
        schema = marking_policy.mark_schema(
            copy.deepcopy(self.TEMPLATE), {"max_marks": 5, "parts": {"(a)": 2}})
        point = schema["properties"]["mark_points"]["items"]["properties"]
        self.assertNotIn("enum", point["part"])
        self.assertEqual(point["awarded"]["maximum"], 5)

    def test_no_parts_uses_empty_label_enum(self):
        schema = marking_policy.mark_schema(
            copy.deepcopy(self.TEMPLATE), {"max_marks": 5})
        point = schema["properties"]["mark_points"]["items"]["properties"]
        self.assertEqual(point["part"]["enum"], [""])
        self.assertEqual(point["awarded"]["maximum"], 5)

    def test_guidance_matches_on_prompt_and_rubric_only(self):
        self.assertIn("Trace tables", marking_policy.guidance(
            {"prompt": "Draw a trace table", "rubric": "mark by column"}))
        self.assertEqual(marking_policy.guidance(
            {"prompt": "plain question", "rubric": "nothing special"}), "")

    def test_school_policy_env_gate(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(marking_policy.school_policy())
        with patch.dict(os.environ, {"SCHOOL_MARKING_POLICY": "school"}):
            self.assertTrue(marking_policy.school_policy())
        with patch.dict(os.environ, {"SCHOOL_MARKING_POLICY": "SCHOOL"}):
            self.assertFalse(marking_policy.school_policy())


class IdentitySlug(unittest.TestCase):
    def test_valid_slugs_pass_through(self):
        for value in ("a", "a" * 48, "a-b_c9", "class-1"):
            with self.subTest(value=value):
                self.assertEqual(identity.slug(value), value)

    def test_invalid_slugs_rejected(self):
        for value in ("a" * 49, "1abc", "Abc", "a b", "", "-abc", "_abc",
                      "abc\n", None, 123):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    identity.slug(value)

    def test_token_hash_is_sha256_hex(self):
        self.assertEqual(
            identity.token_hash(""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
        self.assertEqual(len(identity.token_hash("synthetic")), 64)
        self.assertNotEqual(identity.token_hash("a"), identity.token_hash("b"))


class AgentRuntimeBounds(unittest.TestCase):
    def test_lane_requires_positive_ints(self):
        self.assertEqual(agent_runtime.Lane(1, 2, 3, 4, 5, 6).concurrent, 1)
        for args in ((0, 1, 1, 1, 1, 1), (True, 1, 1, 1, 1, 1),
                     (1.0, 1, 1, 1, 1, 1), (-1, 1, 1, 1, 1, 1)):
            with self.subTest(args=args):
                with self.assertRaises(ValueError):
                    agent_runtime.Lane(*args)

    def test_bytesize_counts_utf8_compact_json(self):
        self.assertEqual(agent_runtime.bytesize({"a": "中"}), 11)
        self.assertEqual(agent_runtime.bytesize([1, 2]), 5)
        # Patrol 2026-12-31 05:25 made unserializable payloads over-budget
        # (sentinel) instead of raising, so callers reject cleanly.
        self.assertEqual(agent_runtime.bytesize(float("nan")), 1 << 62)
        self.assertEqual(agent_runtime.bytesize(float("inf")), 1 << 62)
        circular = []
        circular.append(circular)
        self.assertEqual(agent_runtime.bytesize(circular), 1 << 62)

    def test_payload_units_text_counts_output_allowance(self):
        self.assertEqual(
            agent_runtime.payload_units({"a": 1, "max_output_tokens": 50}, "text"),
            agent_runtime.bytesize({"a": 1, "max_output_tokens": 50}) + 50)

    def test_payload_units_live_excludes_transport(self):
        payload = {"a": 1, "transport": "x" * 100, "max_output_tokens": 50}
        self.assertEqual(agent_runtime.payload_units(payload, "live"),
                         agent_runtime.bytesize({"a": 1, "max_output_tokens": 50}))

    def test_bounded_payload_minimal_context(self):
        build = lambda c, m, h: {"context": c, "memory": m, "history": h}
        out = agent_runtime.bounded_payload(
            {"question_id": "q1", "prompt": "P", "max_marks": 2},
            [], {}, build, "text", budget=10000)
        self.assertEqual(out["context"]["prompt"], "P")
        self.assertEqual(out["memory"]["question_types"], [])
        self.assertEqual(out["history"], [])

    def test_bounded_payload_rejects_oversized_question(self):
        build = lambda c, m, h: {"context": c, "memory": m, "history": h}
        with self.assertRaises(agent_runtime.GatewayError):
            agent_runtime.bounded_payload(
                {"question_id": "q", "prompt": "x" * 5000, "max_marks": 1},
                [], {}, build, "text", budget=100)

    def test_bounded_payload_history_stops_at_malformed_turn(self):
        build = lambda c, m, h: {"context": c, "memory": m, "history": h}
        history = [{"question": "q1", "reply": "r1"}, "junk",
                   {"question": "q2", "reply": "r2"}]
        out = agent_runtime.bounded_payload(
            {"question_id": "q1", "prompt": "P", "max_marks": 2},
            history, {}, build, "text", budget=10000)
        # Only the contiguous most-recent exchange survives; no splicing.
        self.assertEqual([t["question"] for t in out["history"]], ["q2"])


class MetricsHelpers(unittest.TestCase):
    def test_week_key_iso_year_boundaries(self):
        self.assertEqual(metrics.week_key(date(2026, 12, 28)), "2026-W53")
        self.assertEqual(metrics.week_key(date(2027, 1, 1)), "2026-W53")
        self.assertEqual(metrics.week_key(date(2025, 12, 29)), "2026-W01")

    def test_store_path_unset_or_empty_is_none(self):
        self.assertIsNone(metrics.store_path({}))
        self.assertIsNone(metrics.store_path({"CS_METRICS_STORE": ""}))
        self.assertEqual(metrics.store_path({"CS_METRICS_STORE": "/tmp/x"}), "/tmp/x")


class MistakeGuidePublic(unittest.TestCase):
    def test_unknown_code_returns_empty(self):
        self.assertEqual(mistake_guide.public("nope"), {})
        self.assertEqual(mistake_guide.public(None), {})

    def test_brief_form_is_reminder_only(self):
        result = mistake_guide.public("same_prefix", brief=True)
        self.assertEqual(list(result), ["reminder"])
        self.assertEqual(result["reminder"]["code"], "same_prefix")
        self.assertNotIn("options", result["reminder"])


if __name__ == "__main__":
    unittest.main()
