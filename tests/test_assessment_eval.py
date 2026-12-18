import unittest,tempfile,json
from pathlib import Path
from assessment_eval import load_cases,evaluate
from platform_core import BaselineAssessor
ROOT=Path(__file__).resolve().parents[1]
class AssessmentEvalTests(unittest.TestCase):
 def cases(self):return load_cases(ROOT/'examples/grading_eval.jsonl',ROOT/'demo_questions.json')
 def test_baseline_metrics_include_abstentions(self):
  r=evaluate(BaselineAssessor(),self.cases());m=r['overall'];self.assertEqual(m['n'],14);self.assertEqual(m['scored'],3);self.assertEqual(m['abstained'],11);self.assertEqual(m['exact_when_scored'],1);self.assertEqual(m['exact_all_cases'],3/14);self.assertEqual(r['groups']['prompt_injection']['abstained'],2)
 def test_gold_and_metadata_not_passed_to_grader(self):
  class Checker:
   def assess(self,record):
    assert set(record)=={'answer','prompt','rubric','max_marks','accepted'}
    return {'suggested_score':0,'evidence':'Mock','next_action':'teacher_review'}
  r=evaluate(Checker(),self.cases());self.assertEqual(r['overall']['scored'],14);self.assertGreater(r['overall']['undermarked'],0)
 def test_invalid_outputs_and_errors_not_counted_as_correct(self):
  class Broken:
   def assess(self,record):return {'suggested_score':True,'evidence':'invalid','next_action':'teacher_review'}
  r=evaluate(Broken(),self.cases());self.assertEqual(r['overall']['errors'],14);self.assertIsNone(r['overall']['exact_when_scored']);self.assertEqual(r['overall']['exact_all_cases'],0)
 def test_ai_only_gold_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'eval.jsonl';p.write_text(json.dumps({'id':'one','question_id':'demo-d1','answer':'10','gold_score':1,'gold_source':'ai_generated','group':'x'}))
   with self.assertRaises(ValueError):load_cases(p,ROOT/'demo_questions.json')
