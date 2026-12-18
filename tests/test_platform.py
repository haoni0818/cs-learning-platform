import tempfile,unittest,json
from pathlib import Path
from platform_core import init,submit,student_view,teacher_view,process_one,review,db

ROOT=Path(__file__).resolve().parents[1]
class PlatformTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'test.db';init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
    def tearDown(self):self.tmp.cleanup()
    def test_submit_and_queue(self):
        aid=submit(self.path,'student-a','demo-d1','10');a=student_view(self.path,'student-a')['attempts'][0];self.assertEqual(a['id'],aid);self.assertEqual(a['state'],'pending');self.assertTrue(process_one(self.path));self.assertFalse(process_one(self.path));self.assertEqual(json.loads(teacher_view(self.path)[0]['result'])['suggested_score'],1)
    def test_isolation_and_no_key(self):
        submit(self.path,'student-a','demo-d1','10');b=student_view(self.path,'student-b');self.assertEqual(b['attempts'],[]);self.assertNotIn('rubric',b['questions'][0]);self.assertNotIn('accepted',b['questions'][0]);a=student_view(self.path,'student-a')['attempts'][0];self.assertNotIn('result',a)
    def test_progress_requires_teacher_and_distinct_types(self):
        a=submit(self.path,'student-a','demo-d1','10');b=submit(self.path,'student-a','demo-d1','10');c=submit(self.path,'student-a','demo-d2','8');process_one(self.path)
        topic=lambda:next(t for t in student_view(self.path,'student-a')['topics'] if t['id']=='data-representation')
        self.assertEqual(topic()['total_types'],3);self.assertEqual(topic()['covered_types'],0)
        review(self.path,a,1,'OK');review(self.path,b,1,'OK');self.assertEqual(topic()['covered_types'],1);self.assertEqual(topic()['target_met_types'],0)
        review(self.path,c,1,'OK');self.assertEqual(topic()['covered_types'],2);self.assertEqual(topic()['target_met_types'],0)
        self.assertEqual(topic()['types'][1]['state'],'no_questions');review(self.path,b,0,'Correction');self.assertEqual(topic()['types'][0]['state'],'needs_practice')
    def test_two_distinct_variants_and_later_failure(self):
        with db(self.path) as c:
            for q,v in [('demo-d3','binary-example-2'),('demo-d4','binary-example-1')]:
                c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Data representation','Demo variant','1 mark',1,'[]'))
                c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,'binary-to-denary',v))
        def state():return student_view(self.path,'student-a')['topics'][0]['types'][0]
        a=submit(self.path,'student-a','demo-d1','10');review(self.path,a,1,'OK')
        b=submit(self.path,'student-a','demo-d4','10');review(self.path,b,1,'OK')
        self.assertEqual(state()['reviewed_variants'],1);self.assertEqual(state()['state'],'more_evidence')
        c=submit(self.path,'student-a','demo-d3','12');review(self.path,c,1,'OK');self.assertEqual(state()['state'],'target_met')
        d=submit(self.path,'student-a','demo-d1','11');self.assertEqual(state()['state'],'target_met');review(self.path,d,0,'Wrong');self.assertEqual(state()['state'],'needs_practice')
    def test_taxonomy_reload_and_unclassified(self):
        init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        with db(self.path) as c:c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',('unknown','Data representation','Demo','1 mark',1,'[]'))
        a=submit(self.path,'student-a','unknown','a');review(self.path,a,1,'OK');view=student_view(self.path,'student-a');self.assertEqual(view['untagged_count'],1);self.assertEqual(view['topics'][0]['covered_types'],0)
    def test_abstain_on_open_question(self):
        submit(self.path,'student-a','demo-h1','Because it loses data when power is off.');process_one(self.path);self.assertIsNone(json.loads(teacher_view(self.path)[0]['result'])['suggested_score'])
    def test_invalid_marks_and_submissions(self):
        with self.assertRaises(ValueError):submit(self.path,'student-a','bad','a')
        with self.assertRaises(ValueError):submit(self.path,'student-a','demo-d1',' ')
        aid=submit(self.path,'student-a','demo-d1','10')
        with self.assertRaises(ValueError):review(self.path,aid,2,'')
    def test_worker_failure_and_retry(self):
        class F:
            def assess(self,r):raise RuntimeError('secret')
        submit(self.path,'student-a','demo-d1','10');self.assertTrue(process_one(self.path,F()));self.assertTrue(process_one(self.path,F()));self.assertTrue(process_one(self.path,F()));self.assertFalse(process_one(self.path,F()));a=teacher_view(self.path)[0];self.assertEqual(a['state'],'failed');self.assertNotIn('secret',a['error']);review(self.path,a['id'],1,'OK')
    def test_assessor_payload(self):
        class A:
            def assess(self,r):
                assert set(r)=={'answer','prompt','rubric','max_marks','accepted'}
                return {'suggested_score':None,'evidence':'Needs review','next_action':'teacher_review','assessor':'test'}
        aid=submit(self.path,'student-a','demo-d1','10');review(self.path,aid,1,'teacher');process_one(self.path,A());self.assertEqual(teacher_view(self.path)[0]['state'],'complete')

if __name__=='__main__':unittest.main()
