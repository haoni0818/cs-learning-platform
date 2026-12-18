"""Synthetic catalogue tests with an opt-in operator snapshot check."""
import os
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from question_bank import Catalog, publication_fingerprint
from scripts.publish_full_bank import inspect_bank


class FullBankTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        path = Path(temp.name) / "test.sqlite3"
        self.db = sqlite3.connect(path)
        self.addCleanup(self.db.close)
        self.db.executescript("""
            CREATE TABLE questions (id TEXT PRIMARY KEY,paper,topic,task_type,task_types,
                max_marks,prompt,rubric,practice_ready,provenance,topic_review_state,source_tasks);
            CREATE TABLE question_images(question_id TEXT PRIMARY KEY,png,published);
            INSERT INTO questions VALUES('9618_s22_11_q1',1,'A','short','["short"]',2,
                'A prompt','Private marks',0,'{}','pending','[]');
            INSERT INTO questions VALUES('9618_s22_11_q2',1,'B','short','["short"]',2,
                'B prompt','Private marks',1,'{}','checked','[]');
            INSERT INTO question_images VALUES('9618_s22_11_q1',x'4142',0);
            INSERT INTO question_images VALUES('9618_s22_11_q2',x'4344',0);
        """)
        self.bank = Catalog(path)

    def test_operator_feed_preserves_existing_practice_releases(self):
        (manual, png), (strict, _) = self.bank.iter_bank_releases()
        self.assertEqual(list(self.bank.iter_practice_items()), [strict])
        self.assertNotIn("full_bank", strict["provenance"])
        self.assertTrue(manual["provenance"]["full_bank"])
        self.assertEqual(self.bank.full_bank_image(manual["id"], publication_fingerprint(manual)), png)
        self.assertIsNone(self.bank.full_bank_image(strict["id"], publication_fingerprint(strict)))
        self.assertIsNone(self.bank.get_image(manual["id"]))
        self.assertNotIn("rubric", self.bank.get_question(manual["id"]))

    def test_full_release_is_bound_to_the_question_rubric_and_png(self):
        manual, _ = next(self.bank.iter_bank_releases())
        qid, fingerprint = manual["id"], publication_fingerprint(manual)
        for query in [
            "UPDATE questions SET prompt='changed' WHERE id=?",
            "UPDATE questions SET rubric='changed' WHERE id=?",
            "UPDATE questions SET practice_ready=1 WHERE id=?",
            "UPDATE question_images SET png=x'1213' WHERE question_id=?",
        ]:
            with self.subTest(query=query):
                self.db.execute(query, (qid,))
                self.db.commit()
                self.assertIsNone(self.bank.full_bank_image(qid, fingerprint))
                self.db.execute("UPDATE questions SET prompt='A prompt',rubric='Private marks',practice_ready=0 WHERE id=?", (qid,))
                self.db.execute("UPDATE question_images SET png=x'4142' WHERE question_id=?", (qid,))
                self.db.commit()
                self.assertEqual(self.bank.full_bank_image(qid, fingerprint), b"AB")

    def test_preflight_rejects_unpinned_snapshots_and_missing_images(self):
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            inspect_bank(self.bank, 970)
        self.db.execute("DELETE FROM question_images WHERE question_id='9618_s22_11_q1'")
        self.db.commit()
        with self.assertRaisesRegex(ValueError, "Missing question image"):
            list(self.bank.iter_bank_releases())

    @unittest.skipUnless(os.getenv("SCHOOL_TEST_CATALOG"), "Set SCHOOL_TEST_CATALOG for offline release audit")
    def test_deployment_manifest(self):
        items, manifest, report = inspect_bank(Catalog(os.environ["SCHOOL_TEST_CATALOG"]), 970)
        self.assertEqual((len(items), len(manifest), report["manual"], report["strict"]), (970, 970, 918, 52))
        self.assertEqual(report["page_supplements"], 2)
        self.assertEqual(report["manifest_sha256"], "4d2e6c173eeaa1fcf476a0c6ac6226585bcf50cdf41e8511088cbef35c6ec745")
        bank = Catalog(os.environ["SCHOOL_TEST_CATALOG"])
        rows = {item["id"]: item for item in bank.list_questions(paper=4, limit=200)}
        for variant in ("41", "43"):
            for number, corrected in ((2, 31), (3, 21)):
                qid = f"9618_w22_{variant}_q{number}"
                self.assertEqual(rows[qid]["max_marks"], corrected)
                self.assertEqual(bank.get_question(qid)["max_marks"], corrected)

    def test_supplement_required_and_checked_for_teacher_and_student(self):
        import hashlib
        qid = "9618_s22_11_q1"
        pair = (hashlib.sha256(b"AB").hexdigest(), hashlib.sha256(b"complete").hexdigest())
        path = self.bank.path.with_suffix(".pages") / (qid + ".png")
        path.parent.mkdir()
        with patch("question_bank.PAGE_SUPPLEMENTS", {qid: pair}):
            with self.assertRaises(FileNotFoundError):
                list(self.bank.iter_bank_releases())
            path.write_bytes(b"complete")
            item, data = next(self.bank.iter_bank_releases())
            self.assertEqual(data, b"complete")
            self.assertEqual(self.bank.get_image(qid, published_only=False), data)
            key = publication_fingerprint(item)
            self.assertEqual(self.bank.full_bank_image(qid, key), data)
            path.write_bytes(b"incorrect")
            with self.assertRaises(ValueError):
                self.bank.full_bank_image(qid, key)
            with self.assertRaises(ValueError):
                self.bank.get_image(qid, published_only=False)


class ImageRouteTests(unittest.IsolatedAsyncioTestCase):
    async def test_explicit_full_release_flag_is_required_for_non_practice_images(self):
        try:
            from production_bank import practice_image, published_image_available
        except ModuleNotFoundError as exc:
            self.skipTest(str(exc))
        from unittest.mock import AsyncMock
        with patch("production_bank.screenshot_reviews", return_value={}), \
             patch("production_bank.query_bank", new=AsyncMock(return_value=b"PNG")) as read:
            self.assertIsNone(await practice_image("id", "fingerprint", False, True))
            read.assert_not_called()
            await practice_image("id", "fingerprint", True)
            read.assert_called_once_with("get_image", "id")
            self.assertTrue(await published_image_available("id", "fingerprint", True, True))
            read.assert_called_with("full_bank_image", "id", "fingerprint")
