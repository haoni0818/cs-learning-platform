import json,tempfile,unittest,threading,urllib.request,urllib.error
from pathlib import Path
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from platform_core import init,submit,db,teacher_view,process_one,student_view
import activity,answer_formats
from server import handler
ROOT=Path(__file__).resolve().parents[1]
class ActivitiesEditorsTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'demo.db';init(self.path,ROOT/'demo_questions_editors.json',ROOT/'taxonomy_demo.json')
    def tearDown(self):self.tmp.cleanup()
    def exam(self):return activity.create(self.path,'student-a','Mock','exam',['demo-d1','demo-editor-2'],False,60)
    def test_structured_working(self):
        a=submit(self.path,'student-a','demo-editor-1','ignore me',structured={'kind':'working','working':'32+16+4+1','result':'53'})
        row=teacher_view(self.path)[0];self.assertEqual(row['id'],a);self.assertEqual(row['structured']['result'],'53');self.assertNotIn('ignore me',row['answer']);self.assertIn('53',row['answer']);self.assertNotIn('rubric',next(q for q in student_view(self.path,'student-a')['questions'] if q['id']=='demo-editor-1'))
    def test_table_validation(self):
        for bad in [[[0],[0],[True],[0]],[[0],[0]],[[0],[0],[2],[0]],[[0],[0],[None],[0]]]:
            with self.assertRaises(ValueError):submit(self.path,'student-a','demo-editor-2','fake',structured={'kind':'truth_table','outputs':bad})
        submit(self.path,'student-a','demo-editor-2','',structured={'kind':'truth_table','outputs':[[0],[0],[1],[0]]});self.assertIn('1 | 0 | 1',teacher_view(self.path)[0]['answer'])
    def test_diagram_abstention(self):
        nodes=[{'id':1,'type':'Switch','label':'S','x':.5,'y':.5},{'id':2,'type':'Computer','label':'PC','x':0,'y':1}];p={'kind':'diagram','nodes':nodes,'edges':[[1,2]]}
        submit(self.path,'student-a','demo-editor-3','',structured=p)
        class Never:
            def assess(self,_):raise AssertionError('Do not send diagrams to text assessor')
        self.assertTrue(process_one(self.path,Never()));row=teacher_view(self.path)[0];self.assertEqual(row['structured'],p);self.assertEqual(json.loads(row['result'])['assessor'],'diagram_abstention')
        for edges in [[[1,9]],[[1,2],[2,1]],[[2,2]]]:
            with self.assertRaises(ValueError):submit(self.path,'student-a','demo-editor-3','',structured={**p,'edges':edges})
    def test_mode_and_deadline(self):
        a=self.exam();self.assertFalse(activity.allow_help(self.path,'student-a'));self.assertTrue(activity.allow_help(self.path,'student-b'))
        with self.assertRaises(ValueError):submit(self.path,'student-a','demo-d1','10',activity_id=a)
        with self.assertRaises(ValueError):activity.start(self.path,'student-b',a)
        with patch('activity.time.time',return_value=1000):v=activity.start(self.path,'student-a',a)
        self.assertEqual(v['deadline'],1060)
        with patch('activity.time.time',return_value=1005):
            with self.assertRaises(ValueError):submit(self.path,'student-a','demo-d1','10')
            with self.assertRaises(ValueError):submit(self.path,'student-a','demo-n1','x',activity_id=a)
            aid=submit(self.path,'student-a','demo-d1','10',activity_id=a)
            with self.assertRaises(ValueError):submit(self.path,'student-a','demo-d1','10',activity_id=a)
        with patch('activity.time.time',return_value=1060):
            with self.assertRaises(ValueError):submit(self.path,'student-a','demo-editor-2','',structured={'kind':'truth_table','outputs':[[0],[0],[1],[0]]},activity_id=a)
            self.assertFalse(activity.allow_help(self.path,'student-a'))
        self.assertEqual(activity.teacher_list(self.path)[0]['submitted'],1);self.assertEqual(teacher_view(self.path)[0]['activity']['mode'],'exam');activity.finish(self.path,'student-a',a);self.assertTrue(activity.allow_help(self.path,'student-a'));self.assertIsNone(activity.view(self.path,'student-a'))
    def test_homework_policy(self):
        a=activity.create(self.path,'student-a','HW','homework',['demo-d1'],True,None);self.assertFalse(activity.allow_help(self.path,'student-a','demo-d1'));activity.start(self.path,'student-a',a);self.assertTrue(activity.allow_help(self.path,'student-a','demo-d1'));self.assertFalse(activity.allow_help(self.path,'student-a','demo-d2'))
        with self.assertRaises(ValueError):self.exam()
    def test_http_exam_routes(self):
        http=ThreadingHTTPServer(('127.0.0.1',0),handler(self.path,0));port=http.server_port;http.RequestHandlerClass=handler(self.path,port);t=threading.Thread(target=http.serve_forever,daemon=True);t.start();base=f'http://127.0.0.1:{port}'
        def request(path,role,data=None):
            headers={'Cookie':f'demo_role={role}','Origin':base,'Content-Type':'application/json'};req=urllib.request.Request(base+path,data=None if data is None else json.dumps(data).encode(),headers=headers)
            try:
                with urllib.request.urlopen(req,timeout=2) as r:return r.status,json.load(r)
            except urllib.error.HTTPError as e:return e.code,json.load(e)
        try:
            aid=self.exam();code,v=request('/api/view','student-a');self.assertEqual(v['questions'],[]);self.assertEqual(v['attempts'],[])
            self.assertEqual(request('/api/activities/start','student-a',{'id':aid})[0],200)
            self.assertEqual(request('/api/view','student-a')[1]['questions'][0]['id'],'demo-d1')
            for url in ('/api/learning-plan','/api/question-tutor?question_id=demo-d1','/api/tutor?attempt_id=abc'):
                self.assertEqual(request(url,'student-a')[0],403)
            for url,payload in (('/api/question-tutor',{'question_id':'demo-d1','message':'help'}),('/api/tutor',{'attempt_id':'abc','message':'help'}),('/api/live/start',{})):
                self.assertEqual(request(url,'student-a',payload)[0],403)
            self.assertEqual(request('/api/submit','student-a',{'question_id':'demo-d1','answer':'10'})[0],400)
            self.assertEqual(request('/api/submit','student-a',{'question_id':'demo-d1','answer':'10','activity_id':aid})[0],201)
            self.assertEqual(request('/api/view','student-b')[1]['activity'],None)
            self.assertEqual(request('/api/activities/finish','student-a',{'id':aid})[0],200);self.assertEqual(request('/api/learning-plan','student-a')[0],200)
        finally:http.shutdown();http.server_close();t.join(timeout=2)
