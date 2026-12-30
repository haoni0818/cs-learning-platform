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
        elif mode in ('check', 'check-answer'):
            if re.match(r'Q\d+[.):]', text):
                current['checks'].append({'question': text, 'answer': ''})
                mode = 'check'
            elif current['checks']:
                # A model answer may start on the line after the label.
                # Keep all its paragraphs private, skipping writing lines.
                if text.startswith('Answer:'):
                    mode = 'check-answer'
                    text = text[len('Answer:'):].strip()
                key = 'answer' if mode == 'check-answer' else 'question'
                if key == 'answer' and re.fullmatch(r'[_\s.\-]*', text):
                    continue
                check = current['checks'][-1]
                check[key] = (check[key] + ' ' + text).strip()
        else:
            current['body'].append({'type': 'para', 'text': text})
    attach_cards(sections, chapter, revisions)
    return {'chapter': chapter, 'sections': sections,
            'review_status': 'teacher-confirmed revisions; audit in progress'}


def attach_cards(sections, chapter, revisions, by_syllabus=False):
    """Place revision cards; never drop one. Cards whose section number
    has no matching notes section (e.g. Ch11 section 12) land in an
    appendix section so the gap is visible instead of silent."""
    orphans = []
    for rev in revisions:
        if rev['chapter'] != chapter:
            continue
        if by_syllabus:
            target = next((s for s in sections
                           if s['syllabus'] == f"{chapter}.{rev['section']}"), None)
        else:
            target = next((s for s in sections if s['number'] == rev['section']), None)
        if target is None:
            orphans.append(rev)
            continue
        target['cards'].append(card_of(chapter, rev, len(target['cards']) + 1))
    if orphans:
        appendix = {'number': max((s['number'] for s in sections), default=0) + 1,
                    'title': 'Watch-out cards (no matching notes section yet)',
                    'syllabus': '', 'focus': '', 'must_know': [],
                    'exam_lock': '', 'body': [], 'examples': [],
                    'checks': [], 'cards': []}
        for rev in orphans:
            appendix['cards'].append(card_of(chapter, rev, len(appendix['cards']) + 1))
        sections.append(appendix)
    return len(orphans)


def card_of(chapter, rev, n):
    return {'id': f"ch{chapter}-s{rev['section']}-{n}",
            'title': rev['title'], 'kind': rev['kind'], 'refs': rev['refs'],
            'teach': rev['teach'], 'example': rev['example'],
            'question': rev['question'], 'answer': rev['answer'],
            'cn': rev['cn']}


def md_blocks(text):
    """Yield ('heading', level, text) / ('para', text) / ('table', rows)
    from markdown, mirroring docx_blocks. Bullets become paras."""
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        i += 1
        if not line.strip() or line.strip() == '---':
            continue
        m = re.match(r'(#{1,4})\s+(.*)', line)
        if m:
            yield ('heading', len(m.group(1)), clean_md(m.group(2)))
            continue
        if line.lstrip().startswith('|'):
            rows = []
            while line.lstrip().startswith('|'):
                cells = [clean_md(c) for c in line.strip().strip('|').split('|')]
                if not all(re.fullmatch(r':?-{2,}:?', c or '-') for c in cells):
                    rows.append(cells)
                if i >= len(lines):
                    break
                line = lines[i].rstrip()
                if not line.lstrip().startswith('|'):
                    break
                i += 1
            if rows:
                yield ('table', rows)
            continue
        yield ('para', clean_md(re.sub(r'^\s*[-*]\s+', '', line)))


def clean_md(text):
    text = re.sub(r'\*\*(.+?)\*\*', r'\1', text)
    text = re.sub(r'`([^`]+)`', r'\1', text)
    return re.sub(r'^>\s*', '', text.strip())


SYLLABUS_HEADING = re.compile(r'^(\d+)\.(\d+)\s+(.+)$')


def parse_md_chapter(concept_path, revised_path, chapter, revisions):
    """Markdown chapters (Ch1-8, 18-20): ConceptNotes give the teaching
    body sectioned by syllabus heading (## x.y) where present, else by
    numbered ## headings; the Revised pack's must-know bullets fill
    must_know for the matching syllabus section, and its remaining
    parts (written questions / past papers / mark-losers) become
    trailing sections so nothing is lost."""
    sections, current = [], None

    def new_section(title, syllabus=''):
        section = {'number': len(sections) + 1, 'title': title,
                   'syllabus': syllabus, 'focus': '', 'must_know': [],
                   'exam_lock': '', 'body': [], 'examples': [],
                   'checks': [], 'cards': []}
        sections.append(section)
        return section

    for block in md_blocks(Path(concept_path).read_text('utf-8')):
        if block[0] == 'heading' and block[1] == 1:
            continue
        if block[0] == 'heading' and block[1] == 2:
            m = SYLLABUS_HEADING.match(block[2])
            if m and int(m.group(1)) == chapter:
                current = new_section(m.group(3), f'{chapter}.{m.group(2)}')
            elif re.match(r'\d+\.\s', block[2]) or 'Source linked' in block[2]:
                current = new_section(re.sub(r'^\d+\.\s+', '', block[2]))
            else:
                current = None  # front matter / summary scaffolding
            continue
        if current is None:
            continue
        if block[0] == 'heading':
            current['body'].append({'type': 'heading', 'text': block[2]})
        elif block[0] == 'table':
            current['body'].append({'type': 'table', 'rows': block[1]})
        elif block[1]:
            current['body'].append({'type': 'para', 'text': block[1]})
    # Must-know bullets from the Revised pack, keyed by ### x.y where
    # present; otherwise they collect into the first section.
    must_target = sections[0] if sections else new_section('Must know')
    in_must = False
    for block in md_blocks(Path(revised_path).read_text('utf-8')):
        if block[0] == 'heading' and block[1] == 2:
            in_must = '必背' in block[2]
            if not in_must and ('常考' in block[2] or '真题' in block[2]
                                or '失分' in block[2]):
                must_target = new_section(block[2])
                in_must = 'collect'
            continue
        if block[0] == 'heading' and block[1] == 3 and in_must is True:
            m = SYLLABUS_HEADING.match(block[2])
            if m:
                hit = next((s for s in sections
                            if s['syllabus'] == f'{chapter}.{m.group(2)}'), None)
                must_target = hit  # unmatched: drop rather than misfile
            continue
        if in_must is True and must_target and block[0] == 'para' and block[1]:
            must_target['must_know'].append(block[1])
        elif in_must == 'collect':
            if block[0] == 'heading':
                must_target['body'].append({'type': 'heading', 'text': block[2]})
            elif block[0] == 'table':
                must_target['body'].append({'type': 'table', 'rows': block[1]})
            elif block[1]:
                must_target['body'].append({'type': 'para', 'text': block[1]})
    attach_cards(sections, chapter, revisions, by_syllabus=True)
    return {'chapter': chapter, 'sections': sections,
            'review_status': 'teacher-confirmed revisions; audit in progress'}


def import_all(src, revisions, out):
    """Import Ch1-20 from Aaron's notes folder; return coverage rows.

    A wrong --src must never delete the existing import: validate the
    source folder and parse everything before touching `out`, so a bad
    path or a broken chapter leaves the previous JSON untouched.
    """
    src, out = Path(src), Path(out)
    if not src.is_dir():
        raise ValueError(f'notes source folder not found: {src}')
    rows, writes, deletes = [], {}, []
    for chapter in range(1, 21):
        docx = src / f'Chapter{chapter:02d}_Teacher_Revised_20261026.docx'
        concept = src / f'Chapter{chapter:02d}_Teacher_ConceptNotes_Revised_20261026.md'
        revised = src / f'Chapter{chapter:02d}_Teacher_Revised_20261026.md'
        if docx.is_file():
            data, kind = parse_chapter(docx, chapter, revisions), 'docx'
        elif concept.is_file() and revised.is_file():
            data, kind = parse_md_chapter(concept, revised, chapter, revisions), 'md'
        else:
            deletes.append(out / f'chapter{chapter}.json')
            rows.append({'chapter': chapter, 'kind': 'missing', 'sections': 0,
                         'cards': 0, 'orphan_cards': 0})
            continue
        if not data['sections']:
            raise ValueError(f'chapter {chapter} parsed to zero sections; '
                             'refusing to overwrite the existing import')
        writes[out / f'chapter{chapter}.json'] = json.dumps(
            data, ensure_ascii=False, indent=1)
        cards = sum(len(s['cards']) for s in data['sections'])
        orphans = sum(len(s['cards']) for s in data['sections']
                      if 'no matching' in s['title'])
        rows.append({'chapter': chapter, 'kind': kind,
                     'sections': len(data['sections']), 'cards': cards,
                     'orphan_cards': orphans,
                     'syllabus': sorted({s['syllabus'] for s in data['sections']
                                         if s['syllabus']})})
    if not writes:
        raise ValueError(f'no chapter sources found in {src}; '
                         'refusing to delete the existing import')
    out.mkdir(parents=True, exist_ok=True)
    for path, text in writes.items():
        path.write_text(text, 'utf-8')
    for path in deletes:
        path.unlink(missing_ok=True)
    (out / 'mapping.json').write_text(
        json.dumps(rows, ensure_ascii=False, indent=1), 'utf-8')
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chapter', type=int, choices=range(1,21), metavar='1-20')
    ap.add_argument('--docx')
    ap.add_argument('--all', action='store_true', help='import Ch1-20')
    ap.add_argument('--src', help='notes folder for --all')
    ap.add_argument('--revisions', required=True)
    ap.add_argument('--out', default='notes_data')
    args = ap.parse_args()
    if args.all and not args.src:
        ap.error('--src is required with --all')
    if not args.all and (args.chapter is None or not args.docx):
        ap.error('--chapter and --docx are required unless --all is given')
    revisions = json.loads(Path(args.revisions).read_text('utf-8'))
    if args.all:
        for row in import_all(args.src, revisions, args.out):
            print(f"ch{row['chapter']:02d} {row['kind']}: {row['sections']} sections, "
                  f"{row['cards']} cards ({row['orphan_cards']} orphan)")
        return
    data = parse_chapter(args.docx, args.chapter, revisions)
    if not data['sections']:
        ap.error(f'chapter {args.chapter} parsed to zero sections; '
                 'refusing to overwrite the existing import')
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    path = out / f'chapter{args.chapter}.json'
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), 'utf-8')
    cards = sum(len(s['cards']) for s in data['sections'])
    print(f"{path}: {len(data['sections'])} sections, {cards} revision cards")


if __name__ == '__main__':
    main()
