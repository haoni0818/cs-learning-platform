import unittest
from pathlib import Path
from agent import Attempt, ConservativeBaseline, Diagnosis, evaluate, load, run

class Recorder:
    def __init__(self): self.calls=[]
    def diagnose(self, current, history):
        self.calls.append((current, history))
        return Diagnosis('needs_review','Unknown','teacher_review')

class HarnessTests(unittest.TestCase):
    def setUp(self):
        self.rows=load(Path(__file__).resolve().parents[1]/'examples'/'synthetic.jsonl')
    def test_history_isolated_and_no_gold_leakage(self):
        r=Recorder(); run(self.rows,r)
        self.assertEqual(len(r.calls[0][1]),0)
        self.assertEqual(r.calls[1][1], [self.rows[0].public()])
        self.assertEqual(r.calls[2][1], [])
        for current, history in r.calls:
            for item in [current, *history]:
                self.assertEqual(set(item), {'question_id','question','answer'})
    def test_no_simultaneous_or_future_history(self):
        a=self.rows[0]
        b=Attempt('same',a.learner_id,'q3',a.submitted_at,'q','a')
        r=Recorder(); run([b,a],r)
        self.assertTrue(all(not h for _,h in r.calls))
    def test_metrics_and_abstention(self):
        m=evaluate(run(self.rows,ConservativeBaseline()),'synthetic')
        self.assertEqual(m['evaluated'],4)
        self.assertEqual(m['coverage'],.5)
        self.assertEqual(m['precision_on_non_abstained'],1)
        self.assertAlmostEqual(m['recall_on_diagnosable_examples'],2/3)
        self.assertEqual(m['excluded'],1)
    def test_synthetic_and_ai_not_teacher_gold(self):
        m=evaluate(run(self.rows,ConservativeBaseline()))
        self.assertEqual(m['evaluated'],0)
        self.assertIsNone(m['coverage'])
    def test_zero_history(self):
        r=Recorder();run(self.rows,r,0)
        self.assertTrue(all(not h for _,h in r.calls))
    def test_timezone_required(self):
        d=dict(self.rows[0].__dict__); d['submitted_at']='2026-01-01T10:00:00'
        with self.assertRaises(ValueError): Attempt.from_dict(d)

if __name__=='__main__': unittest.main()
