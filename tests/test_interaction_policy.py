import tempfile, unittest
from pathlib import Path
from platform_core import init, student_view
from tutor import question_ask, live_context
from model_gateway import OpenAIGateway
from interaction_policy import POLICY, scripted_response
ROOT=Path(__file__).resolve().parents[1]

class InteractionTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.path=Path(self.tmp.name)/'test.db'
        init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
    def tearDown(self):self.tmp.cleanup()
    def test_explicit_wait_stop_and_explain(self):
        self.assertIn('Take your time',scripted_response('demo-n1','Let me think.'))
        self.assertIn('stop here',scripted_response('demo-n1','休息一下'))
        self.assertIn('larger area',scripted_response('demo-n1','直接讲解'))
        self.assertIsNone(scripted_response('demo-n1','Do not slow down'))
        self.assertIsNone(scripted_response('demo-n1','I am frustrated'))
    def test_adaptation_not_mastery(self):
        before=student_view(self.path,'student-a')
        for msg,expected in [('让我想想','Take your time'),('慢一点','small step'),('直接讲解','larger area'),('休息一下','stop here')]:
            self.assertIn(expected,question_ask(self.path,'student-a','demo-n1',msg)['reply'])
        self.assertEqual(before,student_view(self.path,'student-a'))
    def test_policy_shared_in_live_and_text(self):
        c,h,m=live_context(self.path,'student-a','demo-n1')
        calls=[]
        def fake(endpoint,payload):
            calls.append((endpoint,payload))
            return {'status':'completed','output':[{'type':'message','role':'assistant','content':[{'type':'output_text','text':'Take your time.'}]}]}
        for profile in ('baseline','teacher'):
            g=OpenAIGateway('fake',profile=profile,transport=fake)
            live=g.live_payload('v=0',c,h,m)['session']
            self.assertIn(POLICY,live['instructions'])
            self.assertIn(POLICY,live['delegation']['responses']['instructions'])
            g.respond(c,h,'Let me think');self.assertIn(POLICY,calls[-1][1]['instructions'])

if __name__=='__main__':unittest.main()
