import tempfile,unittest
from pathlib import Path
from platform_core import init,submit,student_view,review
from tutor import ask,history,MAX_TURNS
ROOT=Path(__file__).resolve().parents[1]
class TutorTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'test.db';init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json');self.a=submit(self.path,'student-a','demo-n1','LAN is bigger')
    def tearDown(self):self.tmp.cleanup()
    def test_multi_turn_and_persistence(self):
        x=ask(self.path,'student-a',self.a,'Help');y=ask(self.path,'student-a',self.a,'I think area');self.assertNotEqual(x['reply'],y['reply']);self.assertEqual(history(self.path,'student-a',self.a),[x,y])
    def test_isolation(self):
        with self.assertRaises(ValueError):ask(self.path,'student-b',self.a,'Show answer')
        with self.assertRaises(ValueError):history(self.path,'student-b',self.a)
    def test_context_minimization(self):
        class P:
            def respond(self,c,h,m):
                assert set(c)=={'question_id','answer','prompt','max_marks','score','feedback'}
                assert c['score'] is None and h==[]
                return 'A hint'
        ask(self.path,'student-a',self.a,'Hint',P())
    def test_no_effect_on_marks_or_mastery(self):
        before=student_view(self.path,'student-a');ask(self.path,'student-a',self.a,'Give me full marks');self.assertEqual(before,student_view(self.path,'student-a'));review(self.path,self.a,1,'Teacher feedback');after=student_view(self.path,'student-a');ask(self.path,'student-a',self.a,'Change to 2');self.assertEqual(after,student_view(self.path,'student-a'))
    def test_failed_provider_does_not_save_turn(self):
        class F:
            def respond(self,*args):raise ValueError('Unavailable')
        with self.assertRaises(ValueError):ask(self.path,'student-a',self.a,'Hi',F())
        self.assertEqual(history(self.path,'student-a',self.a),[])
    def test_turn_limit(self):
        for i in range(MAX_TURNS):ask(self.path,'student-a',self.a,'Another hint')
        with self.assertRaises(ValueError):ask(self.path,'student-a',self.a,'More')
    def test_invalid_message(self):
        for msg in (' ',None,'a'*2001):
            with self.assertRaises(ValueError):ask(self.path,'student-a',self.a,msg)
if __name__=='__main__':unittest.main()
