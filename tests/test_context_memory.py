import json,tempfile,time,unittest
from pathlib import Path
from platform_core import init,db,submit,review,student_view
from learning_memory import plan,set_preferences,DEFAULT,exposure,related_ids
from context_memory import retrieve
from tutor import live_context,question_ask,question_history,register_live,save_live
from model_gateway import OpenAIGateway
from agent_runtime import payload_units
from tool_agent import ToolSet
ROOT=Path(__file__).resolve().parents[1]

class ContextMemoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=Path(self.tmp.name)/'test.db'
        init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        with db(self.path) as c:
            for i in range(4):
                c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(f'fresh-{i}','Data representation','Synthetic prompt','HIDDEN_RUBRIC',1,'[]'))
                c.execute('INSERT INTO question_tags VALUES(?,?,?)',(f'fresh-{i}','binary-to-denary',f'variant-{i}'))
            c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',('duplicate','Data representation','Synthetic prompt','HIDDEN_RUBRIC',1,'[]'))
            c.execute('INSERT INTO question_tags VALUES(?,?,?)',('duplicate','binary-to-denary','variant-0'))
            c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',('untagged','Other','Synthetic question','HIDDEN_RUBRIC',1,'[]'))
            # A reviewed related type in the current topic.
            c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',('same-topic','Data representation','Synthetic prompt','HIDDEN_RUBRIC',1,'[]'))
            c.execute('INSERT INTO question_tags VALUES(?,?,?)',('same-topic','denary-to-binary','related-1'))
    def attempt(self,q,score=0,help='none_reported',ind=False,learner='a',reviewed=True):
        a=submit(self.path,learner,q,'PRIVATE_ANSWER_'+q,help)
        if reviewed:review(self.path,a,score,'PRIVATE_FEEDBACK_'+q,ind)
        return a
    def retrieve(self,q='demo-d1',learner='a'):return retrieve(self.path,learner,q)
    def test_relevance_before_other_weakness(self):
        self.attempt('same-topic',1);self.attempt('demo-h1',0)
        m=self.retrieve();self.assertEqual([r['type_id'] for r in m['question_types'][:2]],['binary-to-denary','denary-to-binary']);self.assertEqual(m['question_types'][1]['relevance'],'same_topic')
    def test_only_current_type_episodes_and_no_cross_question_raw_data(self):
        self.attempt('fresh-0',1,ind=True);self.attempt('same-topic',0);self.attempt('fresh-1',1,help='used_help');self.attempt('fresh-2',0,learner='b');self.attempt('fresh-3',reviewed=False)
        m=self.retrieve();e=m['reviewed_episodes'];self.assertEqual(len(e),2);self.assertFalse(e[0]['teacher_confirmed_independent']);self.assertEqual(e[0]['help_report'],'used_help');self.assertTrue(e[1]['teacher_confirmed_independent']);self.assertNotIn('PRIVATE_',json.dumps(m));self.assertNotIn('HIDDEN_RUBRIC',json.dumps(m));self.assertEqual(self.retrieve(learner='b')['reviewed_episodes'][0]['score_ratio'],0)
    def test_distinct_variants_and_max_three(self):
        for i in range(4):self.attempt(f'fresh-{i}',1)
        self.attempt('duplicate',0)
        e=self.retrieve()['reviewed_episodes'];self.assertEqual(len(e),3);self.assertEqual(e[0]['score_ratio'],0);self.assertEqual(self.retrieve()['question_types'][0]['reviewed_variants'],4)
    def test_review_revocation_visible_without_cache(self):
        a=self.attempt('fresh-0',1,ind=True);self.assertTrue(self.retrieve()['reviewed_episodes'][0]['teacher_confirmed_independent']);review(self.path,a,0,'Revised',False);e=self.retrieve()['reviewed_episodes'][0];self.assertFalse(e['teacher_confirmed_independent']);self.assertEqual(e['score_ratio'],0)
    def test_unknown_provenance_and_age(self):
        a=self.attempt('fresh-0',1,help='unknown');now=1800000000
        with db(self.path) as c:
            c.execute('DELETE FROM attempt_provenance WHERE attempt_id=?',(a,));c.execute('UPDATE attempts SET created=? WHERE id=?',(now-3*86400,a))
        e=retrieve(self.path,'a','demo-d1',now=now)['reviewed_episodes'][0];self.assertEqual(e['age_days'],3);self.assertEqual(e['help_report'],'unknown');self.assertIsNone(e['recorded_prior_tutor_contact']);self.assertFalse(e['teacher_confirmed_independent'])
    def test_untagged_has_no_guessed_current_type(self):
        self.attempt('fresh-0',0);m=self.retrieve('untagged');self.assertIsNone(m['current_type_id']);self.assertEqual(m['reviewed_episodes'],[]);self.assertEqual(m['question_types'][0]['relevance'],'other_reviewed_type')
    def test_preferences_are_explicit_and_fresh(self):
        m=self.retrieve();self.assertEqual(m['explicit_learning_preferences'],DEFAULT);p={**DEFAULT,'pace':'slower'};set_preferences(self.path,'a',p);self.assertEqual(self.retrieve()['explicit_learning_preferences'],p);self.assertEqual(self.retrieve(learner='b')['explicit_learning_preferences'],DEFAULT)
    def test_context_type_cap(self):
        with db(self.path) as c:
            for i in range(8):
                tid=f'extra-type-{i}';qid=f'extra-question-{i}';topic=c.execute('SELECT topic_id FROM taxonomy_types WHERE id=?',('binary-to-denary',)).fetchone()[0]
                c.execute('INSERT INTO taxonomy_types VALUES(?,?,?,?)',(tid,topic,tid,10+i));c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(qid,'Data representation','Test','rubric',1,'[]'));c.execute('INSERT INTO question_tags VALUES(?,?,?)',(qid,tid,'one'))
        for i in range(8):self.attempt(f'extra-question-{i}',0)
        m=self.retrieve();self.assertEqual(len(m['question_types']),6);self.assertEqual(m['retrieval_limits']['omitted_type_count'],3);self.assertEqual(m['question_types'][0]['relevance'],'current_type')
    def test_history_bounded_but_ui_retains_full_history(self):
        for i in range(9):
            register_live(self.path,'a','demo-d1',f'voice-{i}');save_live(self.path,'a',f'voice-{i}',f'TRANSCRIPT_{i}',True,1,None)
        register_live(self.path,'b','demo-d1','voice-other');save_live(self.path,'b','voice-other','OTHER_STUDENT',True,1,None)
        _,h,_=live_context(self.path,'a','demo-d1');self.assertEqual(len(h),6);self.assertNotIn('TRANSCRIPT_0',json.dumps(h));self.assertIn('TRANSCRIPT_8',json.dumps(h));self.assertNotIn('OTHER_STUDENT',json.dumps(h));self.assertEqual(len(question_history(self.path,'a','demo-d1')),9)
    def test_text_and_voice_same_snapshot_and_whole_episodes(self):
        self.attempt('fresh-0',1,ind=True);c,h,m=live_context(self.path,'a','demo-d1');seen=[]
        class Capture:
            def respond(self,context,history,message):seen.append(context['learning_evidence']);return 'Synthetic reply'
        question_ask(self.path,'a','demo-d1','Help',provider=Capture());self.assertEqual(seen[0],m)
        c['learning_evidence']=m;g=OpenAIGateway('fake')
        for p,kind in [(g.text_payload(c,h,'Help'),'text'),(g.live_payload('v=0',c,h,m),'live')]:
            raw=json.dumps(p);self.assertIn('reviewed_episodes',raw);self.assertIn('teacher_confirmed_independent',raw);self.assertNotIn('PRIVATE_ANSWER_fresh-0',raw);self.assertLessEqual(payload_units(p,kind),18000)
        t=ToolSet(c).execute('get_learning_evidence','{"focus":"current"}');self.assertTrue(t['ok']);self.assertEqual(t['data']['current_type_reviewed_episodes'],m['reviewed_episodes'])
    def test_bulk_exposure_matches_original_rules(self):
        # Includes duplicated variants, voice without transcript and old attempt thread.
        question_ask(self.path,'a','duplicate','Help');register_live(self.path,'a','fresh-1','voice');a=self.attempt('fresh-2',0)
        with db(self.path) as c:
            c.execute('INSERT INTO tutor_turns VALUES(?,?,?,?,?)',(a,1,'Help','Reply',time.time()))
            ids=[r[0] for r in c.execute('SELECT question_id FROM question_tags WHERE type_id=?',('binary-to-denary',))]
            unseen={tuple(related_ids(c,q)) for q in ids if not any(exposure(c,'a',related_ids(c,q)))}
        p=next(t for t in plan(self.path,'a')['types'] if t['type_id']=='binary-to-denary');self.assertEqual(p['unseen_variants'],len(unseen))
        self.assertEqual(next(t for t in plan(self.path,'b')['types'] if t['type_id']=='binary-to-denary')['unseen_variants'],5)
    def test_snapshot_does_not_change_grades_or_plan(self):
        self.attempt('fresh-0',1,ind=True);before=student_view(self.path,'a');p=plan(self.path,'a');self.retrieve();self.assertEqual(before,student_view(self.path,'a'));self.assertEqual(p,plan(self.path,'a'));self.assertNotIn('_context',p['types'][0])
    def test_budget_preserves_required_fields(self):
        self.attempt('fresh-0',1,ind=True);c,h,m=live_context(self.path,'a','demo-d1');c.update(learning_evidence=m,draft='中'*12000,answer='旧'*12000,feedback='评'*12000);g=OpenAIGateway('fake');p=g.text_payload(c,[{'question':'问'*2000,'reply':'答'*4000}]*6,'LATEST');self.assertLessEqual(payload_units(p,'text'),18000);s=json.dumps(p);self.assertIn('explicit_learning_preferences',s);self.assertIn('current_type_id',s);self.assertIn('LATEST',s)
