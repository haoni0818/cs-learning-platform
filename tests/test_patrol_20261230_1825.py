"""Patrol 2026-12-30 18:25 regression tests (fix batch).

Each test pins a confirmed bug found by patrol audit; see the batch PR
for the plain-language list.
"""
import json
import sqlite3
import sys
import tempfile
import types
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))

import import_notes  # noqa: E402
import mastery  # noqa: E402
import misconception_mining  # noqa: E402
import scan_cache  # noqa: E402
import school_assets  # noqa: E402


def _notes_module():
    try:
        import notes
        return notes
    except ModuleNotFoundError:
        # Local patrol runs may lack the production deps; stub just
        # enough for notes.py to import so public() can be tested.
        fastapi = types.ModuleType("fastapi")
        fastapi.APIRouter = object
        fastapi.Depends = lambda *a, **k: None
        fastapi.HTTPException = Exception
        fastapi.Request = object
        pydantic = types.ModuleType("pydantic")
        pydantic.BaseModel = object
        pydantic.ConfigDict = lambda **k: {}
        pydantic.Field = lambda *a, **k: None
        sys.modules.setdefault("fastapi", fastapi)
        sys.modules.setdefault("pydantic", pydantic)
        import notes
        return notes


class SchoolAssetsPathEscape(unittest.TestCase):
    def _root(self, td):
        root = Path(td)
        (root / "web" / "school-ui").mkdir(parents=True)
        (root / "web" / "ok.css").write_text("a{}")
        (root / "web" / "school-ui" / "ok.js").write_text("var x=1;")
        return root

    def test_double_slash_absolute_href_cannot_escape_web(self):
        with tempfile.TemporaryDirectory() as td:
            root = self._root(td)
            secret = root / "secret.css"
            secret.write_text("SECRET")
            # href="//<abs path>" used to discard the web/ base entirely.
            with self.assertRaises(ValueError):
                school_assets._source("/" + str(secret), root)
            with self.assertRaises(ValueError):
                school_assets._source("/ui/" + str(secret), root)

    def test_dotdot_href_cannot_escape_web(self):
        with tempfile.TemporaryDirectory() as td:
            root = self._root(td)
            (root / "secret.css").write_text("SECRET")
            with self.assertRaises(ValueError):
                school_assets._source("/../secret.css", root)
            with self.assertRaises(ValueError):
                school_assets._source("/ui/../../secret.css", root)

    def test_normal_assets_still_resolve(self):
        with tempfile.TemporaryDirectory() as td:
            root = self._root(td)
            self.assertEqual(school_assets._source("/ok.css", root),
                             root / "web" / "ok.css")
            self.assertEqual(school_assets._source("/ui/ok.js", root),
                             root / "web" / "school-ui" / "ok.js")
            # A ".." that stays inside web/ is fine.
            self.assertEqual(
                school_assets._source("/school-ui/../ok.css", root).resolve(),
                (root / "web" / "ok.css").resolve())


class ImportNotesWrongSrc(unittest.TestCase):
    def _out_with_existing(self, td):
        out = Path(td) / "out"
        out.mkdir()
        (out / "chapter1.json").write_text('{"keep": 1}')
        (out / "mapping.json").write_text('[{"keep": 1}]')
        return out

    def test_missing_src_keeps_existing_import(self):
        with tempfile.TemporaryDirectory() as td:
            out = self._out_with_existing(td)
            with self.assertRaises(ValueError):
                import_notes.import_all(Path(td) / "nonexistent", [], out)
            self.assertTrue((out / "chapter1.json").exists())
            self.assertEqual((out / "mapping.json").read_text(), '[{"keep": 1}]')

    def test_empty_src_keeps_existing_import(self):
        with tempfile.TemporaryDirectory() as td:
            out = self._out_with_existing(td)
            src = Path(td) / "src"
            src.mkdir()
            with self.assertRaises(ValueError):
                import_notes.import_all(src, [], out)
            self.assertTrue((out / "chapter1.json").exists())
            self.assertEqual((out / "mapping.json").read_text(), '[{"keep": 1}]')

    def test_broken_chapter_leaves_previous_import_untouched(self):
        # One good md chapter + one docx that is not a real docx: the
        # parse failure must abort before any file is written/deleted.
        with tempfile.TemporaryDirectory() as td:
            out = self._out_with_existing(td)
            src = Path(td) / "src"
            src.mkdir()
            (src / "Chapter01_Teacher_ConceptNotes_Revised_20261026.md").write_text(
                "# Ch1\n\n## 1.1 Bits\n\nBody.\n")
            (src / "Chapter01_Teacher_Revised_20261026.md").write_text("# Revised\n")
            (src / "Chapter02_Teacher_Revised_20261026.docx").write_bytes(b"not a zip")
            with self.assertRaises(Exception):
                import_notes.import_all(src, [], out)
            self.assertEqual((out / "chapter1.json").read_text(), '{"keep": 1}')
            self.assertEqual((out / "mapping.json").read_text(), '[{"keep": 1}]')


class ScanCacheAccept(unittest.TestCase):
    def test_extra_accept_params_do_not_veto_webp(self):
        self.assertTrue(scan_cache.accepts_webp("image/webp;level=1;q=0.8"))
        self.assertTrue(scan_cache.accepts_webp("image/webp;q=0.8;foo=bar"))
        self.assertTrue(scan_cache.accepts_webp("image/webp"))
        self.assertFalse(scan_cache.accepts_webp("image/webp;level=1;q=0"))
        # Parameters with no q at all stay malformed, as before.
        self.assertFalse(scan_cache.accepts_webp("image/webp;level=1"))
        self.assertFalse(scan_cache.accepts_webp("image/webp;q=banana"))
        self.assertFalse(scan_cache.accepts_webp("image/png"))


class NotesPublicStrip(unittest.TestCase):
    def test_cn_and_answer_stripped_at_every_level(self):
        notes = _notes_module()
        data = {"chapter": 15, "cn": "TOP-CN", "answer": "TOP-ANS",
                "sections": [{"number": 1, "title": "T",
                              "cards": [{"id": "c1", "question": "Q?",
                                         "detail": {"cn": "NESTED-CN",
                                                    "answer": "NESTED-ANS"}}],
                              "checks": [{"question": "Q2?", "answer": "A2"}]}]}
        out = notes.public(data)
        dumped = json.dumps(out)
        for secret in ("TOP-CN", "TOP-ANS", "NESTED-CN", "NESTED-ANS", "A2"):
            self.assertNotIn(secret, dumped)
        self.assertEqual(out["sections"][0]["cards"][0]["question"], "Q?")
        # Original data is untouched (teacher view / reveal still work).
        self.assertEqual(data["sections"][0]["checks"][0]["answer"], "A2")


class MasteryTaxonomyShape(unittest.TestCase):
    def _db(self):
        conn = sqlite3.connect(":memory:")
        conn.execute("CREATE TABLE questions(id TEXT PRIMARY KEY)")
        conn.execute("INSERT INTO questions VALUES('q1')")
        conn.executescript(mastery.SCHEMA)
        return conn

    def test_malformed_taxonomy_raises_value_error(self):
        for bad in (None, [], {"topics": []},
                    {"topics": [42], "question_tags": []},
                    {"topics": [{"id": "t", "title": "T"}],
                     "question_tags": []},
                    {"topics": [{"id": "t", "title": "T", "types": [42]}],
                     "question_tags": []}):
            with self.assertRaises(ValueError, msg=repr(bad)):
                mastery.load_catalog_data(self._db(), bad)

    def test_malformed_tags_leave_no_partial_taxonomy(self):
        conn = self._db()
        bad = {"topics": [{"id": "t", "title": "T",
                           "types": [{"id": "k", "title": "K"}]}],
               "question_tags": [{"question_id": "q1"}]}
        with self.assertRaises(ValueError):
            mastery.load_catalog_data(conn, bad)
        self.assertEqual(
            conn.execute("SELECT COUNT(*) FROM taxonomy_topics").fetchone()[0], 0)

    def test_valid_taxonomy_still_loads(self):
        conn = self._db()
        good = {"topics": [{"id": "t", "title": "T",
                            "types": [{"id": "k", "title": "K"}]}],
                "question_tags": [{"question_id": "q1", "type_id": "k",
                                   "variant_id": "v1"}]}
        mastery.load_catalog_data(conn, good)
        self.assertEqual(
            conn.execute("SELECT COUNT(*) FROM question_tags").fetchone()[0], 1)


class MisconceptionNegation(unittest.TestCase):
    def test_cant_and_cannot_tokenise_the_same(self):
        tokens = misconception_mining._tokens
        self.assertEqual(tokens("can't store data in ram"),
                         tokens("cannot store data in ram"))
        self.assertEqual(tokens("won't store data"),
                         tokens("will not store data"))
        self.assertEqual(tokens("dont store data"),
                         tokens("don't store data"))
        similar = misconception_mining._similar
        self.assertEqual(
            similar(tokens("can't store data"), tokens("cannot store data")), 1.0)
        # A real negation difference still scores zero.
        self.assertEqual(
            similar(tokens("can store data"), tokens("cannot store data")), 0.0)


class EvalHarnessBlindPaths(unittest.TestCase):
    def _runs(self, td):
        import eval_harness
        cases = eval_harness.load_tutor_cases()
        grades = eval_harness.load_cases(
            eval_harness.GRADING, eval_harness.QUESTIONS)
        fp = eval_harness.digest({
            "cases": cases, "grades": grades,
            "taxonomy": json.loads(
                eval_harness.TAXONOMY.read_text(encoding="utf8")),
            "harness": Path(eval_harness.__file__).read_text(encoding="utf8")})
        paths = []
        for label in ("A", "B"):
            path = Path(td) / f"{label}.json"
            path.write_text(json.dumps({
                "label": label, "fixture_fingerprint": fp,
                "replies": {c["id"]: "reply" for c in cases}}))
            paths.append(str(path))
        return eval_harness, paths

    def test_bad_key_directory_leaves_no_packet(self):
        with tempfile.TemporaryDirectory() as td:
            eval_harness, (left, right) = self._runs(td)
            packet = Path(td) / "packet.json"
            with self.assertRaises(ValueError):
                eval_harness.main(["blind", left, right,
                                   "--packet", str(packet),
                                   "--key", str(Path(td) / "no-dir" / "key.json")])
            self.assertFalse(packet.exists())

    def test_blind_packet_and_key_written_together(self):
        with tempfile.TemporaryDirectory() as td:
            eval_harness, (left, right) = self._runs(td)
            packet, key = Path(td) / "packet.json", Path(td) / "key.json"
            eval_harness.main(["blind", left, right,
                               "--packet", str(packet), "--key", str(key)])
            self.assertTrue(packet.exists() and key.exists())


if __name__ == "__main__":
    unittest.main()
