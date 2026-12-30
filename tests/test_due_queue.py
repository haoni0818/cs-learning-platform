"""P0-8 due-queue presentation cap: pure scheduling, synthetic items only."""
import unittest
from datetime import date, timedelta
from sys import float_info

import due_queue

TODAY = date(2026, 12, 29)


def mistakes(n, due=TODAY, **kw):
    return [dict(kind="mistake", due_on=due, skill=("topic", i), id=i, **kw)
            for i in range(n)]


class Plan(unittest.TestCase):
    def test_single_pass_iterables_keep_all_items_and_priority(self):
        items = mistakes(4)
        items[-1]["teacher"] = True
        for extra in (True, False):
            options = dict(caps={"mistake": 1}, extra=extra)
            self.assertEqual(due_queue.plan(iter(items), TODAY, **options),
                             due_queue.plan(items, TODAY, **options))

    def test_invalid_dates_and_deferral_beyond_the_last_day(self):
        with self.assertRaisesRegex(ValueError, "date"):
            due_queue.plan([], float("inf"))
        with self.assertRaisesRegex(ValueError, "date"):
            due_queue.plan(mistakes(1, due="invalid"), TODAY)
        self.assertEqual(due_queue.plan(mistakes(4), date.max - timedelta(days=1))["next_on"], date.max)
        with self.assertRaisesRegex(ValueError, "calendar"):
            due_queue.plan(mistakes(4), date.max)

    def test_backlog_rejects_unrepresentable_counts_and_keeps_finite_midpoints(self):
        huge = 10**320
        self.assertIsNone(due_queue.backlog_median([huge, -huge, True, float("nan"), float("inf")]))
        self.assertEqual(due_queue.backlog_median([huge, 10, 3]), 6.5)
        self.assertEqual(due_queue.backlog_median([float_info.max, float_info.max]), float_info.max)

    def test_empty_and_within_cap(self):
        self.assertEqual(due_queue.plan([], TODAY)["today"], [])
        result = due_queue.plan(mistakes(3), TODAY)
        self.assertEqual((len(result["today"]), result["deferred_count"]), (3, 0))

    def test_forty_item_backlog_paces_over_days_without_dropping(self):
        items = mistakes(40, due=TODAY - timedelta(days=7))
        result = due_queue.plan(items, TODAY)
        self.assertEqual(len(result["today"]), 3)
        self.assertEqual(result["deferred_count"], 37)
        self.assertEqual(result["next_on"], TODAY + timedelta(days=1))
        seen = [i["id"] for i in result["today"]] + [d["item"]["id"] for d in result["deferred"]]
        self.assertEqual(sorted(seen), list(range(40)))
        # Consecutive logins digest the backlog at the cap, in order.
        remaining, day = items, TODAY
        presented = []
        while remaining:
            step = due_queue.plan(remaining, day)
            presented += [i["id"] for i in step["today"]]
            remaining = [d["item"] for d in step["deferred"]]
            day += timedelta(days=1)
        self.assertEqual(presented, list(range(40)))
        self.assertEqual((day - TODAY).days, 14)  # ceil(40/3) presentation days

    def test_same_skill_never_shares_a_day_and_cards_have_own_cap(self):
        items = [dict(kind="mistake", due_on=TODAY, skill=("t", 1), id=i) for i in range(3)]
        result = due_queue.plan(items, TODAY)
        self.assertEqual(len(result["today"]), 1)
        self.assertEqual([d["present_on"] for d in result["deferred"]],
                         [TODAY + timedelta(days=1), TODAY + timedelta(days=2)])
        cards = [dict(kind="card", due_on=TODAY, skill=i, id=i) for i in range(25)]
        result = due_queue.plan(cards + mistakes(5), TODAY)
        kinds = [i["kind"] for i in result["today"]]
        self.assertEqual((kinds.count("card"), kinds.count("mistake")), (10, 3))

    def test_priority_and_teacher_items_are_never_squeezed_out(self):
        items = mistakes(5, due=TODAY)
        items.append(dict(kind="mistake", due_on=TODAY, skill=("hw", 1), id="hw", teacher=True))
        items.append(dict(kind="mistake", due_on=TODAY - timedelta(days=9),
                          skill=("hot", 1), id="hot", high_frequency=True))
        result = due_queue.plan(items, TODAY)
        ids = [i["id"] for i in result["today"]]
        self.assertEqual(ids[0], "hot")          # overdue + high frequency first
        self.assertIn("hw", ids)                 # teacher item always presented
        self.assertEqual(len(ids), 4)            # cap of 3 (incl. hot) + exempt hw
        self.assertEqual(result["deferred_count"], 3)

    def test_extra_set_and_no_mutation(self):
        items = mistakes(9)
        snapshot = [dict(i) for i in items]
        result = due_queue.plan(items, TODAY, extra=True)
        self.assertEqual(len(result["today"]), 9)
        due_queue.plan(items, TODAY)
        self.assertEqual(items, snapshot)  # due_on/stage untouched by pacing

    def test_copy_and_median(self):
        self.assertEqual(due_queue.deferral_copy(0), "")
        copy = due_queue.deferral_copy(12, TODAY + timedelta(days=1))
        self.assertIn("12 more are paced from 30 Dec", copy)
        self.assertIn("nothing is overdue-penalised", copy)
        self.assertEqual(due_queue.backlog_median([0, 3, 40]), 3)
        self.assertIsNone(due_queue.backlog_median([]))


if __name__ == "__main__":
    unittest.main()
