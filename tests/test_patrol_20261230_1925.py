"""Patrol 2026-12-30 19:25 regression tests (fix batch).

Each test pins a confirmed bug: metrics_report --redesign-week was
unvalidated, the Tabler prune dropped live :not()/:is() rules, deep or
huge-integer JSON bodies and lone surrogates could 500, corrupt notes
data 500'd, the SSE stream cap had a check/register race, the metrics
file store shared one temp name across writers, and the local demo
server dropped connections on dependency errors.
"""
import ast
import asyncio
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import types
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import metrics  # noqa: E402


def _load_script(name):
    spec = importlib.util.spec_from_file_location(
        name, ROOT / "scripts" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _notes_module():
    try:
        import notes
        return notes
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
        return notes


class MetricsReportWeekValidation(unittest.TestCase):
    def _run(self, *args):
        with tempfile.TemporaryDirectory() as td:
            counters = Path(td) / "counters.json"
            counters.write_text(json.dumps(
                {"version": 1, "counters": {"2027-W01|count:today_view": 5}}))
            return subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "metrics_report.py"),
                 str(counters), *args],
                capture_output=True, text=True)

    def test_invalid_redesign_week_is_rejected_not_mislabelled(self):
        for bad in ("2027-W99", "2027-3", "banana", "2027-W53"):
            result = self._run("--redesign-week", bad)
            self.assertEqual(result.returncode, 2, bad)
            self.assertIn("valid ISO week", result.stderr)

    def test_valid_redesign_week_still_works(self):
        result = self._run("--redesign-week", "2027-W03", "--json")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["weeks"][0]["period"],
                         "baseline")

    def test_missing_counters_file_is_a_clean_error(self):
        result = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "metrics_report.py"),
             "/nonexistent/counters.json"],
            capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn("cannot read counters file", result.stderr)
        self.assertNotIn("Traceback", result.stderr)


class TablerFunctionalPseudoPrune(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.audit = _load_script("audit_tabler_usage")

    def keep(self, selector, used=("btn", "btn-primary", "card")):
        return self.audit._keep_selector(selector, set(used), set())

    def test_not_with_unused_class_keeps_live_rule(self):
        self.assertTrue(self.keep(".btn:not(.btn-lg)"))
        self.assertTrue(self.keep(".btn:not(.a,.b)"))
        self.assertTrue(self.keep(".btn:not([data-vc])"))

    def test_is_where_has_need_one_satisfiable_alternative(self):
        self.assertTrue(self.keep(".btn:is(.btn-primary,.btn-lg)"))
        self.assertTrue(self.keep(".btn:where(.btn-lg,.btn-primary)"))
        self.assertTrue(self.keep(".card:has(>.btn)"))
        self.assertFalse(self.keep(".btn:is(.btn-lg,.btn-sm)"))
        self.assertFalse(self.keep(".card:has(>.unused)"))

    def test_required_unused_class_still_drops(self):
        self.assertFalse(self.keep(".unused:not(.btn)"))
        self.assertFalse(self.keep(":is([data-vc],[data-xy])"))
        self.assertTrue(self.keep(":is(.btn,[data-vc])"))

    def test_nested_functional_groups(self):
        self.assertTrue(self.keep(
            '.btn:is(:not([multiple]):not([size]),[size="1"])'))


class JsonShapeGuard(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tree = ast.parse((ROOT / "production_api.py").read_text("utf8"))
        node = next(n for n in tree.body
                    if isinstance(n, ast.ClassDef)
                    and n.name == "RequestLimits")
        namespace = {"asyncio": __import__("asyncio"),
                     "JSONResponse": object}
        exec(compile(ast.Module(body=[node], type_ignores=[]),
                     "production_api.py", "exec"), namespace)
        cls.ok = staticmethod(
            namespace["RequestLimits"]._json_shape_ok)

    def test_deep_nesting_rejected(self):
        self.assertFalse(self.ok(b"[" * 5000 + b"]" * 5000))
        self.assertTrue(self.ok(b'{"a":[1,{"b":"x"}]}'))

    def test_huge_integer_rejected_but_string_digits_fine(self):
        self.assertFalse(self.ok(b'{"a":' + b"9" * 5000 + b"}"))
        self.assertTrue(self.ok(b'{"a":"' + b"9" * 5000 + b'"}'))
        self.assertTrue(self.ok(b'{"a":"[[[[\\"\\\\"}'))

    def test_handlers_registered_for_surrogate_and_recursion(self):
        source = (ROOT / "production_api.py").read_text("utf8")
        self.assertIn("add_exception_handler(UnicodeEncodeError", source)
        self.assertIn("add_exception_handler(RecursionError", source)


class NotesCorruptData(unittest.TestCase):
    def setUp(self):
        self.notes = _notes_module()
        self.td = tempfile.TemporaryDirectory()
        self.old = os.environ.get("NOTES_DATA_DIR")
        os.environ["NOTES_DATA_DIR"] = self.td.name

    def tearDown(self):
        if self.old is None:
            os.environ.pop("NOTES_DATA_DIR", None)
        else:
            os.environ["NOTES_DATA_DIR"] = self.old
        self.td.cleanup()

    def test_corrupt_or_non_dict_file_raises_value_error(self):
        Path(self.td.name, "chapter3.json").write_text("{broken")
        with self.assertRaises(ValueError):
            self.notes.load(3)
        Path(self.td.name, "chapter4.json").write_text("[1,2]")
        with self.assertRaises(ValueError):
            self.notes.load(4)
        self.assertIsNone(self.notes.load(9))

    def test_answer_for_tolerates_bad_shapes(self):
        for data in (None, [], {"sections": "x"},
                     {"sections": [None, {"cards": "x", "checks": [None]}]}):
            self.assertIsNone(self.notes.answer_for(data, "c1"))
            self.assertIsNone(self.notes.answer_for(data, "check-1-1"))

    def test_public_strips_deeply_nested_without_recursion(self):
        data = current = {}
        for _ in range(3000):
            current["child"] = {"cn": "secret", "answer": "secret"}
            current = current["child"]
        out = self.notes.public(data)
        depth = 0
        while "child" in out:
            self.assertNotIn("cn", out["child"])
            out = out["child"]
            depth += 1
        self.assertEqual(depth, 3000)


class MetricsFileStoreRace(unittest.TestCase):
    def test_concurrent_instances_do_not_lose_counts(self):
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "counters.json"
            event = metrics.validate_event({"type": "today_view"})
            stores = [metrics.FileStore(path) for _ in range(5)]
            for store in stores:  # each holds a stale empty snapshot
                store.record_many([event])
            reloaded = metrics.FileStore(path)
            self.assertEqual(
                list(reloaded.counters.data.values()), [5])
            self.assertEqual(list(Path(td).glob("*.tmp")), [])
            self.assertTrue((Path(td) / "counters.json.lock").exists())

    def test_damaged_file_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "counters.json"
            store = metrics.FileStore(path)
            path.write_text("{damaged")
            with self.assertRaises(ValueError):
                store.record_many(
                    [metrics.validate_event({"type": "today_view"})])
            self.assertEqual(path.read_text(), "{damaged")


class AttemptUpdatesSlotReservation(unittest.TestCase):
    def test_slot_is_reserved_before_iteration(self):
        source = (ROOT / "attempt_updates.py").read_text("utf8")
        reserve = source.index("self.watchers[scope].add(signal)")
        events = source.index("async def events():")
        self.assertLess(reserve, events)
        self.assertIn("background=BackgroundTask(release)", source)

    def test_never_started_reservations_are_pruned(self):
        source = (ROOT / "attempt_updates.py").read_text("utf8")
        self.assertIn("if not s.started and now - s.reserved > 30", source)
        self.assertIn("signal.started = True", source)

    def test_valid_guard_covers_session_and_db_errors(self):
        source = (ROOT / "attempt_updates.py").read_text("utf8")
        self.assertIn("except (HTTPException, asyncpg.PostgresError,",
                      source)


class LocalServerGuard(unittest.TestCase):
    def test_get_post_wrappers_return_503_on_dependency_errors(self):
        source = (ROOT / "server.py").read_text("utf8")
        self.assertIn("except (OSError,sqlite3.Error,RecursionError,AttributeError,IndexError,ZeroDivisionError):",
                      source)
        self.assertIn("def _get(self):", source)
        self.assertIn("def _post(self):", source)


if __name__ == "__main__":
    unittest.main()
