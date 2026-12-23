"""Exercise private question packs against a small, synthetic pinned catalogue."""
from base64 import b64decode
from contextlib import closing, redirect_stdout
import hashlib
import io
import json
from pathlib import Path
import sqlite3
import struct
import tempfile
import unittest
from unittest.mock import patch
import zlib

from question_bank import CORRECTED_EDITIONS, PAGE_SUPPLEMENTS
from scripts import pack_paper_homework as packs
from scripts import publish_full_bank


def png(pixel):
    def chunk(kind, body):
        return (struct.pack(">I", len(body)) + kind + body
                + struct.pack(">I", zlib.crc32(kind + body)))

    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 0, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes([0, pixel])))
            + chunk(b"IEND", b""))


def digest(data):
    return hashlib.sha256(data).hexdigest()


FIRST = "9618_s24_13_q1"
SECOND = "9618_w22_41_q2"


class PaperPacks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.catalog = self.root / "catalog.sqlite3"
        self.out = self.root / "pack.json"
        qp, ms = CORRECTED_EDITIONS["41"]
        refs = json.dumps({"qp": {"sha256": qp}, "ms": {"sha256": ms}})
        with closing(sqlite3.connect(self.catalog)) as db:
            db.executescript("""
                CREATE TABLE questions (
                    id TEXT PRIMARY KEY, max_marks INTEGER, practice_ready INTEGER,
                    provenance TEXT, rubric TEXT, prompt TEXT
                );
                CREATE TABLE question_images (question_id TEXT PRIMARY KEY, png BLOB, published INTEGER);
            """)
            for key, marks, flag, image in [(FIRST, 9, 1, png(20)), (SECOND, 28, 0, png(80))]:
                db.execute("INSERT INTO questions VALUES (?,?,?,?,?,?)",
                           (key, marks, flag, refs, "PRIVATE MARK SCHEME", "local/path"))
                db.execute("INSERT INTO question_images VALUES (?,?,?)", (key, image, flag))
            db.commit()
        self.original = self.catalog.read_bytes()
        self.enterContext(patch.object(publish_full_bank, "RELEASE_SHA256", digest(self.original)))

    def test_cli_keeps_order_and_only_question_fields(self):
        with redirect_stdout(io.StringIO()):
            packs.main(["--catalog", str(self.catalog), "--out", str(self.out),
                        "--title", "Week 1 · Practice", SECOND, FIRST])
        data = json.loads(self.out.read_text(encoding="utf-8"))
        self.assertEqual(set(data), {"format", "title", "items"})
        self.assertEqual(data["format"], "cs-paper-pack-v1")
        self.assertEqual(data["title"], "Week 1 · Practice")
        self.assertEqual([row["id"] for row in data["items"]], [SECOND, FIRST])
        self.assertEqual([row["marks"] for row in data["items"]], [31, 9])
        for row, expected in zip(data["items"], [png(80), png(20)], strict=True):
            self.assertEqual(set(row), {"id", "marks", "images"})
            self.assertEqual(len(row["images"]), 1)
            prefix, payload = row["images"][0].split(",", 1)
            self.assertEqual(prefix, "data:image/png;base64")
            self.assertEqual(b64decode(payload, validate=True), expected)
        self.assertEqual(self.catalog.read_bytes(), self.original)
        self.assertEqual(set(self.root.iterdir()), {self.out, self.catalog})

    def test_requires_the_reviewed_catalogue(self):
        with self.catalog.open("ab") as handle:
            handle.write(b"x")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            packs.write_pack(self.catalog, self.out, [FIRST])
        self.assertFalse(self.out.exists())

    def test_fails_closed_on_missing_or_changed_supplement(self):
        replacement = png(51)
        self.enterContext(patch.dict(PAGE_SUPPLEMENTS, {FIRST: (digest(png(20)), digest(replacement))}))
        pages = self.catalog.with_suffix(".pages")
        pages.mkdir()
        supplement = pages / (FIRST + ".png")
        for blob in (None, png(52)):
            if blob:
                supplement.write_bytes(blob)
            with self.assertRaisesRegex(ValueError, "supplement"):
                packs.write_pack(self.catalog, self.out, [FIRST])
            self.assertFalse(self.out.exists())
        supplement.write_bytes(replacement)
        item = json.loads(packs.pack(self.catalog, [FIRST]))["items"][0]
        self.assertEqual(b64decode(item["images"][0].split(",")[1]), replacement)

    def test_rejects_invalid_requests_before_creating_output(self):
        invalid = [[], [FIRST, FIRST], ["9618_s24_13_q1_ms"], ["9618_s24_14_q1"],
                   ["9618_s24_13_q0"], ["9618_s24_13_q2"], ["9618_s24_13_q1/../other"],
                   [f"9618_s24_13_q{i}" for i in range(1, 14)]]
        for ids in invalid:
            with self.subTest(ids=ids), self.assertRaises(ValueError):
                packs.write_pack(self.catalog, self.out, ids)
        for title in ("", " ", "x" * 61, "local/path", "Week 1\nName", "test@example.org", "CS-" + "A" * 8):
            with self.subTest(title=title), self.assertRaises(ValueError):
                packs.write_pack(self.catalog, self.out, [FIRST], title)
        self.assertFalse(self.out.exists())

    def test_rejects_oversized_or_invalid_images_and_packs(self):
        for image in (b"truncated", png(0)[:16] + struct.pack(">II", 12001, 1) + png(0)[24:],
                      png(0)[:16] + struct.pack(">II", 8000, 8000) + png(0)[24:]):
            with self.assertRaises(ValueError):
                packs.image_url(FIRST, image)
        with patch.object(packs, "MAX_PNG", 50), self.assertRaises(ValueError):
            packs.write_pack(self.catalog, self.out, [FIRST])
        with patch.object(packs, "MAX_FILE", 80), self.assertRaises(ValueError):
            packs.write_pack(self.catalog, self.out, [FIRST])
        self.assertFalse(self.out.exists())

    def test_output_stays_private_and_existing_files_survive(self):
        with patch.object(packs, "ROOT", self.root), self.assertRaises(ValueError):
            packs.write_pack(self.catalog, self.out, [FIRST])
        checkout = self.root / "checkout"
        checkout.mkdir()
        (checkout / ".git").touch()
        with self.assertRaises(ValueError):
            packs.write_pack(self.catalog, checkout / "public.json", [FIRST])
        with self.assertRaises(ValueError):
            packs.write_pack(self.catalog, self.root / "pack.js", [FIRST])
        self.out.write_bytes(b"keep")
        with self.assertRaises(FileExistsError):
            packs.write_pack(self.catalog, self.out, [FIRST])
        self.assertEqual(self.out.read_bytes(), b"keep")


if __name__ == "__main__":
    unittest.main()
