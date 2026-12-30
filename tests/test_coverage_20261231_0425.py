"""Coverage batch 2026-12-31 04:25: pure-logic boundaries, synthetic data only.

Modules: student_presence (opaque scope ids, voice generation claim/renew/
leave against a fake redis), import_data (canonical JSON, fingerprint, text
validation), migration (additive schema upgrade on temp sqlite files),
backup (checksum / integrity check), eval_dashboard (packaged-summary
absence). No product code changed; no real student data, keys or bank content.
"""
import asyncio
import hashlib
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path

import backup
import eval_dashboard
import import_data
import migration
import student_presence


class FakeRedis:
    def __init__(self, result=None):
        self.result = result
        self.calls = []

    async def eval(self, *args):
        self.calls.append(("eval",) + args)
        return self.result

    async def delete(self, *args):
        self.calls.append(("delete",) + args)


class StudentPresenceTests(unittest.TestCase):
    def test_scope_id_is_deterministic_opaque_and_order_sensitive(self):
        scope = student_presence.scope_id("tenant-a", "subject-1")
        self.assertEqual(scope, student_presence.scope_id("tenant-a", "subject-1"))
        self.assertEqual(len(scope), 64)
        int(scope, 16)  # hex only, no raw tenant/subject leakage
        self.assertNotIn("tenant-a", scope)
        self.assertNotEqual(scope, student_presence.scope_id("subject-1", "tenant-a"))
        self.assertNotEqual(scope, student_presence.scope_id("tenant-a", "subject-2"))
        self.assertNotEqual(scope, student_presence.scope_id("tenant-b", "subject-1"))

    def test_claim_decodes_bytes_and_uses_prefixed_key_with_ttl(self):
        redis = FakeRedis(b"gen-1")
        generation = asyncio.run(student_presence.claim(redis, "scopeX"))
        self.assertEqual(generation, "gen-1")
        (call,) = redis.calls
        self.assertEqual(call[0], "eval")
        self.assertEqual(call[2], 1)  # one key
        self.assertEqual(call[3], student_presence.PREFIX + "scopeX")
        self.assertEqual(call[5], student_presence.TTL_SECONDS)
        self.assertGreaterEqual(len(call[4]), 20)  # candidate generation token

    def test_claim_passes_str_through_and_mints_fresh_tokens(self):
        tokens = []
        for _ in range(2):
            redis = FakeRedis("gen-str")
            self.assertEqual(asyncio.run(student_presence.claim(redis, "s")), "gen-str")
            tokens.append(redis.calls[0][4])
        self.assertNotEqual(tokens[0], tokens[1])

    def test_renew_reports_whether_generation_still_matches(self):
        redis = FakeRedis(1)
        self.assertTrue(asyncio.run(student_presence.renew(redis, "s", "gen-1")))
        (call,) = redis.calls
        self.assertEqual(call[3], student_presence.PREFIX + "s")
        self.assertEqual(call[4], "gen-1")
        self.assertEqual(call[5], student_presence.TTL_SECONDS)
        self.assertFalse(asyncio.run(student_presence.renew(FakeRedis(0), "s", "gen-1")))

    def test_leave_deletes_only_the_prefixed_scope_key(self):
        redis = FakeRedis()
        asyncio.run(student_presence.leave(redis, "scopeY"))
        self.assertEqual(redis.calls, [("delete", student_presence.PREFIX + "scopeY")])


class ImportDataTests(unittest.TestCase):
    def test_canonical_sorts_keys_compacts_and_keeps_unicode(self):
        self.assertEqual(import_data.canonical({"b": 1, "a": "é"}), '{"a":"é","b":1}')
        self.assertEqual(
            import_data.canonical({"x": [{"d": 4, "c": 3}]}), '{"x":[{"c":3,"d":4}]}'
        )

    def test_canonical_rejects_non_finite_numbers(self):
        for value in (float("nan"), float("inf"), float("-inf")):
            with self.subTest(value=value), self.assertRaises(ValueError):
                import_data.canonical({"x": value})

    def test_fingerprint_ignores_key_order_but_not_values(self):
        self.assertEqual(
            import_data.fingerprint({"a": 1, "b": [2, 3]}),
            import_data.fingerprint({"b": [2, 3], "a": 1}),
        )
        self.assertNotEqual(
            import_data.fingerprint({"a": 1}), import_data.fingerprint({"a": 2})
        )
        digest = import_data.fingerprint({"a": 1})
        self.assertEqual(len(digest), 64)
        self.assertEqual(digest, hashlib.sha256(b'{"a":1}').hexdigest())

    def test_string_enforces_type_limit_and_non_blank(self):
        self.assertEqual(import_data.string("abc", 3), "abc")
        self.assertEqual(import_data.string("  padded  ", 20), "  padded  ")
        for bad in ("abcd", "", "   ", None, 42, ["x"]):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                import_data.string(bad, 3 if isinstance(bad, str) else 20)

    def test_string_empty_flag_and_surrogate_rejection(self):
        self.assertEqual(import_data.string("", 5, empty=True), "")
        self.assertEqual(import_data.string("   ", 5, empty=True), "   ")
        with self.assertRaises(ValueError):
            import_data.string("\ud800", 5)


class MigrationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = os.path.join(self.tmp.name, "class.db")

    def version(self):
        with sqlite3.connect(self.path) as conn:
            return conn.execute("PRAGMA user_version").fetchone()[0]

    def test_fresh_database_upgrades_to_current_version(self):
        migration.upgrade(self.path)
        self.assertEqual(self.version(), migration.VERSION)
        with sqlite3.connect(self.path) as conn:
            tables = {r[0] for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertIn("imported_history", tables)
        self.assertIn("review_audit", tables)

    def test_upgrade_is_idempotent_and_preserves_existing_rows(self):
        with sqlite3.connect(self.path) as conn:
            conn.execute("CREATE TABLE keep_me (note TEXT)")
            conn.execute("INSERT INTO keep_me VALUES ('synthetic')")
        migration.upgrade(self.path)
        migration.upgrade(self.path)
        self.assertEqual(self.version(), migration.VERSION)
        with sqlite3.connect(self.path) as conn:
            self.assertEqual(
                conn.execute("SELECT note FROM keep_me").fetchall(), [("synthetic",)]
            )

    def test_newer_schema_is_rejected_and_left_untouched(self):
        migration.upgrade(self.path)
        with sqlite3.connect(self.path) as conn:
            conn.execute("PRAGMA user_version=99")
        with self.assertRaises(ValueError):
            migration.upgrade(self.path)
        self.assertEqual(self.version(), 99)

    def test_negative_schema_version_is_rejected(self):
        with sqlite3.connect(self.path) as conn:
            conn.execute("PRAGMA user_version=-1")
        with self.assertRaises(ValueError):
            migration.upgrade(self.path)


class BackupTests(unittest.TestCase):
    def test_checksum_matches_known_sha256_vectors(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "snapshot.bin"
            path.write_bytes(b"abc")
            self.assertEqual(
                backup.checksum(path),
                "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            )
            path.write_bytes(b"")
            self.assertEqual(
                backup.checksum(path),
                "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            )
            path.write_bytes(b"abd")
            self.assertNotEqual(
                backup.checksum(path),
                "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            )

    def test_check_accepts_healthy_database(self):
        with sqlite3.connect(":memory:") as conn:
            conn.execute("CREATE TABLE t (x INTEGER)")
            conn.execute("INSERT INTO t VALUES (1)")
            backup.check(conn)  # must not raise

    def test_check_rejects_foreign_key_violation(self):
        with sqlite3.connect(":memory:") as conn:
            conn.execute("CREATE TABLE parent (id INTEGER PRIMARY KEY)")
            conn.execute("CREATE TABLE child (pid INTEGER REFERENCES parent(id))")
            conn.execute("INSERT INTO child VALUES (42)")
            with self.assertRaises(ValueError):
                backup.check(conn)


class EvalDashboardTests(unittest.TestCase):
    def test_summary_requires_the_packaged_offline_report(self):
        packaged = Path(eval_dashboard.__file__).parent / "eval_data" / "offline_v019.json"
        if not packaged.exists():
            # Clean checkouts ship without the packaged report; server.py maps
            # this to a 503 rather than inventing a summary.
            with self.assertRaises(FileNotFoundError):
                eval_dashboard.summary()
        else:
            summary = eval_dashboard.summary()
            self.assertEqual(
                set(summary["memory"]), {"passed", "total"}
            )
            self.assertLessEqual(summary["memory"]["passed"], summary["memory"]["total"])
            self.assertIn("not a live evaluation", summary["notes"][-1])


if __name__ == "__main__":
    unittest.main()
