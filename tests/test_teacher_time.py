"""Teacher marking-time metering (Phase 1): definition + aggregation.

Collection is off by default. The test API uses synthetic identities and
in-process requests. No teacher/student/class/question identifier may
ever be accepted, and small weeks stay suppressed.
"""
import os
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import httpx
from fastapi import FastAPI

import metrics

MON = "2027-01-04"   # Monday, ISO week 2027-W01
SUN = "2027-01-10"   # Sunday, still 2027-W01
NEXT_MON = "2027-01-11"  # 2027-W02


def event(day=MON, mode="ai_assisted", seconds=90, **extra):
    return {"type": "teacher_review_time", "day": day, "mode": mode,
            "seconds": seconds, **extra}


def events(n, **kwargs):
    return [event(**kwargs) for _ in range(n)]


class ValidationTests(unittest.TestCase):
    def test_seconds_bucketed_and_bounded(self):
        cases = [(0, "0-30s"), (29, "0-30s"), (30, "30-60s"),
                 (60, "1-2m"), (119, "1-2m"), (120, "2-5m"),
                 (300, "5-10m"), (600, "10-30m"), (1800, "10-30m")]
        for seconds, label in cases:
            validated = metrics.validate_teacher_time_event(
                event(seconds=seconds))
            self.assertEqual(validated["fields"]["seconds"], label)
        for bad in (-1, 1801, True, 90.5, "90"):
            with self.assertRaises(ValueError, msg=repr(bad)):
                metrics.validate_teacher_time_event(event(seconds=bad))

    def test_identifiers_and_unknown_fields_rejected_not_stripped(self):
        for field in ("teacher_id", "student_id", "class_id",
                      "question_id", "name", "score", "timestamp"):
            with self.assertRaises(ValueError, msg=field):
                metrics.validate_teacher_time_event(event(**{field: "x"}))
        with self.assertRaises(ValueError):
            metrics.validate_teacher_time_event(event(mode="fast_teacher"))
        with self.assertRaises(ValueError):
            metrics.validate_teacher_time_event(
                {"type": "teacher_review_time", "mode": "ai_assisted"})
        with self.assertRaises(ValueError):
            metrics.validate_teacher_time_event(event(day="2027-01-04T09:00"))

    def test_student_ingest_never_accepts_teacher_time(self):
        # Teacher events must not enter through the student endpoint,
        # where they could be spoofed.
        self.assertNotIn("teacher_review_time", metrics.EVENT_FIELDS)
        with self.assertRaises(ValueError):
            metrics.validate_event(event())

    def test_counters_hold_no_identity_or_day(self):
        counters = metrics.Counters()
        for raw in events(3):
            counters.record(metrics.validate_teacher_time_event(raw))
        blob = counters.to_json()
        self.assertNotIn(MON, blob)
        self.assertIn("2027-W01|teacher_time:ai_assisted:1-2m", blob)


class AggregationTests(unittest.TestCase):
    def test_empty_input(self):
        self.assertEqual(metrics.aggregate_teacher_time([]), {})

    def test_small_week_suppressed_including_sample_count(self):
        week = metrics.aggregate_teacher_time(
            events(metrics.MIN_TEACHER_TIME_SAMPLES - 1))["2027-W01"]
        for summary in (week["overall"], week["by_mode"]["ai_assisted"]):
            self.assertTrue(summary["suppressed"])
            self.assertIsNone(summary["samples"])
            self.assertIsNone(summary["approx_total_minutes"])

    def test_hand_checked_median_total_and_per_submission(self):
        # 10 x 90s (bucket 1-2m, midpoint 90) + 10 x 240s (2-5m, mid 210)
        raw = events(10, seconds=90) + events(
            10, mode="teacher_only", seconds=240)
        week = metrics.aggregate_teacher_time(raw)["2027-W01"]
        overall = week["overall"]
        self.assertFalse(overall["suppressed"])
        self.assertEqual(overall["samples"], 20)
        self.assertEqual(overall["median_bucket"], "1-2m")
        self.assertEqual(overall["approx_total_minutes"], 50.0)  # 3000s
        self.assertEqual(overall["approx_minutes_per_submission"], 2.5)
        ai = week["by_mode"]["ai_assisted"]
        self.assertEqual(ai["approx_minutes_per_submission"], 1.5)
        manual = week["by_mode"]["teacher_only"]
        self.assertEqual(manual["median_bucket"], "2-5m")
        self.assertEqual(manual["approx_minutes_per_submission"], 3.5)

    def test_total_cannot_reconstruct_a_hidden_mode(self):
        for mode in metrics.TEACHER_TIME_MODES:
            raw = events(10, mode=mode, seconds=1200) + events(
                1, mode=next(m for m in metrics.TEACHER_TIME_MODES if m != mode))
            week = metrics.aggregate_teacher_time(raw)["2027-W01"]
            self.assertEqual(week["overall"]["samples"], 11)
            for row in week["by_mode"].values():
                self.assertTrue(row["suppressed"])
                self.assertTrue(all(v is None for k, v in row.items() if k != "suppressed"))

    def test_longest_bucket_uses_twenty_minute_midpoint(self):
        week = metrics.aggregate_teacher_time(events(10, seconds=1800))["2027-W01"]
        self.assertEqual(week["overall"]["approx_minutes_per_submission"], 20.0)

    def test_cross_week_and_sunday_monday_boundary(self):
        raw = (events(6, day=MON) + events(6, day=SUN)
               + events(12, day=NEXT_MON, mode="teacher_only"))
        result = metrics.aggregate_teacher_time(raw)
        self.assertEqual(sorted(result), ["2027-W01", "2027-W02"])
        self.assertEqual(result["2027-W01"]["overall"]["samples"], 12)
        self.assertEqual(result["2027-W02"]["overall"]["samples"], 12)

    def test_dashboard_row_carries_teacher_time_or_none(self):
        counters = metrics.Counters()
        counters.record(metrics.validate_event(
            {"type": "today_view", "day": MON}))
        for raw in events(12):
            counters.record(metrics.validate_teacher_time_event(raw))
        row = metrics.dashboard(counters)["weeks"][0]
        self.assertEqual(row["teacher_time"]["overall"]["samples"], 12)

        plain = metrics.Counters()
        plain.record(metrics.validate_event(
            {"type": "today_view", "day": MON}))
        self.assertIsNone(metrics.dashboard(plain)["weeks"][0]["teacher_time"])

    def test_default_day_is_today_shanghai(self):
        validated = metrics.validate_teacher_time_event(
            {"type": "teacher_review_time", "mode": "teacher_only",
             "seconds": 45}, default_day=date(2027, 1, 4))
        self.assertEqual(validated["day"], date(2027, 1, 4))


class ScopeTests(unittest.IsolatedAsyncioTestCase):
    @patch.object(metrics, "today_shanghai", return_value=date.fromisoformat(MON))
    async def test_tenants_never_share_counters_or_read_the_legacy_file(self, clock):
        who = {}

        async def principal():
            return who

        async def budget(*args):
            pass

        def client():
            app = FastAPI()
            app.include_router(metrics.routes(principal, principal, budget))
            return httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                     base_url="http://localhost", trust_env=False)

        url = "/v1/teacher/metrics"
        with TemporaryDirectory() as root, patch.dict(os.environ, {"CS_METRICS_ENABLED": "1"}):
            legacy = Path(root) / "old.json"
            legacy.write_text("never import unscoped data")
            for persisted in (False, True):
                os.environ["CS_METRICS_STORE"] = str(legacy) if persisted else ""
                async with client() as api:
                    who.clear()
                    self.assertEqual((await api.get(url)).status_code, 403)
                    who.update(tenant_id="roster-one", subject_id="visitor")
                    student = {"type": "today_view", "day": MON}
                    response = await api.post("/v1/metrics/events", json={"events": [student]})
                    self.assertEqual(response.status_code, 202)
                    clock.reset_mock()
                    late = events(1) + events(1, day=NEXT_MON)
                    rejected = await api.post(url+"/teacher-time", json={"events": late})
                    self.assertEqual(rejected.status_code, 422)
                    clock.assert_called_once_with()
                    response = await api.post(url+"/teacher-time", json={"events": events(12)})
                    self.assertEqual(response.status_code, 202)
                    who.update(tenant_id="roster-two")
                    self.assertEqual((await api.get(url+"?tenant_id=roster-one")).json()["weeks"], [])
                    await api.post(url+"/teacher-time", json={"events": events(1)})
                    other = (await api.get(url)).json()["weeks"][0]
                    self.assertTrue(other["teacher_time"]["overall"]["suppressed"])
                    self.assertEqual(other["counts"]["today_view"], 0)
                    who.update(tenant_id="roster-one", subject_id="another")
                    row = (await api.get(url)).json()["weeks"][0]
                    self.assertEqual(row["teacher_time"]["overall"]["samples"], 12)
                    self.assertEqual(row["counts"]["today_view"], 1)
                    with patch.dict(os.environ, {"CS_METRICS_ENABLED": "0"}):
                        self.assertEqual((await api.get(url)).json(), {"enabled": False, "weeks": []})
                if persisted:
                    async with client() as api:
                        self.assertEqual((await api.get(url)).json()["weeks"], [row])
            files = list((Path(root)/"old.json.d").glob("*.json"))
            self.assertEqual(len(files), 2)
            for path in files:
                self.assertNotRegex(path.name + path.read_text(), "roster-|visitor|another")
            self.assertEqual(legacy.read_text(), "never import unscoped data")


if __name__ == "__main__":
    unittest.main()
