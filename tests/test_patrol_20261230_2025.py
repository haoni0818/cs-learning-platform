"""Patrol 2026-12-30 20:25 regression tests (fix batch).

Each test pins a confirmed bug found by patrol audit: backup snapshot
symlink escape, lone-surrogate credentials, import schema bool and
surrogate text, corrupt stored drafts/config, catalog summary/offset.
"""
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

import backup
import drafts
import identity as identity_module
import import_data
import question_bank

SURROGATE = json.loads(r'"\ud800abcdefghij"')


class BackupSymlinkTest(unittest.TestCase):
    def test_snapshot_refuses_symlinked_class_database(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            store = identity_module.Identity(root / "store")
            store.create_class("g11")
            outside = root / "outside.db"
            outside.write_bytes((root / "store" / "g11.class.db").read_bytes())
            (root / "store" / "g11.class.db").unlink()
            (root / "store" / "g11.class.db").symlink_to(outside)
            with self.assertRaises(ValueError):
                backup.snapshot(root / "store", root / "snap")
            self.assertFalse((root / "snap").exists())

    def test_restore_rejects_boolean_schema(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            store = identity_module.Identity(root / "store")
            store.create_class("g11")
            backup.snapshot(root / "store", root / "snap")
            manifest = json.loads((root / "snap" / "manifest.json").read_text(encoding="utf-8"))
            manifest["schema"] = True
            (root / "snap" / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
            with self.assertRaises(ValueError):
                backup.restore(root / "snap", root / "restored")


class SurrogateCredentialTest(unittest.TestCase):
    def test_login_session_logout_do_not_crash_on_surrogates(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = identity_module.Identity(Path(tmp) / "store")
            store.create_class("g11")
            store.add_account("learner-a", "g11", "student", "correct horse battery")
            self.assertIsNone(store.login("learner-a", SURROGATE))
            self.assertIsNone(store.session(SURROGATE))
            store.logout(SURROGATE)  # must not raise
            with self.assertRaises(ValueError):
                store.add_account("learner-b", "g11", "student", SURROGATE)


class ImportDataTest(unittest.TestCase):
    def test_boolean_schema_and_surrogate_text_rejected_as_value_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = identity_module.Identity(Path(tmp) / "store")
            store.create_class("g11")
            with self.assertRaises(ValueError):
                import_data.import_bundle(store, "g11", {"schema": True, "questions": [], "attempts": []})
        with self.assertRaises(ValueError):
            import_data.string(SURROGATE, 12000)


class DraftsCorruptStoreTest(unittest.TestCase):
    def _db(self, tmp):
        path = Path(tmp) / "class.db"
        with closing(sqlite3.connect(path)) as c, c:
            c.executescript(
                "CREATE TABLE questions(id TEXT PRIMARY KEY);"
                "CREATE TABLE answer_formats(question_id TEXT PRIMARY KEY, config TEXT NOT NULL);"
                + drafts.SCHEMA)
            c.execute("INSERT INTO questions VALUES('q1')")
            c.execute("INSERT INTO questions VALUES('q2')")
            c.execute("INSERT INTO questions VALUES('q3')")
        return path

    def test_get_skips_corrupt_payloads(self):
        """Damaged drafts remain visible to their owner only as recovery text."""
        with tempfile.TemporaryDirectory() as tmp:
            path = self._db(tmp)
            with closing(sqlite3.connect(path)) as c, c:
                c.execute("INSERT INTO answer_drafts VALUES('learner-a','','q1','[1,2]',3,0)")
                c.execute("INSERT INTO answer_drafts VALUES('learner-a','','q2','not json',7,0)")
                c.execute("INSERT INTO answer_drafts VALUES('learner-a','','q3',?,1,0)",
                          (json.dumps({"answer": "x", "structured": None,
                                       "help_report": "none_reported"}),))
            got = drafts.get(path, "learner-a")
            self.assertEqual(set(got), {"q1", "q2", "q3"})
            self.assertEqual(set(got["q1"]), {"revision", "recovery"})
            self.assertEqual(got["q1"]["revision"], 3)
            self.assertEqual(json.loads(got["q1"]["recovery"]), [1, 2])
            self.assertEqual(got["q2"], {"revision": 7, "recovery": "not json"})
            self.assertEqual(got["q3"], {"revision": 1, "answer": "x", "structured": None,
                                        "help_report": "none_reported"})
            self.assertEqual(drafts.get(path, "learner-b"), {})
            self.assertEqual(drafts.get(path, "learner-a", "other-scope"), {})

    def test_canonical_rejects_oversized_stored_truth_table_config(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = self._db(tmp)
            with closing(sqlite3.connect(path)) as c, c:
                c.row_factory = sqlite3.Row
                c.execute("INSERT INTO answer_formats VALUES('q1',?)",
                          (json.dumps({"kind": "truth_table", "inputs": 10 ** 7,
                                       "columns": ["A", "B"]}),))
                payload = {"answer": "", "structured": {"kind": "truth_table", "outputs": []},
                           "help_report": "none_reported"}
                with self.assertRaises(ValueError):
                    drafts.canonical(c, "q1", payload)


class CatalogGuardTest(unittest.TestCase):
    def _catalog(self, tmp):
        path = Path(tmp) / "catalog.db"
        with closing(sqlite3.connect(path)) as c, c:
            c.execute("CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT)")
            c.execute("CREATE TABLE questions(id TEXT, topic TEXT, paper INT, max_marks INT,"
                      " task_type TEXT, task_types TEXT, practice_ready INT, provenance TEXT)")
        return question_bank.Catalog(path)

    def test_summary_missing_row_is_value_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                self._catalog(tmp).summary()

    def test_offset_and_task_type_validated(self):
        with tempfile.TemporaryDirectory() as tmp:
            catalog = self._catalog(tmp)
            with self.assertRaises(ValueError):
                catalog.list_questions(offset=10 ** 30)
            with self.assertRaises(ValueError):
                catalog.list_questions(task_type=["x"])
            self.assertEqual(catalog.list_questions(offset=2 ** 31 - 1), [])


if __name__ == "__main__":
    unittest.main()
