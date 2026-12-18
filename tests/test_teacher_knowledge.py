import copy,json,tempfile,unittest,threading
from pathlib import Path
from platform_core import init,db,submit,review,student_view
from tutor import live_context,question_ask
from model_gateway import OpenAIGateway
import teacher_knowledge as k
from migration import upgrade
from identity import Identity
from import_data import import_bundle
ROOT=Path(__file__).resolve().parents[1]
T='compare-lan-wan';Q='demo-n1';M='scope-reversed';PW='synthetic-pass-1234'
class KnowledgeTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name);self.path=self.root/'class.db';init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_networks_2027.json');self.card=k.seeds()[T]
    def publish(self):return k.publish(self.path,T,self.card,0,'teacher-a')
    def context(self,learner='student-a',qid=Q):return live_context(self.path,learner,qid)[0].get('teacher_knowledge')
    def attempt(self,learner='student-a',reviewed=True):
        aid=submit(self.path,learner,Q,'LAN covers a larger area than WAN.','none_reported')
        if reviewed:review(self.path,aid,0,'Revisit geographical extent')
        return aid
    def test_seed_inventory(self):
        self.assertEqual(len(k.seeds()),30);r=k.dashboard(self.path);self.assertEqual(r['coverage'],{'published':0,'draft_available':30,'total':65});self.assertIsNone(self.context())
    def test_publish_exact_type(self):
        self.assertEqual(self.publish()['version'],1);c=self.context();self.assertEqual(c['version'],1);self.assertEqual(c['type_id'],T);self.assertNotIn('marking_notes',c);self.assertIsNone(self.context(qid='demo-d1'))
    def test_reject_bad_card(self):
        for card in [{}, {**self.card,'summary':'x'*501},{**self.card,'misconceptions':[self.card['misconceptions'][0]]*2}]:
            with self.assertRaises(ValueError):k.publish(self.path,T,card,0,'teacher-a')
        self.assertEqual(k.dashboard(self.path)['coverage']['published'],0)
    def test_revision_conflict_and_withdraw(self):
        self.publish();updated={**self.card,'summary':'Revised comparison'};k.publish(self.path,T,updated,1,'teacher-b')
        with self.assertRaises(ValueError):k.publish(self.path,T,self.card,1,'teacher-a')
        with self.assertRaises(ValueError):k.withdraw(self.path,T,1,'teacher-a')
        k.withdraw(self.path,T,2,'teacher-a');self.assertIsNone(self.context());k.publish(self.path,T,self.card,2,'teacher-a');self.assertEqual(self.context()['version'],3)
        with db(self.path) as c:self.assertEqual([x[0] for x in c.execute('SELECT action FROM knowledge_events ORDER BY id')],['publish','publish','withdraw','publish'])
    def test_annotations_require_review_and_exact_quote(self):
        self.publish();a=self.attempt(reviewed=False)
        with self.assertRaises(ValueError):k.annotate(self.path,a,M,'larger area',1,'teacher-a')
        review(self.path,a,0,'Reviewed');
        for mid,quote,v in [(M,'not in answer',1),('invalid','larger area',1),(M,'larger area',2)]:
            with self.assertRaises(ValueError):k.annotate(self.path,a,mid,quote,v,'teacher-a')
        k.annotate(self.path,a,M,'larger area',1,'teacher-a');self.assertEqual(self.context()['prior_teacher_observations'],[{'misconception_id':M,'observed_answers':1}])
    def test_annotation_no_grading_mutation_and_distinct_counts(self):
        self.publish();a=self.attempt();b=self.attempt();c=self.attempt('student-b');before=student_view(self.path,'student-a');
        for x in (a,b,c,a):k.annotate(self.path,x,M,'larger area',1,'teacher-a')
        self.assertEqual(student_view(self.path,'student-a'),before);r=next(x for x in k.dashboard(self.path)['types'] if x['type_id']==T);self.assertEqual(r['counts'],[{'misconception_id':M,'reviewed_attempts':3,'distinct_students':2}]);self.assertEqual(self.context()['prior_teacher_observations'][0]['observed_answers'],2);self.assertEqual(self.context('student-b')['prior_teacher_observations'][0]['observed_answers'],1)
    def test_re_review_stales_observation(self):
        self.publish();a=self.attempt();k.annotate(self.path,a,M,'larger area',1,'teacher-a');review(self.path,a,1,'Revised');self.assertEqual(self.context()['prior_teacher_observations'],[]);r=next(x for x in k.dashboard(self.path)['types'] if x['type_id']==T);self.assertEqual(r['counts'],[]);self.assertEqual(r['annotations'][0]['current_review'],0);k.annotate(self.path,a,M,'larger area',1,'teacher-a');self.assertEqual(len(self.context()['prior_teacher_observations']),1)
    def test_new_card_does_not_relabel_history(self):
        self.publish();a=self.attempt();k.annotate(self.path,a,M,'larger area',1,'teacher-a');k.publish(self.path,T,self.card,1,'teacher-a');self.assertEqual(self.context()['prior_teacher_observations'],[])
        with db(self.path) as c:self.assertEqual(c.execute('SELECT version FROM knowledge_annotations').fetchone()[0],1)
    def test_unannotate(self):
        self.publish();a=self.attempt();k.annotate(self.path,a,M,'larger area',1,'teacher-a');k.unannotate(self.path,a,T,1,M);self.assertEqual(self.context()['prior_teacher_observations'],[])
    def test_text_and_voice_payload_exclude_private_notes_and_other_learner(self):
        card=copy.deepcopy(self.card);card['marking_notes']='PRIVATE_MARKING_SENTINEL';k.publish(self.path,T,card,0,'teacher-a');a=self.attempt('student-b');k.annotate(self.path,a,M,'LAN covers a larger area than WAN.',1,'teacher-a');c,h,m=live_context(self.path,'student-a',Q);c['learning_evidence']=m;g=OpenAIGateway('fake')
        for p in (g.text_payload(c,h,'Help'),g.live_payload('v=0',c,h,m)):
            raw=json.dumps(p);self.assertIn('teacher_knowledge',raw);self.assertIn('scope-reversed',raw);self.assertNotIn('PRIVATE_MARKING_SENTINEL',raw);self.assertNotIn('LAN covers a larger area than WAN.',raw);self.assertNotIn('student-b',raw)
        self.assertEqual(c['teacher_knowledge']['prior_teacher_observations'],[])
    def test_scripted_tutor_uses_approved_card(self):
        self.publish();r=question_ask(self.path,'student-a',Q,'Help');self.assertIn(self.card['misconceptions'][0]['hint'],r['reply']);r=question_ask(self.path,'student-a',Q,'Still unsure');self.assertIn(self.card['misconceptions'][0]['explanation'],r['reply'])
    def test_seed_only_mode(self):
        with self.assertRaises(ValueError):k.publish(self.path,T,{**self.card,'summary':'Unapproved private note'},0,'teacher-a',seed_only=True)
        k.publish(self.path,T,self.card,0,'teacher-a',seed_only=True)
    def test_migration_retains_original_questions(self):
        upgrade(self.path);before=student_view(self.path,'student-a');self.publish();upgrade(self.path);self.assertEqual(student_view(self.path,'student-a'),before)
    def test_imported_old_ai_is_not_evidence(self):
        i=Identity(self.root/'pilot');i.create_class('g11',ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json');i.add_account('learner-a','g11','student',PW);p=i.class_path('g11');k.publish(p,T,self.card,0,'teacher-a')
        import_bundle(i,'g11',{'schema':1,'attempts':[{'source_id':'old-1','learner':'learner-a','question_id':Q,'answer':'LAN covers a larger area than WAN.','created':1700000000,'old_ai_score':0,'old_ai_feedback':'Old AI claims misconception'}]},commit=True)
        a=student_view(p,'learner-a')['attempts'][0]['id'];
        with self.assertRaises(ValueError):k.annotate(p,a,M,'larger area',1,'teacher-a')
        self.assertEqual(live_context(p,'learner-a',Q)[0]['teacher_knowledge']['prior_teacher_observations'],[])
    def test_literal_candidates_unverified_and_bounded_to_published_pattern(self):
        self.publish();a=self.attempt();self.attempt('student-b',reviewed=False)
        row=lambda:next(x for x in k.dashboard(self.path)['types'] if x['type_id']==T)
        self.assertEqual(len(row()['candidates']),1);candidate=row()['candidates'][0];self.assertEqual(candidate['attempt_id'],a);self.assertEqual(candidate['status'],'unverified_literal_cue');self.assertEqual(row()['counts'],[]);self.assertEqual(self.context()['prior_teacher_observations'],[])
        k.annotate(self.path,a,M,candidate['evidence'],1,'teacher-a');self.assertEqual(row()['candidates'],[])
        changed=copy.deepcopy(self.card);changed['misconceptions'][0]['pattern']='Different interpretation';k.publish(self.path,T,changed,1,'teacher-a');self.assertEqual(row()['candidates'],[])
