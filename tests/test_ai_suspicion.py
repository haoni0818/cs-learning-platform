"""AI-assistance possibility hints: engine, privacy guards, store.

The HTTP checks use synthetic identities and an in-process transport.
"""
import json
import os
import unittest
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import ai_suspicion as susp


def features(**over):
    base = {"answer_chars": 300}
    base.update(over)
    return base


def baseline(samples=8, **over):
    base = {"samples": samples, "paste_samples": samples,
            "typing_samples": samples, "paste_ratio_median": 0.0,
            "chars_per_minute_median": 180.0, "markdown_rate": 0.0,
            "structured_rate": 0.0, "phrase_rate": 0.0}
    base.update(over)
    return base


class ValidationTest(unittest.TestCase):
    def test_defaults_fill_missing_fields(self):
        out = susp.validate_features({"answer_chars": 120})
        self.assertEqual(out["paste_chars"], 0)
        self.assertEqual(out["ability_jump"], "none")
        self.assertFalse(out["first_try_full_marks"])

    def test_text_and_identity_fields_rejected_not_stripped(self):
        for bad in ({"answer_chars": 10, "answer_text": "x"},
                    {"answer_chars": 10, "keystrokes": "abc"},
                    {"answer_chars": 10, "name": "Ada"},
                    {"answer_chars": 10, "view": "slot"},
                    {"answer_chars": 10, "mystery": 1}):
            with self.assertRaises(ValueError):
                susp.validate_features(bad)

    def test_bounds_and_types(self):
        for bad in ({"answer_chars": -1}, {"answer_chars": True},
                    {"answer_chars": 10, "duration_s": 999999},
                    {"answer_chars": 10, "ability_jump": "certain"},
                    {"paste_chars": 10}):
            with self.assertRaises(ValueError):
                susp.validate_features(bad)

    def test_wild_paste_mismatch_rejected(self):
        with self.assertRaises(ValueError):
            susp.validate_features({"answer_chars": 10, "paste_chars": 5000})


class StyleFeaturesTest(unittest.TestCase):
    def test_counts_markers_without_keeping_text(self):
        text = ("## Answer\n**Binary search** halves the range.\n"
                "1. Check the middle\n2. Discard half\n3. Repeat\n"
                "4. Stop when found\nIn conclusion, furthermore it is crucial.")
        out = susp.style_features(text)
        self.assertGreaterEqual(out["markdown_markers"], 2)
        self.assertEqual(out["structured_lines"], 4)
        self.assertGreaterEqual(out["ai_phrase_hits"], 3)
        self.assertNotIn("Binary", json.dumps(out))

    def test_plain_student_answer_scores_no_markers(self):
        out = susp.style_features("The loop runs n times so it is linear.")
        self.assertEqual(out, {"markdown_markers": 0, "structured_lines": 0,
                               "ai_phrase_hits": 0})


class ScoreTest(unittest.TestCase):
    def test_ordinary_typed_answer_is_invisible(self):
        result = susp.score(features(duration_s=600, edit_events=40), baseline())
        self.assertEqual(result["score"], 0)
        self.assertIsNone(result["level"])
        self.assertFalse(result["visible"])
        self.assertIsNone(susp.describe(result))

    def test_weak_single_signal_not_shown(self):
        # A modest paste alone: 1 point, below the visible floor.
        result = susp.score(features(paste_chars=200, duration_s=600), baseline())
        self.assertEqual(result["score"], 1)
        self.assertFalse(result["visible"])

    def test_big_paste_alone_is_only_low(self):
        result = susp.score(features(paste_chars=290, duration_s=600), baseline())
        self.assertEqual((result["score"], result["level"]), (2, "low"))
        self.assertIn("290", result["reasons"][0]["en"])
        self.assertIn("值得聊聊", susp.describe(result)["action_zh"]
                      + susp.LEVEL_ACTIONS["medium"]["zh"])

    def test_idle_then_paste_upgrades(self):
        result = susp.score(features(paste_chars=200, duration_s=900,
                                     idle_before_input_s=300), baseline())
        self.assertEqual(result["score"], 2)
        self.assertIn("no input", result["reasons"][0]["en"])

    def test_speed_signal(self):
        fast = susp.score(features(answer_chars=600, duration_s=30), baseline())
        self.assertEqual(fast["score"], 2)  # 1200 chars/min
        brisk = susp.score(features(answer_chars=600, duration_s=55), baseline())
        self.assertEqual(brisk["score"], 1)  # ~655 chars/min
        short = susp.score(features(answer_chars=120, duration_s=5), baseline())
        self.assertEqual(short["score"], 0)  # too short to judge

    def test_style_signal_and_no_baseline_discount(self):
        styled = features(markdown_markers=4, structured_lines=6,
                          ai_phrase_hits=3, duration_s=900)
        self.assertEqual(susp.score(styled, baseline())["score"], 2)
        self.assertEqual(susp.score(styled)["score"], 1)  # no history: capped

    def test_ability_jump_is_strongest_but_alone_still_low(self):
        result = susp.score(features(ability_jump="strong", duration_s=900),
                            baseline())
        self.assertEqual((result["score"], result["level"]), (3, "low"))

    def test_process_missing_only_corroborates(self):
        result = susp.score(features(first_try_full_marks=True, duration_s=900),
                            baseline())
        self.assertEqual(result["score"], 1)
        self.assertFalse(result["visible"])
        edited = susp.score(features(first_try_full_marks=True, duration_s=900,
                                     edit_events=3), baseline())
        self.assertEqual(edited["score"], 0)

    def test_combination_reaches_high_with_baseline(self):
        result = susp.score(features(
            answer_chars=600, paste_chars=580, duration_s=35,
            markdown_markers=4, structured_lines=6, ai_phrase_hits=3,
            ability_jump="strong", first_try_full_marks=True), baseline())
        self.assertEqual(result["level"], "high")
        self.assertGreaterEqual(len(result["families"]), 4)

    def test_no_single_family_reaches_medium(self):
        extremes = [
            features(paste_chars=300, idle_before_input_s=600, duration_s=900),
            features(answer_chars=2000, duration_s=60),
            features(markdown_markers=50, structured_lines=50,
                     ai_phrase_hits=20, duration_s=900),
            features(ability_jump="strong", duration_s=900),
            features(first_try_full_marks=True, duration_s=900),
        ]
        for item in extremes:
            result = susp.score(item, baseline())
            self.assertIn(result["level"], (None, "low"), item)

    def test_without_baseline_level_capped_at_medium(self):
        result = susp.score(features(
            answer_chars=600, paste_chars=580, duration_s=35,
            markdown_markers=4, structured_lines=6, ai_phrase_hits=3,
            ability_jump="strong", first_try_full_marks=True))
        self.assertGreaterEqual(result["score"], susp.HIGH_FLOOR)
        self.assertEqual(result["level"], "medium")
        self.assertFalse(result["calibrated"])


class BaselineCalibrationTest(unittest.TestCase):
    def test_habitual_paster_not_flagged_for_pasting(self):
        own = baseline(paste_ratio_median=0.9)
        result = susp.score(features(paste_chars=290, duration_s=900), own)
        self.assertEqual(result["score"], 0)

    def test_fast_typist_thresholds_rise(self):
        own = baseline(chars_per_minute_median=500.0)
        # 800 chars/min is fast for most students but normal for them.
        result = susp.score(features(answer_chars=800, duration_s=60), own)
        self.assertEqual(result["score"], 0)
        # Even at 2x their own median it is only the mild point.
        result = susp.score(features(answer_chars=1000, duration_s=60), own)
        self.assertEqual(result["score"], 1)
        # A stranger with a slow baseline would score 2 on the same input.
        self.assertEqual(susp.score(features(answer_chars=1000, duration_s=60),
                                    baseline())["score"], 2)

    def test_habitual_markdown_writer_not_flagged_for_markdown(self):
        own = baseline(markdown_rate=0.8)
        result = susp.score(features(markdown_markers=6, duration_s=900), own)
        self.assertEqual(result["score"], 0)

    def test_baseline_from_samples(self):
        samples = [dict(answer_chars=200, paste_chars=100, duration_s=120,
                        markdown_markers=4) for _ in range(6)]
        base = susp.baseline_from_samples(samples)
        self.assertEqual(base["samples"], 6)
        self.assertEqual((base["paste_samples"], base["typing_samples"]), (6, 6))
        self.assertAlmostEqual(base["paste_ratio_median"], 0.5)
        # Typed speed only: (200-100) chars in 120s = 50/min, not 100.
        self.assertAlmostEqual(base["chars_per_minute_median"], 50.0)
        self.assertEqual(base["markdown_rate"], 1.0)
        empty = {"samples": 0, "paste_samples": 0, "typing_samples": 0}
        self.assertEqual(susp.baseline_from_samples([]), empty)
        self.assertEqual(susp.baseline_from_samples(None), empty)

    def test_too_few_samples_means_uncalibrated(self):
        own = baseline(samples=susp.BASELINE_MIN_SAMPLES - 1,
                       paste_ratio_median=0.9)
        result = susp.score(features(paste_chars=290, duration_s=900), own)
        self.assertEqual(result["score"], 2)  # habit not trusted yet


class WordingTest(unittest.TestCase):
    BANNED = ("作弊", "cheat", "dishonest", "misconduct", "guilty")

    def test_no_accusatory_wording_anywhere(self):
        result = susp.score(features(
            answer_chars=600, paste_chars=580, duration_s=35,
            markdown_markers=4, structured_lines=6, ai_phrase_hits=3,
            ability_jump="strong", first_try_full_marks=True), baseline())
        blob = json.dumps([result, susp.describe(result),
                           susp.LEVEL_LABELS, susp.LEVEL_ACTIONS],
                          ensure_ascii=False).lower()
        for word in self.BANNED:
            self.assertNotIn(word, blob)

    def test_worth_a_chat_wording_present(self):
        self.assertIn("值得聊聊", susp.LEVEL_ACTIONS["medium"]["zh"])
        self.assertIn("值得", susp.LEVEL_ACTIONS["high"]["zh"])
        self.assertIn("worth a chat", susp.LEVEL_ACTIONS["medium"]["en"].lower())
        for level in susp.LEVELS:
            self.assertIn("possibility", susp.LEVEL_LABELS[level]["en"].lower())


class StoreTest(unittest.TestCase):
    def test_weak_submission_stores_no_hint_but_updates_baseline(self):
        store = susp.Store()
        f = susp.validate_features(features(duration_s=600))
        stored = store.record("t1", "view-a", "Arrays · Trace", f,
                              susp.score(f), day=date(2027, 1, 4))
        self.assertFalse(stored)
        self.assertEqual(store.hints_for_tenant("t1", day=date(2027, 1, 4)), [])
        self.assertEqual(store.baseline_for("t1", "view-a")["samples"], 1)

    def test_visible_hint_scoped_to_tenant_and_not_ranked(self):
        store = susp.Store()
        strong = susp.validate_features(features(paste_chars=290, duration_s=900))
        weak = susp.validate_features(features(paste_chars=200, duration_s=900,
                                               idle_before_input_s=300))
        day = date(2027, 1, 4)
        store.record("t1", "view-b", "Loops", strong,
                     susp.score(strong, baseline()), day=day)
        store.record("t1", "view-a", "Arrays", weak,
                     susp.score(weak, baseline()), day=day)
        store.record("t2", "view-a", "Arrays", strong,
                     susp.score(strong, baseline()), day=day)
        rows = store.hints_for_tenant("t1", day=day)
        self.assertEqual([r["label"] for r in rows], ["Arrays", "Loops"])
        self.assertNotIn("tenant", rows[0])
        self.assertTrue(rows[0]["reasons_en"])
        self.assertEqual(len(store.hints_for_tenant("t2", day=day)), 1)

    def test_retention_prunes_records_and_baselines(self):
        store = susp.Store()
        f = susp.validate_features(features(paste_chars=290, duration_s=900))
        store.record("t1", "view-a", "Arrays", f,
                     susp.score(f, baseline()), day=date(2027, 1, 4))
        later = date(2027, 1, 4) + timedelta(days=susp.RETENTION_DAYS + 1)
        self.assertEqual(store.hints_for_tenant("t1", day=later), [])
        self.assertEqual(store.baseline_for("t1", "view-a", day=later)["samples"], 0)

    def test_baseline_samples_capped(self):
        store = susp.Store()
        for i in range(susp.BASELINE_MAX_SAMPLES + 10):
            f = susp.validate_features(features(duration_s=600 + i))
            store.record("t1", "view-a", "Arrays", f, susp.score(f),
                         day=date(2027, 1, 4))
        self.assertEqual(store.baseline_for("t1", "view-a")["samples"],
                         susp.BASELINE_MAX_SAMPLES)

    def test_json_round_trip(self):
        store = susp.Store()
        f = susp.validate_features(features(paste_chars=290, duration_s=900))
        store.record("t1", "view-a", "Arrays", f,
                     susp.score(f, baseline()), day=date(2027, 1, 4))
        clone = susp.Store.from_json(store.to_json())
        self.assertEqual(clone.hints_for_tenant("t1", day=date(2027, 1, 4)),
                         store.hints_for_tenant("t1", day=date(2027, 1, 4)))
        with self.assertRaises(ValueError):
            susp.Store.from_json('{"version": 99}')


class CodexRegressionTest(unittest.TestCase):
    def test_one_paste_cannot_manufacture_speed_points(self):
        # 300 pasted chars submitted in 10s: paste 2, speed 0 (nothing
        # was typed), so a single action stays low, never medium.
        result = susp.score(features(paste_chars=300, duration_s=10), baseline())
        self.assertEqual((result["score"], result["level"]), (2, "low"))
        self.assertEqual(result["families"], ["paste"])

    def test_five_tiny_samples_do_not_unlock_high(self):
        tiny = [dict(answer_chars=1, paste_chars=0, duration_s=5)
                for _ in range(5)]
        base = susp.baseline_from_samples(tiny)
        self.assertEqual((base["paste_samples"], base["typing_samples"]), (0, 0))
        result = susp.score(features(
            answer_chars=600, paste_chars=580, duration_s=35,
            markdown_markers=4, structured_lines=6, ai_phrase_hits=3,
            ability_jump="strong", first_try_full_marks=True), base)
        self.assertFalse(result["calibrated"])
        self.assertEqual(result["level"], "medium")  # capped, not high

    def test_habitual_structure_and_phrasing_not_flagged(self):
        own = baseline(structured_rate=0.9, phrase_rate=0.8)
        result = susp.score(features(structured_lines=8, ai_phrase_hits=4,
                                     duration_s=900), own)
        self.assertEqual(result["score"], 0)

    def test_deleting_store_clears_cached_records_and_baseline(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "example.json"
            store = susp.FileStore(path)
            f = susp.validate_features(features(paste_chars=290, duration_s=900))
            store.record("t1", "a", "Loops", f, susp.score(f, baseline()))
            self.assertTrue(store.hints_for_tenant("t1"))
            path.unlink()
            self.assertEqual(store.hints_for_tenant("t1"), [])
            self.assertFalse(path.exists())
            self.assertEqual(store.baseline_for("t1", "a")["samples"], 0)

    def test_duplicate_submission_deduped(self):
        store = susp.Store()
        f = susp.validate_features(features(paste_chars=290, duration_s=900))
        day = date(2027, 1, 4)
        self.assertTrue(store.record("t1", "view-a", "Arrays", f,
                                     susp.score(f, baseline()), day=day))
        self.assertFalse(store.record("t1", "view-a", "Arrays", f,
                                      susp.score(f, baseline()), day=day))
        self.assertEqual(len(store.hints_for_tenant("t1", day=day)), 1)
        self.assertEqual(store.baseline_for("t1", "view-a", day=day)["samples"], 1)

    def test_clear_removes_hints_for_student(self):
        store = susp.Store()
        f = susp.validate_features(features(paste_chars=290, duration_s=900))
        day = date(2027, 1, 4)
        store.record("t1", "view-a", "Arrays", f,
                     susp.score(f, baseline()), day=day)
        store.record("t1", "view-b", "Arrays", f,
                     susp.score(f, baseline()), day=day)
        self.assertEqual(store.clear("t1", "view-a"), 1)
        rows = store.hints_for_tenant("t1", day=day)
        self.assertEqual([r["view"] for r in rows], ["view-b"])


class RoutePrivacyTests(unittest.IsolatedAsyncioTestCase):
    async def test_no_free_text_or_unverified_mark_claims_enter_teacher_evidence(self):
        import httpx
        from fastapi import FastAPI

        app = FastAPI()
        identity = {"tenant_id": "group", "subject_id": "test-user"}
        key = ("group", "test-user")
        app.state.local_slots = {key: "opaque"}
        app.state.local_names = {}

        async def who():
            return identity

        async def budget(*args):
            pass

        app.include_router(susp.routes(who, who, budget))
        endpoint = "/v1/ai-suspicion/features"
        report = "/v1/teacher/ai-suspicion"
        payload = features(label="Loops", paste_chars=290, duration_s=900,
                           ability_jump="strong", first_try_full_marks=True)
        with TemporaryDirectory() as folder, patch.dict(os.environ, {
            "CS_AI_SUSPICION_ENABLED": "0",
            "CS_AI_SUSPICION_STORE": str(Path(folder) / "example.json")
        }):
            path = Path(folder) / "example.json"
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                         base_url="http://localhost", trust_env=False) as api:
                self.assertEqual((await api.post(endpoint, json=payload)).json(), {"enabled": False})
                os.environ["CS_AI_SUSPICION_ENABLED"] = "1"
                await api.post(endpoint, json=payload)
                self.assertFalse(path.exists())  # outside the preview roster
                app.state.local_names = {key: "Synthetic student"}
                for label in ("", "Two Words", "secret-answer", "学生姓名", ["Programming"]):
                    res = await api.post(endpoint, json=dict(payload, label=label))
                    self.assertEqual(res.status_code, 422)
                self.assertFalse(path.exists())
                self.assertEqual((await api.post(endpoint, json=payload)).json(), {"enabled": True})
                data = json.loads(path.read_text())
                self.assertNotIn("test-user", path.read_text())
                self.assertNotIn("Synthetic student", path.read_text())
                evidence = next(iter(data["baselines"].values()))["samples"][0]["features"]
                self.assertFalse(evidence["first_try_full_marks"])
                self.assertEqual(evidence["ability_jump"], "none")
                rows = (await api.get(report)).json()["rows"]
                self.assertEqual([r["label"] for r in rows], ["Loops"])
                app.state.local_names = {}
                self.assertEqual((await api.get(report)).json()["rows"], [])


class FlagTest(unittest.TestCase):
    def test_off_by_default(self):
        self.assertFalse(susp.enabled({}))
        self.assertFalse(susp.enabled({"CS_AI_SUSPICION_ENABLED": "0"}))
        self.assertFalse(susp.enabled({"CS_AI_SUSPICION_ENABLED": "true"}))
        self.assertTrue(susp.enabled({"CS_AI_SUSPICION_ENABLED": "1"}))


if __name__ == "__main__":
    unittest.main()
