"""Compare local retrieval against unpacked v0.19 on the same synthetic DB.
No real student data, network, model execution or measured token savings.
Run: python scripts/memory_retrieval_smoke.py --baseline-dir /path/to/v019/cs_learning_platform --output report.json
"""
import argparse,json,sqlite3,statistics,subprocess,sys,tempfile,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from platform_core import init,db
from learning_memory import DEFAULT

WORKER='''import json,sqlite3,statistics,sys,time
from tutor import live_context
from model_gateway import OpenAIGateway
from agent_runtime import payload_units
original=sqlite3.connect
counts=[]
def connect(*args,**kwargs):
    c=original(*args,**kwargs);c.set_trace_callback(lambda sql:counts.append(1));return c
sqlite3.connect=connect
p=sys.argv[1];g=OpenAIGateway('fake');lat=[];queries=[]
for i in range(8):
    counts.clear();start=time.perf_counter();c,h,m=live_context(p,'synthetic-a','demo-d1');elapsed=(time.perf_counter()-start)*1000
    if i:lat.append(elapsed);queries.append(len(counts))
c['learning_evidence']=m
raw=json.dumps(m)
assert 'OTHER_STUDENT_SENTINEL' not in raw and 'HISTORIC_ANSWER_SENTINEL' not in raw
print(json.dumps({'median_local_retrieval_ms':round(statistics.median(lat),3),'sql_statements_per_retrieval':queries[0], 'types_retrieved':len(m['question_types']),'episodes_retrieved':len(m.get('reviewed_episodes',[])),'history_items_read':len(h),'text_payload_units':payload_units(g.text_payload(c,h,'Help'),'text'),'voice_payload_units':payload_units(g.live_payload('v=0',c,h,m),'live'),'current_type':m['current_type_id'],'independent_status':m['question_types'][0]['independent_status'],'next_question':m['next_practice']['question_id'] if m['next_practice'] else None,'current_type_first':m['question_types'][0]['type_id']==m['current_type_id'],'preferences':m['explicit_learning_preferences']}))'''

def fixture(path):
    init(path,ROOT/'demo_questions_editors.json',ROOT/'taxonomy_networks_2027.json')
    with db(path) as c:
        types=[r[0] for r in c.execute('SELECT id FROM taxonomy_types ORDER BY id')]
        now=time.time();qs=[]
        for i in range(20):
            for tid in types:
                qid=f'synthetic-{tid}-{i:02d}';qs.append((qid,tid))
                c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(qid,'Synthetic','Synthetic question','PRIVATE_RUBRIC',2,'[]'))
                c.execute('INSERT INTO question_tags VALUES(?,?,?)',(qid,tid,f'synthetic-v{i}'))
        for learner in ('synthetic-a','synthetic-b'):
            for i,(qid,tid) in enumerate(qs[:650]):
                aid=f'{learner}-{i}';answer=('HISTORIC_ANSWER_SENTINEL' if learner=='synthetic-a' else 'OTHER_STUDENT_SENTINEL')+' '+('synthetic words '*60)
                c.execute('INSERT INTO attempts VALUES(?,?,?,?,?)',(aid,learner,qid,answer,now-i*7200))
                c.execute('INSERT INTO jobs(attempt_id) VALUES(?)',(aid,))
                c.execute('INSERT INTO reviews VALUES(?,?,?,?)',(aid,2 if i%3 else 1,'Synthetic feedback '+answer[:200],now))
                c.execute('INSERT INTO attempt_provenance VALUES(?,?,?,?,?)',(aid,'none_reported',0,0,int(i%3!=0)))
        for i in range(12):
            c.execute('INSERT INTO voice_sessions(session_id,learner,question_id,created,transcript) VALUES(?,?,?,?,?)',(f'synthetic-live-{i}','synthetic-a','demo-d1',now+i,'Synthetic transcript '+str(i)))
        c.execute('INSERT INTO learner_preferences VALUES(?,?,?,?,?)',('synthetic-a','worked_example','slower','english',now))
    return {'types':len(types),'synthetic_added_questions':len(qs),'reviewed_attempts_per_learner':650,'learners':2,'current_question_voice_transcripts':12}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--baseline-dir',type=Path,required=True);p.add_argument('--output',type=Path);a=p.parse_args()
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'synthetic.db';size=fixture(path)
        def run(directory):return json.loads(subprocess.check_output([sys.executable,'-c',WORKER,str(path)],cwd=directory,text=True))
        b=run(a.baseline_dir.resolve());n=run(ROOT)
        checks={k:b[k]==n[k] for k in ('current_type','independent_status','next_question','preferences')};checks['current_type_first']=n['current_type_first'];checks['history_bounded']=n['history_items_read']<=6;checks['episode_bound']=n['episodes_retrieved']<=3
        report={'scope':'same local synthetic SQLite fixture, seven measured runs after one warmup per version; no API calls','fixture':size,'v019':b,'v020':n,'checks':checks,'note':'Local elapsed time is illustrative only; payload units are UTF-8 bytes plus text output allowance, not model tokens. Added provenance can increase payload size.'}
        if not all(checks.values()):raise AssertionError(report)
        print(json.dumps(report,indent=2))
        if a.output:a.output.write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
