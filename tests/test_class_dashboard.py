import unittest,tempfile
from pathlib import Path
from platform_core import init,submit,review
from class_dashboard import overview
ROOT=Path(__file__).resolve().parents[1]
class ClassDashboardTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'test.db';init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
 def tearDown(self):self.tmp.cleanup()
 def row(self,tid):return next(x for x in overview(self.path)['types'] if x['type_id']==tid)
 def test_roster_includes_no_attempts_and_empty_catalog(self):
  v=overview(self.path);self.assertEqual(v['roster'],['student-a','student-b']);self.assertEqual(self.row('binary-to-denary')['counts']['not_assessed'],2);self.assertEqual(self.row('denary-to-binary')['counts']['no_questions'],2);self.assertEqual(v['reteach_priorities'],[])
 def test_pending_and_reviewed_weakness_are_distinct(self):
  a=submit(self.path,'student-a','demo-d1','wrong');self.assertEqual(self.row('binary-to-denary')['counts']['awaiting_review'],1);self.assertEqual(overview(self.path)['pending_reviews'],1)
  review(self.path,a,0,'Check place values');v=overview(self.path);self.assertEqual(v['reteach_priorities'],['binary-to-denary']);r=self.row('binary-to-denary');self.assertEqual(r['counts']['needs_practice'],1);self.assertEqual(r['counts']['not_assessed'],1);self.assertEqual(r['assessed'],1);self.assertEqual(v['pending_reviews'],0)
  review(self.path,a,1,'Correction');self.assertEqual(overview(self.path)['reteach_priorities'],[])
 def test_outside_roster_not_included(self):
  a=submit(self.path,'outside','demo-d1','PRIVATE');review(self.path,a,0,'PRIVATE');v=overview(self.path);self.assertEqual(v['submissions'],0);self.assertNotIn('PRIVATE',str(v));self.assertEqual(v['reteach_priorities'],[])
 def test_reject_duplicate_roster(self):
  with self.assertRaises(ValueError):overview(self.path,('student-a','student-a'))
