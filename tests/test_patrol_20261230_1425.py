"""Patrol 2026-12-30 14:25 regressions.

- A corrupt agent-result JSON string crashed the whole teacher review
  queue render instead of degrading that one card.
- Pasting invalid (or non-object) local-model JSON in the knowledge
  editor surfaced a raw SyntaxError/TypeError instead of guidance.
- Draft restore assumed the saved structured payload still matched the
  current editor shape; a format change crashed the practice page.
- The school question image was mouse-only (click to enlarge) while the
  bank image already had keyboard support.
- Metrics ingest accepted any client-supplied day, so events could be
  backdated/future-dated into arbitrary weekly aggregates; the
  redesign_week check accepted impossible weeks; a corrupt counters
  file (non-object payload, NaN/Infinity values) crashed or poisoned
  the dashboard.
- Price validation called math.isfinite() on ints, so a huge integer
  rate raised OverflowError instead of the documented rejection.
- Three integer inputs lacked the upper bound every sibling field has
  (catalogue offset, card-draft delete revision, community review
  revision), so absurd values reached the database layer.
"""
import unittest
from datetime import date, timedelta
from pathlib import Path

import metrics

ROOT = Path(__file__).resolve().parent.parent


def read(*parts):
    return ROOT.joinpath(*parts).read_text("utf8")


class MetricsDayWindowTests(unittest.TestCase):
    TODAY = date(2026, 12, 30)

    def test_ingest_window_rejects_far_past_and_future_days(self):
        for delta in (-2, -365, 2, 3650):
            day = (self.TODAY + timedelta(days=delta)).isoformat()
            with self.assertRaises(ValueError, msg=day):
                metrics.validate_event(
                    {"type": "today_view", "day": day}, today=self.TODAY)

    def test_ingest_window_allows_clock_skew_and_no_day(self):
        for delta in (-1, 0, 1):
            day = self.TODAY + timedelta(days=delta)
            event = metrics.validate_event(
                {"type": "today_view", "day": day.isoformat()},
                today=self.TODAY)
            self.assertEqual(event["day"], day)
        event = metrics.validate_event({"type": "today_view"},
                                       today=self.TODAY)
        self.assertEqual(event["day"], self.TODAY)

    def test_pure_validation_without_today_is_unchanged(self):
        event = metrics.validate_event(
            {"type": "today_view", "day": "2027-01-04"})
        self.assertEqual(event["day"], date(2027, 1, 4))

    def test_redesign_week_requires_a_real_week_in_that_iso_year(self):
        for valid in ("2026-W53", "2027-W01", "2027-W52"):
            self.assertTrue(metrics.valid_week(valid), valid)
        for invalid in ("0000-W01", "2026-W00", "2027-W1", "2027-W53", "2026-W54"):
            self.assertFalse(metrics.valid_week(invalid), invalid)

    def test_corrupt_counters_file_is_rejected_not_crashing(self):
        for text in ('[1,2]', '"x"', '42', '{"version":2,"counters":{}}'):
            with self.assertRaises(ValueError, msg=text):
                metrics.Counters.from_json(text)

    def test_non_finite_counter_values_are_dropped(self):
        # Only the backlog median accumulator accepts floats. Exercise
        # that path so rejecting all fractional counts cannot mask NaN.
        counters = metrics.Counters.from_json(
            '{"version":1,"counters":{"2026-W01|backlog_median_sum":NaN,'
            '"2026-W02|backlog_median_sum":Infinity,'
            '"2026-W03|backlog_median_sum":-Infinity,'
            '"2026-W04|backlog_median_sum":1.5,'
            '"2026-W04|count:daily_complete":3,'
            '"2026-W05|count:daily_complete":1.5,'
            '"2026-W06|count:daily_complete":true}}')
        self.assertEqual(counters.data, {
            "2026-W04|backlog_median_sum": 1.5,
            "2026-W04|count:daily_complete": 3,
        })


class PriceValidationTests(unittest.TestCase):
    def test_huge_integer_rate_is_value_error_not_overflow(self):
        import agent_runtime
        with self.assertRaises(ValueError):
            agent_runtime.AgentRuntime(prices={
                "input": 10 ** 400, "cached_input": 0, "output": -1})

    def test_huge_integer_rate_returns_none_in_eval_harness(self):
        # eval_harness imports the demo stack; skip if unavailable here.
        try:
            import eval_harness
        except Exception as exc:  # pragma: no cover - environment dependent
            self.skipTest(f"eval_harness unavailable: {exc}")
        usage = {"input_tokens": 10, "output_tokens": 5,
                 "input_tokens_details": {"cached_tokens": 0}}
        prices = {"input": 10 ** 400, "cached_input": 0, "output": -1}
        self.assertIsNone(eval_harness.token_cost(usage, prices))
        prices["output"] = 2
        self.assertEqual(
            eval_harness.token_cost(
                usage, {"input": 1, "cached_input": 0, "output": 2}),
            (10 * 1 + 5 * 2) / 1e6)


class IntegerBoundTests(unittest.TestCase):
    def test_sibling_upper_bounds_present(self):
        self.assertIn("offset: int = Query(0, ge=0, le=2147483647)",
                      read("production_bank.py"))
        self.assertIn("revision: int=Query(ge=1, le=2147483646)",
                      read("card_drafts.py"))
        self.assertIn(
            "revision: int | None = Field(None, strict=True, ge=1, "
            "le=2147483647)", read("community.py"))


class FrontendGuardTests(unittest.TestCase):
    def test_corrupt_agent_result_degrades_one_card(self):
        js = read("web", "app.js")
        self.assertIn("let v=null;try{v=JSON.parse(a.result);}catch{}", js)
        self.assertIn("Agent suggestion unavailable.", js)
        self.assertNotIn("const v=JSON.parse(a.result)", js)

    def test_local_model_json_paste_is_validated(self):
        js = read("web", "knowledge.js")
        self.assertIn("Paste the local model JSON response first.", js)
        self.assertIn("typeof v.snapshot_id!=='string'", js)

    def test_draft_restore_tolerates_shape_change(self):
        js = read("web", "editors.js")
        # 17:55 patrol strengthened this to a typeof guard.
        self.assertIn("w.value=typeof d.structured?.working==='string'"
                      "?d.structured.working:''", js)
        self.assertIn("typeof d.structured?.result==='string'", js)
        self.assertIn("d.structured?.outputs?.[i]?.[j]??''", js)
        self.assertIn("Array.isArray(d.structured?.nodes)", js)
        self.assertIn("Array.isArray(d.structured?.edges)", js)

    def test_question_image_is_keyboard_operable(self):
        html = read("web", "school.html")
        self.assertIn(
            'id="illustration" hidden alt="Original exam question. '
            'Click to enlarge." tabindex="0" role="button" '
            'aria-label="Enlarge original question"', html)
        js = read("web", "school.js")
        self.assertIn(
            "el('illustration').addEventListener('keydown'", js)
        css = read("web", "school-ui", "workspace.css")
        self.assertIn("#illustration:focus-visible", css)


if __name__ == "__main__":
    unittest.main()
