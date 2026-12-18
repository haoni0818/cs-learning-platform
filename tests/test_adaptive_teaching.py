import unittest,tempfile,json
from unittest.mock import patch
from pathlib import Path
from platform_core import db,init,submit,review,student_view
from tutor import question_ask,live_context,register_live
from learning_memory import DEFAULT,set_preferences
from adaptive_teaching import recommendation,dashboard,decide,evidence,transfer_candidate,DAY
from model_gateway import OpenAIGateway
import activity
ROOT=Path(__file__).resolve().parents[1]
T=1700000000
class Capture:
    def respond(self,c,h,m):
        self.strategy=c['teaching_strategy'];return 'SYNTHETIC '+self.strategy['strategy']
class AdaptiveTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=Path(self.tmp.name)/'demo.db';init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        with db(self.path) as c:
            for i in range(40):
                q=f'q{i}';c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Data representation','Synthetic binary question '+q,'PRIVATE RUBRIC',2,'[]'));c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,'binary-to-denary',q))
    def attempt(self,q,t,score=0,learner='a',help='none_reported',ind=True,reviewed=True):
        with patch('time.time',return_value=t):
            a=submit(self.path,learner,q,'PRIVATE ANSWER',help)
            if reviewed:review(self.path,a,score,'PRIVATE FEEDBACK',ind)
        return a
    def begin(self,q,t,method='direct_explanation',learner='a',confirm=True):
        a=self.attempt(q,t,learner=learner);p=Capture();msg={'direct_explanation':'Explain directly','worked_example':'Another example','hint_first':'Help'}[method]
        with patch('time.time',return_value=t+10):
            question_ask(self.path,learner,q,msg,provider=p)
            e=dashboard(self.path,[learner])['episodes'][0]
            if confirm:decide(self.path,e['id'],'confirmed','teacher')
        self.assertEqual(e['strategy'],method)
        return e['id'],a,p
    def rec(self,now=T,learner='a',kind='binary-to-denary',pref=DEFAULT,history=(),message=None):
        with db(self.path) as c:return recommendation(c,learner,kind,pref,history,message,now)
    def row(self,now,learner='a'):return dashboard(self.path,[learner],now)['episodes'][0]
    def test_default_and_preference(self):
        self.assertEqual(self.rec()['strategy'],'hint_first');self.assertEqual(self.rec(pref={**DEFAULT,'explanation':'worked_example'})['strategy'],'worked_example')
    def test_explicit_requests_override_and_not_emotion_inference(self):
        self.assertEqual(self.rec(pref={**DEFAULT,'explanation':'worked_example'},message='Explain directly')['strategy'],'direct_explanation');self.assertEqual(self.rec(message='Let me think')['strategy'],'pause');self.assertEqual(self.rec(message='I am frustrated')['strategy'],'hint_first')
    def test_followup_exchange_moves_to_explanation(self):
        self.assertEqual(self.rec(history=[{'reply':'Try a hint'}])['strategy'],'direct_explanation')
    def test_candidate_and_review_pending(self):
        eid,a,p=self.begin('q0',T,confirm=False);r=self.row(T+20);self.assertEqual(r['decision'],'pending');self.assertEqual(r['outcome']['status'],'strategy_review_required');self.assertNotIn('PRIVATE ANSWER',json.dumps(r));self.assertNotIn('Explain directly',json.dumps(r));self.assertEqual(dashboard(self.path,['b'],T+20)['episodes'],[])
    def test_no_mark_or_mastery_change_from_strategy_review(self):
        eid,a,_=self.begin('q0',T,confirm=False);before=student_view(self.path,'a');decide(self.path,eid,'confirmed','teacher');self.assertEqual(student_view(self.path,'a'),before)
    def test_first_followup_not_best(self):
        self.begin('q0',T);self.attempt('q1',T+2*DAY,score=0);self.attempt('q2',T+3*DAY,score=2);r=self.row(T+8*DAY)['outcome'];self.assertEqual(r['status'],'eligible');self.assertEqual(r['gain'],0)
    def test_assisted_first_followup_does_not_get_replaced(self):
        self.begin('q0',T);self.attempt('q1',T+2*DAY,score=2,help='used_help',ind=False);self.attempt('q2',T+3*DAY,score=2);self.assertEqual(self.row(T+8*DAY)['outcome']['status'],'not_independent')
    def test_mixed_intervention_excluded(self):
        self.begin('q0',T)
        with patch('time.time',return_value=T+100):question_ask(self.path,'a','q0','Help')
        self.attempt('q1',T+2*DAY,score=2);self.assertEqual(self.row(T+8*DAY)['outcome']['status'],'mixed_interventions')
    def test_missing_and_immature_evidence(self):
        self.begin('q0',T);self.assertEqual(self.row(T+8*DAY)['outcome']['status'],'missing');self.assertEqual(dashboard(self.path,['a'],T+DAY)['summaries'],[]);self.assertEqual(dashboard(self.path,['a'],T+8*DAY)['summaries'][0]['strategies'][0]['coverage'],0)
    def test_revocation_of_baseline_or_followup(self):
        eid,a,_=self.begin('q0',T);b=self.attempt('q1',T+2*DAY,score=2);self.assertEqual(self.row(T+3*DAY)['outcome']['status'],'eligible')
        with patch('time.time',return_value=T+4*DAY):review(self.path,b,2,'Changed',False)
        self.assertEqual(self.row(T+5*DAY)['outcome']['status'],'not_independent')
        with patch('time.time',return_value=T+6*DAY):review(self.path,a,0,'Changed',True)
        self.assertEqual(self.row(T+8*DAY)['outcome']['status'],'baseline_changed')
    def test_weak_independent_baseline_required(self):
        self.attempt('q0',T,help='unknown',ind=False)
        with patch('time.time',return_value=T+10):question_ask(self.path,'a','q0','Help')
        self.assertEqual(dashboard(self.path,['a'],T+20)['total'],0)
    def test_no_duplicate_or_overlapping_episode(self):
        self.begin('q0',T);self.attempt('q2',T+DAY)
        with patch('time.time',return_value=T+DAY+10):question_ask(self.path,'a','q2','Help')
        self.assertEqual(dashboard(self.path,['a'],T+2*DAY)['total'],1)
    def test_sufficient_observed_advantage_and_isolation(self):
        for i in range(6):
            t=T+i*8*DAY;strategy='direct_explanation' if i<3 else 'hint_first';self.begin(f'q{i*2}',t,strategy);self.attempt(f'q{i*2+1}',t+2*DAY,score=2 if i<3 else 0)
        now=T+49*DAY;self.assertEqual(self.rec(now)['source'],'reviewed_followup_evidence');self.assertEqual(self.rec(now)['strategy'],'direct_explanation');self.assertEqual(self.rec(now,learner='b')['source'],'insufficient_evidence_default');self.assertEqual(self.rec(now,kind='compare-lan-wan')['source'],'insufficient_evidence_default')
        eid=dashboard(self.path,['a'],now)['episodes'][-1]['id']
        with patch('time.time',return_value=now):decide(self.path,eid,'rejected','teacher')
        self.assertEqual(self.rec(now)['source'],'insufficient_evidence_default')
    def test_transfer_only_unseen_same_type_and_no_activity(self):
        self.attempt('q0',T);self.attempt('q1',T+10,learner='a');self.attempt('demo-d1',T+20);register_live(self.path,'a','q10','voice-1')
        with db(self.path) as c:
            x=transfer_candidate(c,'a','q0');self.assertEqual(x['question_id'],'q11');self.assertEqual(x['type_id'],'binary-to-denary');self.assertIsNone(transfer_candidate(c,'a','demo-n1'))
        activity.create(self.path,'a','Homework','homework',['q0'],True,None)
        with db(self.path) as c:self.assertIsNone(transfer_candidate(c,'a','q0'))
    def test_strategy_in_bounded_text_and_live_payload(self):
        set_preferences(self.path,'a',{**DEFAULT,'explanation':'worked_example'});c,h,m=live_context(self.path,'a','demo-d1');g=OpenAIGateway('fake');c['learning_evidence']=m
        for payload in [g.live_payload('v=0',c,h,m),g.text_payload(c,h,'Help')]:self.assertIn('worked_example',json.dumps(payload));self.assertIn('teaching_strategy',json.dumps(payload))
        reply=question_ask(self.path,'a','demo-d1','Another example');self.assertIn('1101',reply['reply']);self.assertIn('transfer_practice',reply)
    def test_failed_tutor_does_not_capture(self):
        self.attempt('q0',T)
        class Fail:
            def respond(self,*a):raise ValueError('fail')
        with patch('time.time',return_value=T+10):
            with self.assertRaises(ValueError):question_ask(self.path,'a','q0','Help',provider=Fail())
        self.assertEqual(dashboard(self.path,['a'],T+20)['total'],0)

    def test_late_review_excluded_and_unconfirmed_outcome_hidden(self):
        eid,_,_=self.begin('q0',T,confirm=False);self.attempt('q1',T+2*DAY,score=2)
        self.assertEqual(self.row(T+3*DAY)['outcome']['status'],'strategy_review_required')
        with patch('time.time',return_value=T+3*DAY):decide(self.path,eid,'confirmed','teacher')
        self.assertEqual(self.row(T+8*DAY)['outcome']['status'],'late_strategy_review')
    def test_pause_does_not_count_as_teaching_hint(self):
        self.assertEqual(self.rec(history=[{'question':'Let me think','reply':'Take your time'}])['strategy'],'hint_first')
