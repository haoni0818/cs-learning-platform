import json,tempfile,unittest,threading
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from http.server import ThreadingHTTPServer
from platform_core import init,student_view,submit,teacher_view
from tutor import question_ask,live_context,question_history
from model_gateway import OpenAIGateway
from agent_runtime import payload_units
from server import handler,validate_synthetic_start
import multimodal,activity
ROOT=Path(__file__).resolve().parents[1]
T='demo-editor-2';D='demo-editor-3';L='demo-editor-4';W='demo-editor-1'

def table(*rows):return {'kind':'truth_table','outputs':[[r] for r in rows]}
def node(i,t,label=''):return {'id':i,'type':t,'label':label,'x':.4,'y':.5}
def diagram(nodes,edges):return {'kind':'diagram','nodes':nodes,'edges':edges}

class MultiTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=Path(self.tmp.name)/'test.db';init(self.path,ROOT/'demo_questions_editors.json',ROOT/'taxonomy_demo.json')
    def inspect(self,q,s):return live_context(self.path,'student-a',q,structured=s)[0]['structured_context']
    def test_table_partial_and_wrong_cells(self):
        r=self.inspect(T,table(1,None,1,0));self.assertEqual([(f['kind'],f['target']['row']) for f in r['observations']],[('check',0),('incomplete',1)]);self.assertEqual(r['answer'],table(1,None,1,0))
    def test_correct_table_no_hints(self):self.assertEqual(self.inspect(T,table(0,0,1,0))['observations'],[])
    def test_unknown_expression_structure_only(self):
        cfg={'kind':'truth_table','inputs':2,'columns':['A','B','X']};self.assertEqual(multimodal.inspect(cfg,table(1,1,1,1),'Different expression'),[])
    def test_working_partial(self):
        r=self.inspect(W,{'kind':'working','working':'','result':'52'});self.assertEqual([f['target']['field'] for f in r['observations']],['working','result'])
    def test_wrong_star_edge_and_missing_switch_link(self):
        n=[node(1,'Switch'),node(2,'Computer'),node(3,'Computer'),node(4,'Computer')];r=self.inspect(D,diagram(n,[[1,2],[2,3],[1,4]]));self.assertIn({'type':'edge','from':2,'to':3},[x['target'] for x in r['observations']]);self.assertIn({'type':'node','id':3},[x['target'] for x in r['observations']]);self.assertEqual(self.inspect(D,diagram(n,[[1,2],[1,3],[1,4]]))['observations'],[])
    def test_logic_wrong_negation(self):
        n=[node(1,'Input','A'),node(2,'Input','B'),node(3,'NOT'),node(4,'AND'),node(5,'Output','X')];r=self.inspect(L,diagram(n,[[1,3],[3,4],[2,4],[4,5]]));self.assertIn({'type':'edge','from':1,'to':3},[x['target'] for x in r['observations']])
    def test_partial_empty_graph(self):self.assertEqual(self.inspect(D,diagram([],[]))['observations'][0]['target'],{'type':'diagram'})
    def test_reject_invalid_snapshots(self):
        for q,p in [(T,table(0,1,True,0)),(T,table(0,1)),(D,diagram([node(1,'Switch')],[[1,2]])),(D,diagram([node(1,'Switch'),node(2,'Computer')],[[1,2],[2,1]])),('demo-d1',table(0,1,0,1)),(W,{'kind':'working','working':'x'*9001,'result':''})]:
            with self.subTest(q=q,p=str(p)[:80]),self.assertRaises(ValueError):self.inspect(q,p)
    def test_tutoring_no_grade_mutation_or_cross_student(self):
        before=student_view(self.path,'student-a');r=question_ask(self.path,'student-a',T,'Check my table',structured=table(1,None,1,0));self.assertIn('Row 1',r['reply']);self.assertEqual(len(r['observations']),2);self.assertEqual(before,student_view(self.path,'student-a'));self.assertEqual(question_history(self.path,'student-b',T),[]);self.assertEqual(teacher_view(self.path),[])
    def test_tutor_contact_disqualifies_independent_evidence(self):
        question_ask(self.path,'student-a',T,'Help',structured=table(1,None,1,0));submit(self.path,'student-a',T,'','none_reported',structured=table(0,0,1,0));self.assertEqual(teacher_view(self.path)[0]['prior_tutor_contact'],1)
    def test_model_input_and_live_snapshot(self):
        c,h,m=live_context(self.path,'student-a',T,'contradictory text',structured=table(1,None,1,0));self.assertIsNone(c['draft']);g=OpenAIGateway('fake');c['learning_evidence']=m
        for p in (g.text_payload(c,h,'Help'),g.live_payload('v=0',c,h,m)):
            s=json.dumps(p,ensure_ascii=False);self.assertIn('structured_context',s);self.assertIn('Row 1',s);self.assertNotIn('contradictory text',s);self.assertNotIn('Award 2 for all correct',s)
    def test_budget_atomic_omission(self):
        c,h,m=live_context(self.path,'student-a',W,structured={'kind':'working','working':'中'*9000,'result':'53'});g=OpenAIGateway('fake');c['learning_evidence']=m;p=g.text_payload(c,h,'Help');s=json.dumps(p);self.assertIn('structured_snapshot_omitted',s);self.assertNotIn('structured_context',s);self.assertLessEqual(payload_units(p,'text'),18000)
    def test_worked_example_is_different_and_correct(self):
        r=question_ask(self.path,'student-a',W,'Can you give an example?',structured={'kind':'working','working':'','result':''});e=r['worked_example'];self.assertEqual(sum(e['contributions']),e['result']);self.assertEqual(e['result'],22);self.assertNotEqual(e['result'],53)
    def test_external_demo_guard(self):
        new=Path(self.tmp.name)/'fresh.db';validate_synthetic_start(new,ROOT/'demo_questions_editors.json',ROOT/'taxonomy_demo.json')
        for path,q,t in [(self.path,ROOT/'demo_questions_editors.json',None),(new,ROOT/'private.json',None),(new,ROOT/'demo_questions_editors.json',ROOT/'private.json')]:
            with self.assertRaises(ValueError):validate_synthetic_start(path,q,t)
    def test_http_snapshot_and_exam_guard(self):
        http=ThreadingHTTPServer(('127.0.0.1',0),handler(self.path,0));port=http.server_port;http.RequestHandlerClass=handler(self.path,port);t=threading.Thread(target=http.serve_forever,daemon=True);t.start();base=f'http://127.0.0.1:{port}'
        def call(role,data):
            req=Request(base+'/api/question-tutor',headers={'Origin':base,'Cookie':'demo_role='+role,'Content-Type':'application/json'},data=json.dumps(data).encode())
            try:
                with urlopen(req,timeout=3) as r:return r.status,json.load(r)
            except HTTPError as e:return e.code,json.load(e)
        try:
            p={'question_id':T,'message':'Help','draft':'','structured':table(1,None,1,0)}
            self.assertEqual(call('student-a',p)[1]['observations'][0]['target']['row'],0)
            self.assertEqual(call('student-a',{**p,'structured':table(0)})[0],400)
            activity.create(self.path,'student-b','Exam','exam',[T],False,60)
            self.assertEqual(call('student-b',p)[0],403);self.assertEqual(question_history(self.path,'student-b',T),[])
        finally:http.shutdown();http.server_close();t.join(timeout=3)
