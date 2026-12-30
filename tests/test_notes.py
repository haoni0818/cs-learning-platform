import json
import unittest
from pathlib import Path

import notes

ROOT = Path(__file__).resolve().parent.parent
SAMPLE = {'chapter': 15, 'sections': [{'number': 1, 'cards': [
    {'id': 'ch15-s1-1', 'title': 't', 'teach': 'x', 'question': 'q',
     'answer': 'secret', 'cn': '教师补讲'}],
    'checks': [{'question': 'Q1. retrieval?', 'answer': 'check secret'},
               {'question': 'Q2. no answer yet?', 'answer': ''}]}]}


class NotesIsolation(unittest.TestCase):
    def test_reveal_allows_one_character_but_not_whitespace(self):
        import asyncio
        from unittest.mock import AsyncMock, patch
        router = notes.routes(lambda: None, AsyncMock())
        reveal = next(route.endpoint for route in router.routes if route.name == 'reveal')
        with patch.object(notes, 'load', return_value=SAMPLE):
            for card_id, attempt in [('ch15-s1-1', ' A '), ('check-1-1', '0')]:
                body = notes.Reveal(card_id=card_id, attempt=attempt)
                result = asyncio.run(reveal(15, body, None, None))
                self.assertEqual(result['answer'], notes.answer_for(SAMPLE, card_id))
            with self.assertRaises(notes.HTTPException) as error:
                asyncio.run(reveal(15, notes.Reveal(card_id='check-1-1', attempt=' \t'), None, None))
            self.assertEqual(error.exception.status_code, 422)

    def test_public_strips_cn_and_answers(self):
        out = notes.public(SAMPLE)
        card = out['sections'][0]['cards'][0]
        self.assertNotIn('cn', card)
        self.assertNotIn('answer', card)
        self.assertEqual(SAMPLE['sections'][0]['cards'][0]['answer'], 'secret')

    def test_public_strips_check_answers_and_reveal_resolves_them(self):
        out = notes.public(SAMPLE)
        self.assertNotIn('answer', out['sections'][0]['checks'][0])
        self.assertEqual(SAMPLE['sections'][0]['checks'][0]['answer'],
                         'check secret')
        self.assertEqual(notes.answer_for(SAMPLE, 'ch15-s1-1'), 'secret')
        self.assertEqual(notes.answer_for(SAMPLE, 'check-1-1'), 'check secret')
        self.assertEqual(notes.answer_for(SAMPLE, 'check-1-2'), '')
        self.assertIsNone(notes.answer_for(SAMPLE, 'check-1-3'))
        self.assertIsNone(notes.answer_for(SAMPLE, 'check-x-1'))
        self.assertIsNone(notes.answer_for(SAMPLE, 'nope'))

    def test_notes_data_gitignored(self):
        self.assertIn('notes_data/', (ROOT / '.gitignore').read_text('utf-8'))

    def test_guest_build_has_no_notes(self):
        guest = ROOT / 'deploy' / 'vercel'
        for path in guest.rglob('*'):
            if path.is_file() and path.suffix in ('.js', '.html', '.json'):
                text = path.read_text('utf-8', 'ignore')
                self.assertNotIn('/v1/notes', text, str(path))
                self.assertNotIn('TopicNotes', text, str(path))


if __name__ == '__main__':
    unittest.main()


class Importer(unittest.TestCase):
    def test_md_chapter_and_orphan_cards(self):
        import sys, tempfile
        sys.path.insert(0, str(ROOT / 'tools'))
        import import_notes
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp)
            (src / 'Chapter01_Teacher_ConceptNotes_Revised_20261026.md').write_text(
                '# Ch1\n## 1.1 Data\nBody text.\n| A | B |\n|---|---|\n| 1 | 2 |\n', 'utf-8')
            (src / 'Chapter01_Teacher_Revised_20261026.md').write_text(
                '# Ch1\n## 1. 必背规律卡\n### 1.1 Data\n- ⭐ **Bit** — one digit\n', 'utf-8')
            revs = [{'chapter': 1, 'section': 1, 'title': 't', 'kind': 'k',
                     'refs': 'r', 'teach': 'x', 'example': 'e',
                     'question': 'q', 'answer': 'a', 'cn': 'c'},
                    {'chapter': 1, 'section': 9, 'title': 'orphan', 'kind': 'k',
                     'refs': 'r', 'teach': 'x', 'example': 'e',
                     'question': 'q', 'answer': 'a', 'cn': 'c'}]
            rows = import_notes.import_all(src, revs, src / 'out')
            row = rows[0]
            self.assertEqual((row['kind'], row['cards'], row['orphan_cards']),
                             ('md', 2, 1))
            data = json.loads((src / 'out' / 'chapter1.json').read_text('utf-8'))
            self.assertEqual(data['sections'][0]['must_know'],
                             ['⭐ Bit — one digit'])
            self.assertEqual(data['sections'][0]['cards'][0]['id'], 'ch1-s1-1')

    def test_docx_retrieval_answers_captured_blank_stays_empty(self):
        import sys, tempfile, zipfile
        sys.path.insert(0, str(ROOT / 'tools'))
        import import_notes
        w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
        para = lambda text, style='': (
            f'<w:p>{f"<w:pPr><w:pStyle w:val={chr(34)}{style}{chr(34)}/></w:pPr>" if style else ""}'
            f'<w:r><w:t>{text}</w:t></w:r></w:p>')
        body = ''.join([
            para('1. Boolean algebra | 15.2', 'Heading1'),
            para('60-SECOND RETRIEVAL CHECK'),
            para('Q1. Simplify A + A.B'),
            para('Answer: A, by absorption'),
            para('because A covers A.B.'),
            para('Q2. State De Morgan'),
            para('Answer: ________________'),
            para('__________'),
            para('Q3. Simplify A + A'),
            para('Answer:'),
            para(''),
            para('__________'),
            para('A'),
            para('by idempotence.'),
            para('Q4) Output when A is false?'),
            para('Answer:'),
            para('0'),
            para('WORKED EXAMPLE'),
            para('Another example.'),
        ])
        with tempfile.TemporaryDirectory() as tmp:
            docx = Path(tmp) / 'ch15.docx'
            with zipfile.ZipFile(docx, 'w') as z:
                z.writestr('word/document.xml',
                           f'<w:document xmlns:w="{w}"><w:body>{body}</w:body></w:document>')
                z.writestr('word/styles.xml',
                           f'<w:styles xmlns:w="{w}"><w:style w:styleId="Heading1">'
                           '<w:name w:val="heading 1"/></w:style></w:styles>')
            data = import_notes.parse_chapter(docx, 15, [])
        checks = data['sections'][0]['checks']
        self.assertEqual(checks[0]['answer'],
                         'A, by absorption because A covers A.B.')
        self.assertEqual(checks[1]['answer'], '')
        self.assertEqual(notes.answer_for(data, 'check-1-3'), 'A by idempotence.')
        self.assertEqual(notes.answer_for(data, 'check-1-4'), '0')
        self.assertEqual(data['sections'][0]['examples'], ['Another example.'])
        self.assertNotIn('idempotence', json.dumps(notes.public(data)))
