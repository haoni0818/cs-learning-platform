import tempfile, unittest
from pathlib import Path
from platform_core import init, submit, review, teacher_view, db
from tutor import question_ask, register_live, live_context
from learning_memory import plan, preferences, set_preferences, DEFAULT
ROOT=Path(__file__).resolve().parents[1]

class LearningMemoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.path=Path(self.tmp.name)/'test.db'
        init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        with db(self.path) as c:
            for q,v in [('variant-b','binary-example-2'),('variant-c','binary-example-3'),('duplicate-a','binary-example-1')]:
                c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Data representation','Synthetic test question','1 mark',1,'[]'))
                c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,'binary-to-denary',v))
    def tearDown(self): self.tmp.cleanup()
    def state(self,learner='student-a'):
        return next(t for t in plan(self.path,learner)['types'] if t['type_id']=='binary-to-denary')
    def attempt(self,q,help='none_reported',learner='student-a'):
        return submit(self.path,learner,q,'answer',help)
    def test_distinct_independent_candidates_and_regression(self):
        a=self.attempt('demo-d1'); review(self.path,a,1,'ok',True)
        self.assertEqual(self.state()['state'],'verify_independence')
        self.assertEqual(plan(self.path,'student-a')['next']['question_id'],'variant-b')
        b=self.attempt('variant-b'); review(self.path,b,1,'ok',True)
        self.assertEqual(self.state()['state'],'independent_target_met')
        c=self.attempt('variant-c');review(self.path,c,0,'wrong',True)
        self.assertEqual(self.state()['state'],'needs_practice')
        self.assertEqual(self.state()['independent_variants'],3)
        self.assertTrue(self.state()['inventory_gap'])
    def test_same_variant_cannot_count_twice(self):
        a=self.attempt('demo-d1'); review(self.path,a,1,'ok',True)
        b=self.attempt('duplicate-a')
        with self.assertRaises(ValueError):review(self.path,b,1,'ok',True)
        review(self.path,b,1,'ok')
        self.assertEqual(self.state()['independent_variants'],1)
        self.assertEqual(self.state()['reviewed_variants'],1)
        self.assertEqual(self.state()['unseen_variants'],2)
    def test_tutor_contact_precludes_independent_confirmation_without_deducting_marks(self):
        question_ask(self.path,'student-a','duplicate-a','Let me think')
        a=self.attempt('demo-d1')
        with self.assertRaises(ValueError):review(self.path,a,1,'ok',True)
        review(self.path,a,1,'ok')
        self.assertEqual(self.state()['independent_variants'],0)
        self.assertEqual(self.state()['reviewed_variants'],1)
        self.assertEqual(teacher_view(self.path)[0]['score'],1)
    def test_voice_contact_and_self_report_are_conservative(self):
        register_live(self.path,'student-a','demo-d1','synthetic-session')
        a=self.attempt('demo-d1');b=self.attempt('variant-b','used_help');c=self.attempt('variant-c','unknown')
        for aid in (a,b,c):
            with self.assertRaises(ValueError):review(self.path,aid,1,'ok',True)
        self.assertEqual(self.state()['independent_variants'],0)
    def test_pending_does_not_count_and_old_review_without_provenance_not_independent(self):
        a=self.attempt('demo-d1');self.assertEqual(self.state()['state'],'awaiting_review')
        with db(self.path) as c:c.execute('DELETE FROM attempt_provenance WHERE attempt_id=?',(a,))
        review(self.path,a,1,'historic');self.assertEqual(self.state()['state'],'verify_independence')
        with self.assertRaises(ValueError):review(self.path,a,1,'historic',True)
    def test_preference_and_evidence_isolation(self):
        selected={'explanation':'worked_example','pace':'slower','language':'chinese_with_english_terms'}
        set_preferences(self.path,'student-a',selected)
        a=self.attempt('demo-d1');review(self.path,a,1,'ok',True)
        self.assertEqual(preferences(self.path,'student-b'),DEFAULT)
        self.assertEqual(self.state('student-b')['independent_variants'],0)
        self.assertEqual(self.state('student-b')['unseen_variants'],3)
        _,_,memory=live_context(self.path,'student-a','variant-b')
        self.assertEqual(memory['explicit_learning_preferences'],selected)
        self.assertNotIn('student-a',str(memory))
        self.assertEqual(memory['next_practice']['question_id'],'variant-b')
        with self.assertRaises(ValueError):set_preferences(self.path,'student-a',{**selected,'emotion':'angry'})
        self.assertEqual(preferences(self.path,'student-a'),selected)
    def test_review_confirmation_can_be_revoked(self):
        a=self.attempt('demo-d1'); review(self.path,a,1,'ok',True)
        review(self.path,a,1,'revoked',False)
        self.assertEqual(self.state()['independent_variants'],0)
    def test_no_questions_not_hidden(self):
        empty=next(t for t in plan(self.path,'student-a')['types'] if t['type_id']=='denary-to-binary')
        self.assertEqual(empty['state'],'no_questions')
        self.assertEqual(empty['available_variants'],0)
    def test_bad_help_report_does_not_create_attempt(self):
        with self.assertRaises(ValueError):self.attempt('demo-d1','invented')
        self.assertEqual(teacher_view(self.path),[])
