"""Patrol 2026-12-30 23:25 regressions (Python).

Eval compare must not fold duplicate case ids or accept bool schema /
non-numeric overall; metrics counters reject bool version and float
tallies; answer-format/taxonomy strings reject lone surrogates; GLB
sparse accessors are validated; revision roster SQL isolates malformed
snapshots; question import rejects non-bool provenance flags.
"""
import asyncio
import copy
import json
import struct
import unittest
from pathlib import Path

import answer_formats
import eval_harness
import mastery
import metrics

ROOT = Path(__file__).resolve().parent.parent


def _report():
    return {
        "schema": 1, "fixture_fingerprint": "fp", "evidence_scope": "synthetic_offline",
        "memory": {"a": True},
        "tutor_cases": [{"id": "t1", "status": "responded", "literal_check": True}],
        "grading": {
            "cases": [{"id": "g1", "status": "scored", "mark": 2, "gold_score": 2,
                       "group": "core"}],
            "overall": {"coverage": 1.0, "exact_all_cases": 1.0,
                        "overmarked": 0, "undermarked": 0},
        },
    }


class EvalCompareShape(unittest.TestCase):
    def test_valid_reports_still_compare(self):
        out = eval_harness.compare(_report(), _report())
        self.assertEqual(out["regressions"], [])

    def test_duplicate_case_id_rejected_not_folded(self):
        base = _report()
        base["tutor_cases"].append(
            {"id": "t1", "status": "error", "literal_check": False})
        with self.assertRaises(ValueError):
            eval_harness.compare(base, _report())

    def test_bool_schema_and_bad_overall_rejected(self):
        for mutate in (
                lambda r: r.update(schema=True),
                lambda r: r["grading"]["overall"].update(coverage="high"),
                lambda r: r["grading"]["overall"].pop("undermarked"),
                lambda r: r["grading"]["overall"].update(coverage=float("nan")),
                lambda r: r["tutor_cases"][0].update(id=7),
        ):
            bad = _report()
            mutate(bad)
            with self.assertRaises(ValueError):
                eval_harness.compare(bad, _report())

    def test_missing_status_fields_do_not_crash(self):
        cand = _report()
        cand["tutor_cases"] = [{"id": "t1"}]
        cand["grading"]["cases"] = [{"id": "g1"}]
        out = eval_harness.compare(_report(), cand)
        self.assertIn("tutor:t1", out["regressions"])
        self.assertIn("grading:g1", out["regressions"])

    def test_huge_int_overall_rejected_as_value_error(self):
        bad = _report()
        bad["grading"]["overall"]["coverage"] = 10 ** 400
        with self.assertRaises(ValueError):
            eval_harness.compare(bad, _report())


class MetricsCountersShape(unittest.TestCase):
    def test_bool_version_rejected(self):
        with self.assertRaises(ValueError):
            metrics.Counters.from_json('{"version": true, "counters": {}}')

    def test_float_tallies_dropped_median_sum_kept(self):
        counters = metrics.Counters.from_json(json.dumps({"version": 1, "counters": {
            "2026-W01|count:open": 3.5,
            "2026-W01|active_students_max": 9.0,
            "2026-W01|backlog_snapshots": 2,
            "2026-W01|backlog_median_sum": 7.5,
        }}))
        self.assertEqual(counters.get("2026-W01", "count:open"), 0)
        self.assertEqual(counters.get("2026-W01", "active_students_max"), 0)
        self.assertEqual(counters.get("2026-W01", "backlog_snapshots"), 2)
        self.assertEqual(counters.get("2026-W01", "backlog_median_sum"), 7.5)


class SurrogateAndTaxonomyShape(unittest.TestCase):
    def test_answer_format_surrogate_columns_rejected(self):
        with self.assertRaises(ValueError):
            answer_formats.config({"kind": "truth_table",
                                   "columns": ["\ud800", "B"], "inputs": 1})
        with self.assertRaises(ValueError):
            answer_formats.config({"kind": "diagram", "directed": True,
                                   "node_types": ["\udfff"]})
        ok = {"kind": "truth_table", "columns": ["A", "B"], "inputs": 1}
        self.assertEqual(answer_formats.config(ok), ok)

    def test_taxonomy_surrogate_and_oversize_rejected(self):
        import sqlite3
        conn = sqlite3.connect(":memory:")
        conn.executescript(mastery.SCHEMA)
        for data in (
                {"topics": [{"id": "t", "title": "\ud800", "types": []}],
                 "question_tags": []},
                {"topics": [{"id": "t", "title": "x" * 501, "types": []}],
                 "question_tags": []},
                {"topics": [{"id": "t", "title": "T", "types": [
                    {"id": "k", "title": "K"}] * 1001}], "question_tags": []},
        ):
            with self.assertRaises(ValueError):
                mastery.load_catalog_data(conn, copy.deepcopy(data))


class RevisionAndImportGuards(unittest.TestCase):
    def test_revision_roster_sql_isolates_malformed_records(self):
        src = (ROOT / "revision.py").read_text(encoding="utf8")
        self.assertIn("jsonb_typeof(p.evidence->'records')='array'", src)
        self.assertIn("jsonb_typeof(r->'items')='array'", src)
        self.assertIn("allow_nan=False", src)

    def test_production_import_validation_present(self):
        src = (ROOT / "production_store.py").read_text(encoding="utf8")
        self.assertIn("type(body['provenance'][k]) is not bool", src)
        self.assertIn("body['paper'] not in (1,2,3,4)", src)


def _glb(doc, binary):
    raw = json.dumps(doc).encode()
    raw += b" " * (-len(raw) % 4)
    binary += b"\0" * (-len(binary) % 4)
    total = 12 + 8 + len(raw) + 8 + len(binary)
    return (struct.pack("<4sII", b"glTF", 2, total)
            + struct.pack("<I4s", len(raw), b"JSON") + raw
            + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


class GlbSparse(unittest.TestCase):
    def _doc(self, accessor):
        binary = bytes(64)
        return {"asset": {"version": "2.0"},
                "buffers": [{"byteLength": len(binary)}],
                "bufferViews": [{"buffer": 0, "byteOffset": 0,
                                 "byteLength": len(binary)}],
                "meshes": [{}], "accessors": [accessor]}, binary

    def test_sparse_referencing_missing_views_rejected(self):
        import park_ideas
        doc, binary = self._doc({
            "count": 3, "componentType": 5126, "type": "VEC3",
            "sparse": {"count": 3,
                       "indices": {"bufferView": 99, "componentType": 5123},
                       "values": {"bufferView": 98}}})
        with self.assertRaises(Exception) as caught:
            park_ideas.check_glb(_glb(doc, binary))
        self.assertEqual(caught.exception.status_code, 422)

    def test_valid_sparse_accepted(self):
        import park_ideas
        doc, binary = self._doc({
            "count": 3, "componentType": 5126, "type": "VEC3",
            "sparse": {"count": 1,
                       "indices": {"bufferView": 0, "componentType": 5123},
                       "values": {"bufferView": 0, "byteOffset": 4}}})
        park_ideas.check_glb(_glb(doc, binary))  # no exception


if __name__ == "__main__":
    unittest.main()
