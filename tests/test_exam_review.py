"""Check that unreviewed practice cannot reach the class build."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from scripts import build_class_pages, exam_review


class ExamReview(unittest.TestCase):
    def test_current_sources_are_registered(self):
        exam_review.verify()

    def test_new_exam_wording_requires_review_even_if_the_original_card_is_unchanged(self):
        with TemporaryDirectory() as folder:
            source = Path(folder) / "exam.json"
            edited = json.loads(exam_review.paper_card_pack.EXAM.read_text("utf-8"))
            edited["p3-14-32"]["back"] = "Unreviewed revision"
            source.write_text(json.dumps(edited), "utf-8")
            with patch.object(exam_review.paper_card_pack, "EXAM", source):
                with self.assertRaisesRegex(ValueError, "Paper 3 flashcard revisions"):
                    exam_review.verify()

    def test_worked_example_renderer_also_needs_review(self):
        read = Path.read_text

        def changed(path, *args, **kwargs):
            source = read(path, *args, **kwargs)
            if path.name == 'paper-card-pack.js':
                return source + '\n// changed example prompt'
            return source

        with patch.object(Path, "read_text", changed):
            with self.assertRaisesRegex(ValueError, "Paper 3 flashcard revisions"):
                exam_review.verify()

    def test_as_revision_content_and_generator_are_both_reviewed(self):
        group = 'AS chapters 5–12'
        expected = {'g11-theory', 'g11-algorithms', 'g11-extension'}
        self.assertEqual(set(exam_review.SOURCES[group]), expected)
        actual = exam_review.fingerprints()
        for name in expected:
            module = exam_review.ROOT / 'deploy/vercel' / (name + '.js')
            with self.subTest(source=name):
                changed = {m: (module.parent / (m + '.js')).read_text('utf-8') for m in expected}
                changed[name] += '\n// pending revision'
                with self.assertRaisesRegex(ValueError, group):
                    exam_review.verify({**actual, group: exam_review.digest(changed)})

    def test_changed_content_stops_release_before_write(self):
        changed = exam_review.fingerprints()
        changed['daily'] = exam_review.digest({'prompt': 'An unreviewed question'})
        config = dict(project=build_class_pages.PROJECT, key='AIza' + 'x' * 35)
        with TemporaryDirectory() as folder, patch.object(exam_review, 'fingerprints', return_value=changed):
            target = Path(folder) / 'site'
            with self.assertRaisesRegex(ValueError, 'daily'):
                build_class_pages.build(target, config)
            self.assertFalse(target.exists())

    def test_reference_includes_paper_sitting_and_question(self):
        for refs in (None, [], ['9618'], ['9618/32/M/J/24'], ['9618/32/M/J/24 Q5(b)', ''], [123]):
            with self.subTest(refs=refs), self.assertRaisesRegex(ValueError, 'studio'):
                exam_review.verify({'studio': 'same'}, {'studio': dict(sha256='same', layout_references=refs)})

    def test_new_and_removed_groups_require_review(self):
        records = json.loads(exam_review.REVIEWS.read_text('utf-8'))
        actual = {name: item['sha256'] for name, item in records.items()}
        with self.assertRaisesRegex(ValueError, 'new group'):
            exam_review.verify({**actual, 'new group': 'new'}, records)
        del actual['weekly']
        with self.assertRaisesRegex(ValueError, 'weekly'):
            exam_review.verify(actual, records)
