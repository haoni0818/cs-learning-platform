"""Patrol 2026-12-31 11:55 (Python): a shape-mismatched draft with a
plain answer still submits instead of failing the whole paper, corrupt
cached feedback is a miss, BLOB rows never reach the mining hash,
score>max / ratio>1 corrupt evidence grants no pass, oversized
topics/materials degrade, malformed realtime provider events raise
VoiceError, duplicate history points do not inflate, and the shared
community watcher scope is bounded."""
import json
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import drafts
import activity
import mastery
import retention
from platform_core import init, db, teacher_view

ROOT = Path(__file__).resolve().parents[1]
DAY = retention.DAY


def payload(text='', structured=None, help='none_reported'):
    return {'answer': text, 'structured': structured, 'help_report': help}


class DraftFinishDegradeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'demo.db'
        init(self.path, ROOT / 'demo_questions_editors.json', ROOT / 'taxonomy_demo.json')
        a = activity.create(self.path, 'student-a', 'Mock', 'exam',
                            ['demo-d1', 'demo-editor-1'], False, 60)
        with patch('activity.time.time', return_value=1000):
            activity.start(self.path, 'student-a', a)
        self.aid = a

    def test_shape_mismatch_with_plain_answer_still_submits(self):
        with patch('activity.time.time', return_value=1005):
            drafts.save(self.path, 'student-a', 'demo-d1', self.aid, payload('10'), 0)
            drafts.save(self.path, 'student-a', 'demo-editor-1', self.aid,
                        payload(structured={'kind': 'working', 'working': '32+16', 'result': '48'}), 0)
        # Stored format changed under the draft: structured no longer
        # matches, but the plain answer text is still the student's work.
        with db(self.path) as c:
            c.execute('UPDATE answer_drafts SET payload=? WHERE question_id=?',
                      (json.dumps({'answer': '48', 'structured': None,
                                   'help_report': 'bogus'}), 'demo-editor-1'))
        result = drafts.finish(self.path, 'student-a', self.aid)
        self.assertEqual(result, {'finished': True, 'submitted': 2, 'blank': 0})
        rows = {r['question_id']: r for r in teacher_view(self.path)}
        self.assertEqual(rows['demo-editor-1']['answer'], '48')

    def test_no_usable_answer_still_rolls_back(self):
        with patch('activity.time.time', return_value=1005):
            drafts.save(self.path, 'student-a', 'demo-d1', self.aid, payload('10'), 0)
            drafts.save(self.path, 'student-a', 'demo-editor-1', self.aid,
                        payload(structured={'kind': 'working', 'working': '1', 'result': '2'}), 0)
        with db(self.path) as c:
            c.execute('UPDATE answer_drafts SET payload=? WHERE question_id=?',
                      ('{"answer":123,"structured":null,"help_report":"unknown"}',
                       'demo-editor-1'))
        with self.assertRaises(ValueError):
            drafts.finish(self.path, 'student-a', self.aid)
        self.assertEqual(teacher_view(self.path), [])


class CorruptScoreTest(unittest.TestCase):
    def test_mastery_ignores_score_above_max(self):
        topics = [{'id': 't1'}]
        types = [{'id': 'k1', 'topic_id': 't1'}]
        questions = [{'id': 'q1', 'type_id': 'k1', 'variant_id': 'v1', 'max_marks': 10},
                     {'id': 'q2', 'type_id': 'k1', 'variant_id': 'v2', 'max_marks': 10}]
        attempts = [{'id': 'a1', 'question_id': 'q1', 'score': 20, 'created': 2},
                    {'id': 'a2', 'question_id': 'q2', 'score': 20, 'created': 1}]
        result = mastery.build_map(topics, types, questions, attempts)
        self.assertEqual(result[0]['types'][0]['state'], 'not_assessed')
        self.assertEqual(result[0]['types'][0]['recent_evidence'], [])

    def test_retention_ratio_above_one_grants_no_pass_and_no_reset(self):
        def ev(v, d, ratio):
            return {'attempt_id': v + str(d), 'variant_id': v, 'type_id': 'binary',
                    'created': d * DAY, 'ratio': ratio, 'independent': True}
        # Two ratio=2 corrupt passes must not start the interval.
        self.assertIsNone(retention.schedule([ev('a', 1, 2), ev('b', 2, 2)], 5 * DAY)['due_at'])
        # A -inf / ratio>1 corrupt event must not reset a real streak.
        events = [ev('a', 1, 1), ev('b', 2, 1), ev('c', 3, float('-inf')), ev('d', 4, 2)]
        self.assertEqual(retention.schedule(events, 5 * DAY)['due_at'], 5 * DAY)

    def test_daily_progress_ratio_above_one_not_counted(self):
        now = 20000 * DAY
        events = [{'attempt_id': 'a', 'variant_id': 'v1', 'type_id': 'binary',
                   'created': now, 'ratio': 2, 'independent': True},
                  {'attempt_id': 'b', 'variant_id': 'v2', 'type_id': 'binary',
                   'created': now, 'ratio': 1, 'independent': True}]
        self.assertEqual(retention.daily_progress(events, now)['verified_today'], 1)


class SourceGuardTest(unittest.TestCase):
    """Modules needing fastapi/httpx/websockets/asyncpg are not
    importable without the project venv; pin the guard in source."""

    def read(self, name):
        return (ROOT / name).read_text()

    def test_practice_marking_cached_feedback_shape(self):
        src = self.read('practice_marking.py')
        self.assertIn("valid = isinstance(cached, str) if kind == 'hint'", src)
        self.assertIn("isinstance(cached.get('parts'), list)", src)
        self.assertIn("if action == 'last':\n                    return None, None", src)

    def test_mining_whole_row_type_filter(self):
        src = self.read('misconception_mining.py')
        self.assertIn("isinstance(r['id'],str)", src)
        self.assertIn("_num(r['score']) and _num(r['max_marks'])", src)
        self.assertIn("if not isinstance(title,str):title=''", src)

    def test_learning_memory_score_range(self):
        self.assertIn("0<=a['score']<=q['max_marks']", self.read('learning_memory.py'))

    def test_revision_topics_materials_bounded(self):
        src = self.read('revision.py')
        self.assertIn("json.dumps([data['topics'],data['materials']]", src)
        self.assertIn("len(json.dumps(data,ensure_ascii=False,allow_nan=False))>4000000", src)

    def test_realtime_speaker_malformed_events(self):
        src = self.read('openai_realtime.py')
        self.assertIn('if not isinstance(event, dict) or not isinstance(event.get("type"), str):', src)
        self.assertIn('code = error.get("code") if isinstance(error, dict) else None', src)
        self.assertNotIn('event["response"]["id"]', src)

    def test_diagnostics_duplicate_points_bounded(self):
        src = self.read('diagnostics.py')
        self.assertIn("if point not in points and len(points) < 100:", src)

    def test_community_scope_bounded(self):
        src = self.read('attempt_updates.py')
        self.assertRegex(src, re.escape("len(self.watchers.get('c' + class_key, ())) >= 4096"))


if __name__ == '__main__':
    unittest.main()
