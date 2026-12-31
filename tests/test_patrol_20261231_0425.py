"""Patrol 2026-12-31 04:25 (Python): exam-points shape corruption degrades
as ValueError, lifespan/attempt-updates cleanup cannot mask errors or kill
the reconnect loop, catalogue reads are size-capped, deeply nested JSON
degrades instead of RecursionError, backup never overwrites a destination
that appeared mid-run and bounds its manifest, and credential files are
read with a bound. Synthetic data only; no real secrets or student data."""
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import backup
import exam_points
import openai_settings
from question_bank import Catalog

ROOT = Path(__file__).resolve().parent.parent


def source(name):
    return (ROOT / name).read_text(encoding="utf-8")


class ExamPointsShape(unittest.TestCase):
    def test_shape_corruption_is_value_error(self):
        payloads = [
            '{"topics":[],"links":[],"conditional":{}}',
            '{"topics":[],"links":{},"conditional":[]}',
            '{"topics":{},"links":{},"conditional":{}}',
            '[]', '"x"',
            '{"topics":[],"links":{"9618_s23_11_q1":[1,[]]},"conditional":{}}',
            '{"topics":[],"links":{},"conditional":{"9618_s23_11_q1":[1,[]]}}',
        ]
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "exam_points.json"
            for payload in payloads:
                path.write_text(payload, encoding="utf-8")
                with self.assertRaises(ValueError, msg=payload):
                    exam_points._read(path)

    def test_oversize_index_is_value_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "exam_points.json"
            path.write_bytes(b" " * (1024 * 1024 + 1))
            with self.assertRaises(ValueError):
                exam_points._read(path)

    def test_feedback_degrade_catches_attribute_error(self):
        self.assertIn("RecursionError, AttributeError", source("feedback_items.py"))


class CleanupGuards(unittest.TestCase):
    def test_lifespan_closes_pool_and_cache_independently(self):
        src = source("production_api.py")
        self.assertIn("cache=None\n    try:", src)
        self.assertIn("with suppress(Exception):\n                await cache.aclose()", src)
        self.assertIn("with suppress(Exception):\n            await pool.close()", src)

    def test_terminate_failure_cannot_kill_reconnect_loop(self):
        src = source("attempt_updates.py")
        self.assertIn("with suppress(Exception):\n                        conn.terminate()", src)
        self.assertIn("with suppress(asyncio.CancelledError, Exception):", src)


class CatalogueBounds(unittest.TestCase):
    def test_oversize_blob_and_summary_fail_instead_of_loading(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "bank.sqlite3"
            db = sqlite3.connect(path)
            db.execute("CREATE TABLE metadata (key,value)")
            db.execute("INSERT INTO metadata VALUES (?,?)",
                       ("summary", "x" * (9 * 1024 * 1024)))
            db.execute("CREATE TABLE question_images(question_id,png,published)")
            db.executemany("INSERT INTO question_images VALUES (?,?,?)",
                           [("big", b"x" * (9 * 1024 * 1024), 1),
                            ("small", b"png", 1)])
            db.commit()
            db.close()
            bank = Catalog(path)
            with self.assertRaises(sqlite3.Error):
                bank.summary()
            with self.assertRaises(sqlite3.Error):
                bank.get_image("big", published_only=False)
            self.assertEqual(bank.get_image("small", published_only=False), b"png")


class DeepNesting(unittest.TestCase):
    def test_practice_marking_and_voice_catch_recursion(self):
        self.assertIn("AttributeError, RecursionError", source("practice_marking.py"))
        self.assertIn("except (ValueError, TypeError, RecursionError):",
                      source("practice_marking.py"))
        self.assertIn("AttributeError, RecursionError, WebSocketException",
                      source("production_voice.py"))


class BackupGuards(unittest.TestCase):
    def test_manifest_oversize_and_deep_nesting_are_value_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "snap"
            src.mkdir()
            (src / "manifest.json").write_bytes(b" " * (1024 * 1024 + 1))
            with self.assertRaises(ValueError):
                backup.restore(src, Path(tmp) / "out")
            (src / "manifest.json").write_text("[" * 10000, encoding="utf-8")
            with self.assertRaises(ValueError):
                backup.restore(src, Path(tmp) / "out")

    def test_destination_appearing_mid_snapshot_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "store"
            root.mkdir()
            (root / "identity.db").write_bytes(b"synthetic")
            dest = Path(tmp) / "snap"

            def fake_copy(src, dst, identity=False):
                Path(dst).write_bytes(b"synthetic")
                dest.mkdir()  # concurrent creator wins the race

            with mock.patch.object(backup, "read_classes", return_value=[]), \
                    mock.patch.object(backup, "copy_database", fake_copy):
                with self.assertRaises(ValueError):
                    backup.snapshot(root, dest)
            self.assertEqual(list(dest.iterdir()), [])  # untouched

    def test_restore_rechecks_destination_before_rename(self):
        self.assertIn("Destination appeared during backup; not overwriting",
                      source("backup.py"))


class CredentialBounds(unittest.TestCase):
    def test_oversize_key_file_returns_none_and_normal_key_works(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "key.txt"
            path.write_bytes(b"x" * (64 * 1024 + 1))
            env = {"OPENAI_API_KEY": "", "OPENAI_API_KEY_FILE": str(path)}
            with mock.patch.dict(os.environ, env):
                self.assertIsNone(openai_settings.api_key())
            path.write_text("sk-synthetic-0123456789abcdef\n", encoding="utf-8")
            with mock.patch.dict(os.environ, env):
                self.assertEqual(openai_settings.api_key(),
                                 "sk-synthetic-0123456789abcdef")

    def test_oversize_dpapi_file_raises_before_decrypt(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "key.dpapi"
            path.write_bytes(b"x" * (64 * 1024 + 1))
            with self.assertRaises(ValueError):
                openai_settings._windows_secret(path)


if __name__ == "__main__":
    unittest.main()
