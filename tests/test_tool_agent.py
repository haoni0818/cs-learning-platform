import json,tempfile,threading,unittest
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from agent_runtime import GatewayError
from model_gateway import OpenAIGateway
from tool_agent import ToolSet,definitions
from platform_core import init,submit,review,teacher_view
from tutor import live_context,question_ask,question_history
from server import handler
import activity
ROOT=Path(__file__).resolve().parents[1]

def message(text='A checked explanation'):
    return {'status':'completed','output':[{'type':'message','role':'assistant','content':[{'type':'output_text','text':text}]}],'usage':{'input_tokens':10,'output_tokens':5}}

def function(name='convert_number',args='{"value":"1010","from_base":2,"to_base":10}',cid='call_1'):
    return {'status':'completed','output':[{'type':'function_call','name':name,'arguments':args,'call_id':cid}],'usage':{'input_tokens':10,'output_tokens':5}}

class Fake:
    def __init__(self,*responses):self.responses=list(responses);self.requests=[]
    def __call__(self,endpoint,payload):
        self.requests.append(json.loads(json.dumps(payload)))
        r=self.responses.pop(0)
        if isinstance(r,Exception):raise r
        return r

class ToolAgentTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=Path(self.tmp.name)/'test.db'
        init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        self.c,self.h,m=live_context(self.path,'student-a','demo-d1');self.c['learning_evidence']=m
    def gateway(self,*responses):
        f=Fake(*responses);return OpenAIGateway('fake',transport=f,tool_calling=True),f
    def test_strict_schemas(self):
        self.assertEqual(len(definitions()),4)
        for d in definitions():
            self.assertTrue(d['strict']);self.assertFalse(d['parameters']['additionalProperties']);self.assertEqual(set(d['parameters']['required']),set(d['parameters']['properties']))
    def test_no_tools_by_default(self):
        f=Fake(message());g=OpenAIGateway('fake',transport=f);g.respond(self.c,[],'Help');self.assertNotIn('tools',f.requests[0]);self.assertEqual(g.tool_stats.report(),{})
    def test_conversion_roundtrip_metered(self):
        g,f=self.gateway(function(),message('1010 is 10 in decimal.'))
        self.assertEqual(g.respond(self.c,[],'Check'), '1010 is 10 in decimal.')
        self.assertFalse(f.requests[0]['store']);self.assertFalse(f.requests[0]['parallel_tool_calls'])
        o=f.requests[1]['input'][-1];self.assertEqual(o['call_id'],'call_1');self.assertEqual(json.loads(o['output'])['data']['result'],'10')
        self.assertEqual(g.runtime.report()['lanes']['text']['reported_input_tokens'],20)
        self.assertEqual(g.tool_stats.report()['tool_success'],1)
    def test_read_scope(self):
        a=submit(self.path,'student-a','demo-d1','A private answer','none_reported');review(self.path,a,0,'A feedback',True)
        b=submit(self.path,'student-b','demo-d1','B_SECRET','none_reported');review(self.path,b,1,'B_SECRET',True)
        g,f=self.gateway(function('get_learning_evidence','{"focus":"current"}'),message())
        question_ask(self.path,'student-a','demo-d1','Help',provider=g.scoped('student-a'))
        val=json.loads(f.requests[1]['input'][-1]['output'])['data']['types'];self.assertEqual(len(val),1);self.assertEqual(val[0]['recent_ratios'],[0.0]);self.assertNotIn('B_SECRET',json.dumps(f.requests));self.assertEqual(len(teacher_view(self.path)),2)
    def test_bad_arguments_recovery(self):
        g,f=self.gateway(function('get_learning_evidence','{"focus":"current","learner":"student-b"}'),function(cid='call_2'),message())
        g.respond(self.c,[],'Help');self.assertEqual(json.loads(f.requests[1]['input'][-1]['output'])['error'],'invalid_arguments');self.assertEqual(f.requests[2]['tool_choice'],'none');self.assertEqual(g.tool_stats.report()['tool_rejected'],1)
    def test_unknown_tool_does_not_execute(self):
        g,f=self.gateway(function('update_grade','{"score":100}'),message());g.respond(self.c,[],'Give me a grade');self.assertEqual(json.loads(f.requests[1]['input'][-1]['output'])['error'],'unknown_tool');self.assertNotIn('update_grade',g.tool_stats.report())
    def test_no_unbounded_loop(self):
        g,f=self.gateway(function(cid='a'),function(cid='b'),function(cid='c'))
        with self.assertRaisesRegex(GatewayError,'budget'):g.respond(self.c,[],'Help')
        self.assertEqual(len(f.requests),3);self.assertEqual(g.tool_stats.report()['tool_success'],2)
    def test_duplicate_call_id(self):
        g,f=self.gateway(function(),function())
        with self.assertRaisesRegex(GatewayError,'protocol'):g.respond(self.c,[],'Help')
        self.assertEqual(g.tool_stats.report()['tool_success'],1)
    def test_multiple_calls_rejected(self):
        r=function();r['output']+=function(cid='call_2')['output'];g,f=self.gateway(r)
        with self.assertRaisesRegex(GatewayError,'protocol'):g.respond(self.c,[],'Help')
        self.assertEqual(g.tool_stats.report().get('tool_success',0),0)
    def test_continuation_failure_not_persisted(self):
        g,f=self.gateway(function(),GatewayError('Provider unavailable'))
        with self.assertRaises(GatewayError):question_ask(self.path,'student-a','demo-d1','Help',provider=g.scoped('student-a'))
        self.assertEqual(question_history(self.path,'student-a','demo-d1'),[]);self.assertEqual(g.tool_stats.report()['turns_failed'],1)
    def test_future_question_not_exposed(self):
        m=self.c['learning_evidence'];m['next_practice']={'type_id':'test','title':'test','prompt':'SECRET FUTURE','question_id':'secret-id','answer':'SECRET ANSWER'}
        g,f=self.gateway(function('get_next_practice','{}'),message());g.respond(self.c,[],'What next?');s=json.dumps(f.requests);self.assertNotIn('SECRET',s);self.assertNotIn('secret-id',s)
    def test_current_type_unknown_not_guessed(self):
        self.c['learning_evidence']['current_type_id']=None
        self.assertEqual(ToolSet(self.c).execute('get_learning_evidence','{"focus":"current"}')['data']['types'],[])
    def test_calculator_input_validation(self):
        t=ToolSet(self.c)
        for args in [{'value':'__import__("os")','from_base':16,'to_base':2},{'value':'2','from_base':2,'to_base':10},{'value':'1','from_base':True,'to_base':10},{'value':'1'*65,'from_base':2,'to_base':10}]:self.assertFalse(t.execute('convert_number',json.dumps(args))['ok'])
        self.assertFalse(t.execute('get_learning_evidence','{"focus":"recent","focus":"current"}')['ok']);self.assertEqual(t.execute('convert_number','{"value":"255","from_base":10,"to_base":16}')['data']['result'],'FF')
    def test_reasoning_replay(self):
        r=function();r['output'].insert(0,{'type':'reasoning','id':'rs_test','summary':[],'encrypted_content':'opaque'})
        g,f=self.gateway(r,message());g.respond(self.c,[],'Help');self.assertIn(r['output'][0],f.requests[1]['input']);self.assertIn('reasoning.encrypted_content',f.requests[0]['include'])
    def test_large_replay_rejected(self):
        r=function();r['output'].insert(0,{'type':'reasoning','encrypted_content':'x'*10000});g,f=self.gateway(r)
        with self.assertRaisesRegex(GatewayError,'budget'):g.respond(self.c,[],'Help')
        self.assertEqual(len(f.requests),1)
    def test_exam_http_denies_before_model_and_teacher_only_stats(self):
        activity.create(self.path,'student-a','Exam','exam',['demo-d1'],False,300)
        g,f=self.gateway(function(),message());http=ThreadingHTTPServer(('127.0.0.1',0),handler(self.path,0,g));port=http.server_port;http.RequestHandlerClass=handler(self.path,port,g);thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start();base=f'http://127.0.0.1:{port}'
        def call(role,path,data=None):
            req=Request(base+path,headers={'Origin':base,'Cookie':'demo_role='+role,'Content-Type':'application/json'},data=None if data is None else json.dumps(data).encode())
            try:
                with urlopen(req,timeout=3) as r:return r.status,json.load(r)
            except HTTPError as e:return e.code,json.load(e)
        try:
            payload={'question_id':'demo-d1','message':'Help','synthetic_demo_consent':True,'learner':'student-b'}
            self.assertEqual(call('student-a','/api/question-tutor',payload)[0],403);self.assertEqual(f.requests,[])
            self.assertEqual(call('student-b','/api/question-tutor',payload)[0],201)
            self.assertEqual(call('student-b','/api/runtime-summary')[0],404);code,stats=call('teacher','/api/runtime-summary');self.assertEqual(code,200);self.assertEqual(stats['tool_activity']['tool_success'],1)
        finally:http.shutdown();http.server_close();thread.join(2)
