"""School-only teaching notes (pilot: Chapter 15).

Content is mark-scheme/textbook derived and lives outside the repo in
notes_data/ (gitignored, imported by tools/import_notes.py). Served
only through the authenticated school API; never bundled into the
guest build. cn (teacher rationale) is stripped for everyone here;
card answers are withheld until the student reveals after attempting
the self-check question.
"""
import asyncio
import json
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

ROOT = Path(__file__).resolve().parent
# A chapter is a few hundred KB of text; anything far larger is a bad
# deploy, and reading it whole would stall the request (503 instead).
MAX_BYTES = 16 * 1024 * 1024


def data_dir():
    return Path(os.environ.get('NOTES_DATA_DIR', ROOT / 'notes_data'))


def _validate(data, chapter):
    """Check the shape consumed by TopicNotes and the shared reveal ID space."""
    def require(condition):
        if not condition:
            raise ValueError('invalid notes data')

    def text(value):
        # Lone surrogates from JSON escapes pass isinstance but explode
        # when the response is encoded; treat them as corrupt data (503).
        if not isinstance(value, str):
            return False
        try:
            value.encode('utf-8')
        except UnicodeEncodeError:
            return False
        return True

    def strings(values):
        return isinstance(values, list) and all(text(v) for v in values)

    def fields(row, required, optional=()):
        require(isinstance(row, dict))
        require(all(text(row.get(key)) for key in required))
        require(all(text(row.get(key, '')) for key in optional))

    require(isinstance(data, dict) and type(data.get('chapter')) is int
            and data['chapter'] == chapter)
    require(isinstance(data.get('sections'), list) and data['sections'])
    numbers, ids = set(), set()
    for section in data['sections']:
        fields(section, ('title', 'syllabus'), ('focus', 'exam_lock'))
        number = section.get('number')
        require(type(number) is int and 0 <= number < 2**53 and number not in numbers)
        numbers.add(number)
        require(strings(section.get('must_know')) and strings(section.get('examples')))
        for key in ('body', 'cards', 'checks'):
            require(isinstance(section.get(key), list))
        for block in section['body']:
            require(isinstance(block, dict))
            if block.get('type') == 'table':
                rows = block.get('rows')
                require(isinstance(rows, list) and all(strings(row) for row in rows))
            else:
                require(block.get('type') in ('heading', 'para'))
                fields(block, ('text',))
        # An appendix card can retain the number of its original section.
        # The UI keys attempts by ID across the entire chapter.
        for card in section['cards']:
            fields(card, ('id', 'title', 'teach', 'question', 'answer'), ('refs', 'example'))
            key = card['id']
            require(key.strip() and len(key) <= 120 and key not in ids)
            ids.add(key)
        for index, check in enumerate(section['checks'], 1):
            fields(check, ('question',), ('answer',))
            key = f'check-{number}-{index}'
            require(key not in ids)
            ids.add(key)


def load(chapter):
    """Parsed notes dict, None when the chapter is not imported, or
    ValueError when the deployed file is unreadable/corrupt (callers
    turn that into 503, not a 500 traceback or a misleading 404)."""
    path = data_dir() / f'chapter{chapter}.json'
    try:
        if path.stat().st_size > MAX_BYTES:
            raise ValueError('notes data unavailable')
        with path.open('rb') as handle:
            raw = handle.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError('notes data unavailable')
        data = json.loads(raw.decode('utf-8'))
        _validate(data, chapter)
    except FileNotFoundError:
        return None
    except (OSError, ValueError, RecursionError) as exc:
        raise ValueError('notes data unavailable') from exc
    return data


def public(data):
    """Student view: no cn, no card or retrieval-check answers."""
    # Strip recursively at every level, not just the known
    # section/card/check shape, so a future import shape cannot leak
    # teacher rationale or answers to students.
    # Iterative: a deeply nested import must not recursion-overflow.
    def shell(value):
        if isinstance(value, dict):
            return {key: None for key in value
                    if key not in ('cn', 'answer')}
        if isinstance(value, list):
            return [None] * len(value)
        return value

    root = shell(data)
    stack = [(data, root)]
    while stack:
        source, target = stack.pop()
        if isinstance(source, dict):
            for key, value in source.items():
                if key in ('cn', 'answer'):
                    continue
                target[key] = shell(value)
                if isinstance(value, (dict, list)):
                    stack.append((value, target[key]))
        elif isinstance(source, list):
            for index, value in enumerate(source):
                target[index] = shell(value)
                if isinstance(value, (dict, list)):
                    stack.append((value, target[index]))
    return root


def answer_for(data, card_id):
    """Answer for a card id, or a retrieval check addressed by
    position ('check-<section number>-<1-based index>', as built by
    notes.js; checks carry no stored id). None when unknown; a check
    with no model answer yet returns ''."""
    if not isinstance(card_id, str):
        return None
    sections = data.get('sections') if isinstance(data, dict) else None
    if not isinstance(sections, list):
        return None
    sections = [s for s in sections if isinstance(s, dict)]
    for section in sections:
        cards = section.get('cards')
        for card in cards if isinstance(cards, list) else []:
            if isinstance(card, dict) and card.get('id') == card_id:
                return card.get('answer')
    parts = card_id.split('-')
    if len(parts) == 3 and parts[0] == 'check':
        try:
            number, index = int(parts[1]), int(parts[2])
        except ValueError:
            return None
        for section in sections:
            if section.get('number') == number:
                checks = section.get('checks')
                if not isinstance(checks, list):
                    return None
                if 1 <= index <= len(checks) \
                        and isinstance(checks[index - 1], dict):
                    return checks[index - 1].get('answer', '')
                return None
    return None


class Reveal(BaseModel):
    model_config = ConfigDict(extra='forbid')
    card_id: str = Field(min_length=1, max_length=120)
    attempt: str = Field(min_length=1, max_length=4000)


def routes(principal, budget):
    router = APIRouter()

    @router.get('/v1/notes/{chapter}')
    async def notes(chapter: int, request: Request, who=Depends(principal)):
        await budget(request, who, 'notes', 60)
        try:
            # Reading/parsing/validating a whole chapter (and the public
            # deep-copy strip) must not serialise the event loop for the
            # whole class.
            data = await asyncio.to_thread(load, chapter)
        except ValueError:
            raise HTTPException(503, 'Notes temporarily unavailable')
        if data is None:
            raise HTTPException(404, 'No notes for this chapter yet')
        return await asyncio.to_thread(public, data)

    @router.post('/v1/notes/{chapter}/reveal')
    async def reveal(chapter: int, body: Reveal, request: Request,
                     who=Depends(principal)):
        if not body.attempt.strip():
            raise HTTPException(422, 'Attempt the question first')
        await budget(request, who, 'notes-reveal', 120)
        try:
            data = await asyncio.to_thread(load, chapter)
        except ValueError:
            raise HTTPException(503, 'Notes temporarily unavailable')
        if data is None:
            raise HTTPException(404, 'No notes for this chapter yet')
        answer = answer_for(data, body.card_id)
        if answer is None:
            raise HTTPException(404, 'Unknown card')
        return {'answer': answer}

    return router
