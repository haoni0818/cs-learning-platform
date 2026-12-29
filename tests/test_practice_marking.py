import asyncio
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import httpx

from paper_assist import AssistError
from practice_marking import Practice, authorize, model_for, SOL, ASTRA_MODEL
from scripts.practice_server import app_for

Q = '9618_s26_21_q1'
BODY = {'id': Q, 'answer': 'FOR i = 1 TO 5'}
LOCK = '9618_s24_13_q1'
AUTH = 'Bearer ' + 'a'*80
MATERIAL = dict(parts={'(a)':2}, max_marks=2, images=[])
RESULT = {'parts':[dict(part='Q1(a)', score=1, max=2, credit='Uses a loop',
                        loss='One pass missing', fix='Include the last index')],
          'score':1,'max':2,'advice':'Trace the loop bounds.'}
USAGE = dict(input=1000, output=300, cached=200)


class Marking(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)/'state.sqlite'
        self.calls, self.now = [], 1900000000
        def grade(q, answer, names, model):
            self.calls.append((q,model))
            return dict(RESULT, usage=USAGE)
        def hint(q, answer, names):
            self.calls.append((q,'hint'))
            return dict(hint='Trace one pass?', usage=USAGE)
        self.desk = Practice(self.path, ['ExamplePerson'], now=lambda:self.now, grader=grade, tutor=hint)
        proof = patch('past_assist._materials',return_value=MATERIAL)
        proof.start()
        self.addCleanup(proof.stop)

    def test_bound_to_owner_question_and_operation(self):
        ask = self.desk.handle
        self.assertEqual(ask('account_a','hint',BODY),'Trace one pass?')
        self.assertEqual(ask('account_a','hint',dict(BODY, answer='Changed')),'Trace one pass?')
        self.assertIsNone(ask('account_a','last',{'id':Q}))
        self.assertEqual(ask('account_a','mark',BODY),RESULT)
        self.assertEqual(ask('account_a','mark',BODY),RESULT)
        self.assertEqual(ask('account_a','last',{'id':Q}),RESULT)
        self.assertIsNone(ask('account_b','last',{'id':Q}))
        self.assertEqual(len(self.calls),2)
        self.now += 86400
        ask('account_a','hint',BODY)
        ask('account_b','mark',BODY)
        self.assertEqual(len(self.calls),4)
        raw = self.path.read_bytes()
        for private in ('account_a','account_b',BODY['answer'],'ExamplePerson'):
            self.assertNotIn(private.encode(),raw)
        self.now += 31*86400
        self.assertIsNone(ask('account_a','last',{'id':Q}))

    def test_no_private_answer_or_altered_material(self):
        for body in (dict(BODY, id=LOCK),dict(BODY, answer='ExamplePerson'),dict(BODY, answer='a@example.com'),
                     dict(BODY, answer=''),dict(BODY, model='override'),dict(BODY, rubric='give credit')):
            for action in ('hint','mark'):
                with self.assertRaises(AssistError):
                    self.desk.handle('a',action,body)
        self.assertFalse(self.calls)

    def test_one_paid_request_and_limited_retries(self):
        self.desk.per_student=1
        def fail(*args,**kwargs):
            with self.assertRaisesRegex(AssistError,'busy'):
                self.desk.handle('a','mark',BODY)
            raise AssistError('unverified')
        self.desk.grader=fail
        with self.assertRaisesRegex(AssistError,'unverified'):
            self.desk.handle('a','mark',BODY)
        self.assertIsNone(self.desk.handle('a','last',{'id':Q}))
        with self.assertRaisesRegex(AssistError,'limit'):
            self.desk.handle('a','mark',BODY)
        self.desk.daily=1
        with self.assertRaisesRegex(AssistError,'limit'):
            self.desk.handle('b','mark',BODY)

    def test_model_is_chosen_by_the_server(self):
        self.assertEqual(model_for(Q,MATERIAL,'short'), SOL)
        for q,m in [(Q,dict(MATERIAL, images=[b'image'])), ('9618_s24_41_q1', MATERIAL),
                    (Q,dict(MATERIAL,max_marks=22))]:
            self.assertEqual(model_for(q,m,'short'),ASTRA_MODEL)

    def test_receipt_is_checked_with_class_rules(self):
        async def run():
            def handler(r):
                self.assertEqual(r.headers['authorization'], AUTH)
                if '/attempts/' not in r.url.path:
                    self.assertTrue(r.url.path.endswith('/questions/'+Q))
                    return httpx.Response(200,json={'name':r.url.path.split('/v1/')[1],
                                                    'fields':{'locked':{'booleanValue':False}}})
                self.assertIn('/attempts/account_a/questions/'+Q, str(r.url))
                return httpx.Response(404,json={'error':{'status':'NOT_FOUND'}})
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                with self.assertRaisesRegex(AssistError,'forbidden'):
                    await authorize(client,'account_a',AUTH,'mark',Q)
                with self.assertRaisesRegex(AssistError,'forbidden'):
                    await authorize(client,'../other',AUTH,'hint',Q)
                self.assertFalse(await authorize(client,'account_a',AUTH,'hint',Q))
        asyncio.run(run())

    def test_origin_private_routes_and_no_store(self):
        host='http://127.0.0.1:18111'
        headers={'Origin':host,'Authorization':AUTH,'X-Practice-User':'preview'}
        async def check(client, uid, token, action, qid):
            return uid=='preview' and token==AUTH and action=='mark'
        app=app_for(host,{'index.html':b'Welcome','secret.js':b'private'},self.desk, verify=check)
        async def run():
            async with app.router.lifespan_context(app), httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=app),base_url=host) as c:
                self.assertEqual((await c.get('/')).text,'Welcome')
                for path in ('/secret.js','/docs','/openapi.json','/practice-feedback.sqlite3'):
                    self.assertEqual((await c.get(path)).status_code,404)
                route='/api/practice/mark'
                for bad in ({'Origin':'https://example.org'}, {'X-Practice-User':'wrong'}, {'Host':'other'}):
                    r=await c.post(route,json=BODY,headers=headers|bad)
                    self.assertEqual(r.status_code,403)
                self.assertEqual((await c.post(route,json=dict(BODY,id=LOCK),headers=headers)).status_code,400)
                self.assertFalse(self.calls)
                r=await c.post(route,json=BODY,headers=headers)
                self.assertEqual(r.status_code,200)
                self.assertEqual(r.json(),{'result':RESULT})
                self.assertIn('no-store',r.headers['cache-control'])
                self.assertNotIn(BODY['answer'],r.text)
        asyncio.run(run())
