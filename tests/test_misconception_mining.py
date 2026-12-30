import copy,json,tempfile,unittest
from pathlib import Path
from platform_core import init,db,submit,review,student_view
from tutor import live_context
from identity import Identity
from import_data import import_bundle
from migration import upgrade,VERSION
import misconception_mining as m
import teacher_knowledge as k
ROOT=Path(__file__).resolve().parents[1]
T='compare-lan-wan';Q='demo-n1';PW='synthetic-password-12'
A='A LAN uses wireless connections only.'
B='LAN uses only wireless connections.'
MIS={'id':'wireless-only','pattern':'Treats a LAN as necessarily wireless.','hint':'Can devices in a local network be connected by Ethernet?','explanation':'LAN describes geographic scope, not a requirement for wireless transmission. A LAN may use wired or wireless links.','transfer_check':'A school connects PCs with Ethernet. Can it still be a LAN? Explain.'}
class MiningTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup);self.root=Path(tmp.name);self.path=self.root/'class.db';init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
    def answer(self,learner='learner-a',answer=A,score=0,q=Q):
        aid=submit(self.path,learner,q,answer)
        if score is not None:review(self.path,aid,score,'Teacher review')
        return aid
    def pair(self):return self.answer(),self.answer('learner-b',B)
    def scan(self):return m.scan(self.path,T)
    def row(self):return next(x for x in k.dashboard(self.path)['types'] if x['type_id']==T)
    def packet(self):return m.model_packet(self.path,T)
    def semantic(self,packet=None):
        p=packet or self.packet();return {'snapshot_id':p['snapshot_id'],'proposal':{'evidence':[{'ref':x['ref'],'quote':x['answer']} for x in p['answers'][:2]],'misconception':copy.deepcopy(MIS)}}
    def stage_local(self):
        s=self.scan();return m.stage(self.path,T,s['snapshot_id'],'teacher',candidate_id=s['candidates'][0]['id'])
    def stage_semantic(self):
        p=self.packet();return m.stage(self.path,T,p['snapshot_id'],'teacher',semantic_response=self.semantic(p))
    def fill(self):
        d=self.row()['mined_draft'];card=copy.deepcopy(d['card']);card['misconceptions'][-1]=copy.deepcopy(MIS);return d,card
    def test_new_pattern_not_predefined(self):
        self.pair();r=self.scan();self.assertEqual(len(r['candidates']),1);self.assertEqual(r['candidates'][0]['distinct_students'],2);self.assertNotIn(MIS['id'],[x['id'] for x in k.seeds()[T]['misconceptions']]);self.assertEqual(r['candidates'][0]['status'],'unverified')
    def test_synonym_and_word_order_grouping(self):
        self.answer(answer='LAN stores data inside the network.');self.answer('learner-b','LAN keeps information inside the network.');self.assertEqual(len(self.scan()['candidates']),1)
    def test_negation_and_numbers_not_grouped(self):
        self.answer(answer='LAN connects 10 computers only.');self.answer('learner-b','LAN connects 100 computers only.');self.answer('learner-c','LAN does not connect 10 computers only.');self.assertEqual(self.scan()['candidates'],[])
    def test_same_student_repeats_do_not_count(self):
        self.answer();self.answer(answer=B);self.assertEqual(self.scan()['candidates'],[])
    def test_review_and_question_type_filters(self):
        self.answer(score=None);self.answer('learner-b',B,2);self.answer('learner-c',A,q='demo-h1');self.assertEqual(self.scan()['eligible_sample'],0)
    def test_active_annotation_excluded(self):
        k.publish(self.path,T,k.seeds()[T],0,'teacher');a=self.answer();self.answer('learner-b',B);k.annotate(self.path,a,'scope-reversed',A,1,'teacher');self.assertEqual(self.scan()['eligible_sample'],1)
    def test_model_packet_no_db_identifiers(self):
        a,b=self.pair();raw=json.dumps(self.packet());self.assertNotIn(a,raw);self.assertNotIn(b,raw);self.assertNotIn('learner-a',raw);self.assertNotIn('learner-b',raw);self.assertIn('learner_ref',raw)
    def test_local_draft_blank_and_not_published(self):
        self.pair();before=student_view(self.path,'learner-a');result=self.stage_local();d=self.row()['mined_draft'];self.assertEqual(d['card']['misconceptions'][-1]['explanation'],'');self.assertFalse(result['published']);self.assertIsNone(live_context(self.path,'learner-a',Q)[0].get('teacher_knowledge'));self.assertEqual(before,student_view(self.path,'learner-a'))
        with self.assertRaises(ValueError):m.publish(self.path,T,d['draft_id'],d['card'],'teacher',confirmed=True)
    def test_semantic_fills_card_only_after_review(self):
        self.pair();self.stage_semantic();d=self.row()['mined_draft'];self.assertEqual(d['card']['misconceptions'][-1],MIS);self.assertIsNone(self.row()['active_version']);self.assertIsNone(live_context(self.path,'learner-a',Q)[0].get('teacher_knowledge'))
    def test_forged_and_cross_snapshot_evidence_rejected(self):
        self.pair();p=self.packet()
        for ref,quote in [('A9',A),('A1','fabricated quote')]:
            r=self.semantic(p);r['proposal']['evidence'][0]={'ref':ref,'quote':quote}
            with self.assertRaises(ValueError):m.stage(self.path,T,p['snapshot_id'],'teacher',semantic_response=r)
        r=self.semantic(p);r['snapshot_id']='wrong'
        with self.assertRaises(ValueError):m.stage(self.path,T,p['snapshot_id'],'teacher',semantic_response=r)
        self.assertIsNone(self.row()['mined_draft'])
    def test_model_cannot_add_grade_or_emotion_fields(self):
        self.pair();p=self.packet();r=self.semantic(p);r['proposal']['misconception']['score']=0
        with self.assertRaises(ValueError):m.stage(self.path,T,p['snapshot_id'],'teacher',semantic_response=r)
    def test_semantic_abstention(self):
        self.pair();p=self.packet();out=m.stage(self.path,T,p['snapshot_id'],'teacher',semantic_response={'snapshot_id':p['snapshot_id'],'proposal':None});self.assertFalse(out['staged']);self.assertIsNone(self.row()['mined_draft'])
    def test_semantic_same_learner_rejected(self):
        self.answer();self.answer(answer=B);p=self.packet()
        with self.assertRaises(ValueError):m.stage(self.path,T,p['snapshot_id'],'teacher',semantic_response=self.semantic(p))
    def test_stale_snapshot_rejected(self):
        a,b=self.pair();s=self.scan();review(self.path,a,1,'changed review')
        with self.assertRaises(ValueError):m.stage(self.path,T,s['snapshot_id'],'teacher',candidate_id=s['candidates'][0]['id'])
    def test_stale_draft_review_rejected(self):
        a,b=self.pair();self.stage_semantic();d,card=self.fill();review(self.path,a,2,'changed review');self.assertFalse(self.row()['mined_draft']['fresh'])
        with self.assertRaises(ValueError):m.publish(self.path,T,d['draft_id'],card,'teacher',confirmed=True)
    def test_stored_draft_requires_distinct_and_quotable_evidence(self):
        a,b=self.pair();other=self.answer(answer=A+'x'*1500+'tail')
        self.stage_local();d,card=self.fill();self.assertTrue(d['fresh'])
        by_id={e['attempt_id']:e for e in d['evidence']}
        first,second,repeat=by_id[a],by_id[b],by_id[other]
        cases={'singleton':[first], 'duplicate':[first,second,first],
               'one learner':[first,repeat], 'empty':[first,dict(second,quote='')],
               'blank':[first,dict(second,quote=' ')],
               'oversized':[second,dict(repeat,quote='x'*(m.MAX_QUOTE+1))],
               'outside excerpt':[second,dict(repeat,quote='tail')]}
        for label,evidence in cases.items():
            with self.subTest(label=label):
                with db(self.path) as c:
                    c.execute('UPDATE mining_drafts SET evidence=? WHERE type_id=?',(json.dumps(evidence),T))
                self.assertFalse(self.row()['mined_draft']['fresh'])
                with self.assertRaisesRegex(ValueError,'Draft evidence'):
                    m.publish(self.path,T,d['draft_id'],card,'teacher',confirmed=True)
    def test_withdrawal_stales_draft(self):
        k.publish(self.path,T,k.seeds()[T],0,'teacher');self.pair();self.stage_semantic();d,card=self.fill();k.withdraw(self.path,T,1,'teacher');self.assertFalse(self.row()['mined_draft']['fresh'])
        with self.assertRaises(ValueError):m.publish(self.path,T,d['draft_id'],card,'teacher',confirmed=True)
    def test_publish_and_provenance_no_individual_annotations(self):
        self.pair();self.stage_semantic();d,card=self.fill();before=student_view(self.path,'learner-a')
        with self.assertRaises(ValueError):m.publish(self.path,T,d['draft_id'],card,'teacher')
        out=m.publish(self.path,T,d['draft_id'],card,'teacher',confirmed=True);self.assertEqual(out['annotations_added'],0);self.assertEqual(self.row()['active_version'],1);self.assertIsNone(self.row()['mined_draft']);self.assertEqual(len(self.row()['mining_history'][0]['evidence']),2);self.assertEqual(self.row()['counts'],[]);self.assertEqual(before,student_view(self.path,'learner-a'));c=live_context(self.path,'learner-a',Q)[0]['teacher_knowledge'];self.assertEqual(c['prior_teacher_observations'],[]);self.assertNotIn(A,json.dumps(c));self.assertNotIn(B,json.dumps(c))
    def test_discard_and_no_overwrite(self):
        self.pair();self.stage_semantic();d=self.row()['mined_draft']
        with self.assertRaises(ValueError):self.stage_semantic()
        with self.assertRaises(ValueError):m.discard(self.path,T,'other')
        m.discard(self.path,T,d['draft_id']);self.assertIsNone(self.row()['mined_draft']);self.assertIsNone(self.row()['active_version'])
    def test_class_local_only(self):
        self.pair();other=self.root/'other.db';init(other,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json');self.assertEqual(m.scan(other,T)['eligible_sample'],0);p=self.packet()
        with self.assertRaises(ValueError):m.stage(other,T,p['snapshot_id'],'teacher',semantic_response=self.semantic(p))
    def test_migration_idempotent(self):
        upgrade(self.path);self.pair();self.stage_semantic();upgrade(self.path);self.assertTrue(self.row()['mined_draft']['fresh']);self.assertEqual(VERSION,5)
    def test_old_ai_scores_do_not_qualify(self):
        i=Identity(self.root/'pilot');i.create_class('g11',ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json');i.add_account('learner-a','g11','student',PW);p=i.class_path('g11');import_bundle(i,'g11',{'schema':1,'attempts':[{'source_id':'old-1','learner':'learner-a','question_id':Q,'answer':A,'created':1700000000,'old_ai_score':0,'old_ai_feedback':'Old AI'}]},commit=True);self.assertEqual(m.scan(p,T)['eligible_sample'],0)
