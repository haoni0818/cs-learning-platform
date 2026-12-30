import json
import unittest
from pathlib import Path

import notes

ROOT = Path(__file__).resolve().parent.parent
SAMPLE = {'chapter': 15, 'sections': [{'number': 1, 'cards': [
    {'id': 'ch15-s1-1', 'title': 't', 'teach': 'x', 'question': 'q',
     'answer': 'secret', 'cn': '教师补讲'}]}]}


class NotesIsolation(unittest.TestCase):
    def test_public_strips_cn_and_answers(self):
        out = notes.public(SAMPLE)
        card = out['sections'][0]['cards'][0]
        self.assertNotIn('cn', card)
        self.assertNotIn('answer', card)
        self.assertEqual(SAMPLE['sections'][0]['cards'][0]['answer'], 'secret')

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
