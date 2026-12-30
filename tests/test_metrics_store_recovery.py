"""Synthetic aggregate counts only. Exercise the router without a network."""
import asyncio
import hashlib
import os
import sys
import tempfile
import threading
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import httpx
from fastapi import FastAPI

import metrics


class StoreRecovery(unittest.TestCase):
    def test_delete_resets_even_a_previously_loaded_writer(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "counts.json"
            writer = metrics.FileStore(path)
            event = metrics.validate_event({"type": "today_view"})
            writer.record_many([event, event])
            stale = metrics.FileStore(path)
            path.unlink()
            stale.record_many([event])
            self.assertEqual(list(stale.counters.data.values()), [1])
            writer.record_many([event])
            self.assertEqual(list(metrics.FileStore(path).counters.data.values()), [2])

    def test_uncommitted_batch_is_not_published_on_replace_failure(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "counts.json"
            writer = metrics.FileStore(path)
            event = metrics.validate_event({"type": "feedback_open"})
            writer.record_many([event])
            before = path.read_bytes()
            with patch.object(Path, "replace", side_effect=OSError("unavailable")):
                with self.assertRaises(OSError):
                    writer.record_many([event])
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(list(writer.counters.data.values()), [1])
            self.assertEqual(list(path.parent.glob("*.tmp")), [])


class RouterRecovery(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        tenant = "synthetic-school"

        async def allowed():
            return {"tenant_id": tenant}

        async def budget(*args):
            pass

        root = self.enterContext(tempfile.TemporaryDirectory())
        self.base = Path(root) / "counts.json"
        scope = hashlib.sha256(tenant.encode("utf-8")).hexdigest()
        self.path = Path(f"{self.base}.d") / f"{scope}.json"
        self.enterContext(patch.dict(os.environ, {
            "CS_METRICS_ENABLED": "1", "CS_METRICS_STORE": str(self.base),
        }))
        self.enterContext(patch.object(metrics, "today_shanghai", return_value=date(2027, 1, 4)))
        app = FastAPI()
        app.include_router(metrics.routes(allowed, allowed, budget))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://metrics.example",
            trust_env=False))

    async def submit(self):
        return await self.client.post("/v1/metrics/events", json={
            "events": [{"type": "today_view"}, {"type": "daily_complete", "first_try_correct": 1}],
        })

    async def report(self):
        result = await self.client.get("/v1/teacher/metrics")
        self.assertEqual(result.status_code, 200)
        return result.json()["weeks"]

    async def test_windows_lock_failure_returns_503_without_writing(self):
        self.assertEqual((await self.submit()).status_code, 202)
        before = self.path.read_bytes()
        locking = Mock(side_effect=OSError("lock busy"))
        windows = SimpleNamespace(LK_LOCK=1, locking=locking)
        with patch.dict(sys.modules, {"fcntl": None, "msvcrt": windows}):
            result = await self.submit()
        locking.assert_called_once()
        self.assertEqual(result.status_code, 503)
        self.assertEqual(result.json(), {"detail": "Metrics unavailable"})
        self.assertEqual(self.path.read_bytes(), before)
        self.assertEqual((await self.submit()).status_code, 202)
        row, = await self.report()
        self.assertEqual(row["counts"]["today_view"], 2)

    async def test_both_endpoints_do_file_io_outside_the_event_loop(self):
        loop_thread = threading.get_ident()
        activity = []

        def observe(method):
            def call(path, *args, **kwargs):
                if path.parent == self.path.parent:
                    activity.append((method.__name__, threading.get_ident()))
                return method(path, *args, **kwargs)
            return call

        with patch.object(Path, "read_text", observe(Path.read_text)), \
                patch.object(Path, "write_text", observe(Path.write_text)):
            self.assertEqual((await self.submit()).status_code, 202)
            self.assertEqual({op for op, _ in activity}, {"read_text", "write_text"})
            self.assertTrue(all(thread != loop_thread for _, thread in activity))
            activity.clear()
            await self.report()
            self.assertEqual({op for op, _ in activity}, {"read_text"})
            self.assertTrue(all(thread != loop_thread for _, thread in activity))

    async def test_concurrent_batches_commit_together_in_both_modes(self):
        for path in (str(self.base), ""):
            with self.subTest(file=bool(path)), patch.dict(os.environ, {"CS_METRICS_STORE": path}):
                async def record_and_check():
                    self.assertEqual((await self.submit()).status_code, 202)
                    row, = await self.report()
                    counts = row["counts"]
                    self.assertEqual(counts["today_view"], counts["daily_complete"])

                await asyncio.gather(*(record_and_check() for _ in range(8)))
                row, = await self.report()
                self.assertEqual(row["counts"]["today_view"], 8)
                self.assertEqual(row["counts"]["daily_complete"], 8)
