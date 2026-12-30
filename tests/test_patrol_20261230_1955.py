"""Patrol 2026-12-30 19:55 regression tests (fix batch).

Each test pins a confirmed bug found by patrol audit; see the batch PR
for the plain-language list.
"""
import asyncio
import json
import os
import struct
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

import agent
import bank_grading
import daily_history
import daily_items
import import_data
import park_ideas
import production_bank


class AgentLoadErrors(unittest.TestCase):
    def _load(self, raw: bytes):
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "attempts.jsonl"
            path.write_bytes(raw)
            return agent.load(path)

    def _record(self, submitted_at):
        return json.dumps({
            "attempt_id": "a1", "learner_id": "s1", "question_id": "q1",
            "submitted_at": submitted_at, "question": "?", "answer": "x",
        }).encode()

    def test_extreme_timestamp_is_line_numbered_value_error(self):
        for stamp in ("9999-12-31T23:00:00-02:00", "0001-01-01T00:00:00+14:00"):
            with self.assertRaisesRegex(ValueError, "line 1:"):
                self._load(self._record(stamp))

    def test_deeply_nested_json_is_line_numbered_value_error(self):
        with self.assertRaisesRegex(ValueError, "line 1:"):
            self._load(b"[" * 10000 + b"]" * 10000)

    def test_non_utf8_is_line_numbered_value_error(self):
        with self.assertRaisesRegex(ValueError, "line 1:.*UTF-8"):
            self._load(b"\xff\xfe\n")
        good = self._record("2026-12-30T10:00:00+08:00")
        with self.assertRaisesRegex(ValueError, "line 3:.*UTF-8"):
            self._load(good + b"\n" + good.replace(b"a1", b"a2") + b"\n\xff\n")

    def test_valid_record_still_loads(self):
        rows = self._load(self._record("2026-12-30T10:00:00+08:00"))
        self.assertEqual([r.attempt_id for r in rows], ["a1"])


class BankGradingShape(unittest.TestCase):
    def _context(self, data):
        record = {"question_id": "9618_s22_13_q1", "fingerprint": "f",
                  "max_marks": 3}
        td_obj = tempfile.TemporaryDirectory()
        self.addCleanup(td_obj.cleanup)
        td = td_obj.name
        (Path(td) / "c.db").touch()
        with \
                mock.patch.dict(os.environ, {"SCHOOL_CATALOG": str(Path(td) / "c.db")}), \
                mock.patch.object(bank_grading, "_manifest",
                                  return_value={"9618_s22_13_q1": {
                                      "fingerprint": "f", "sha256": "x"}}), \
                mock.patch.object(bank_grading, "_read",
                                  return_value=json.dumps(data).encode()):
            return bank_grading.grading_context(record, with_images=False)

    def _data(self, **over):
        data = {"question_id": "9618_s22_13_q1", "max_marks": 3,
                "prompt": "p", "rubric": "r", "parts": {"(a)": 3},
                "images": []}
        data.update(over)
        return data

    def test_parts_as_list_is_value_error_not_attribute_error(self):
        with self.assertRaises(ValueError):
            self._context(self._data(parts=[1, 2]))

    def test_prompt_as_int_is_value_error_not_attribute_error(self):
        with self.assertRaises(ValueError):
            self._context(self._data(prompt=42))

    def test_valid_shape_still_loads(self):
        self.assertEqual(self._context(self._data())["prompt"], "p")


class ImportTaxonomyShape(unittest.TestCase):
    def test_malformed_taxonomy_is_value_error(self):
        identity = mock.Mock()
        identity.classes.return_value = {"c1"}
        with tempfile.TemporaryDirectory() as td:
            identity.class_path.return_value = str(Path(td) / "class.db")
            identity.roster.return_value = []
            for taxonomy in ({}, [], {"question_tags": "abc"},
                             {"question_tags": [{"x": 1}]},
                             {"question_tags": [42]}):
                bundle = {"schema": 1, "taxonomy": taxonomy}
                with self.assertRaisesRegex(ValueError, "taxonomy"):
                    import_data.import_bundle(identity, "c1", bundle)


class ProductionBankShape(unittest.TestCase):
    def test_malformed_catalogue_is_503_not_500(self):
        import sqlite3
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "catalog.db"
            conn = sqlite3.connect(path)
            conn.execute("CREATE TABLE metadata (key TEXT, value TEXT)")
            conn.commit()
            conn.close()
            with mock.patch.dict(os.environ, {"SCHOOL_CATALOG": str(path)}):
                with self.assertRaises(Exception) as caught:
                    asyncio.run(production_bank.query_bank("summary"))
            self.assertEqual(getattr(caught.exception, "status_code", None), 503)


class DailyHistoryRetiredTopic(unittest.TestCase):
    def test_read_skips_retired_topic_rows(self):
        today = date(2026, 12, 30)
        supported = daily_items.SUPPORTED_TOPICS[0]

        def row(topic, step):
            return {"topic": topic, "variant": 0, "step_index": step,
                    "round_no": 1, "attempts": 1, "passed": 1,
                    "last_attempt": 1, "guide_code": None}

        class DB:
            async def fetchval(self, *a):
                return today

            async def fetch(self, sql, *a):
                if "GROUP BY p.day" in sql:
                    return [{"day": today, "completed": 3}]
                return [row("Retired topic", 0), row(supported, 1)]

        async def fake_locked(*a):
            return set()

        async def fake_reviews(*a):
            return {}, set()

        with mock.patch.object(daily_history, "_locked_stems", fake_locked), \
                mock.patch.object(daily_history, "_reviews", fake_reviews), \
                mock.patch.object(daily_history, "_describe",
                                  side_effect=lambda *a: {"topic": a[4]["topic"],
                                                          "skill": 1,
                                                          "locked": True}):
            result = asyncio.run(daily_history._read(DB(), "t", "l", today))
        self.assertEqual([i["topic"] for i in result["items"]], [supported])


def _glb(doc, binary):
    raw = json.dumps(doc).encode()
    raw += b" " * (-len(raw) % 4)
    binary += b"\0" * (-len(binary) % 4)
    total = 12 + 8 + len(raw) + 8 + len(binary)
    return (struct.pack("<4sII", b"glTF", 2, total)
            + struct.pack("<I4s", len(raw), b"JSON") + raw
            + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


def _png(width, height):
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + ihdr + b"\0" * 4


class GlbGuards(unittest.TestCase):
    def _doc(self, image, accessors=None):
        return {
            "asset": {"version": "2.0"},
            "buffers": [{"byteLength": len(image)}],
            "bufferViews": [{"buffer": 0, "byteOffset": 0,
                             "byteLength": len(image)}],
            "images": [{"bufferView": 0, "mimeType": "image/png"}],
            "meshes": [{}],
            "accessors": accessors or [],
        }, image

    def test_zero_declared_png_dimensions_rejected(self):
        doc, binary = self._doc(_png(0, 64))
        with self.assertRaises(Exception) as caught:
            park_ideas.check_glb(_glb(doc, binary))
        self.assertEqual(caught.exception.status_code, 422)

    def test_accessor_claiming_more_than_buffer_view_rejected(self):
        image = _png(64, 64)
        doc, binary = self._doc(image, accessors=[{
            "bufferView": 0, "componentType": 5126, "count": 10 ** 9,
            "type": "VEC3"}])
        with self.assertRaises(Exception) as caught:
            park_ideas.check_glb(_glb(doc, binary))
        self.assertEqual(caught.exception.status_code, 422)

    def test_accessor_referencing_missing_view_rejected(self):
        image = _png(64, 64)
        doc, binary = self._doc(image, accessors=[{
            "bufferView": 999, "componentType": 5126, "count": 1,
            "type": "VEC3"}])
        with self.assertRaises(Exception):
            park_ideas.check_glb(_glb(doc, binary))

    def test_reasonable_glb_still_accepted(self):
        image = _png(512, 512)
        doc, binary = self._doc(image, accessors=[{
            "bufferView": 0, "componentType": 5121, "count": 4,
            "type": "SCALAR"}])
        park_ideas.check_glb(_glb(doc, binary))  # no exception


if __name__ == "__main__":
    unittest.main()
