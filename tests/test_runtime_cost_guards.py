"""Offline pricing and admission checks using synthetic provider responses."""
import json
import unittest
from unittest.mock import patch

from agent_runtime import AgentRuntime, GatewayError, Lane
from eval_harness import token_cost
from eval_transport import ObservedTransport


RATES = {"input": 2, "cached_input": .5, "output": 8}
USAGE = {"input_tokens": 1000, "output_tokens": 100,
         "input_tokens_details": {"cached_tokens": 500}}


def single_slot(prices):
    lane = Lane(1, 1, 10, 10, 100, 100)
    return AgentRuntime(lanes={"text": lane, "live": lane}, prices=prices, queue_timeout=.1)


class CostGuardTests(unittest.TestCase):
    def test_each_bad_rate_is_rejected_without_another_invalid_field(self):
        for field in RATES:
            for value in (10 ** 400, float("inf"), float("nan"), -1, False):
                with self.subTest(field=field, kind=type(value).__name__):
                    prices = {**RATES, field: value}
                    with self.assertRaises(ValueError):
                        AgentRuntime(prices=prices)
                    self.assertIsNone(token_cost(USAGE, prices))

    def test_unknown_usage_does_not_erase_a_valid_cached_estimate_or_busy_the_lane(self):
        expected = (500 * 2 + 500 * .5 + 100 * 8) / 1e6
        self.assertEqual(token_cost(USAGE, RATES), expected)
        self.assertEqual(token_cost(USAGE, dict.fromkeys(RATES, 0)), 0)
        for bad in ({"input_tokens": 10 ** 5000}, {"output_tokens": 10 ** 400},
                    {"output_tokens": True}, {"input_tokens_details": {"cached_tokens": 1001}}):
            runtime = single_slot(RATES)
            usage = {**USAGE, **bad}
            self.assertIsNone(token_cost(usage, RATES))
            self.assertEqual(runtime.run("text", "same", 1, lambda: ("first", usage)), "first")
            self.assertEqual(runtime.run("text", "same", 1, lambda: ("next", USAGE)), "next")
            lane = runtime.report()["lanes"]["text"]
            self.assertEqual(lane["active"], 0)
            self.assertEqual(lane["cost_known_count"], 1)
            self.assertEqual(lane["known_cost_subtotal_usd"], expected)
            self.assertIsNone(lane["estimated_cost_usd"])
            json.dumps([runtime.recent_traces(), lane], allow_nan=False)

    def test_unrepresentable_cost_is_unknown_for_both_consumers(self):
        for prices in (dict.fromkeys(RATES, 10 ** 307), dict.fromkeys(RATES, 1e308),
                       {**RATES, "input": 10 ** 307}, dict.fromkeys(RATES, 5e-324)):
            response = {"status": "completed", "usage": USAGE}
            observer = ObservedTransport(lambda *_: response, max_calls=1, prices=prices)
            self.assertIs(observer("/v1/responses", {}), response)
            self.assertIsNone(observer.report()["estimated_cost_usd"])
            runtime = single_slot(prices)
            self.assertEqual(runtime.run("text", "same", 1, lambda: ("ok", USAGE)), "ok")
            self.assertIsNone(runtime.recent_traces()[0]["estimated_cost_usd"])
            self.assertEqual(runtime.run("text", "same", 1, lambda: ("next", None)), "next")
            json.dumps([runtime.report(), observer.report()], allow_nan=False)

    def test_pricing_failure_preserves_success_and_original_provider_error(self):
        runtime = single_slot(RATES)
        def failed():
            raise GatewayError("synthetic provider failure")
        with patch("agent_runtime._cost", side_effect=OverflowError("private detail")):
            self.assertEqual(runtime.run("text", "same", 1, lambda: ("ok", USAGE)), "ok")
            with self.assertRaisesRegex(GatewayError, "synthetic provider failure"):
                runtime.run("text", "same", 1, failed)
        self.assertEqual(runtime.run("text", "same", 1, lambda: ("next", USAGE)), "next")
        self.assertFalse(runtime.active_scopes)
        self.assertEqual([r["outcome"] for r in runtime.recent_traces()], ["completed", "failed", "completed"])
        self.assertNotIn("private detail", json.dumps(runtime.recent_traces()))
