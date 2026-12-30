"""Exercise the metrics router in memory with a synthetic clock and counters."""
import hashlib
import os
import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi import FastAPI

import metrics


class MetricsDates(unittest.TestCase):
    def test_server_and_default_days_do_not_read_the_clock(self):
        monday = date(2027, 1, 4)
        sunday = date(2027, 1, 3)
        event = {"type": "today_view"}
        with patch.object(metrics, "today_shanghai", side_effect=AssertionError):
            self.assertEqual(metrics.validate_event(event, today=monday)["day"], monday)
            self.assertEqual(metrics.validate_event(event, default_day=sunday)["day"], sunday)
            self.assertEqual(metrics.validate_event(
                event, default_day=sunday, today=monday)["day"], sunday)
            self.assertEqual(metrics.validate_event(
                dict(event, day="2027-01-05"), default_day=sunday, today=monday)["day"], date(2027, 1, 5))
            with self.assertRaises(ValueError):
                metrics.validate_event(event, default_day=date(2027, 1, 1), today=monday)

    def test_shanghai_midnight_changes_iso_year_before_utc(self):
        for hour, minute, week in [(15, 59, "2026-W53"), (16, 0, "2027-W01")]:
            instant = datetime(2027, 1, 3, hour, minute, tzinfo=timezone.utc)
            with patch.object(metrics, "datetime") as clock:
                clock.now.side_effect = instant.astimezone
                event = metrics.validate_event({"type": "today_view"})
                self.assertEqual(metrics.week_key(event["day"]), week)


class MetricsRouter(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        async def budget(*args):
            pass

        self.enterContext(patch.dict(os.environ, {"CS_METRICS_ENABLED": "1", "CS_METRICS_STORE": ""}))
        app = FastAPI()
        who = {"tenant_id": "example-roster"}
        app.include_router(metrics.routes(lambda: who, lambda: who, budget))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False))

    async def test_one_server_day_per_batch_and_no_partial_write(self):
        with patch.object(metrics, "today_shanghai", return_value=date(2027, 1, 4)) as clock:
            events = [{"type": "today_view"}, {"type": "feedback_open"}]
            result = await self.client.post("/v1/metrics/events", json={"events": events})
            self.assertEqual(result.status_code, 202)
            clock.assert_called_once_with()
            events[1]["day"] = "2027-01-02"
            result = await self.client.post("/v1/metrics/events", json={"events": events})
            self.assertEqual(result.status_code, 422)
        for week in ("2027-W53", "2026-W00", ""):
            result = await self.client.get("/v1/teacher/metrics", params={"redesign_week": week})
            self.assertEqual(result.status_code, 422)
        result = await self.client.get("/v1/teacher/metrics", params={"redesign_week": "2026-W53"})
        self.assertEqual(result.status_code, 200)
        row, = result.json()["weeks"]
        self.assertEqual(row["week"], "2027-W01")
        self.assertEqual(row["counts"]["today_view"], 1)
        self.assertEqual(row["counts"]["feedback_open"], 1)

    async def test_damaged_file_is_preserved_and_repair_is_picked_up(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "metrics.json"
            os.environ["CS_METRICS_STORE"] = str(path)
            scope = hashlib.sha256(b"example-roster").hexdigest()
            path = Path(str(path) + ".d") / (scope + ".json")
            path.parent.mkdir()
            batch = {"events": [{"type": "today_view"}]}
            for damaged in (b'{"invalid":', b'["broken"]', b'\xff'):
                path.write_bytes(damaged)
                for result in (await self.client.get("/v1/teacher/metrics"),
                               await self.client.post("/v1/metrics/events", json=batch)):
                    self.assertEqual(result.status_code, 503)
                    self.assertEqual(result.json(), {"detail": "Metrics unavailable"})
                self.assertEqual(path.read_bytes(), damaged)
                path.write_text(metrics.Counters().to_json(), encoding="utf-8")
                result = await self.client.post("/v1/metrics/events", json=batch)
                self.assertEqual(result.status_code, 202)
                self.assertEqual(list(metrics.FileStore(path).counters.data.values()), [1])
