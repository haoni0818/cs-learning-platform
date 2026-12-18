"""Exercise bounded planning, tool selection, observation and replanning."""
import json,tempfile,time,unittest,threading,urllib.request,urllib.error
from pathlib import Path
from http.server import ThreadingHTTPServer
from platform_core import init,db,submit,review,teacher_view
from study_planner import start,advance,view,class_summary,MAX_STEPS
from learning_memory import plan
from tutor import question_ask
from activity import create
from migration import upgrade
from server import handler
from identity import Identity
ROOT=Path(__file__).resolve().parents[1]
FOCUS='binary-to-denary'

class StudyPlannerTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'study.db';self.learner='student-a'
        init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        with db(self.path) as c:
            for q,v in [('variant-b','binary-example-2'),('variant-c','binary-example-3'),('duplicate-a','binary-example-1')]:
                c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Data representation','Synthetic question','One mark',1,'[]'))
                c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,FOCUS,v))
    def tearDown(self):self.tmp.cleanup()
    def begin(self,**kwargs):return start(self.path,self.learner,**kwargs)
    def go(self,data,command='check',**kwargs):return advance(self.path,self.learner,data['session']['id'],data['current']['id'],command,**kwargs)
    def submit(self,q,help='none_reported',learner=None):return submit(self.path,learner or self.learner,q,'answer',help)
    def state(self):return next(t for t in plan(self.path,self.learner)['types'] if t['type_id']==FOCUS)
    def test_start_resume_and_read_only_status(self):
        a=self.begin(minutes=15,focus_type=FOCUS)
        self.assertEqual(a['current']['kind'],'practice');self.assertEqual(a['current']['question_id'],'demo-d1')
        b=self.begin(minutes=30,goal='coverage');self.assertEqual(a['session']['id'],b['session']['id']);self.assertEqual(b['session']['minutes'],15)
        self.assertEqual(a['current']['id'],view(self.path,self.learner)['current']['id'])
        self.assertEqual(self.go(a)['current']['id'],a['current']['id']);self.assertEqual(len(teacher_view(self.path)),0)
    def test_weakness_review_then_new_variant(self):
        aid=self.submit('demo-d1');review(self.path,aid,0,'Check place values',True)
        a=self.begin(focus_type=FOCUS);self.assertEqual(a['current']['kind'],'review_feedback');self.assertEqual(a['current']['source_attempt'],aid)
        b=self.go(a,'complete_review');self.assertEqual(b['steps'][0]['outcome'],'review_acknowledged')
        self.assertEqual(b['current']['question_id'],'variant-b');self.assertEqual(self.state()['state'],'needs_practice')
        self.assertEqual(len(teacher_view(self.path)),1)
    def test_unsubmitted_task_cannot_be_faked(self):
        a=self.begin(focus_type=FOCUS)
        with self.assertRaises(ValueError):self.go(a,'complete_review')
        self.submit(a['current']['question_id'],learner='student-b')
        self.assertFalse(view(self.path,self.learner)['ready_to_advance']);self.assertEqual(self.go(a)['current']['id'],a['current']['id'])
    def test_observation_pending_then_teacher_review(self):
        a=self.begin(focus_type=FOCUS);aid=self.submit(a['current']['question_id'])
        self.assertTrue(view(self.path,self.learner)['ready_to_advance']);b=self.go(a)
        self.assertEqual(b['session']['reason'],'awaiting_teacher_review');self.assertEqual(b['steps'][0]['outcome'],'submitted_awaiting_review');self.assertEqual(self.state()['independent_variants'],0)
        review(self.path,aid,1,'ok',True);b=view(self.path,self.learner)
        self.assertEqual(b['steps'][0]['outcome'],'submitted_awaiting_review');self.assertEqual(b['steps'][0]['current_evidence_status'],'reviewed_independent_pass')
        c=self.begin(focus_type=FOCUS);self.assertEqual(c['current']['question_id'],'variant-b')
    def test_assisted_pass_never_becomes_mastery(self):
        a=self.begin(focus_type=FOCUS);q=a['current']['question_id'];question_ask(self.path,self.learner,q,'Please explain')
        aid=self.submit(q);review(self.path,aid,1,'correct',False);b=self.go(a)
        self.assertEqual(b['steps'][0]['outcome'],'reviewed_pass_not_independent');self.assertEqual(self.state()['independent_variants'],0)
        self.assertEqual(b['current']['question_id'],'variant-b')
    def test_replan_uses_recent_review_and_does_not_repeat_variant(self):
        a=self.begin(focus_type=FOCUS);aid=self.submit(a['current']['question_id']);review(self.path,aid,1,'ok',True)
        b=self.go(a);self.assertEqual(b['current']['question_id'],'variant-b')
        aid=self.submit('variant-b');review(self.path,aid,1,'ok',True);c=self.go(b)
        self.assertEqual(c['session']['reason'],'no_practice_due');self.assertEqual(self.state()['state'],'independent_target_met')
        self.assertEqual([s['question_id'] for s in c['steps']],['demo-d1','variant-b'])
    def test_teacher_revision_changes_current_evidence_not_historical_observation(self):
        a=self.begin(focus_type=FOCUS);aid=self.submit(a['current']['question_id']);review(self.path,aid,1,'ok',True);b=self.go(a)
        review(self.path,aid,0,'corrected',False);v=view(self.path,self.learner)
        self.assertEqual(v['steps'][0]['outcome'],'reviewed_independent_pass');self.assertEqual(v['steps'][0]['current_evidence_status'],'reviewed_below_target')
        c=self.go(b,'skip');self.assertEqual(c['current']['kind'],'review_feedback');self.assertEqual(c['current']['source_attempt'],aid)
    def test_skip_no_duplicate_and_stale_request_rejected(self):
        a=self.begin(focus_type=FOCUS);b=self.go(a,'skip');self.assertEqual(b['current']['question_id'],'variant-b')
        with self.assertRaises(ValueError):self.go(a,'skip')
        c=self.go(b,'skip');self.assertEqual(c['current']['question_id'],'variant-c');d=self.go(c,'skip')
        self.assertEqual(d['session']['reason'],'remaining_tasks_skipped');self.assertEqual(len(d['steps']),3)
    def test_due_review_preferred_and_only_unseen(self):
        for q in ['demo-d1','variant-b']:
            aid=self.submit(q);review(self.path,aid,1,'ok',True)
        with db(self.path) as c:c.execute('UPDATE attempts SET created=created-4*86400 WHERE learner=?',(self.learner,))
        a=self.begin(goal='due_review');self.assertEqual(a['current']['reason'],'spaced_review_due');self.assertEqual(a['current']['question_id'],'variant-c')
    def test_goal_changes_priority(self):
        aid=self.submit('demo-d1');review(self.path,aid,0,'wrong',True)
        a=self.begin(goal='coverage');self.assertEqual(a['current']['reason'],'unassessed_type');self.assertEqual(a['current']['type_id'],'bits-and-bytes')
    def test_missing_variants_and_no_questions(self):
        a=self.begin(focus_type='denary-to-binary');self.assertEqual(a['session']['reason'],'additional_variants_needed');self.assertEqual(a['steps'],[])
        aid=self.submit('demo-d2');review(self.path,aid,1,'ok',True)
        b=self.begin(focus_type='bits-and-bytes');self.assertEqual(b['session']['reason'],'additional_variants_needed')
    def test_task_cap(self):
        with db(self.path) as c:
            for n in range(8):
                q='extra-'+str(n);c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Data','Synthetic','1',1,'[]'));c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,FOCUS,q))
        a=self.begin(focus_type=FOCUS)
        for _ in range(MAX_STEPS):a=self.go(a,'skip')
        self.assertEqual(a['session']['reason'],'task_budget_reached');self.assertEqual(len(a['steps']),MAX_STEPS)
    def test_time_cap_and_expired_resume_preserve_observation(self):
        t=time.time();a=self.begin(minutes=5,focus_type=FOCUS,now=t);aid=self.submit(a['current']['question_id'])
        v=view(self.path,self.learner,now=t+301);self.assertEqual(v['state'],'expired');self.assertIsNone(v['current'])
        b=self.go(a,now=t+301);self.assertEqual(b['session']['reason'],'time_budget_reached');self.assertEqual(b['steps'][0]['observed_attempt'],aid)
        c=self.begin(focus_type=FOCUS,now=t+302);self.assertNotEqual(c['session']['id'],a['session']['id'])
    def test_scope_and_activity_lock(self):
        a=self.begin(focus_type=FOCUS);self.assertIsNone(view(self.path,'student-b')['session'])
        with self.assertRaises(ValueError):advance(self.path,'student-b',a['session']['id'],a['current']['id'],'skip')
        create(self.path,self.learner,'Mock','exam',['demo-d1'],False,60)
        for action in [lambda:self.begin(),lambda:view(self.path,self.learner),lambda:self.go(a,'skip')]:
            with self.assertRaises(ValueError):action()
    def test_validation_and_aggregate(self):
        for kwargs in [{'minutes':True},{'minutes':31},{'goal':'invented'},{'focus_type':'not-in-catalog'}]:
            with self.assertRaises(ValueError):self.begin(**kwargs)
        a=self.begin();self.go(a,'stop');start(self.path,'student-b')
        report=class_summary(self.path,[self.learner]);self.assertEqual(report['sessions'],{'ended_or_expired':1});self.assertEqual(report['stop_reasons'],{'student_stopped':1});self.assertNotIn(self.learner,str(report));self.assertNotIn('student-b',str(report))
    def test_v1_additive_migration_preserves_attempts(self):
        aid=self.submit('demo-d1');review(self.path,aid,1,'ok',True)
        with db(self.path) as c:c.execute('DROP TABLE study_steps');c.execute('DROP TABLE study_sessions');c.execute('PRAGMA user_version=1')
        upgrade(self.path);self.assertEqual(self.state()['independent_variants'],1);self.assertEqual(self.begin(focus_type=FOCUS)['current']['question_id'],'variant-b')

class StudyPlannerHTTP(unittest.TestCase):
    def test_authenticated_scope_and_auto_replan(self):
        with tempfile.TemporaryDirectory() as tmp:
            ident=Identity(Path(tmp)/'pilot');pw='synthetic-password-123'
            for cl in ('a','b'):ident.create_class(cl,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
            for name,cl,kind in [('pupil-a','a','student'),('pupil-other','a','student'),('pupil-b','b','student'),('teacher-a','a','teacher'),('teacher-b','b','teacher')]:ident.add_account(name,cl,kind,pw)
            tokens={n:ident.login(n,pw) for n in ['pupil-a','pupil-other','pupil-b','teacher-a','teacher-b']}
            http=ThreadingHTTPServer(('127.0.0.1',0),handler(None,0,identity=ident));port=http.server_port;http.RequestHandlerClass=handler(None,port,identity=ident)
            thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start();base=f'http://127.0.0.1:{port}'
            def call(path,user,data=None):
                req=urllib.request.Request(base+path,headers={'Cookie':'pilot_session='+tokens[user],'Origin':base,'Content-Type':'application/json'},data=None if data is None else json.dumps(data).encode())
                try:
                    with urllib.request.urlopen(req,timeout=3) as r:return r.status,json.load(r)
                except urllib.error.HTTPError as e:return e.code,json.load(e)
            try:
                code,a=call('/api/study-session','pupil-a',{'op':'start','minutes':5,'goal':'balanced','learner':'pupil-b'});self.assertEqual(code,200)
                self.assertIsNone(call('/api/study-session','pupil-b')[1]['session']);self.assertIsNone(call('/api/study-session','pupil-other')[1]['session'])
                data={'op':'advance','session_id':a['session']['id'],'step_id':a['current']['id'],'command':'skip'}
                self.assertEqual(call('/api/study-session','pupil-b',data)[0],400);self.assertEqual(call('/api/study-session','pupil-other',data)[0],400)
                self.assertEqual(call('/api/study-session','teacher-a',data)[0],403);self.assertEqual(call('/api/study-summary','pupil-a')[0],404)
                self.assertEqual(call('/api/study-summary','teacher-b')[1]['sessions'],{})
                self.assertEqual(call('/api/study-summary','teacher-a')[1]['sessions'],{'active':1})
                self.assertEqual(call('/api/submit','pupil-a',{'question_id':a['current']['question_id'],'answer':'10','help_report':'none_reported'})[0],201)
                self.assertTrue(call('/api/study-session','pupil-a')[1]['ready_to_advance']);data['command']='check'
                status,b=call('/api/study-session','pupil-a',data);self.assertEqual(status,200);self.assertEqual(b['steps'][0]['outcome'],'submitted_awaiting_review');self.assertNotEqual(a['current']['type_id'],b['current']['type_id'])
                self.assertEqual(call('/api/study-session','pupil-a',data)[0],400)
                self.assertEqual(call('/api/activities/create','teacher-a',{'learner':'pupil-a','title':'Mock','mode':'exam','questions':['demo-d1'],'tutor_allowed':False,'duration_seconds':60})[0],201)
                self.assertEqual(call('/api/study-session','pupil-a')[0],403);self.assertEqual(call('/api/study-session','pupil-a',{'op':'start'})[0],403)
            finally:http.shutdown();http.server_close();thread.join(timeout=3)
