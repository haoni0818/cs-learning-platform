"""Coverage batch 2026-12-31 03:55: pure-logic boundaries, synthetic data only.

Modules: interaction_policy (literal demo actions), due_queue (presentation
pacing edges not covered by test_due_queue.py), daily_quick_other (seeded
mental-calculation generators). No product code changed.
"""
import unittest
from datetime import date, timedelta

import daily_quick_other
import due_queue
from interaction_policy import DEMO_ACTIONS, EXAMPLES, scripted_response

TODAY = date(2026, 12, 31)


class InteractionPolicyTests(unittest.TestCase):
    def test_case_whitespace_and_terminal_punctuation_normalised(self):
        self.assertIn("Take your time", scripted_response("demo-n1", "  WAIT A SECOND...  "))
        self.assertIn("small step", scripted_response("demo-n1", "Slow down!!"))
        self.assertIn("stop here", scripted_response("demo-n1", "休息一下。"))
        self.assertIn("stop here", scripted_response("demo-n1", "休息一下！"))

    def test_only_whole_literal_utterances_match(self):
        # The demo deliberately does not interpret embedded phrases, negation
        # or politeness suffixes; anything but the exact phrase is ignored.
        for message in ("", "wait", "please wait a second", "wait a second please",
                        "slow down please", ".wait a second", "请慢一点",
                        "don't slow down", "slow down, then explain directly"):
            with self.subTest(message=message):
                self.assertIsNone(scripted_response("demo-n1", message))

    def test_every_demo_action_resolves_to_a_reply(self):
        for phrase in DEMO_ACTIONS:
            with self.subTest(phrase=phrase):
                self.assertTrue(scripted_response("demo-n1", phrase))

    def test_explain_and_example_share_the_worked_example(self):
        for message in ("explain directly", "give me another example", "换个例子"):
            with self.subTest(message=message):
                self.assertEqual(scripted_response("demo-d1", message), EXAMPLES["demo-d1"])

    def test_unknown_question_falls_back_without_inventing_explanation(self):
        reply = scripted_response("no-such-question", "explain directly")
        self.assertIn("does not have a worked explanation", reply)
        # Non-explain actions do not depend on the question at all.
        self.assertIn("Take your time", scripted_response("no-such-question", "let me think"))


class DueQueueEdgeTests(unittest.TestCase):
    def test_items_without_a_skill_never_block_each_other(self):
        items = [dict(kind="mistake", due_on=TODAY, skill=None, id=i) for i in range(3)]
        result = due_queue.plan(items, TODAY)
        self.assertEqual([i["id"] for i in result["today"]], [0, 1, 2])
        self.assertEqual(result["deferred_count"], 0)

    def test_teacher_item_wins_a_shared_skill_slot(self):
        items = [dict(kind="mistake", due_on=TODAY, skill="a", id=1),
                 dict(kind="mistake", due_on=TODAY, skill="a", id=2, teacher=True)]
        result = due_queue.plan(items, TODAY)
        self.assertEqual([i["id"] for i in result["today"]], [2])
        self.assertEqual(result["deferred"][0]["item"]["id"], 1)
        self.assertEqual(result["next_on"], TODAY + timedelta(days=1))

    def test_bool_and_float_caps_are_rejected_not_coerced(self):
        for caps in ({"mistake": True}, {"card": 2.0}, {"mistake": 0}, {"card": -1}):
            with self.subTest(caps=caps), self.assertRaises(ValueError):
                due_queue.plan([], TODAY, caps=caps)
        with self.assertRaises(ValueError):
            due_queue.plan([], TODAY, caps=[("mistake", 3)])

    def test_custom_cap_kind_is_presentable_and_capped(self):
        items = [dict(kind="lab", due_on=TODAY, skill=i, id=i) for i in range(3)]
        result = due_queue.plan(items, TODAY, caps={"lab": 2})
        self.assertEqual(len(result["today"]), 2)
        self.assertEqual(result["deferred_count"], 1)

    def test_unhashable_kind_and_skill_fail_fast(self):
        with self.assertRaises(ValueError):
            due_queue.plan([dict(kind=["mistake"], due_on=TODAY, skill="a", id=1)], TODAY)
        with self.assertRaises(ValueError):
            due_queue.plan([dict(kind="mistake", due_on=TODAY, skill=["a"], id=1)], TODAY)
        with self.assertRaises(ValueError):
            due_queue.plan(None, TODAY)
        with self.assertRaises(ValueError):
            due_queue.plan(["not-a-mapping"], TODAY)

    def test_missing_due_date_sorts_last_but_is_still_presented(self):
        items = [dict(kind="card", due_on=None, skill="x", id="undated"),
                 dict(kind="card", due_on=TODAY, skill="y", id="dated")]
        result = due_queue.plan(items, TODAY)
        self.assertEqual([i["id"] for i in result["today"]], ["dated", "undated"])

    def test_median_ignores_bools_and_copy_singular(self):
        self.assertEqual(due_queue.backlog_median([True, 2, 4]), 3.0)
        self.assertIn("1 more is paced", due_queue.deferral_copy(1))
        self.assertEqual(due_queue.deferral_copy(None), "")


class _StubRandom:
    """Deterministic stand-in returning queued values, ignoring ranges."""

    def __init__(self, ints=(), choices=(), sample=None):
        self._ints = list(ints)
        self._choices = list(choices)
        self._sample = sample

    def randint(self, low, high):
        return self._ints.pop(0)

    def randrange(self, *args):
        return self._ints.pop(0)

    def choice(self, seq):
        return self._choices.pop(0) if self._choices else seq[0]

    def sample(self, seq, k):
        return self._sample


class DailyQuickOtherTests(unittest.TestCase):
    def test_unknown_topic_defers_to_caller(self):
        for topic in ("", "Networking", "数制与单位", None):
            with self.subTest(topic=topic):
                self.assertIsNone(daily_quick_other.make(topic, "seed"))

    def test_seeded_generation_is_deterministic_with_numeric_answers(self):
        topics = ("处理器结构与总线", "处理器性能", "表达式求值",
                  "输入检查与校验", "日期与时间运算")
        for topic in topics:
            prompts = set()
            for seed in range(20):
                item = daily_quick_other.make(topic, f"s{seed}")
                self.assertEqual(item, daily_quick_other.make(topic, f"s{seed}"))
                self.assertTrue(item.prompt and item.hint and item.explanation)
                self.assertTrue(item.answer.lstrip("-").isdigit(), (topic, item.answer))
                prompts.add(item.prompt)
            # Seeds actually vary the question, not one canned item.
            self.assertGreater(len(prompts), 5, topic)

    def test_minimum_bus_width_at_power_of_two_boundary(self):
        self.assertEqual(daily_quick_other._buses(_StubRandom([8]), 2).answer, "3")
        self.assertEqual(daily_quick_other._buses(_StubRandom([9]), 2).answer, "4")

    def test_check_digit_zero_when_weighted_sum_is_multiple_of_ten(self):
        item = daily_quick_other._check_digit(_StubRandom([1, 2, 3], sample=[3, 2, 1]))
        self.assertEqual(item.answer, "0")  # 1*3 + 2*2 + 3*1 = 10
        item = daily_quick_other._check_digit(_StubRandom([1, 0, 0], sample=[1, 2, 3]))
        self.assertEqual(item.answer, "9")  # weighted sum 1 needs +9

    def test_clock_hour_wraps_past_midnight(self):
        # 23:55 + 10 minutes -> 00:05, hour field 0.
        # First queued int is the (discarded) randrange inside the choice tuple.
        item = daily_quick_other._time(_StubRandom([0, 11, 2], choices=[23]), 0)
        self.assertEqual(item.answer, "0")
        self.assertIn("00:05", item.explanation)

    def test_countdown_borrows_a_minute(self):
        # 01:05 minus 10 seconds -> 00:55, seconds field 55.
        item = daily_quick_other._time(_StubRandom([1, 1, 2]), 1)
        self.assertEqual(item.answer, "55")

    def test_cache_and_expression_arithmetic(self):
        # 4 accesses, 1 hit at 2ns, 3 misses at 10ns -> 32ns.
        item = daily_quick_other._cache(_StubRandom([4, 1, 2], choices=[10]))
        self.assertEqual(item.answer, "32")
        # N=7, D=3: DIV=2, MOD=1, sum 3.
        item = daily_quick_other._expression(_StubRandom([3, 2, 1]), 0)
        self.assertEqual(item.answer, "3")


if __name__ == "__main__":
    unittest.main()
