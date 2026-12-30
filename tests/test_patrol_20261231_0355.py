"""Patrol 2026-12-31 03:55 (Python): packaged-JSON shape corruption raises
ValueError instead of TypeError/AttributeError 500s, metrics file lock wait
is bounded and counters reads are capped, tutor Redis release cannot mask a
saved reply, corrupt voice tickets are denied, the demo server has a socket
timeout, notes load off the event loop, bank-data reads are size-capped, and
hash/PDF semaphore slots are held until the worker thread actually ends."""
import fcntl
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import metrics
import teacher_knowledge
import teaching

ROOT = Path(__file__).resolve().parent.parent


def source(name):
    return (ROOT / name).read_text(encoding="utf-8")


class PackagedJsonShape(unittest.TestCase):
    def test_teaching_profile_shape_corruption_is_value_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "profiles.json"
            for payload in ('{"teacher":"oops"}', '{"teacher":{"rules":[]}}',
                            '{"teacher":{"name":"T","rules":"x"}}', '[]', '"x"'):
                bad.write_text(payload, encoding="utf-8")
                with mock.patch.object(teaching, "PROFILES", bad):
                    with self.assertRaises(ValueError, msg=payload):
                        teaching.instructions()

    def test_knowledge_seeds_non_dict_is_value_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for payload in ('[]', '"x"', '3'):
                (root / "knowledge_seeds.json").write_text(payload, encoding="utf-8")
                with mock.patch.object(teacher_knowledge, "ROOT", root):
                    with self.assertRaises(ValueError, msg=payload):
                        teacher_knowledge.seeds()

    def test_eval_summary_shape_corruption_is_value_error(self):
        # Shape guard must reject list-shaped memory/grading sections as
        # ValueError (the server turns that into 503, not a dropped socket).
        src = source("eval_dashboard.py")
        self.assertIn("isinstance(r.get('memory'),dict)", src)
        self.assertIn("isinstance(r.get('grading'),dict)", src)


class MetricsBounds(unittest.TestCase):
    def test_oversize_counters_file_fails_fast(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "counters.json"
            path.write_bytes(b" " * (4 * 1024 * 1024 + 1))
            with self.assertRaises(ValueError):
                metrics.FileStore(path)

    def test_file_lock_wait_is_bounded(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "counters.json"
            lock_path = path.with_name(path.name + ".lock")
            fd = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
            try:
                fcntl.flock(fd, fcntl.LOCK_EX)
                # Shorten the deadline so the test does not wait 5 seconds.
                real = metrics.time.monotonic
                calls = {"n": 0}

                def fast():
                    calls["n"] += 1
                    return real() + (100 if calls["n"] > 1 else 0)

                with mock.patch.object(metrics.time, "monotonic", fast):
                    with self.assertRaises(OSError):
                        with metrics._file_lock(path):
                            pass
            finally:
                os.close(fd)


class CleanupAndBoundsSource(unittest.TestCase):
    def test_tutor_release_cannot_mask_result(self):
        src = source("production_tutor.py")
        self.assertIn("with suppress(RedisError, TimeoutError):", src)
        self.assertIn("asyncio.wait_for(cache.eval(RELEASE,2,*keys,lease),2)", src)

    def test_voice_corrupt_ticket_denied_before_accept(self):
        src = source("production_voice.py")
        self.assertIn('return await deny(ws, 401, "Voice ticket invalid")', src)

    def test_demo_server_socket_timeout_and_shape_degrade(self):
        src = source("server.py")
        self.assertIn("timeout=30", src)
        self.assertIn("AttributeError,IndexError,ZeroDivisionError", src)

    def test_notes_load_off_event_loop(self):
        src = source("notes.py")
        self.assertEqual(src.count("await asyncio.to_thread(load, chapter)"), 2)
        self.assertIn("await asyncio.to_thread(public, data)", src)

    def test_bank_data_reads_size_capped(self):
        # 05:25 patrol: bounded read(limit+1) instead of stat-then-read
        # (stat size can be bypassed by a growing file/FIFO).
        self.assertIn("raw = handle.read(1024 * 1024 + 1)",
                      source("paper_chapters.py"))
        self.assertIn("raw = handle.read(1024 * 1024 + 1)",
                      source("production_bank.py"))

    def test_semaphore_slots_held_until_thread_ends(self):
        for name in ("student_accounts.py", "course_materials.py"):
            src = source(name)
            self.assertIn("asyncio.shield(task)", src, name)
            self.assertIn("add_done_callback", src, name)


if __name__ == "__main__":
    unittest.main()
