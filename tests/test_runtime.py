import json, tempfile, threading, time, unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from http.server import ThreadingHTTPServer
from agent_runtime import AgentRuntime,Lane,GatewayError,RateRejected,payload_units
from model_gateway import OpenAIGateway
from platform_core import init
from tutor import live_context,question_history
from server import handler
ROOT=Path(__file__).resolve().parents[1]

def result(text='A useful hint',usage=None):
    return {'status':'completed','output':[{'type':'message','role':'assistant','content':[{'type':'output_text','text':text}]}],'usage':usage}

def limits(text=None,live=None):
    return {'text':text or Lane(1,2,20,100,100000,1000000),'live':live or Lane(1,2,3,12,100000,1000000)}

def wait_for(predicate, seconds=2):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        if predicate():return True
        time.sleep(.005)
    return False

class RuntimeTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=Path(self.tmp.name)/'test.db';init(self.path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json');self.c,self.h,self.m=live_context(self.path,'student-a','demo-n1')
    def test_context_bounded_with_multibyte_inputs(self):
        g=OpenAIGateway('fake');c={**self.c,'draft':'中文'*6000,'answer':'历史'*5000,'feedback':'反馈'*1000,'learning_evidence':{**self.m,'next_practice':{'type_id':'example','prompt':'FUTURE_QUESTION_SECRET','reason':'review'}}};h=[{'question':'旧'*1000,'reply':'答'*1500}]*6
        for p,kind in ((g.text_payload(c,h,'LATEST QUESTION'),'text'),(g.live_payload('v=0',c,h,c['learning_evidence']),'live')):
            self.assertLessEqual(payload_units(p,kind),18000);self.assertIn(self.c['prompt'],json.dumps(p,ensure_ascii=False));self.assertIn('truncated',json.dumps(p));self.assertNotIn('FUTURE_QUESTION_SECRET',json.dumps(p))
        self.assertIn('LATEST QUESTION',json.dumps(g.text_payload(c,h,'LATEST QUESTION')))
    def test_current_question_not_silently_truncated(self):
        calls=[];g=OpenAIGateway('fake',transport=lambda *a:calls.append(a));c={**self.c,'prompt':'长'*18000}
        with self.assertRaisesRegex(GatewayError,'context budget'):g.respond(c,[],'Help')
        self.assertEqual(calls,[])
    def test_recent_history_preferred(self):
        g=OpenAIGateway('fake');h=[{'question':f'OLD-{i}','reply':'reply'} for i in range(6)];p=g.text_payload({**self.c,'learning_evidence':self.m},h,'Latest')
        self.assertIn('OLD-5',json.dumps(p));self.assertNotIn('OLD-0',json.dumps(p));self.assertIn('explicit_learning_preferences',json.dumps(p));self.assertEqual(p['input'][-1]['content'],'Latest')
    def test_separate_lanes_and_concurrency(self):
        r=AgentRuntime(lanes=limits(),queue_timeout=1);entered=threading.Event();release=threading.Event();order=[]
        def hold():entered.set();release.wait(2);return 'text',None
        def voice():order.append('voice');return 'voice',None
        def queued():order.append('queued');return 'queued',None
        with ThreadPoolExecutor(3) as pool:
            a=pool.submit(r.run,'text','a',1,hold)
            try:
                self.assertTrue(entered.wait(1));b=pool.submit(r.run,'text','b',1,queued);self.assertTrue(wait_for(lambda:r.report()['lanes']['text']['waiting']==1));self.assertEqual(pool.submit(r.run,'live','c',1,voice).result(1),'voice');self.assertEqual(order,['voice'])
            finally:release.set()
            self.assertEqual(a.result(1),'text');self.assertEqual(b.result(1),'queued')
        self.assertEqual(order,['voice','queued']);self.assertEqual(r.report()['lanes']['text']['peak_active'],1)
    def test_queue_full_timeout_and_recovery(self):
        r=AgentRuntime(lanes=limits(Lane(1,1,20,50,10000,100000)),queue_timeout=.15);entered=threading.Event();release=threading.Event()
        def hold():entered.set();release.wait(2);return 'ok',None
        with ThreadPoolExecutor(2) as pool:
            a=pool.submit(r.run,'text','a',1,hold)
            try:
                self.assertTrue(entered.wait(1));b=pool.submit(r.run,'text','b',1,lambda:('bad',None));self.assertTrue(wait_for(lambda:r.report()['lanes']['text']['waiting']==1))
                with self.assertRaisesRegex(GatewayError,'queue full'):r.run('text','c',1,lambda:('bad',None))
                with self.assertRaisesRegex(GatewayError,'timed out'):b.result(1)
            finally:release.set()
            self.assertEqual(a.result(1),'ok')
        self.assertEqual(r.run('text','d',1,lambda:('recover',None)),'recover');self.assertEqual(r.report()['lanes']['text']['rejected'],{'budget':0,'queue_full':1,'queue_timeout':1})
    def test_same_scope_cannot_run_across_lanes_simultaneously(self):
        r=AgentRuntime(lanes=limits(),queue_timeout=.1);entered=threading.Event();release=threading.Event()
        def hold():entered.set();release.wait(2);return 'ok',None
        with ThreadPoolExecutor(1) as pool:
            a=pool.submit(r.run,'text','a',1,hold)
            try:
                self.assertTrue(entered.wait(1))
                with self.assertRaisesRegex(GatewayError,'timed out'):r.run('live','a',1,lambda:('bad',None))
            finally:release.set()
            a.result(1)
    def test_learner_and_global_request_budget(self):
        r=AgentRuntime(lanes=limits(Lane(2,2,1,2,100,1000)))
        def call():return 'ok',None
        r.run('text','a',20,call)
        with self.assertRaisesRegex(GatewayError,'budget limit'):r.run('text','a',20,call)
        r.run('text','b',20,call)
        with self.assertRaisesRegex(GatewayError,'budget limit'):r.run('text','c',20,call)
        self.assertEqual(r.report()['lanes']['text']['admitted_since_start'],2)
    def test_context_units_budget(self):
        r=AgentRuntime(lanes=limits(Lane(2,2,20,50,100,200)))
        r.run('text','a',90,lambda:('ok',None))
        with self.assertRaises(GatewayError):r.run('text','a',11,lambda:('bad',None))
        r.run('text','b',90,lambda:('ok',None))
        with self.assertRaises(GatewayError):r.run('text','c',21,lambda:('bad',None))
    def test_retry_only_definite_short_429(self):
        r=AgentRuntime(retry_text=True);calls=[]
        def call():
            calls.append(1)
            if len(calls)==1:raise RateRejected(0)
            return 'ok',{'input_tokens':10,'output_tokens':2}
        self.assertEqual(r.run('text','a',5,call),'ok');row=r.recent_traces()[0];self.assertEqual(row['attempts'],2);self.assertEqual(row['reserved_context_units'],10);self.assertIsNone(row['estimated_cost_usd'])
    def test_no_retry_ambiguous_or_live(self):
        r=AgentRuntime(retry_text=True);calls=[]
        def fail():calls.append(1);raise TimeoutError('PRIVATE ERROR BODY')
        with self.assertRaisesRegex(GatewayError,'unavailable'):r.run('text','a',1,fail)
        def rejected():calls.append(1);raise RateRejected(0)
        with self.assertRaises(RateRejected):r.run('live','b',1,rejected)
        self.assertEqual(len(calls),2);self.assertNotIn('PRIVATE',json.dumps(r.recent_traces()));self.assertTrue(all(x['outcome']=='failed' for x in r.recent_traces()))
    def test_known_and_unknown_cost(self):
        r=AgentRuntime(prices={'input':2,'cached_input':1,'output':4});usage={'input_tokens':1000,'output_tokens':500,'input_tokens_details':{'cached_tokens':200}}
        g=OpenAIGateway('fake',runtime=r,transport=lambda *a:result(usage=usage));g.respond(self.c,[],'PRIVATE MESSAGE',scope='PRIVATE LEARNER');m=r.report()['lanes']['text'];self.assertAlmostEqual(m['estimated_cost_usd'],.0038)
        g.transport=lambda *a:result();g.respond(self.c,[],'Second',scope='PRIVATE LEARNER');m=r.report()['lanes']['text'];self.assertIsNone(m['estimated_cost_usd']);self.assertAlmostEqual(m['known_cost_subtotal_usd'],.0038);self.assertNotIn('PRIVATE',json.dumps(r.recent_traces())+json.dumps(r.report()))
    def test_trace_bound_and_lifetime_counter(self):
        r=AgentRuntime(trace_limit=2)
        for _ in range(3):r.run('text','a',1,lambda:('ok',None))
        self.assertEqual(len(r.recent_traces()),2);self.assertEqual(r.report()['lanes']['text']['completed_since_start'],3)
    def test_invalid_provider_output_is_failure(self):
        g=OpenAIGateway('fake',transport=lambda *a:{'status':'incomplete'});self.assertRaises(GatewayError,g.respond,self.c,[],'Explain');self.assertEqual(g.runtime.report()['lanes']['text']['failed_since_start'],1)
    def test_server_http_scope_and_failed_call_no_saved_turn(self):
        r=AgentRuntime(lanes=limits(Lane(2,2,1,10,100000,1000000)));g=OpenAIGateway('fake',runtime=r,transport=lambda *a:result())
        http=ThreadingHTTPServer(('127.0.0.1',0),handler(self.path,0,g));port=http.server_port;http.RequestHandlerClass=handler(self.path,port,g);thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start();base=f'http://127.0.0.1:{port}'
        def call(role,path,data=None):
            req=Request(base+path,headers={'Origin':base,'Cookie':'demo_role='+role,'Content-Type':'application/json'},data=None if data is None else json.dumps(data).encode())
            try:
                with urlopen(req,timeout=3) as response:return response.status,json.load(response)
            except HTTPError as e:return e.code,json.load(e)
        payload={'question_id':'demo-n1','message':'Help','synthetic_demo_consent':True,'learner':'forged-scope'}
        try:
            self.assertEqual(call('student-a','/api/question-tutor',payload)[0],201);self.assertEqual(call('student-a','/api/question-tutor',{**payload,'learner':'different'})[0],503);self.assertEqual(call('student-b','/api/question-tutor',payload)[0],201);self.assertEqual(len(question_history(self.path,'student-a','demo-n1')),1);self.assertEqual(len(question_history(self.path,'student-b','demo-n1')),1)
            self.assertEqual(call('student-a','/api/runtime-summary')[0],404);code,report=call('teacher','/api/runtime-summary');self.assertEqual(code,200);self.assertEqual(report['lanes']['text']['completed_since_start'],2)
        finally:http.shutdown();http.server_close();thread.join(2)
