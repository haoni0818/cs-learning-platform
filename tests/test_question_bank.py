"""Catalogue release gates are tied to source editions, not just a question ID."""
import hashlib
import importlib.util
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from question_bank import Catalog
from scripts.build_question_bank import (BANK_ID, classify, create_snapshot, fingerprint,
                                         practice_pages, read_data)


class BankTests(unittest.TestCase):
    def test_marks_and_source_page_must_agree(self):
        prompt = '1\nState one color. [1]'
        rubric = '1\nOne mark for naming a color.\n1'
        digest = fingerprint(prompt, rubric, 1)
        from scripts.build_question_bank import compact
        qp, ms = [compact(prompt)], [compact(rubric)]
        self.assertEqual(practice_pages(prompt, rubric, 1, 1, {digest}, qp, ms), [1, 1])
        self.assertIsNone(practice_pages(prompt, rubric, 1, 1, {digest}, qp + qp, ms))
        self.assertIsNone(practice_pages(prompt, rubric, 2, 1, {digest}, qp, ms))
        changed = rubric.replace('color', 'shape')
        self.assertIsNone(practice_pages(prompt, changed, 1, 1, {digest}, qp, [compact(changed)]))
        wrong_scheme = rubric[:-1] + '2'
        self.assertIsNone(practice_pages(prompt, wrong_scheme, 1, 1,
                          {fingerprint(prompt, wrong_scheme, 1)}, qp, [compact(wrong_scheme)]))

    def test_serialized_data_only(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'source.js'
            path.write_text('window.Q=[{"id":1}];')
            self.assertEqual(read_data(path, 'Q'), [{'id': 1}])
            for text in ['window.Q=[]; doOtherStuff();', 'window.Q={"id":1,"id":2};']:
                path.write_text(text)
                with self.assertRaises(ValueError):
                    read_data(path, 'Q')

    def test_source_mismatch_preserves_prior_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            snapshot = root / 'bank.sqlite3'
            conn = sqlite3.connect(snapshot)
            conn.execute(f'PRAGMA application_id={BANK_ID}')
            conn.close()
            before = snapshot.read_bytes()
            with self.assertRaises(FileNotFoundError):
                create_snapshot(snapshot, root / 'absent', root / 'also-absent')
            self.assertEqual(snapshot.read_bytes(), before)
            self.assertFalse(list(root.glob('.bank-*')))
            with self.assertRaises(ValueError):
                create_snapshot(snapshot, root, root / 'papers')

    def test_classification_when_source_has_no_command_tags(self):
        row = {'paper_number': 1, 'command_words': []}
        self.assertEqual(classify(row, '3 (a) Explain why.\n(b) State a reason.'),
                         ['explanation', 'short_answer'])
        self.assertNotIn('diagram', classify(row, 'Languages can draw attention.'))

    def test_publication_feed_and_student_projection(self):
        with tempfile.TemporaryDirectory() as directory:
            f = Path(directory) / 'bank.sqlite3'
            db = sqlite3.connect(f)
            db.execute('CREATE TABLE questions (id,paper,topic,task_type,task_types,max_marks,prompt,'
                       'rubric,practice_ready,provenance,topic_review_state,source_tasks)')
            rows = [(f'q{n}', 1, 'topic', 'short_answer', '["short_answer"]', 2, 'question', 'private rubric',
                     n, '{}', 'reviewed', '[]') for n in (0, 1)]
            db.executemany('INSERT INTO questions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', rows)
            db.execute('CREATE TABLE question_images(question_id,png,published)')
            db.executemany('INSERT INTO question_images VALUES(?,?,?)',[('q0', b'a', 0), ('q1', b'b', 1)])
            db.commit()
            db.close()
            bank = Catalog(f)
            self.assertNotIn('rubric', bank.get_question('q0'))
            self.assertNotIn('prompt', bank.list_questions()[0])
            self.assertEqual([r['id'] for r in bank.iter_practice_items()], ['q1'])
            self.assertIsNone(bank.get_image('q0'))
            self.assertEqual(bank.get_image('q0', published_only=False), b'a')
            self.assertEqual(bank.get_image('q1'), b'b')
            self.assertIsNone(bank.get_image('q0', reviewed_sha256=hashlib.sha256(b'a').hexdigest()))
            self.assertIsNone(bank.get_image('q1', reviewed_sha256=hashlib.sha256(b'a').hexdigest()))
            self.assertEqual(bank.list_questions(task_type="') OR 1=1 --"), [])
            self.assertRaises(ValueError, bank.list_questions, limit=1000)


@unittest.skipUnless(importlib.util.find_spec("fastapi"), "Requires the school API dependencies")
class ScreenshotReleaseTests(unittest.IsolatedAsyncioTestCase):
    async def test_legacy_text_exercise_requires_both_reviewed_image_and_matching_release(self):
        from unittest.mock import patch
        from production_bank import practice_image, published_image_available

        question_id = "9618_s21_11_q5"
        png = b"inspected-crop"
        expected = {question_id: {
            "question_fingerprint": "reviewed-release",
            "png_sha256": hashlib.sha256(png).hexdigest(),
        }}
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "catalog.sqlite3"
            with sqlite3.connect(path) as db:
                db.execute("CREATE TABLE questions (id,practice_ready)")
                db.execute("CREATE TABLE question_images (question_id,png,published)")
                db.execute("INSERT INTO questions VALUES (?,1)", (question_id,))
                db.execute("INSERT INTO question_images VALUES (?,?,0)", (question_id, png))
            db.close()
            with patch.dict("os.environ", SCHOOL_CATALOG=str(path)), \
                    patch("production_bank.screenshot_reviews", return_value=expected):
                self.assertTrue(await published_image_available(question_id, "reviewed-release", False))
                self.assertEqual(await practice_image(question_id, "reviewed-release", False), png)
                self.assertIsNone(await practice_image(question_id, "changed-release", False))
                self.assertIsNone(await practice_image(question_id, "changed-release", True))
                with sqlite3.connect(path) as db:
                    db.execute("UPDATE question_images SET png=?", (b"unreviewed-crop",))
                db.close()
                self.assertIsNone(await practice_image(question_id, "reviewed-release", False))
                self.assertEqual(Catalog(path).get_image(question_id, published_only=False), b"unreviewed-crop")
                path.unlink()
                self.assertFalse(await published_image_available(question_id, "reviewed-release", False))
