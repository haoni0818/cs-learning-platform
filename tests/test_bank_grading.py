"""Staff-only grading release tests. All ordinary tests use synthetic files."""
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import bank_grading


def sha(blob):
    return hashlib.sha256(blob).hexdigest()


class GradingContextTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.catalog = Path(temp.name) / "catalog.sqlite3"
        self.catalog.touch()
        self.enterContext(patch.dict(os.environ, SCHOOL_CATALOG=str(self.catalog)))
        self.root = self.catalog.with_suffix(".grading")
        self.root.mkdir()
        self.row = {"question_id": "9618_s22_11_q2", "fingerprint": "x" * 64, "max_marks": 4,
                    "answer": "synthetic answer", "prompt": "old prompt", "rubric": "old rubric"}
        self.png = b"\x89PNG\r\n\x1a\nsynthetic"
        self.body = {"question_id": self.row["question_id"], "max_marks": 4, "prompt": "question",
                     "rubric": "mark criteria", "parts": {"(a)": 1, "(b)": 3},
                     "images": [{"sha256": sha(self.png)}]}
        self.file = self.root / "9618_s22_11_q2.json"
        self.image = self.root / "9618_s22_11_q2-1.png"
        self.image.write_bytes(self.png)
        self.addCleanup(bank_grading._manifest.cache_clear)

    def bind(self):
        self.file.write_text(json.dumps(self.body), encoding="utf8")
        entries = {str(i): {} for i in range(969)}
        entries[self.row["question_id"]] = {"fingerprint": self.row["fingerprint"],
                                            "sha256": sha(self.file.read_bytes())}
        raw = json.dumps({"schema": 1, "entries": entries}).encode()
        (self.root / "manifest.json").write_bytes(raw)
        self.enterContext(patch.object(bank_grading, "MANIFEST_SHA256", sha(raw)))

    def test_scoped_output_and_replaced_image(self):
        self.bind()
        output = bank_grading.grading_context(self.row)
        self.assertEqual(output, {"prompt": "question", "rubric": "mark criteria", "parts": self.body["parts"],
                                  "max_marks": 4, "images": [self.png]})
        self.image.write_bytes(b"replacement")
        with self.assertRaises(ValueError):
            bank_grading.grading_context(self.row)

    def test_wrong_release_unknown_id_and_inconsistent_marks_fail_closed(self):
        self.bind()
        for override in ({"question_id": "../elsewhere"}, {"fingerprint": "y" * 64},
                         {"max_marks": 3}, {"question_id": "9618_s22_11_q1"}):
            with self.subTest(fields=override), self.assertRaises(ValueError):
                bank_grading.grading_context(self.row | override)
        self.body["parts"]["(a)"] = 2
        self.bind()
        with self.assertRaises(ValueError):
            bank_grading.grading_context(self.row)

    def test_missing_changed_and_untrusted_material_never_uses_old_index(self):
        with self.assertRaises(ValueError):
            bank_grading.grading_context(self.row)
        self.bind()
        self.file.write_text("{}", encoding="utf8")
        with self.assertRaises(ValueError):
            bank_grading.grading_context(self.row)
        self.bind()
        self.image.unlink()
        with self.assertRaises(ValueError):
            bank_grading.grading_context(self.row)

    @unittest.skipUnless(os.getenv("SCHOOL_TEST_CATALOG"), "Set SCHOOL_TEST_CATALOG for mounted 9618 release")
    def test_complete_release(self):
        from question_bank import Catalog, publication_fingerprint
        catalog = Catalog(os.environ["SCHOOL_TEST_CATALOG"])
        splits, parts, count = 0, 0, 0
        with patch.dict(os.environ, SCHOOL_CATALOG=str(catalog.path)):
            for item, _ in catalog.iter_bank_releases():
                qid = item["id"]
                ctx = bank_grading.grading_context(dict(item, question_id=qid, fingerprint=publication_fingerprint(item)))
                self.assertEqual(ctx["max_marks"], item["max_marks"])
                if ctx["parts"]:
                    splits += 1
                    parts += len(ctx["parts"])
                    self.assertEqual(sum(ctx["parts"].values()), item["max_marks"])
                    self.assertFalse(any(a != b and b.startswith(a) for a in ctx["parts"] for b in ctx["parts"]))
                self.assertLessEqual(len(ctx["images"]), 16)
                self.assertLessEqual(sum(map(len, ctx["images"])), 12 * 1024**2)
                if qid == "9618_s23_42_q2":
                    self.assertNotIn("3(a)(i)", ctx["rubric"])
                if qid == "9618_s23_42_q3":
                    self.assertEqual(ctx["parts"]["(a)(i)"], 5)
                    self.assertIn("3(a)(i)", ctx["rubric"])
                if qid in {"9618_s24_41_q2", "9618_s24_43_q2"}:
                    self.assertEqual(ctx["parts"]["(b)"], 7)
                if qid == "9618_s25_12_q7":
                    self.assertEqual(ctx["parts"]["(b)(ii)"], 1)
                if qid == "9618_s24_13_q6":
                    self.assertTrue(ctx["images"])
                count += 1
        self.assertEqual(count, 970)
        self.assertGreater(parts, splits)
