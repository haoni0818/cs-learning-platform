"""Exercise the DOCX importer with synthetic Word paragraphs and tables."""
from io import BytesIO
import unittest
from xml.sax.saxutils import escape
from zipfile import ZipFile

from tools.import_notes import parse_chapter


def paragraph(text, level=None):
    style = f'<w:pPr><w:pStyle w:val="Heading{level}"/></w:pPr>' if level else ''
    return f'<w:p>{style}<w:r><w:t>{escape(text)}</w:t></w:r></w:p>'


def table(*rows):
    def row(values):
        cells = ''.join(f'<w:tc>{paragraph(value)}</w:tc>' for value in values)
        return f'<w:tr>{cells}</w:tr>'

    return '<w:tbl>' + ''.join(map(row, rows)) + '</w:tbl>'


def parse(*blocks):
    docx = BytesIO()
    namespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    with ZipFile(docx, 'w') as archive:
        archive.writestr('word/document.xml',
                         f'<w:document xmlns:w="{namespace}"><w:body>'
                         + ''.join(blocks) + '</w:body></w:document>')
    docx.seek(0)
    return parse_chapter(docx, 11, [])['sections']


class RetrievalImport(unittest.TestCase):
    def test_compound_syllabus_headings_keep_their_own_sections(self):
        sections = parse(
            paragraph('11. A | 13.2 + 20.2', 1), paragraph('First'),
            paragraph('12. B | 11.1–11.3; bridge 10.3', 1), paragraph('Second'),
            paragraph('13. C | 11.3; bridge 12', 1), paragraph('Third'),
        )
        self.assertEqual([(s['number'], s['title'], s['syllabus'], s['body'][0]['text'])
                          for s in sections], [
            (11, 'A', '13.2 + 20.2', 'First'),
            (12, 'B', '11.1–11.3; bridge 10.3', 'Second'),
            (13, 'C', '11.3; bridge 12', 'Third'),
        ])

    def test_table_rows_follow_existing_positional_checks_in_each_section(self):
        header = ('Question', 'Teacher answer')
        first, second = parse(
            paragraph('1. Files | 11.1', 1),
            paragraph('60-SECOND RETRIEVAL CHECK'),
            table(header, ('Table question A', 'Solution A'), ('Table question B', '')),
            paragraph('Q1. First prompt'), paragraph('Answer: First solution'),
            table(header, ('Table question C', 'Solution C')),
            paragraph('Q2. Second prompt'), paragraph('Answer: Second solution'),
            paragraph('2. Lists | 11.2', 1),
            paragraph('RETRIEVAL CHECK', 2),
            table(header, ('Different section', 'Separate solution')),
        )
        self.assertEqual(first['checks'], [
            {'question': 'Q1. First prompt', 'answer': 'First solution'},
            {'question': 'Q2. Second prompt', 'answer': 'Second solution'},
            {'question': 'Table question A', 'answer': 'Solution A'},
            {'question': 'Table question B', 'answer': ''},
            {'question': 'Table question C', 'answer': 'Solution C'},
        ])
        self.assertEqual(second['checks'], [
            {'question': 'Different section', 'answer': 'Separate solution'},
        ])
        self.assertEqual(first['body'], [])
        self.assertEqual(second['body'], [])

    def test_answers_are_separate_from_prompts_and_source_annotations(self):
        section, = parse(
            paragraph('1. Ranges | 11.1', 1), paragraph('RETRIEVAL CHECK'),
            paragraph('Q1. Smallest value? Answer: 0'),
            paragraph('SOURCE CHECK: draft wording'),
            paragraph('AUDIT EVIDENCE: staff annotation'),
            paragraph('Q2：Largest value? Answer：7'),
            paragraph('Q3) Give a reason.'), paragraph('Answer：Three bits'),
            paragraph('give eight possible values.'),
            paragraph('AUDIT EVIDENCE — appendix'),
            paragraph('SOURCE CHECK: reference only'),
        )
        self.assertEqual(section['checks'], [
            {'question': 'Q1. Smallest value?', 'answer': '0'},
            {'question': 'Q2：Largest value?', 'answer': '7'},
            {'question': 'Q3) Give a reason.', 'answer': 'Three bits give eight possible values.'},
        ])
        self.assertEqual(section['body'], [])

    def test_explanation_table_stays_in_the_teaching_body(self):
        rows = [['Index', 'Condition'], ['0', 'x < 4 & y > 1']]
        section, = parse(
            paragraph('1. Arrays | 11.1', 1), table(*rows),
            paragraph('RETRIEVAL CHECK'), paragraph('Q1. Index? Answer: 0'),
        )
        self.assertEqual(section['body'], [{'type': 'table', 'rows': rows}])
        self.assertEqual(section['checks'], [{'question': 'Q1. Index?', 'answer': '0'}])

    def test_only_headers_are_normalized_and_worked_examples_stay_readable(self):
        header = ('Question', 'Teacher answer / required keywords')
        section, = parse(
            paragraph('1. Topic | 11.2', 1), paragraph('Retrieval check', 2),
            table(header, ('Prompt', 'Teacher answer: Second')),
            paragraph('Worked example', 2), table(header, ('Example', 'Illustration')),
        )
        self.assertEqual(section['checks'], [
            {'question': 'Prompt', 'answer': 'Teacher answer: Second'}])
        self.assertEqual(section['body'][0]['rows'],
                         [['Question', 'Model answer'], ['Example', 'Illustration']])

    def test_ambiguous_answer_tables_stop_import(self):
        header = ('Question', 'Teacher answer')
        for rows in [
            [header],
            [('Prompt', 'Teacher answer'), ('Question A', 'Solution A')],
            [header, ('Missing second cell',)],
            [header, ('', 'Unmatched solution')],
            [header, ('Question A', 'Solution A', 'Unlabelled cell')],
        ]:
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                parse(paragraph('1. Files | 11.1', 1),
                      paragraph('RETRIEVAL CHECK'), table(*rows))
