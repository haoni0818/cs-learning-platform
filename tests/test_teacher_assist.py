"""Synthetic-only workstation tests. No protected files or API connections."""
from http.client import HTTPConnection
import json
import threading
import unittest
from unittest.mock import patch

from paper_literal import agrees
from scripts import teacher_assist as helper


class LocalApprovalTests(unittest.TestCase):
    def setUp(self):
        self.time = 1200
        self.desk = helper.Desk(['Fictional Learner'], now=lambda: self.time)
        self.pre = self.enterContext(patch.object(helper, 'preview', return_value={
            'answer': 'filtered', 'model': 'gpt-4.1-mini', 'redacted': True, 'blocked': False}))
        self.send = self.enterContext(patch.object(helper, 'grade', return_value={'mark': 1}))
        self.enterContext(patch.dict(helper.os.environ, OPENAI_GRADING_MODEL=''))

    def prepare(self):
        response = self.desk.process('t', 'preview', {'rows': [{'id': 'q', 'answer': 'raw'}]})
        ticket = response['rows'][0]['ticket']
        return {'ticket': ticket, 'confirmed': True}

    def test_one_use_bound_to_preview_identity_and_approval(self):
        data = self.prepare()
        for identity, request in [('t', dict(data, answer='new')), ('t', dict(data, confirmed=1)),
                                  ('t', dict(data, confirmed=False)), ('someone', data)]:
            with self.assertRaises(helper.AssistError):
                self.desk.process(identity, 'grade', request)
        self.send.assert_not_called()
        self.desk.process('t', 'grade', data)
        with self.assertRaisesRegex(helper.AssistError, 'expired'):
            self.desk.process('t', 'grade', data)
        self.send.assert_called_once_with('q', 'filtered', ('Fictional Learner',))

    def test_expired_edited_and_blocked_previews(self):
        first = self.prepare()
        second = self.prepare()
        with self.assertRaisesRegex(helper.AssistError, 'expired'):
            self.desk.process('t', 'grade', first)
        self.time += 600
        with self.assertRaisesRegex(helper.AssistError, 'expired'):
            self.desk.process('t', 'grade', second)
        self.pre.return_value = {'blocked': True, 'answer': ''}
        masked = self.desk.process('t', 'preview', {'rows': [{'id': 'q', 'answer': 'raw'}]})
        self.assertNotIn('ticket', masked['rows'][0])
        self.send.assert_not_called()

    def test_http_fails_closed_before_any_teacher_data_is_sent(self):
        with helper.Server(self.desk, {}) as server, patch.object(helper, 'check_teacher') as check:
            thread = threading.Thread(target=server.serve_forever, kwargs={'poll_interval': 0.02})
            thread.start()
            try:
                def attempt(**override):
                    conn = HTTPConnection(*server.server_address, timeout=2)
                    try:
                        headers = {'Content-Type': 'application/json', 'Origin': 'http://'+server.host,
                                   'X-Teacher-Session': server.capability, 'X-Teacher-User': 't',
                                   'Authorization': 'Bearer dummy', **override}
                        conn.request('POST', '/assist/preview',
                                     json.dumps({'rows': [{'id': 'q', 'answer': 'raw'}]}), headers)
                        resp = conn.getresponse()
                        self.assertNotIn(b'raw', resp.read())
                        self.assertEqual(resp.headers['Cache-Control'], 'no-store')
                        self.assertNotIn('Access-Control-Allow-Origin', resp.headers)
                        return resp.status
                    finally:
                        conn.close()
                for bad in [{'Origin':'https://example.invalid'}, {'Host':'other.invalid'},
                            {'X-Teacher-Session':'wrong'}, {'Sec-Fetch-Site':'cross-site'}]:
                    self.assertEqual(attempt(**bad), 403)
                check.assert_not_called()
                check.side_effect = helper.AssistError('forbidden')
                self.assertEqual(attempt(), 403)
                self.pre.assert_not_called()
                check.side_effect = None
                self.assertEqual(attempt(), 200)
                self.pre.assert_called_once()
                self.send.assert_not_called()
            finally:
                server.shutdown()
                thread.join(2)

    def test_exact_values_checked_without_an_embedded_exam_key(self):
        row = {'parts': {'(a)':1,'(b)':1},
               'rubric': '1(a) | 0001 0010 | 1\n1(b) | 1 mark for: | 1\n-27\nVerified marks: sample',
               'answer': '(a) 00010010\n(b) 27'}
        decisions = [{'part': '(a)', 'awarded': 1}, {'part':'(b)', 'awarded':0}]
        self.assertTrue(agrees(row, decisions))
        decisions[1]['awarded'] = 1
        self.assertFalse(agrees(row, decisions))
        row['answer'] = '(a) 0001 0011\n(b) -27'
        self.assertFalse(agrees(row, decisions))
        row['answer'] = '(a) 0001 0010\n(b) -27'
        self.assertTrue(agrees(row, decisions))
