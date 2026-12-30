"""Patrol 2026-12-30 23:55 regression tests (fix batch).

Production JSON bodies with duplicate object keys were silently
last-wins, so a repeated score/consent field was ambiguous. The
RequestLimits middleware now rejects them with 422 while leaving
malformed-JSON handling to the downstream error path. Also covered:
provenance boolean casts on legacy rows, missing/corrupt bank_data
files, lone surrogates in notes data, and metrics counter keys.
"""
import ast
import asyncio
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


def _request_limits():
    tree = ast.parse((ROOT / "production_api.py").read_text("utf8"))
    node = next(n for n in tree.body
                if isinstance(n, ast.ClassDef) and n.name == "RequestLimits")
    namespace = {"asyncio": asyncio, "JSONResponse": object, "json": json}
    exec(compile(ast.Module(body=[node], type_ignores=[]),
                 "production_api.py", "exec"), namespace)
    return namespace["RequestLimits"]


class DuplicateJsonKeys(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ok = staticmethod(_request_limits()._json_no_duplicates)

    def test_duplicate_keys_rejected(self):
        self.assertFalse(self.ok(b'{"score":0,"score":5}'))
        self.assertFalse(self.ok(b'{"a":{"b":1,"b":2}}'))
        self.assertFalse(self.ok(b'[{"a":1,"a":2}]'))
        # Escaped spelling of the same key is still a duplicate.
        self.assertFalse(self.ok(b'{"a":1,"\\u0061":2}'))

    def test_distinct_keys_and_malformed_bodies_pass_through(self):
        self.assertTrue(self.ok(b'{"a":1,"b":2}'))
        self.assertTrue(self.ok(b'[{"a":1},{"a":2}]'))
        self.assertTrue(self.ok(b'{"a":"x,x"}'))
        # Malformed JSON keeps the downstream 422 path, not this guard.
        self.assertTrue(self.ok(b'{broken'))
        self.assertTrue(self.ok(b''))

    def test_middleware_wires_the_guard_for_json_bodies(self):
        source = (ROOT / "production_api.py").read_text("utf8")
        self.assertIn("self._json_no_duplicates(b''.join(parts))", source)
        self.assertIn("application/octet-stream", source)



class ProvenanceCastGuard(unittest.TestCase):
    def test_no_boolean_cast_on_provenance(self):
        # Legacy rows with non-boolean provenance must degrade to
        # has_image=false, not a Postgres cast error (422).
        for name in ("production_api.py", "production_bank.py"):
            source = (ROOT / name).read_text("utf8")
            self.assertNotIn("::boolean", source, name)
            self.assertIn("='true'::jsonb", source, name)


class BankDataDegrades(unittest.TestCase):
    def test_missing_or_malformed_reviews_file(self):
        import tempfile
        from unittest import mock
        import paper_chapters
        with tempfile.TemporaryDirectory() as td:
            fake = Path(td) / "paper_chapters.py"
            for content in (None, "[]", '{"q":1}',
                            '{"q":{"chapters":[],"fromChapters":[1]}}',
                            '{"q":{"chapters":[2],"fromChapters":[1]}}'):
                data = Path(td) / "bank_data"
                data.mkdir(exist_ok=True)
                target = data / "paper_chapters_v1.json"
                if content is None:
                    target.unlink(missing_ok=True)
                else:
                    target.write_text(content, encoding="utf8")
                paper_chapters._reviews.cache_clear()
                with mock.patch.object(paper_chapters, "__file__", str(fake)):
                    self.assertEqual(paper_chapters._reviews(), {}, content)
            paper_chapters._reviews.cache_clear()

    def test_screenshot_reviews_catches_oserror(self):
        source = (ROOT / "production_bank.py").read_text("utf8")
        self.assertIn("except (OSError, ValueError, RecursionError):", source)


class NotesSurrogateGuard(unittest.TestCase):
    def test_surrogate_strings_are_corrupt_data(self):
        import os
        import tempfile
        import types
        try:
            import notes
        except ModuleNotFoundError:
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
        chapter = {"chapter": 3, "sections": [{
            "title": "T", "syllabus": "3.1", "number": 1,
            "must_know": [], "examples": [],
            "body": [{"type": "para", "text": "bad \ud800"}],
            "cards": [], "checks": []}]}
        with tempfile.TemporaryDirectory() as td:
            Path(td, "chapter3.json").write_text(
                json.dumps(chapter), encoding="utf8")
            old = os.environ.get("NOTES_DATA_DIR")
            os.environ["NOTES_DATA_DIR"] = td
            try:
                with self.assertRaises(ValueError):
                    notes.load(3)
            finally:
                if old is None:
                    os.environ.pop("NOTES_DATA_DIR", None)
                else:
                    os.environ["NOTES_DATA_DIR"] = old


class MetricsCounterKeys(unittest.TestCase):
    def test_duplicate_counter_keys_rejected(self):
        import metrics
        with self.assertRaises(ValueError):
            metrics.Counters.from_json(
                '{"version":1,"counters":{'
                '"2027-W01|count:today_view":5,'
                '"2027-W01|count:today_view":9}}')

    def test_surrogate_week_dropped_dashboard_encodable(self):
        import metrics
        counters = metrics.Counters.from_json(json.dumps(
            {"version": 1, "counters": {
                "\ud800|count:today_view": 5,
                "not-a-week|count:today_view": 5,
                "2027-W01|count:today_view": 3}}))
        self.assertEqual(counters.data, {"2027-W01|count:today_view": 3})
        json.dumps(metrics.dashboard(counters)).encode("utf-8")


if __name__ == "__main__":
    unittest.main()
