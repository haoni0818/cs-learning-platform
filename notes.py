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
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent


def data_dir():
    return Path(os.environ.get('NOTES_DATA_DIR', ROOT / 'notes_data'))


def load(chapter):
    path = data_dir() / f'chapter{chapter}.json'
    if not path.is_file():
        return None
    return json.loads(path.read_text('utf-8'))


def public(data):
    """Student view: no cn, no card answers."""
    out = copy.deepcopy(data)
    for section in out['sections']:
        for card in section['cards']:
            card.pop('cn', None)
            card.pop('answer', None)
    return out


class Reveal(BaseModel):
    card_id: str
    attempt: str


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
        for section in data['sections']:
            for card in section['cards']:
                if card['id'] == body.card_id:
                    return {'answer': card['answer']}
        raise HTTPException(404, 'Unknown card')

    return router
