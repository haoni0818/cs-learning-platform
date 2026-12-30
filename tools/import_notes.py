#!/usr/bin/env python3
"""Import one chapter of Aaron's 9618 notes into school-only JSON.

Source stays on Aaron's machine (mark-scheme/textbook derived): the
output lands in notes_data/ which is gitignored and served only via
the authenticated school API. cn (teacher rationale) is kept in the
file for teacher use but stripped by the API for students; answers
are stored separately and revealed only after a self-check attempt.

Usage:
  python3 tools/import_notes.py --chapter 15 \
      --docx Chapter15_Teacher_Revised_20261026.docx \
      --revisions revision_master.json [--out notes_data]
"""
import argparse, json, re, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'


def docx_blocks(path):
    """Yield ('heading', level, text) / ('para', text) / ('table', rows)."""
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read('word/document.xml'))
        styles = {}
        try:
            for st in ET.fromstring(z.read('word/styles.xml')).findall(W + 'style'):
                name = st.find(W + 'name')
                if name is not None:
                    styles[st.get(W + 'styleId')] = name.get(W + 'val', '')
        except KeyError:
            pass
    body = root.find(W + 'body')
    for child in body:
        if child.tag == W + 'p':
            text = ''.join(t.text or '' for t in child.iter(W + 't')).strip()
            if not text:
                continue
            style = child.find(f'{W}pPr/{W}pStyle')
            raw = style.get(W + 'val', '') if style is not None else ''
            name = styles.get(raw, raw).replace(' ', '')
            m = re.match(r'heading(\d)', name, re.I)
            yield ('heading', int(m.group(1)), text) if m else ('para', text)
        elif child.tag == W + 'tbl':
            rows = []
            for tr in child.findall(W + 'tr'):
                rows.append(['Model answer' if ''.join(t.text or '' for t in tc.iter(W + 't')).strip().startswith('Teacher answer') else ''.join(t.text or '' for t in tc.iter(W + 't')).strip()
                             for tc in tr.findall(W + 'tc')])
            if rows:
                yield ('table', rows)


SECTION = re.compile(r'^(\d+)\.\s+(.+?)\s*\|\s*(\d+\.\d+)\s*$')
MARKERS = ('SYLLABUS FOCUS', 'CORE ANSWER FRAME', 'EXAM LOCK',
           '60-SECOND RETRIEVAL CHECK', 'WORKED EXAMPLE', 'RETRIEVAL CHECK')


def parse_chapter(docx_path, chapter, revisions):
    sections, current, mode = [], None, 'body'
    for block in docx_blocks(docx_path):
        if block[0] == 'heading' and block[1] == 1:
            m = SECTION.match(block[2])
            if m:
                current = {'number': int(m.group(1)), 'title': m.group(2),
                           'syllabus': m.group(3), 'focus': '', 'must_know': [],
                           'exam_lock': '', 'body': [], 'examples': [],
                           'checks': [], 'cards': []}
                sections.append(current)
                mode = 'body'
            else:
                current = None
            continue
        if current is None:
            continue
        if block[0] == 'heading':
            title = block[2]
            if 'WORKED EXAMPLE' in title:
                mode = 'example'
            elif 'RETRIEVAL CHECK' in title:
                mode = 'check'
            elif 'CORE ANSWER FRAME' in title:
                mode = 'must'
            else:
                mode = 'body'
                current['body'].append({'type': 'heading', 'text': title})
            continue
        if block[0] == 'table':
            current['body'].append({'type': 'table', 'rows': block[1]})
            continue
        text = block[1]
        marker = next((k for k in MARKERS if text.startswith(k)), None)
        if marker == 'SYLLABUS FOCUS':
            current['focus'] = text[len(marker):].strip()
        elif marker == 'CORE ANSWER FRAME':
            mode = 'must'
        elif marker == 'EXAM LOCK':
            current['exam_lock'] = text[len(marker):].strip()
        elif marker in ('60-SECOND RETRIEVAL CHECK', 'RETRIEVAL CHECK'):
            mode = 'check'
        elif marker == 'WORKED EXAMPLE':
            mode = 'example'
        elif mode == 'must':
            current['must_know'].append(text)
        elif mode == 'example':
            current['examples'].append(text)
        elif mode == 'check':
            if re.match(r'Q\d+\.', text):
                current['checks'].append({'question': text, 'answer': ''})
            elif text.startswith('Answer:'):
                pass  # student blank line; answer lives in teacher data
            elif current['checks']:
                current['checks'][-1]['question'] += ' ' + text
        else:
            current['body'].append({'type': 'para', 'text': text})
    for rev in revisions:
        if rev['chapter'] != chapter:
            continue
        target = next((s for s in sections if s['number'] == rev['section']), None)
        if target is None:
            continue
        target['cards'].append({
            'id': f"ch{chapter}-s{rev['section']}-{len(target['cards']) + 1}",
            'title': rev['title'], 'kind': rev['kind'], 'refs': rev['refs'],
            'teach': rev['teach'], 'example': rev['example'],
            'question': rev['question'], 'answer': rev['answer'],
            'cn': rev['cn']})
    return {'chapter': chapter, 'sections': sections,
            'review_status': 'teacher-confirmed revisions; audit in progress'}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chapter', type=int, required=True)
    ap.add_argument('--docx', required=True)
    ap.add_argument('--revisions', required=True)
    ap.add_argument('--out', default='notes_data')
    args = ap.parse_args()
    revisions = json.loads(Path(args.revisions).read_text('utf-8'))
    data = parse_chapter(args.docx, args.chapter, revisions)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    path = out / f'chapter{args.chapter}.json'
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), 'utf-8')
    cards = sum(len(s['cards']) for s in data['sections'])
    print(f"{path}: {len(data['sections'])} sections, {cards} revision cards")


if __name__ == '__main__':
    main()
