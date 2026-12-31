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
            'answer': 'filtered', 'model': 'gpt-6.3-astra', 'redacted': True, 'blocked': False}))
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
        self.send.assert_called_once_with('q', 'filtered', ('Fictional Learner',), allow_fixed=False)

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

    def test_switching_model_revokes_the_preview_without_spending_a_call(self):
        approved = self.prepare()
        with patch.dict(helper.os.environ, OPENAI_GRADING_MODEL='gpt-4.1-mini'):
            with self.assertRaisesRegex(helper.AssistError, 'expired'):
                self.desk.process('t', 'grade', approved)
        with self.assertRaisesRegex(helper.AssistError, 'expired'):
            self.desk.process('t', 'grade', approved)
        self.assertEqual(self.desk.calls, 0)
        self.send.assert_not_called()

    def test_one_question_keeps_slots_local_and_grades_only_the_approved_answer(self):
        self.pre.side_effect = lambda q, text, names: dict(
            self.pre.return_value, answer='' if text == 'blocked' else text.removeprefix('raw-'),
            blocked=text == 'blocked')
        rows = [{'id': 'q', 'answer': 'raw-' + letter, 'slot': slot}
                for slot, letter in zip([7, 2, 6, 3, 1, 4, 5], 'ABCDEFG')]
        rows[1]['answer'] = 'blocked'
        checked = self.desk.process('t', 'preview', {'rows': rows})['rows']
        self.assertEqual([r['slot'] for r in checked], [r['slot'] for r in rows])
        self.assertNotIn('ticket', checked[1])
        self.assertEqual(len({r['ticket'] for r in checked if not r['blocked']}), 6)
        self.send.assert_not_called()
        approval = {'ticket': checked[4]['ticket'], 'confirmed': True}
        with self.assertRaisesRegex(helper.AssistError, 'invalid'):
            self.desk.process('t', 'grade', dict(approval, slot=1))
        self.desk.process('t', 'grade', approval)
        with self.assertRaisesRegex(helper.AssistError, 'expired'):
            self.desk.process('t', 'grade', approval)
        self.send.assert_called_once_with('q', 'E', ('Fictional Learner',), allow_fixed=False)
        self.prepare()
        with self.assertRaisesRegex(helper.AssistError, 'expired'):
            self.desk.process('t', 'grade', dict(approval, ticket=checked[0]['ticket']))

    def test_preview_modes_reject_ambiguous_or_identified_rows_before_screening(self):
        single = {'id': 'q', 'answer': 'example'}
        one = dict(single, slot=1)
        cases = [[single, single], [single, one], [one, single], [one, one],
                 [one, dict(one, id='other', slot=2)], [dict(one, profile='unused')],
                 [dict(one, slot=slot) for slot in range(1, 9)]]
        cases.extend([[dict(one, slot=slot)] for slot in (0, -1, 8, None, '1', True, 1.0, [], {})])
        for rows in cases:
            with self.subTest(rows=rows), self.assertRaisesRegex(helper.AssistError, 'invalid'):
                self.desk.process('t', 'preview', {'rows': rows})
        self.pre.assert_not_called()
        self.send.assert_not_called()
        paper = [dict(single, id=str(i)) for i in range(8)]
        result = self.desk.process('t', 'preview', {'rows': paper})['rows']
        self.assertEqual(len(result), 8)
        self.assertFalse(any('slot' in row for row in result))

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
