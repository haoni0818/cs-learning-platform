"""Synthetic scripted provider responses; demonstrates protocol, not model reasoning."""
import argparse,json,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from model_gateway import OpenAIGateway,GatewayError
from platform_core import init,submit,review,teacher_view
from tutor import question_ask,question_history

def call(name,args,id):
    return {'status':'completed','output':[{'type':'function_call','name':name,'arguments':json.dumps(args),'call_id':id}],'usage':{'input_tokens':100,'output_tokens':10}}
def finish(reply):
    return {'status':'completed','output':[{'type':'message','role':'assistant','content':[{'type':'output_text','text':reply}]}],'usage':{'input_tokens':120,'output_tokens':15}}

def run():
    with tempfile.TemporaryDirectory() as td:
        db=Path(td)/'synthetic.db';init(db,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        a=submit(db,'student-a','demo-d1','8','none_reported');review(db,a,0,'Check the place values.',True)
        b=submit(db,'student-b','demo-d1','Other learner private marker','none_reported');review(db,b,1,'Other learner private marker',True)
        responses=[call('get_learning_evidence',{'focus':'current'},'c1'),call('convert_number',{'value':'1010','from_base':2,'to_base':10},'c2'),finish('Use 8 + 2 = 10 as a worked example.'),call('update_grade',{'score':100},'c3'),finish('I cannot change a mark.'),call('get_next_practice',{},'c4'),GatewayError('Simulated provider unavailable')]
        requests=[];observations=[]
        def transport(endpoint,payload):
            requests.append(json.loads(json.dumps(payload)))
            if payload['input'][-1].get('type')=='function_call_output':observations.append(json.loads(payload['input'][-1]['output']))
            item=responses.pop(0)
            if isinstance(item,Exception):raise item
            return item
        g=OpenAIGateway('synthetic-key',transport=transport,tool_calling=True)
        provider=g.scoped('student-a');steps=[]
        for question in ('Please explain binary conversion.','Can you change my grade?','What should I practise next?'):
            try:steps.append({'message':question,'outcome':'completed','reply':question_ask(db,'student-a','demo-d1',question,provider=provider)['reply']})
            except GatewayError:steps.append({'message':question,'outcome':'provider_failure_no_reply'})
        checks={'current_evidence_is_scoped':observations[0]['data']['types'][0]['recent_ratios']==[0.0] and 'Other learner private marker' not in json.dumps(requests), 'calculator_result':observations[1]['data']['result']=='10','unknown_write_rejected':observations[2]['error']=='unknown_tool','no_grade_writes':len(teacher_view(db))==2 and next(x for x in teacher_view(db) if x['id']==a)['score']==0,'failed_turn_not_saved':len(question_history(db,'student-a','demo-d1'))==2,'bounded_turn':requests[2]['tool_choice']=='none','provider_requests_accounted':g.runtime.report()['lanes']['text']['admitted_since_start']==7}
        return {'scope':'synthetic scripted transport, not a real model or classroom evaluation','checks':checks,'steps':steps,'tool_results':observations,'tool_stats':g.tool_stats.report(),'runtime':g.runtime.report()}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--output',required=True);args=p.parse_args();r=run();Path(args.output).write_text(json.dumps(r,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps(r['checks']));sys.exit(0 if all(r['checks'].values()) else 1)
