"""School-only teaching notes (pilot: Chapter 15).

Content is mark-scheme/textbook derived and lives outside the repo in
notes_data/ (gitignored, imported by tools/import_notes.py). Served
only through the authenticated school API; never bundled into the
guest build. cn (teacher rationale) is stripped for everyone here;
card answers are withheld until the student reveals after attempting
the self-check question.
"""
import copy
import json
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

ROOT = Path(__file__).resolve().parent


def data_dir():
    return Path(os.environ.get('NOTES_DATA_DIR', ROOT / 'notes_data'))


def load(chapter):
    path = data_dir() / f'chapter{chapter}.json'
    if not path.is_file():
        return None
    return json.loads(path.read_text('utf-8'))


def public(data):
    """Student view: no cn, no card or retrieval-check answers."""
    out = copy.deepcopy(data)
    for section in out.get('sections', []):
        # Strip at every level, not just cards, so a future import shape
        # cannot leak teacher rationale or answers to students.
        section.pop('cn', None)
        section.pop('answer', None)
        for card in section.get('cards', []):
            card.pop('cn', None)
            card.pop('answer', None)
        for check in section.get('checks', []):
            check.pop('cn', None)
            check.pop('answer', None)
    return out


def answer_for(data, card_id):
    """Answer for a card id, or a retrieval check addressed by
    position ('check-<section number>-<1-based index>', as built by
    notes.js; checks carry no stored id). None when unknown; a check
    with no model answer yet returns ''."""
    for section in data.get('sections', []):
        for card in section.get('cards', []):
            if card.get('id') == card_id:
                return card.get('answer')
    parts = card_id.split('-')
    if len(parts) == 3 and parts[0] == 'check':
        try:
            number, index = int(parts[1]), int(parts[2])
        except ValueError:
            return None
        for section in data.get('sections', []):
            if section.get('number') == number:
                checks = section.get('checks', [])
                if 1 <= index <= len(checks):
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
        data = load(chapter)
        if data is None:
            raise HTTPException(404, 'No notes for this chapter yet')
        return public(data)

    @router.post('/v1/notes/{chapter}/reveal')
    async def reveal(chapter: int, body: Reveal, request: Request,
                     who=Depends(principal)):
        if len(body.attempt.strip()) < 2:
            raise HTTPException(422, 'Attempt the question first')
        await budget(request, who, 'notes-reveal', 120)
        data = load(chapter)
        if data is None:
            raise HTTPException(404, 'No notes for this chapter yet')
        answer = answer_for(data, body.card_id)
        if answer is None:
            raise HTTPException(404, 'Unknown card')
        return {'answer': answer}

    return router
