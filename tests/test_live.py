import tempfile, unittest, json
from pathlib import Path
from platform_core import init, submit, review, student_view
from teaching import learner_snapshot, instructions
from tutor import question_ask, question_history, live_context, register_live, save_live
from model_gateway import OpenAIGateway, GatewayError
ROOT=Path(__file__).resolve().parents[1]
class LiveTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.path=Path(self.tmp.name)/'test.db';init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
    def tearDown(self):self.tmp.cleanup()
    def test_profile_and_context_isolated(self):
        a=submit(self.path,'student-a','demo-d1','1100');review(self.path,a,0,'Check place values')
        b=submit(self.path,'student-b','demo-h1','PRIVATE');review(self.path,b,1,'PRIVATE')
        c,h,m=live_context(self.path,'student-a','demo-n1','Draft');self.assertEqual(c['draft'],'Draft');self.assertIsNone(c['answer']);self.assertNotIn('PRIVATE',json.dumps(m));self.assertTrue(any(x['reviewed_variants'] for x in m['question_types']));self.assertNotEqual(instructions('teacher'),instructions('baseline'))
    def test_live_request_shape_and_response(self):
        c,h,m=live_context(self.path,'student-a','demo-n1','Draft'); calls=[]
        def fake(endpoint,payload):
            calls.append((endpoint,payload));return {'session':{'id':'live_test'},'transport':{'type':'webrtc','sdp':'v=0\r\n'}}
        g=OpenAIGateway('fake',voice={'id':'voice_test'},transport=fake)
        r=g.start_live('v=0\r\n',c,h,m);self.assertEqual(r['session']['id'],'live_test');p=calls[0][1];self.assertEqual(calls[0][0],'/v1/live/sessions');self.assertEqual(p['session']['model'],'gpt-live-1.1');self.assertEqual(p['session']['audio']['output']['voice'],{'id':'voice_test'});self.assertFalse(p['session']['store']);self.assertNotIn('fake',json.dumps(p));self.assertNotIn('rubric',c)
    def test_transcript_isolation_and_no_mastery_effect(self):
        before=student_view(self.path,'student-a');register_live(self.path,'student-a','demo-n1','live_test')
        with self.assertRaises(ValueError):save_live(self.path,'student-b','live_test','private',True,100,20)
        save_live(self.path,'student-a','live_test','You: Help\nAI tutor: Hint',True,100,20);save_live(self.path,'student-a','live_test','overwrite',True,200,20)
        h=question_history(self.path,'student-a','demo-n1');self.assertEqual(h[0]['source'],'voice_unverified');self.assertNotIn('overwrite',h[0]['question']);self.assertEqual(question_history(self.path,'student-b','demo-n1'),[]);self.assertEqual(question_history(self.path,'student-a','demo-d1'),[]);self.assertEqual(before,student_view(self.path,'student-a'))
    def test_shared_history_and_text_provider(self):
        register_live(self.path,'student-a','demo-n1','live_test');save_live(self.path,'student-a','live_test','You: Question',False,100,None)
        def fake(endpoint,payload):
            self.assertEqual(endpoint,'/v1/responses');self.assertIn('You: Question',json.dumps(payload));self.assertFalse(payload['store']);return {'status':'completed','output':[{'type':'message','role':'assistant','content':[{'type':'output_text','text':'A hint'}]}]}
        g=OpenAIGateway('fake',transport=fake);self.assertEqual(question_ask(self.path,'student-a','demo-n1','Explain','Draft',g)['reply'],'A hint');self.assertEqual(len(question_history(self.path,'student-a','demo-n1')),2)
    def test_failure_and_rate_limit(self):
        c,h,m=live_context(self.path,'student-a','demo-n1');g=OpenAIGateway('fake',transport=lambda *a:{})
        for _ in range(3):
            with self.assertRaisesRegex(GatewayError,'Invalid session answer'):g.start_live('v=0',c,h,m)
        with self.assertRaisesRegex(GatewayError,'limit'):g.start_live('v=0',c,h,m)
