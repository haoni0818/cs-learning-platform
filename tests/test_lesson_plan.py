import unittest,tempfile
from pathlib import Path
from platform_core import init,submit,review
from class_dashboard import overview
from lesson_plan import draft
ROOT=Path(__file__).resolve().parents[1]
class LessonPlanTests(unittest.TestCase):
    def test_no_guessing_weakness_and_real_review(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'db';init(path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
            p=draft(overview(path));self.assertEqual(p['focus'],[]);self.assertTrue(p['diagnostic_candidates']);self.assertEqual(sum(x['minutes'] for x in p['phases']),40)
            a=submit(path,'student-a','demo-d1','incorrect');self.assertEqual(draft(overview(path))['focus'],[])
            review(path,a,0,'wrong');p=draft(overview(path));self.assertEqual(p['focus'][0]['type_id'],'binary-to-denary');self.assertEqual(p['focus'][0]['needs_practice'],1);self.assertEqual(p['focus'][0]['not_assessed'],1)
    def test_invalid_length(self):
        with self.assertRaises(ValueError):draft({},0)
