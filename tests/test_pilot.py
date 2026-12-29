import copy,json,tempfile,unittest,threading,urllib.request,urllib.error,time
from pathlib import Path
from http.server import ThreadingHTTPServer
from identity import Identity
from platform_core import db,student_view,teacher_view,review,process_one
from server import handler
from import_data import import_bundle
from backup import snapshot,restore
from migration import upgrade
from learning_memory import plan
ROOT=Path(__file__).resolve().parents[1]
PW='synthetic-pass-1234'

class PilotData(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name)
        self.ident=Identity(self.root/'pilot');self.ident.create_class('g11',ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json');self.ident.add_account('learner-a','g11','student',PW)
        self.path=self.ident.class_path('g11')
        self.bundle={'schema':1,'questions':[{'id':'custom-n1','topic':'Communication','prompt':'Name one type of network.','rubric':'Award 1 for LAN or WAN.','max_marks':1}], 'attempts':[{'source_id':'archive-01','learner':'learner-a','question_id':'custom-n1','answer':'LAN','created':1700000000,'old_ai_score':1,'old_ai_feedback':'Old AI comment'}]}
    def test_password_and_expiration(self):
        token=self.ident.login('learner-a',PW,now=1000);self.assertTrue(token)
        self.assertIsNone(self.ident.login('learner-a','wrong',now=1001));self.assertEqual(self.ident.session(token,now=1001)['kind'],'student');self.assertIsNone(self.ident.session(token,now=29800))
        with db(self.ident.path) as c:
            self.assertNotEqual(c.execute('SELECT digest FROM accounts').fetchone()[0],PW);self.assertNotEqual(c.execute('SELECT token_hash FROM sessions').fetchone()[0],token)
    def test_disable_revokes_sessions(self):
        token=self.ident.login('learner-a',PW);self.ident.disable('learner-a');self.assertIsNone(self.ident.session(token));self.assertIsNone(self.ident.login('learner-a',PW));self.assertEqual(self.ident.active_roster('g11'),())
    def test_dry_run_and_idempotence(self):
        result=import_bundle(self.ident,'g11',self.bundle);self.assertEqual(result['questions_added'],1);self.assertEqual(result['attempts_added'],1);self.assertFalse(result['committed']);self.assertEqual(teacher_view(self.path),[])
        self.assertNotIn('custom-n1',[q['id'] for q in student_view(self.path,'learner-a')['questions']]);self.assertEqual(import_bundle(self.ident,'g11',self.bundle,commit=True)['attempts_added'],1)
        again=import_bundle(self.ident,'g11',self.bundle,commit=True);self.assertEqual((again['questions_existing'],again['attempts_existing']),(1,1));self.assertEqual(len(teacher_view(self.path)),1)
    def test_legacy_ai_marks_not_published(self):
        import_bundle(self.ident,'g11',self.bundle,commit=True);a=teacher_view(self.path)[0];self.assertEqual(a['imported_history']['old_ai_score'],1);self.assertIsNone(a['score']);self.assertEqual(a['help_report'],'unknown');self.assertNotIn('imported_history',student_view(self.path,'learner-a')['attempts'][0]);self.assertIsNone(student_view(self.path,'learner-a')['attempts'][0]['score'])
        with self.assertRaises(ValueError):review(self.path,a['id'],1,'reviewed',True)
        review(self.path,a['id'],1,'reviewed',False);self.assertEqual(student_view(self.path,'learner-a')['attempts'][0]['score'],1)
    def test_bad_row_rolls_back_all(self):
        bad=copy.deepcopy(self.bundle);bad['attempts'].append({**bad['attempts'][0],'source_id':'bad','learner':'other-class-person'})
        with self.assertRaises(ValueError):import_bundle(self.ident,'g11',bad,commit=True)
        self.assertEqual(teacher_view(self.path),[]);self.assertNotIn('custom-n1',[q['id'] for q in student_view(self.path,'learner-a')['questions']])
    def test_conflict_rejected(self):
        import_bundle(self.ident,'g11',self.bundle,commit=True);changed=copy.deepcopy(self.bundle);changed['attempts'][0]['answer']='WAN'
        with self.assertRaises(ValueError):import_bundle(self.ident,'g11',changed,commit=True)
        changed=copy.deepcopy(self.bundle);changed['questions'][0]['prompt']='Different question'
        with self.assertRaises(ValueError):import_bundle(self.ident,'g11',changed,commit=True)
    def test_backup_restore_and_session_removal(self):
        import_bundle(self.ident,'g11',self.bundle,commit=True);token=self.ident.login('learner-a',PW)
        manifest=snapshot(self.ident.root,self.root/'snap');self.assertEqual(set(manifest['files']),{'identity.db','g11.class.db'});self.assertEqual(restore(self.root/'snap',self.root/'restored')['restored_classes'],1)
        restored=Identity(self.root/'restored');self.assertIsNone(restored.session(token));self.assertTrue(restored.login('learner-a',PW));self.assertEqual(teacher_view(restored.class_path('g11')),teacher_view(self.path));self.assertTrue(self.ident.session(token))
        with self.assertRaises(ValueError):restore(self.root/'snap',self.root/'restored')
    def test_backup_tamper_rejected(self):
        snapshot(self.ident.root,self.root/'snap');f=self.root/'snap'/'g11.class.db';f.write_bytes(f.read_bytes()+b'bad')
        with self.assertRaises(ValueError):restore(self.root/'snap',self.root/'restored')
        self.assertFalse((self.root/'restored').exists())
    def test_version_guard(self):
        upgrade(self.path)
        with db(self.path) as c:self.assertEqual(c.execute('PRAGMA user_version').fetchone()[0],5);c.execute('PRAGMA user_version=99')
        with self.assertRaises(ValueError):upgrade(self.path)
    def test_import_tagged_evidence_not_independent(self):
        b={'schema':1,'attempts':[{'source_id':'tagged','learner':'learner-a','question_id':'demo-d1','answer':'10','created':1700000000,'old_ai_score':1}]}
        import_bundle(self.ident,'g11',b,commit=True);t=next(t for t in plan(self.path,'learner-a')['types'] if t['type_id']=='binary-to-denary');self.assertEqual(t['independent_variants'],0);self.assertEqual(t['reviewed_variants'],0)
        process_one(self.path);a=teacher_view(self.path)[0];self.assertIsNone(a['score']);review(self.path,a['id'],1,'verified',False);t=next(t for t in plan(self.path,'learner-a')['types'] if t['type_id']=='binary-to-denary');self.assertEqual(t['reviewed_variants'],1);self.assertEqual(t['independent_variants'],0)

class PilotHTTP(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup);self.ident=Identity(Path(tmp.name)/'pilot')
        for cl in ('g11a','g11b'):self.ident.create_class(cl,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        for user,cl,kind in [('teacher-a','g11a','teacher'),('teacher-b','g11b','teacher'),('pupil-a','g11a','student'),('pupil-b','g11a','student'),('pupil-c','g11b','student')]:self.ident.add_account(user,cl,kind,PW)
        self.http=ThreadingHTTPServer(('127.0.0.1',0),handler(None,0,identity=self.ident));port=self.http.server_port;self.http.RequestHandlerClass=handler(None,port,identity=self.ident);self.base=f'http://127.0.0.1:{port}';self.thread=threading.Thread(target=self.http.serve_forever,daemon=True);self.thread.start();self.addCleanup(self.stop)
    def stop(self):self.http.shutdown();self.http.server_close();self.thread.join(timeout=3)
    def call(self,path,token=None,data=None,*,origin=None,cookie=None):
        headers={'Origin':self.base if origin is None else origin,'Content-Type':'application/json'}
        if token:headers['Cookie']='pilot_session='+token
        if cookie:headers['Cookie']=cookie
        req=urllib.request.Request(self.base+path,headers=headers,data=None if data is None else json.dumps(data).encode())
        try:
            with urllib.request.urlopen(req,timeout=4) as r:return r.status,json.load(r),r.headers.get('Set-Cookie')
        except urllib.error.HTTPError as e:return e.code,json.load(e),None
    def login(self,user):
        code,_,cookie=self.call('/api/login',data={'username':user,'password':PW});self.assertEqual(code,200);self.assertIn('HttpOnly',cookie);self.assertIn('SameSite=Strict',cookie);return cookie.split(';')[0].split('=',1)[1]
    def test_no_demo_impersonation_or_csrf(self):
        self.assertIsNone(self.call('/api/view',cookie='demo_role=teacher')[1]['role']);self.assertEqual(self.call('/demo/teacher')[0],404);self.assertEqual(self.call('/api/class-overview',cookie='demo_role=teacher')[0],403)
        self.assertEqual(self.call('/api/login',data={'username':'teacher-a','password':PW},origin='http://evil.example')[0],403)
        self.assertEqual(self.call('/api/submit',data={'question_id':'demo-d1','answer':'10'})[0],403)
    def test_class_and_student_isolation(self):
        s=self.login('pupil-a');s2=self.login('pupil-b');ta=self.login('teacher-a');tb=self.login('teacher-b')
        data={'question_id':'demo-d1','answer':'10','learner':'pupil-c','class_id':'g11b'};status,a,_=self.call('/api/submit',s,data);self.assertEqual(status,201)
        self.assertEqual(self.call('/api/view',s)[1]['attempts'][0]['id'],a['id']);self.assertEqual(self.call('/api/view',s2)[1]['attempts'],[])
        self.assertEqual(self.call('/api/view',ta)[1]['attempts'][0]['learner'],'pupil-a');self.assertEqual(self.call('/api/view',tb)[1]['attempts'],[])
        self.assertEqual(self.call('/api/review',tb,{'id':a['id'],'score':1})[0],400);self.assertEqual(self.call('/api/review',s,{'id':a['id'],'score':1})[0],403)
        self.assertEqual(self.call('/api/review',ta,{'id':a['id'],'score':1})[0],200)
        self.assertEqual(self.call('/api/view',ta)[1]['attempts'][0]['last_review_audit']['reviewer'],'teacher-a')
        self.assertNotIn('last_review_audit',self.call('/api/view',s)[1]['attempts'][0])
        self.assertEqual(self.call('/api/review',ta,{'id':a['id'],'score':0})[0],200)
        with db(self.ident.class_path('g11a')) as c:self.assertEqual([tuple(x) for x in c.execute('SELECT previous_score,new_score FROM review_audit ORDER BY id')],[(None,1),(1,0)])
        self.assertEqual(self.call('/api/tutor?attempt_id='+a['id'],s2)[0],404)
        self.assertEqual(self.call('/api/class-overview',ta)[1]['roster'],['pupil-a','pupil-b']);self.assertEqual(self.call('/api/class-overview',tb)[1]['roster'],['pupil-c'])
    def test_assignment_and_eval_access(self):
        t=self.login('teacher-a');s=self.login('pupil-a');p={'learner':'pupil-c','title':'Test','mode':'exam','questions':['demo-d1'],'tutor_allowed':False,'duration_seconds':60}
        self.assertEqual(self.call('/api/activities/create',t,p)[0],400)
        status,a,_=self.call('/api/activities/create',t,{**p,'learner':'pupil-a'});self.assertEqual(status,201);self.assertEqual(self.call('/api/activities/start',s,{'id':a['id']})[0],200)
        self.assertEqual(self.call('/api/question-tutor',s,{'question_id':'demo-d1','message':'Help'})[0],403)
        self.assertEqual(self.call('/api/eval-summary',s)[0],404)
        code,r,_=self.call('/api/eval-summary',t)
        if (ROOT/'eval_data'/'offline_v019.json').exists():
            self.assertEqual(code,200);self.assertEqual(r['grading']['abstained'],11);self.assertEqual(r['evidence_scope'],'synthetic_offline')
        else:self.assertEqual((code,r),(503,{'error':'Evaluation summary unavailable'}))
        from unittest.mock import patch
        with patch('eval_dashboard.summary',side_effect=FileNotFoundError):self.assertEqual(self.call('/api/eval-summary',t)[:2],(503,{'error':'Evaluation summary unavailable'}))
        with patch('eval_dashboard.summary',return_value={'ok':True}):self.assertEqual(self.call('/api/eval-summary',t)[:2],(200,{'ok':True}))
    def test_logout_and_disable(self):
        token=self.login('pupil-a');self.assertEqual(self.call('/api/logout',token,{})[0],200);self.assertIsNone(self.call('/api/view',token)[1]['role'])
        token=self.login('pupil-a');self.ident.disable('pupil-a');self.assertIsNone(self.call('/api/view',token)[1]['role'])
    def test_teacher_knowledge_scope_and_identity(self):
        import teacher_knowledge as k
        ta=self.login('teacher-a');tb=self.login('teacher-b');s=self.login('pupil-a');card=k.seeds()['compare-lan-wan'];data={'op':'publish','type_id':'compare-lan-wan','expected_version':0,'card':card,'class_id':'g11b','actor':'forged'}
        self.assertEqual(self.call('/api/teacher-knowledge',s)[0],403);self.assertEqual(self.call('/api/teacher-knowledge',s,data)[0],403)
        self.assertEqual(self.call('/api/teacher-knowledge',ta,data)[0],200)
        self.assertEqual(self.call('/api/teacher-knowledge',ta)[1]['coverage']['published'],1);self.assertEqual(self.call('/api/teacher-knowledge',tb)[1]['coverage']['published'],0)
        with db(self.ident.class_path('g11a')) as c:self.assertEqual(c.execute('SELECT actor FROM knowledge_cards').fetchone()[0],'teacher-a')
        self.assertNotIn('teacher_knowledge',self.call('/api/view',s)[1])
    def test_mining_http_class_scope_and_draft_permissions(self):
        ta=self.login('teacher-a');tb=self.login('teacher-b');sa=self.login('pupil-a');sb=self.login('pupil-b')
        for token,answer in [(sa,'A LAN uses wireless connections only.'),(sb,'LAN uses only wireless connections.')]:
            code,a,_=self.call('/api/submit',token,{'question_id':'demo-n1','answer':answer});self.assertEqual(code,201)
            self.assertEqual(self.call('/api/review',ta,{'id':a['id'],'score':0})[0],200)
        scan={'op':'mine_scan','type_id':'compare-lan-wan','class_id':'g11b'}
        self.assertEqual(self.call('/api/teacher-knowledge',sa,scan)[0],403)
        self.assertEqual(self.call('/api/teacher-knowledge',sa,{**scan,'op':'mine_packet'})[0],403)
        status,r,_=self.call('/api/teacher-knowledge',ta,scan);self.assertEqual(status,200);self.assertEqual(len(r['candidates']),1)
        self.assertEqual(self.call('/api/teacher-knowledge',tb,scan)[1]['eligible_sample'],0)
        d={**scan,'op':'mine_stage','snapshot_id':r['snapshot_id'],'candidate_id':r['candidates'][0]['id'],'actor':'forged'}
        self.assertEqual(self.call('/api/teacher-knowledge',tb,d)[0],400);self.assertEqual(self.call('/api/teacher-knowledge',sa,d)[0],403)
        self.assertEqual(self.call('/api/teacher-knowledge',ta,d)[0],200)
        with db(self.ident.class_path('g11a')) as c:self.assertEqual(c.execute('SELECT actor FROM mining_drafts').fetchone()[0],'teacher-a')
        self.assertNotIn('mined_draft',json.dumps(self.call('/api/view',sa)[1]))
