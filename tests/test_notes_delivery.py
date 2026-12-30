"""Synthetic chapter delivery through the authenticated notes routes."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

try:
    import httpx
    from fastapi import FastAPI
except ImportError:  # Minimal CI jobs omit the school API dependencies.
    FastAPI = None


def chapter():
    return {'chapter': 15, 'sections': [{
        'number': 1, 'title': 'Logic', 'syllabus': '15.2',
        'must_know': ['Know the symbols.'], 'examples': ['A worked example.'],
        'body': [{'type': 'heading', 'text': 'Gates'},
                 {'type': 'para', 'text': 'Compare inputs.'},
                 {'type': 'table', 'rows': [['Input', 'Output'], ['0', '1']]}],
        'cards': [], 'checks': [{'question': 'Q1?', 'answer': 'check solution'},
                                {'question': 'Q2?'}, {'question': 'Q3?', 'answer': ''}],
    }, {
        'number': 2, 'title': 'Appendix', 'syllabus': '', 'must_know': [],
        'examples': [], 'body': [], 'checks': [],
        'cards': [{'id': 'ch15-s9-1', 'title': 'Watch out', 'teach': 'A reminder.',
                   'question': 'What changed?', 'answer': 'card solution', 'cn': 'staff note'}],
    }]}


@unittest.skipUnless(FastAPI, 'Requires FastAPI and httpx')
class NotesDelivery(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        import notes

        async def budget(*args):
            pass

        async def principal():
            return {'role': 'student'}

        directory = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(notes, 'data_dir', return_value=directory))
        self.path = directory / 'chapter15.json'
        self.path.write_text(json.dumps(chapter()), encoding='utf-8')
        app = FastAPI()
        app.include_router(notes.routes(principal, budget))
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url='http://localhost', trust_env=False))

    async def reveal(self, card_id='ch15-s9-1', attempt='0'):
        return await self.client.post('/v1/notes/15/reveal',
                                      json={'card_id': card_id, 'attempt': attempt})

    async def test_only_the_requested_answer_is_revealed_after_an_attempt(self):
        page = await self.client.get('/v1/notes/15')
        self.assertEqual(page.status_code, 200)
        self.assertEqual(page.json()['sections'][0]['body'][2]['rows'][1], ['0', '1'])
        for private in ('staff note', 'card solution', 'check solution', '"answer"'):
            self.assertNotIn(private, page.text)
        self.assertEqual((await self.reveal(attempt='  ')).status_code, 422)
        self.assertEqual((await self.reveal('check-1-4')).status_code, 404)
        for key, answer in [('ch15-s9-1', 'card solution'), ('check-1-1', 'check solution'),
                            ('check-1-2', ''), ('check-1-3', '')]:
            response = await self.reveal(key)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), {'answer': answer})

    async def assert_unavailable(self):
        for response in (await self.client.get('/v1/notes/15'), await self.reveal(),
                         await self.reveal('check-1-1')):
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.json(), {'detail': 'Notes temporarily unavailable'})

    async def test_missing_chapter_is_distinct_from_failed_read_or_parse(self):
        with patch.object(Path, 'open', side_effect=PermissionError()):
            await self.assert_unavailable()
        self.path.write_text('{broken', encoding='utf-8')
        await self.assert_unavailable()
        self.path.unlink()
        self.assertEqual((await self.client.get('/v1/notes/15')).status_code, 404)
        self.assertEqual((await self.reveal()).status_code, 404)

    async def test_valid_chapter_at_and_over_size_limit(self):
        import notes

        with patch.object(notes, 'MAX_BYTES', self.path.stat().st_size):
            self.assertEqual((await self.client.get('/v1/notes/15')).status_code, 200)
            self.assertEqual((await self.reveal()).status_code, 200)
            # Trailing whitespace keeps the JSON valid and exceeds the cap by one byte.
            with self.path.open('ab') as handle:
                handle.write(b' ')
            await self.assert_unavailable()

    async def test_invalid_sections_and_ambiguous_reveal_ids_fail_closed(self):
        for path, value in [
            (('chapter',), 16),
            (('sections',), []),
            (('sections', 0, 'must_know'), [None]),
            (('sections', 0, 'body', 2, 'rows'), ['not a row']),
            (('sections', 0, 'checks'), [None]),
            (('sections', 1, 'number'), 1),
            (('sections', 1, 'cards', 0, 'id'), 'check-1-1'),
            (('sections', 1, 'cards', 0, 'id'), 'a' * 121),
            (('sections', 0, 'cards'), chapter()['sections'][1]['cards']),
            (('sections', 1, 'cards', 0, 'answer'), {'cn': 'staff note'}),
            (('sections', 0, 'checks', 0, 'answer'), [{'cn': 'staff note'}]),
        ]:
            with self.subTest(path=path, value=value):
                data = dest = chapter()
                for key in path[:-1]:
                    dest = dest[key]
                dest[path[-1]] = value
                self.path.write_text(json.dumps(data), encoding='utf-8')
                await self.assert_unavailable()
