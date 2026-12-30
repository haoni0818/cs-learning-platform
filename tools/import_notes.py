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
                rows.append([''.join(t.text or '' for t in tc.iter(W + 't')).strip()
                             for tc in tr.findall(W + 'tc')])
            if rows:
                yield ('table', rows)


SECTION = re.compile(
    r'^(\d+)\.\s+(.+?)\s*\|\s*(\d+\.\d+(?:\s*[–—+\-]\s*\d+\.\d+)*'
    r'(?:;\s*bridge\s+\d+(?:\.\d+)?)?)\s*$', re.I)
ANSWER_MARKER = re.compile(r'(?<!\S)(?:model |teacher )?answer\s*[:：]\s*', re.I)
STAFF_LINE = re.compile(
    r'^(?:AUDIT EVIDENCE\b|(?:SOURCE CHECK|MS TEACHING NOTE|SOURCE AND TEACHING NOTE|'
    r'Teacher note|教学核查)\s*[:：])', re.I)
MARKERS = ('SYLLABUS FOCUS', 'CORE ANSWER FRAME', 'EXAM LOCK',
           '60-SECOND RETRIEVAL CHECK', 'WORKED EXAMPLE', 'RETRIEVAL CHECK')


def retrieval_table(rows, mode, chapter, number):
    """Return self-checks for a labelled answer table in either source format."""
    header = [cell.casefold() for cell in rows[0]]
    paired = (len(header) == 2 and header[0] == 'question'
              and header[1].split(' / ', 1)[0] in ('model answer', 'teacher answer', 'answer'))
    in_check = mode in ('check', 'check-answer') and any('answer' in cell for cell in header)
    if mode == 'example' or not (paired or in_check):
        return None
    if not paired or len(rows) < 2 or any(len(row) != 2 or not row[0] for row in rows[1:]):
        raise ValueError(f'chapter {chapter}, section {number} has an ambiguous retrieval table')
    return [{'question': q, 'answer': a} for q, a in rows[1:]]


def parse_chapter(docx_path, chapter, revisions):
    sections, current, mode = [], None, 'body'
    table_checks = []
    for block in docx_blocks(docx_path):
        if block[0] == 'heading' and block[1] == 1:
            m = SECTION.match(block[2])
            if m:
                current = {'number': int(m.group(1)), 'title': m.group(2),
                           'syllabus': m.group(3), 'focus': '', 'must_know': [],
                           'exam_lock': '', 'body': [], 'examples': [],
                           'checks': [], 'cards': []}
                sections.append(current)
                table_checks.append([])
                mode = 'body'
            else:
                current = None
            continue
        if current is None:
            continue
        if block[0] == 'heading':
            title = block[2]
            if 'WORKED EXAMPLE' in title.upper():
                mode = 'example'
            elif 'RETRIEVAL CHECK' in title.upper():
                mode = 'check'
            elif 'CORE ANSWER FRAME' in title.upper():
                mode = 'must'
            else:
                mode = 'body'
                current['body'].append({'type': 'heading', 'text': title})
            continue
        if block[0] == 'table':
            rows = block[1]
            questions = retrieval_table(rows, mode, chapter, current['number'])
            if questions:
                table_checks[-1].extend(questions)
                mode = 'check'
            else:
                if len(rows[0]) > 1 and rows[0][1].casefold().startswith('teacher answer'):
                    rows[0][1] = 'Model answer'
                current['body'].append({'type': 'table', 'rows': rows})
            continue
        text = block[1]
        if STAFF_LINE.match(text):
            continue
        marker = next((k for k in MARKERS if text.upper().startswith(k)), None)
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
            if re.match(r'Q\d+[.):：]', text):
                current['checks'].append({'question': '', 'answer': ''})
                mode = 'check'
            if not current['checks']:
                continue
            check = current['checks'][-1]
            # The label can follow the question or start a new paragraph.
            if mode == 'check':
                parts = ANSWER_MARKER.split(text, maxsplit=1)
                check['question'] = (check['question'] + ' ' + parts[0]).strip()
                if len(parts) == 1:
                    continue
                mode = 'check-answer'
                text = parts[1]
            answer = text.strip()
            if not re.fullmatch(r'[_\s.\-]*', answer):
                check['answer'] = (check['answer'] + ' ' + answer).strip()
        else:
            current['body'].append({'type': 'para', 'text': text})
    # Existing paragraph checks use positional IDs. Append table rows
    # afterwards even when the table appears first in the source.
    for section, extra in zip(sections, table_checks):
        section['checks'].extend(extra)
    attach_cards(sections, chapter, revisions)
    return {'chapter': chapter, 'sections': sections,
            'review_status': 'teacher-confirmed revisions; audit in progress'}


def remove_printed_cards(sections, cards):
    """The print pack repeats each structured card as ordinary paragraphs.
    Strip a duplicate only after matching its title, prompt and contents.
    An outdated print copy needs review before publishing either answer.
    """
    def normalized(value):
        return ' '.join(clean_md(value).split())

    titles = {normalized(card['title']): card for card in cards}
    for section in sections:
        blocks = [b for b in section['body'] if not STAFF_LINE.match(b.get('text', ''))]
        keep = []
        i = 0
        while i < len(blocks):
            block = blocks[i]
            i += 1
            card = titles.get(normalized(block['text'])) if block['type'] == 'heading' else None
            if card is None:
                keep.append(block)
                continue
            # Stop at the print footer. A following paragraph may be
            # independent teaching content under the same heading.
            j, lesson, fields = i, [], {}
            while j < len(blocks) and blocks[j]['type'] == 'para':
                text = blocks[j]['text']
                j += 1
                marker = re.match(r'^(Example|Check|(?:(?:Model|Teacher) )?answer|MS references)\s*[:：]\s*(.*)$',
                                  text, re.I)
                if not marker:
                    lesson.append(text)
                    continue
                label = marker[1].lower()
                key = {'example': 'example', 'check': 'question', 'ms references': 'refs'}.get(
                    label, 'answer')
                if key in fields:
                    raise ValueError("Repeated field in a printed revision card")
                fields[key] = marker[2]
                if key == 'refs':
                    break
            if 'question' not in fields and 'answer' not in fields:
                keep.append(block)
                continue
            if 'question' not in fields or 'answer' not in fields:
                raise ValueError("Incomplete printed revision card")
            fields['teach'] = ' '.join(lesson)
            if any(normalized(card[key]) != normalized(value) for key, value in fields.items()):
                raise ValueError("Printed revision card differs from the revision master")
            i = j
        section['body'] = keep


def attach_cards(sections, chapter, revisions, by_syllabus=False):
    """Place revision cards; never drop one. Cards whose section number
    has no matching notes section (e.g. Ch11 section 12) land in an
    appendix section so the gap is visible instead of silent."""
    orphans = []
    cards = [r for r in revisions if r['chapter'] == chapter]
    remove_printed_cards(sections, cards)
    for rev in cards:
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
    if chapter == 1:
        for section in sections:
            if section['syllabus'] == '1.1':
                pair_shift_notes(section)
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


def pair_shift_notes(section):
    """Keep the approved arithmetic comparison beside the logical shift
    definition, even in older packs where it exists only on a mixed card.
    Only reuse student-facing teaching text, never a solution or rationale.
    Leave newer source explanations intact.
    """
    logical = re.compile(r'\blogical (?:right |left )?shifts?\b', re.I)
    arithmetic = re.compile(r'\b(?:(?:an|the) )?arithmetic (?:right |left )?shifts?\b', re.I)
    lines = [sentence for card in section['cards']
             for sentence in re.split(r'(?<=[.!?])\s+', card['teach'].strip())
             if arithmetic.match(sentence)]
    if not lines:
        return
    explanation = ' '.join(dict.fromkeys(lines))
    body = section['body']
    start = next((i for i, b in enumerate(body) if b['type'] == 'heading'
                  and logical.search(b['text'])), None)
    if start is None:
        return
    end = next((i for i in range(start + 1, len(body))
                if body[i]['type'] == 'heading'), len(body))
    if not any(arithmetic.search(str(block)) for block in body[start:end]):
        definition = next((i for i in range(start + 1, end)
                           if body[i]['type'] == 'para' and logical.search(body[i]['text'])), start)
        body[start]['text'] = logical.sub('Logical and arithmetic shifts', body[start]['text'], count=1)
        body.insert(definition + 1, {'type': 'para', 'text': explanation})
    must = section['must_know']
    if not any(arithmetic.search(line) for line in must):
        index = next((i for i, line in enumerate(must) if logical.search(line)), None)
        if index is not None:
            must.insert(index + 1, explanation)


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
    for section in sections:
        body = []
        mode = 'body'
        for block in section['body']:
            if block['type'] == 'heading':
                title = block['text'].upper()
                mode = ('example' if 'WORKED EXAMPLE' in title else
                        'check' if 'RETRIEVAL CHECK' in title else 'body')
            if block['type'] == 'table':
                questions = retrieval_table(block['rows'], mode, chapter, section['number'])
                if questions:
                    section['checks'].extend(questions)
                    continue
            body.append(block)
        section['body'] = body
    attach_cards(sections, chapter, revisions, by_syllabus=True)
    return {'chapter': chapter, 'sections': sections,
            'review_status': 'teacher-confirmed revisions; audit in progress'}


def has_teaching_content(data):
    """Headings, an empty 'Must know' section and revision cards alone
    do not establish that we recognised the source document."""
    return any(s['must_know'] or s['examples'] or s['checks']
               or any(b['type'] != 'heading' for b in s['body'])
               for s in data['sections'])


def select_source(src, chapter, revisions):
    """Prefer a structured Word chapter. A print export of the revision
    pack can share its filename without having any teaching sections.
    Only fall back after a successful parse, never on a failed read."""
    stem = f'Chapter{chapter:02d}_Teacher_'
    docx = src / (stem + 'Revised_20261026.docx')
    concept = src / (stem + 'ConceptNotes_Revised_20261026.md')
    revised = src / (stem + 'Revised_20261026.md')
    if docx.is_file():
        data = parse_chapter(docx, chapter, revisions)
        if has_teaching_content(data):
            return data, 'docx'
    elif not concept.is_file() and not revised.is_file():
        return None, 'missing'
    if concept.is_file() and revised.is_file():
        data = parse_md_chapter(concept, revised, chapter, revisions)
        if has_teaching_content(data):
            return data, 'md'
    raise ValueError(f'chapter {chapter} has no usable teaching sections. '
                     'Check the Word template or supply both Markdown files. '
                     'Refusing to overwrite the existing import.')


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
        data, kind = select_source(src, chapter, revisions)
        if data is None:
            deletes.append(out / f'chapter{chapter}.json')
            rows.append({'chapter': chapter, 'kind': 'missing', 'sections': 0,
                         'cards': 0, 'orphan_cards': 0})
            continue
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
    if not has_teaching_content(data):
        ap.error(f'chapter {args.chapter} has no usable teaching sections. '
                 'Use --all with the source folder for Markdown chapters. '
                 'Refusing to overwrite the existing import.')
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    path = out / f'chapter{args.chapter}.json'
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), 'utf-8')
    cards = sum(len(s['cards']) for s in data['sections'])
    print(f"{path}: {len(data['sections'])} sections, {cards} revision cards")


if __name__ == '__main__':
    main()
