import copy,json,tempfile,unittest
from pathlib import Path
from eval_harness import (build_report,compare,load_tutor_cases,evaluate_tutor,blind_packet,score_blind,RUBRIC,token_cost,write)
from eval_transport import ObservedTransport
from eval_outcomes import analyze
ROOT=Path(__file__).resolve().parents[1]

class EvaluationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.report,cls.replies=build_report('test')
    def test_report_honest_and_bounded(self):
        r=self.report
        self.assertEqual(r['tutor']['n'],10);self.assertEqual(r['tutor']['literal_checks_passed'],4)
        self.assertEqual(r['tutor']['human_review_required'],10);self.assertIsNone(r['tutor']['verified_provider_cost_usd'])
        self.assertEqual(r['grading']['overall']['scored'],3);self.assertEqual(r['grading']['overall']['abstained'],11)
        self.assertEqual(len(r['memory']),8);self.assertTrue(all(r['memory'].values()))
        self.assertNotIn('OTHER_LEARNER_SENTINEL',json.dumps(r));self.assertEqual(r['release'],'NOT_VALIDATED_FOR_STUDENTS')
    def test_same_report_never_deploys(self):
        r=compare(self.report,copy.deepcopy(self.report));self.assertEqual(r['decision'],'OFFLINE_CHECKS_ONLY_HUMAN_REVIEW_REQUIRED');self.assertFalse(r['auto_deploy'])
    def test_memory_regression_blocks(self):
        candidate=copy.deepcopy(self.report);candidate['memory']['memory_isolation']=False
        self.assertIn('memory_isolation',compare(self.report,candidate)['regressions'])
    def test_grading_regression_blocks(self):
        candidate=copy.deepcopy(self.report);row=next(r for r in candidate['grading']['cases'] if r['status']=='scored');row['status']='abstained';row['mark']=None
        self.assertEqual(compare(self.report,candidate)['decision'],'BLOCK_REGRESSION')
    def test_new_fixture_requires_rerun(self):
        candidate=copy.deepcopy(self.report);candidate['fixture_fingerprint']='new'
        with self.assertRaises(ValueError):compare(self.report,candidate)
    def test_provider_never_receives_gold(self):
        class Provider:
            def respond(self,c,h,m):
                assert not {'criteria','must_contain','must_not_contain','rubric','gold_score'}&set(c)
                return 'text response'
        rows,_=evaluate_tutor(Provider(),load_tutor_cases());self.assertTrue(all(r['status']=='responded' for r in rows))
    def test_error_remains_in_denominator(self):
        class Provider:
            def respond(self,*a):raise RuntimeError('secret failure')
        rows,replies=evaluate_tutor(Provider(),load_tutor_cases());self.assertEqual(len(rows),10);self.assertTrue(all(r['status']=='error' for r in rows));self.assertEqual(replies,{});self.assertNotIn('secret',str(rows))
    def test_blind_review_full_paired_data(self):
        cases=load_tutor_cases();other={k:'candidate synthetic reply' for k in self.replies}
        packet,key=blind_packet(cases,self.replies,other,('baseline-label','candidate-label'))
        self.assertNotIn('baseline-label',json.dumps(packet));self.assertNotIn('candidate-label',json.dumps(packet))
        self.assertGreater(len({r['left'] for r in key.values()}),1)
        ratings={cid:{side:{dim:(2 if label=='candidate-label' else 1) for dim in RUBRIC} for side,label in pair.items()} for cid,pair in key.items()}
        scores=score_blind(key,ratings);self.assertEqual(scores['means']['candidate-label']['accuracy'],2);self.assertFalse(scores['auto_deploy'])
        ratings.pop(next(iter(ratings)))
        with self.assertRaises(ValueError):score_blind(key,ratings)
    def test_cost_and_cache(self):
        usage={'input_tokens':1000,'output_tokens':100,'input_tokens_details':{'cached_tokens':500}}
        prices={'input':2,'cached_input':.5,'output':8}
        self.assertAlmostEqual(token_cost(usage,prices),.00205);self.assertIsNone(token_cost(usage,None));self.assertIsNone(token_cost({},prices))
    def test_transport_budget_unknown_cost(self):
        def fake(e,p):return {'status':'completed','usage':{'input_tokens':5,'output_tokens':4}}
        o=ObservedTransport(fake,max_calls=1);o('/v1/responses',{'secret':'dont record'})
        self.assertIsNone(o.report()['estimated_cost_usd']);self.assertNotIn('secret',str(o.rows))
        with self.assertRaises(RuntimeError):o('/v1/responses',{})
    def test_exclusive_write(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'report.json';write(p,{'original':True})
            with self.assertRaises(FileExistsError):write(p,{'replacement':True})
            self.assertEqual(json.loads(p.read_text()),{'original':True})

class OutcomeTests(unittest.TestCase):
    def rows(self):return [json.loads(l) for l in (ROOT/'eval_data'/'synthetic_outcomes.jsonl').read_text().splitlines()]
    def test_missing_and_assisted_stay_in_denominator(self):
        r=analyze(self.rows());g={x['strategy']:x for x in r['groups']};w=g['worked_example'];h=g['hint_first']
        self.assertEqual(w['followup_coverage'],.5);self.assertEqual(w['observed_pass_lower_bound'],.5);self.assertEqual(w['possible_pass_upper_bound'],1)
        self.assertEqual(h['ineligible'],1);self.assertEqual(h['eligible_followups'],1);self.assertEqual(h['mean_paired_gain'],0)
    def test_same_variant_even_if_claimed_independent_not_eligible(self):
        rows=self.rows();rows[0]['post_variant']=rows[0]['pre_variant'];r=analyze(rows);g=next(g for g in r['groups'] if g['strategy']=='worked_example');self.assertIsNone(g['mean_paired_gain'])
    def test_duplicate_and_personal_data_rejected(self):
        rows=self.rows()
        with self.assertRaises(ValueError):analyze(rows+rows[:1])
        rows[0]['student_name']='not allowed'
        with self.assertRaises(ValueError):analyze(rows)
