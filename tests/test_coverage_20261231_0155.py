"""Pure boundary coverage 2026-12-31 01:55 (no product-code change).

Modules: retention scheduling/daily progress, scan_cache Accept parsing,
paper_chapters projection guards, daily_network scope invariants and
eval_outcomes evidence rules. All inputs are synthetic.
"""
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import daily_network
import eval_outcomes
import paper_chapters
import retention
import scan_cache

DAY = retention.DAY
SCHOOL = timezone(timedelta(hours=8))


def ev(created, variant, ratio=0.9, independent=True, attempt=None):
    return {"created": created, "variant_id": variant, "ratio": ratio,
            "independent": independent,
            "attempt_id": variant if attempt is None else attempt}


class RetentionSchedule(unittest.TestCase):
    def test_exactly_eighty_percent_counts_as_pass(self):
        result = retention.schedule([ev(0, "a", 0.8), ev(10, "b", 0.8)], 10)
        self.assertEqual(result, {"stage": 0, "interval_days": 3,
                                  "due_at": 10 + 3 * DAY, "due": False})

    def test_just_below_eighty_and_nan_reset_the_streak(self):
        for ratio in (0.7999, float("nan")):
            with self.subTest(ratio=ratio):
                result = retention.schedule(
                    [ev(0, "a"), ev(1, "b"), ev(2, "c", ratio)], 2)
                self.assertEqual(result["stage"], -1)
                self.assertIsNone(result["due_at"])
                self.assertFalse(result["due"])

    def test_same_variant_and_assisted_passes_do_not_start_interval(self):
        result = retention.schedule(
            [ev(0, "a"), ev(1, "a"), ev(2, "b", independent=False)], 2)
        self.assertEqual(result["stage"], -1)

    def test_early_pass_does_not_extend_but_pass_exactly_at_due_does(self):
        base = [ev(0, "a"), ev(10, "b")]
        early = retention.schedule(base + [ev(10 + 3 * DAY - 1, "c")], 10 + 3 * DAY)
        self.assertEqual((early["stage"], early["due_at"]), (0, 10 + 3 * DAY))
        self.assertTrue(early["due"])  # now == due_at is due
        on_time = retention.schedule(base + [ev(10 + 3 * DAY, "c")], 10 + 3 * DAY)
        self.assertEqual((on_time["stage"], on_time["interval_days"]), (1, 7))
        self.assertEqual(on_time["due_at"], 10 + 3 * DAY + 7 * DAY)
        self.assertFalse(on_time["due"])

    def test_interval_caps_at_thirty_days(self):
        events, t = [ev(0, "a"), ev(0, "b")], 0
        for i, interval in enumerate((3, 7, 14, 30, 30)):
            t += interval * DAY
            events.append(ev(t, f"v{i}"))
        result = retention.schedule(events, t)
        self.assertEqual((result["stage"], result["interval_days"]), (3, 30))
        self.assertEqual(result["due_at"], t + 30 * DAY)

    def test_events_are_replayed_in_created_then_attempt_order(self):
        # Same timestamp: attempt_id breaks the tie, so the weak 'a-weak'
        # replays before the two passes and cannot wipe them out.
        events = [ev(5, "b", attempt="c-pass"), ev(5, "a", attempt="b-pass"),
                  ev(5, "c", ratio=0.1, attempt="a-weak")]
        self.assertEqual(retention.schedule(events, 5)["stage"], 0)
        # Reverse the tie-break and the weak answer lands last: reset.
        events[2]["attempt_id"] = "z-weak"
        self.assertEqual(retention.schedule(events, 5)["stage"], -1)

    def test_empty_and_single_pass_never_due(self):
        for events in ([], [ev(0, "a")]):
            result = retention.schedule(events, 10 ** 9)
            self.assertEqual(result, {"stage": -1, "interval_days": None,
                                      "due_at": None, "due": False})


class RetentionDailyProgress(unittest.TestCase):
    def _at(self, day_offset, hour=12):
        base = datetime(2026, 12, 31, hour, tzinfo=SCHOOL)
        return (base + timedelta(days=day_offset)).timestamp()

    def _daily(self, created, type_id="t", variant="v", **kw):
        row = ev(created, variant, **kw)
        row["type_id"] = type_id
        return row

    def test_bool_goal_is_rejected_like_other_non_ints(self):
        for goal in (True, 2.0, "2", 0, -1):
            with self.subTest(goal=goal), self.assertRaises(ValueError):
                retention.daily_progress([], self._at(0), goal=goal)

    def test_repeats_and_assisted_and_weak_do_not_count(self):
        now = self._at(0)
        events = [self._daily(now - 60), self._daily(now - 30),
                  self._daily(now - 20, variant="w", independent=False),
                  self._daily(now - 10, variant="x", ratio=0.5)]
        result = retention.daily_progress(events, now, goal=2)
        self.assertEqual(result["verified_today"], 1)
        self.assertFalse(result["goal_met"])

    def test_future_events_are_ignored(self):
        now = self._at(0)
        events = [self._daily(now + DAY, variant="a"),
                  self._daily(now + DAY, variant="b")]
        result = retention.daily_progress(events, now, goal=2)
        self.assertEqual((result["verified_today"], result["goal_streak_days"]), (0, 0))

    def test_school_timezone_day_boundary(self):
        # 00:30 school time on the 31st is still the 30th in UTC; the
        # attempt must be attributed to the school day, not the UTC day.
        now = datetime(2026, 12, 31, 0, 30, tzinfo=SCHOOL).timestamp()
        events = [self._daily(now - 60, variant="a"),
                  self._daily(now - 30, variant="b")]
        result = retention.daily_progress(events, now, goal=2)
        self.assertEqual(result["day"], "2026-12-31")
        self.assertEqual(result["verified_today"], 2)
        self.assertTrue(result["goal_met"])

    def test_streak_counts_back_through_yesterday_only(self):
        now = self._at(0)
        events = []
        for offset in (0, -1, -2, -4):  # gap at -3 breaks the streak
            for variant in ("a", "b"):
                events.append(self._daily(self._at(offset), variant=variant))
        result = retention.daily_progress(events, now, goal=2)
        self.assertEqual(result["goal_streak_days"], 3)

    def test_unmet_today_still_keeps_yesterdays_streak(self):
        now = self._at(0)
        events = [self._daily(self._at(-1), variant=v) for v in ("a", "b")]
        result = retention.daily_progress(events, now, goal=2)
        self.assertEqual((result["verified_today"], result["goal_streak_days"]), (0, 1))


class ScanCacheAccept(unittest.TestCase):
    def test_smallest_positive_quality_opts_in(self):
        self.assertTrue(scan_cache.accepts_webp("image/webp;q=0.001"))
        self.assertTrue(scan_cache.accepts_webp("image/webp;level=1;q=0.5"))
        self.assertTrue(scan_cache.accepts_webp("image/webp ; q = 0.5"))

    def test_nonstandard_quality_spellings_never_opt_in(self):
        for accept in ("image/webp;q=1.0000", "image/webp;q=.5",
                       "image/webp;q=00", "image/webp;q=",
                       "image/webp;q=0.5;q=0", "image/webp2",
                       "image/webp;q=2"):
            with self.subTest(accept=accept):
                self.assertFalse(scan_cache.accepts_webp(accept))

    def test_trailing_comma_and_other_types_do_not_veto(self):
        self.assertTrue(scan_cache.accepts_webp("image/png, image/webp;q=0.5,"))
        self.assertFalse(scan_cache.accepts_webp("image/webp;q=0, image/png"))


EDIT = {"chapters": [14], "fromChapters": [19], "topic": "Chapter 14 · New",
        "fingerprint": "f" * 64, "marks": 4}
ROW = {"id": "q1", "topic": "Chapter 19 · Old", "max_marks": 4,
       "fingerprint": "f" * 64, "practice_ready": False}


class PaperChaptersGuards(unittest.TestCase):
    def test_public_row_strips_fingerprint_even_without_a_review(self):
        row = dict(ROW, id="unknown")
        shown = paper_chapters.public_row(row)
        self.assertNotIn("fingerprint", shown)
        self.assertEqual(shown["topic"], ROW["topic"])
        self.assertEqual(row["fingerprint"], "f" * 64)  # input untouched

    def test_public_row_relabels_only_on_full_match(self):
        with patch.object(paper_chapters, "_reviews", return_value={"q1": EDIT}):
            self.assertEqual(paper_chapters.public_row(dict(ROW))["topic"],
                             EDIT["topic"])
            for change in ({"fingerprint": "0" * 64}, {"max_marks": 5},
                           {"topic": "Chapter 19x · Old"},
                           {"topic": "Chapter 1 · Other"}):
                with self.subTest(change=change):
                    row = dict(ROW, **change)
                    self.assertEqual(paper_chapters.public_row(row)["topic"],
                                     row["topic"])

    def test_path_row_chapter_branch_and_identity_on_miss(self):
        with patch.object(paper_chapters, "_reviews", return_value={"q1": EDIT}):
            path = {"id": "q1", "chapter": "19", "max_marks": 4,
                    "fingerprint": "f" * 64}
            self.assertEqual(paper_chapters.path_row(path)["chapter"], "14")
            stale = dict(path, chapter="18")
            self.assertIs(paper_chapters.path_row(stale), stale)

    def test_teacher_row_none_and_practice_ready_pass_through(self):
        bank = unittest.mock.Mock()
        self.assertIsNone(paper_chapters.teacher_row(bank, None))
        with patch.object(paper_chapters, "_reviews", return_value={"q1": EDIT}):
            ready = dict(ROW, practice_ready=True)
            self.assertIs(paper_chapters.teacher_row(bank, ready), ready)
            bank.full_bank_image.assert_not_called()


class DailyNetworkScope(unittest.TestCase):
    def test_scope_is_deterministic_and_in_range_for_many_seeds(self):
        for topic in daily_network.TOPICS:
            for seed in ("", "a", "seed-1", "学生甲", "x" * 200):
                unit, skill, case = daily_network.scope(topic, seed)
                self.assertEqual((unit, skill, case),
                                 daily_network.scope(topic, seed))
                self.assertIn(skill, (0, 1, 2))
                self.assertIn(case, (0, 1))

    def test_unit_seven_topic_is_excluded_but_later_units_keep_numbers(self):
        units = {daily_network.scope(t, "s")[0] for t in daily_network.TOPICS}
        self.assertNotIn(7, units)
        self.assertEqual(units, {1, 2, 3, 4, 5, 6, 8, 9})

    def test_invalid_topic_or_seed_types_raise(self):
        topic = daily_network.TOPICS[0]
        for bad_topic, bad_seed in ((None, "s"), (123, "s"), ("nope", "s"),
                                    (topic, None), (topic, 7), (topic, b"s")):
            with self.subTest(topic=bad_topic, seed=bad_seed), \
                    self.assertRaises(ValueError):
                daily_network.scope(bad_topic, bad_seed)


def episode(**overrides):
    row = {"episode_id": "e1", "strategy": "s", "type_id": "t",
           "pre_variant": "v1", "pre_score": 1, "pre_max": 4,
           "post_variant": "v2", "post_score": 4, "post_max": 4,
           "post_independent_confirmed": True, "post_teacher_reviewed": True,
           "days_after": 3}
    row.update(overrides)
    return row


class EvalOutcomesRules(unittest.TestCase):
    def test_valid_mark_rejects_bools_floats_and_zero_max(self):
        self.assertTrue(eval_outcomes.valid_mark(0, 4))
        self.assertTrue(eval_outcomes.valid_mark(4, 4))
        for score, maximum in ((True, 4), (1.0, 4), (5, 4), (-1, 4),
                               (0, 0), (1, True)):
            with self.subTest(score=score, maximum=maximum):
                self.assertFalse(eval_outcomes.valid_mark(score, maximum))

    def test_followup_window_is_one_to_seven_days_inclusive(self):
        for days, eligible in ((0, False), (1, True), (7, True), (8, False)):
            with self.subTest(days=days):
                group = eval_outcomes.analyze(
                    [episode(days_after=days)])["groups"][0]
                self.assertEqual(group["eligible_followups"], int(eligible))
                self.assertEqual(group["ineligible"], int(not eligible))

    def test_same_variant_or_unconfirmed_followup_is_ineligible(self):
        for change in ({"post_variant": "v1"},
                       {"post_independent_confirmed": False},
                       {"post_teacher_reviewed": False}):
            with self.subTest(change=change):
                group = eval_outcomes.analyze([episode(**change)])["groups"][0]
                self.assertEqual(group["eligible_followups"], 0)
                self.assertIsNone(group["mean_paired_gain"])

    def test_missing_outcome_stays_in_denominator_and_bounds(self):
        missing = episode(episode_id="e2", post_variant=None, post_score=None,
                          post_max=None, days_after=None,
                          post_independent_confirmed=False,
                          post_teacher_reviewed=False)
        group = eval_outcomes.analyze([episode(), missing])["groups"][0]
        self.assertEqual((group["episodes"], group["missing"]), (2, 1))
        self.assertEqual(group["followup_coverage"], 0.5)
        self.assertEqual(group["observed_pass_lower_bound"], 0.5)
        self.assertEqual(group["possible_pass_upper_bound"], 1.0)
        self.assertEqual(group["mean_paired_gain"], 0.75)

    def test_missing_outcome_cannot_be_confirmed_and_partial_is_invalid(self):
        base = dict(post_variant=None, post_score=None, post_max=None,
                    days_after=None, post_teacher_reviewed=False)
        with self.assertRaises(ValueError):
            eval_outcomes.analyze([episode(**base)])  # independent still True
        with self.assertRaises(ValueError):
            eval_outcomes.analyze([episode(post_score=None)])
        with self.assertRaises(ValueError):
            eval_outcomes.analyze([episode(days_after=True)])

    def test_schema_identifiers_and_duplicates_are_strict(self):
        with self.assertRaises(ValueError):
            eval_outcomes.analyze([])
        with self.assertRaises(ValueError):
            eval_outcomes.analyze([episode(extra=1)])
        with self.assertRaises(ValueError):
            eval_outcomes.analyze([episode(), episode()])
        with self.assertRaises(ValueError):
            eval_outcomes.analyze([episode(episode_id="x" * 101)])
        with self.assertRaises(ValueError):
            eval_outcomes.analyze([episode(strategy="  ")])
        group = eval_outcomes.analyze(
            [episode(episode_id="x" * 100)])["groups"][0]
        self.assertEqual(group["eligible_followups"], 1)


if __name__ == "__main__":
    unittest.main()
