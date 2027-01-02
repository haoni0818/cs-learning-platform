"""Synthetic source-selection and all-or-nothing validation for the notes importer."""
import io
import json
import sys
import tempfile
import unittest
import zipfile
from contextlib import redirect_stderr
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree as ET

from tools import import_notes


def teacher_file(folder, chapter, suffix):
    return folder / f'Chapter{chapter:02d}_Teacher_{suffix}'


def word(folder, chapter, *blocks):
    path = teacher_file(folder, chapter, 'Revised_20261026.docx')
    w = import_notes.W
    root = ET.Element(w + 'document')
    body = ET.SubElement(root, w + 'body')
    for level, text in blocks:
        para = ET.SubElement(body, w + 'p')
        if level:
            props = ET.SubElement(para, w + 'pPr')
            ET.SubElement(props, w + 'pStyle', {w + 'val': f'Heading{level}'})
        ET.SubElement(ET.SubElement(para, w + 'r'), w + 't').text = text
    with zipfile.ZipFile(path, 'w') as doc:
        doc.writestr('word/document.xml', ET.tostring(root, encoding='utf-8'))
    return path


def markdown(folder, chapter, *, concept=True, revised=True, headings_only=False):
    topic = f'{chapter}.1 Topic'
    if concept:
        teacher_file(folder, chapter, 'ConceptNotes_Revised_20261026.md').write_text(
            f'## {topic}\n### Subheading\n' + ('' if headings_only else 'Concept material.\n'), 'utf-8')
    if revised:
        teacher_file(folder, chapter, 'Revised_20261026.md').write_text(
            f'## 必背\n### {topic}\n' + ('' if headings_only else '- Revision point.\n'), 'utf-8')


def revisions(chapter):
    return [dict(chapter=chapter, section=section, title=f'Card {section}', kind='check',
                 refs='example', teach='Explanation', example='Example', question='Prompt',
                 answer=f'Answer {section}', cn='Teacher detail') for section in (1, 9)]


class SourceSelection(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.src = self.root / 'src'
        self.src.mkdir()
        self.out = self.root / 'out'
        self.out.mkdir()
        # Include a file that would be replaced and one that would be deleted.
        for name in ('chapter1.json', 'chapter2.json', 'chapter20.json', 'mapping.json'):
            (self.out / name).write_bytes(json.dumps({'old': name}).encode())

    def snapshot(self):
        return {f.name: f.read_bytes() for f in self.out.iterdir()}

    def test_print_copy_of_a_card_cannot_publish_answers_or_staff_notes(self):
        cards = revisions(1)
        markdown(self.src, 1)
        guide = teacher_file(self.src, 1, 'ConceptNotes_Revised_20261026.md')
        text = ('## 1.1 Topic\nKeep this.\n### Card 1\nExplanation\n'
                'Example: Example\nCheck: Prompt\nModel answer: Answer 1\n'
                '教学核查： Teacher detail\nMS references: example\nKeep this too.')
        guide.write_text(text, 'utf-8')
        data, _ = import_notes.select_source(self.src, 1, cards)
        first = data['sections'][0]
        self.assertEqual([b['text'] for b in first['body']], ['Keep this.', 'Keep this too.'])
        self.assertEqual(first['cards'][0]['answer'], 'Answer 1')
        before = self.snapshot()
        guide.write_text(text.replace('Answer 1', 'Outdated'), 'utf-8')
        with self.assertRaisesRegex(ValueError, 'revision master'):
            import_notes.import_all(self.src, cards, self.out)
        self.assertEqual(self.snapshot(), before)

    def test_markdown_retrieval_table_becomes_a_check(self):
        markdown(self.src, 1)
        guide = teacher_file(self.src, 1, 'ConceptNotes_Revised_20261026.md')
        guide.write_text('## 1.1 Topic\n### Retrieval check\n| Question | Teacher answer |\n'
                         '|---|---|\n| Prompt | Secret |\n', 'utf-8')
        data, _ = import_notes.select_source(self.src, 1, [])
        first = data['sections'][0]
        self.assertEqual(first['checks'], [{'question': 'Prompt', 'answer': 'Secret'}])
        self.assertNotIn('Secret', str(first['body']))

    def test_approved_comparison_joins_the_definition_and_the_must_know_list(self):
        cards = revisions(1)
        comparison = 'Arithmetic right shift detail.'
        cards[0]['teach'] = 'Other lesson. ' + comparison
        guide = teacher_file(self.src, 1, 'ConceptNotes_Revised_20261026.md')
        guide.write_text('## 1.1 Topic\n### 1.1.9 Logical Shift\nA logical shift.\n'
                         '### Another topic\nKeep this.', 'utf-8')
        teacher_file(self.src, 1, 'Revised_20261026.md').write_text(
            '## 必背\n### 1.1 Topic\n- Logical shift\n- Next item', 'utf-8')
        data, _ = import_notes.select_source(self.src, 1, cards)
        first = data['sections'][0]
        self.assertEqual(first['must_know'], ['Logical shift', comparison, 'Next item'])
        self.assertEqual([b['text'] for b in first['body']], [
            '1.1.9 Logical and arithmetic shifts', 'A logical shift.', comparison,
            'Another topic', 'Keep this.'])
        before = json.dumps(first)
        import_notes.pair_shift_notes(first)
        self.assertEqual(json.dumps(first), before)

    def test_print_export_with_only_revision_cards_falls_back_to_both_markdown_sources(self):
        cards = revisions(1)
        export = word(self.src, 1, (1, 'Printable chapter'), (0, 'Unstructured print layout.'))
        markdown(self.src, 1)
        # The export parses successfully but yields only an appendix of unattached cards.
        raw = import_notes.parse_chapter(export, 1, cards)
        self.assertEqual(len(raw['sections'][0]['cards']), 2)
        data, kind = import_notes.select_source(self.src, 1, cards)
        self.assertEqual(kind, 'md')
        section, appendix = data['sections']
        self.assertEqual(section['syllabus'], '1.1')
        self.assertEqual(section['body'][-1], {'type': 'para', 'text': 'Concept material.'})
        self.assertEqual(section['must_know'], ['Revision point.'])
        self.assertEqual([c['id'] for c in section['cards']], ['ch1-s1-1'])
        self.assertEqual([c['id'] for c in appendix['cards']], ['ch1-s9-1'])
        self.assertEqual(appendix['cards'][0]['answer'], 'Answer 9')
        rows = import_notes.import_all(self.src, cards, self.out)
        self.assertEqual(json.loads((self.out / 'chapter1.json').read_text('utf-8')), data)
        self.assertEqual(json.loads((self.out / 'mapping.json').read_text('utf-8')), rows)
        self.assertEqual(rows[0], {'chapter': 1, 'kind': 'md', 'sections': 2,
                                   'cards': 2, 'orphan_cards': 1, 'syllabus': ['1.1']})

    def test_structured_word_wins_even_if_both_markdown_files_are_usable(self):
        markdown(self.src, 1)
        word(self.src, 1, (1, '1. Topic | 1.1'), (2, 'CORE ANSWER FRAME'), (0, 'Word point.'))
        cards = revisions(1)
        data, kind = import_notes.select_source(self.src, 1, cards)
        self.assertEqual(kind, 'docx')
        self.assertEqual(data['sections'][0]['must_know'], ['Word point.'])
        self.assertEqual(data['sections'][0]['cards'][0]['id'], 'ch1-s1-1')
        rows = import_notes.import_all(self.src, cards, self.out)
        self.assertEqual(rows[0]['kind'], 'docx')
        self.assertEqual(json.loads((self.out / 'chapter1.json').read_text('utf-8')), data)

    def test_empty_source_folder_preserves_every_output(self):
        before = self.snapshot()
        with self.assertRaises(ValueError):
            import_notes.import_all(self.src, [], self.out)
        self.assertEqual(self.snapshot(), before)

    def test_invalid_later_chapter_aborts_before_any_replacement_or_deletion(self):
        def empty_markdown(folder):
            teacher_file(folder, 20, 'ConceptNotes_Revised_20261026.md').touch()
            teacher_file(folder, 20, 'Revised_20261026.md').touch()

        cases = {
            'empty Word': lambda d: word(d, 20),
            'empty Markdown pair': empty_markdown,
            'headings and cards only': lambda d: word(d, 20, (1, '1. Topic | 20.1'), (2, 'Subtitle')),
            'headings only in Markdown': lambda d: markdown(d, 20, headings_only=True),
            'only concepts': lambda d: markdown(d, 20, revised=False),
            'only revision pack': lambda d: markdown(d, 20, concept=False),
        }
        before = self.snapshot()
        for name, prepare in cases.items():
            with self.subTest(case=name), tempfile.TemporaryDirectory(dir=self.src) as tmp:
                folder = Path(tmp)
                markdown(folder, 1)
                prepare(folder)
                with self.assertRaisesRegex(ValueError, 'chapter 20'):
                    import_notes.import_all(folder, revisions(20), self.out)
                self.assertEqual(self.snapshot(), before)

    def test_broken_word_cannot_silently_fall_back_to_usable_markdown(self):
        markdown(self.src, 1)
        markdown(self.src, 20)
        broken = teacher_file(self.src, 20, 'Revised_20261026.docx')
        before = self.snapshot()
        for content in (b'', b'not a Word document'):
            with self.subTest(size=len(content)):
                broken.write_bytes(content)
                with self.assertRaises(zipfile.BadZipFile):
                    import_notes.import_all(self.src, revisions(20), self.out)
                self.assertEqual(self.snapshot(), before)

    def test_single_docx_rejects_print_export_without_implicit_markdown_fallback(self):
        export = word(self.src, 1, (1, 'Printable chapter'), (0, 'Unstructured print layout.'))
        markdown(self.src, 1)
        cards = self.root / 'cards.json'
        cards.write_text(json.dumps(revisions(1)), 'utf-8')
        argv = ['import_notes.py', '--chapter', '1', '--docx', str(export),
                '--revisions', str(cards), '--out', str(self.out)]
        before = self.snapshot()
        stderr = io.StringIO()
        with patch.object(sys, 'argv', argv), redirect_stderr(stderr), self.assertRaises(SystemExit) as exc:
            import_notes.main()
        self.assertEqual(exc.exception.code, 2)
        self.assertIn('no usable teaching sections', stderr.getvalue())
        self.assertEqual(self.snapshot(), before)
