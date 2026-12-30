"""Reproducible synthetic strategy-evidence scenario, not a learning efficacy study."""
import argparse,json,sys,tempfile
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from platform_core import db,init,submit,review
from tutor import question_ask
from adaptive_teaching import dashboard,decide,recommendation,DAY
from learning_memory import DEFAULT

class MockTutor:
    def respond(self,c,h,m):
        self.choice=c['teaching_strategy'];return 'Synthetic provider response for '+self.choice['strategy']

def run():
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'synthetic.db';init(path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        with db(path) as c:
            for i in range(13):
                q=f'synthetic-{i:02}';c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Data representation','Synthetic binary question','Synthetic rubric',2,'[]'));c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,'binary-to-denary',q))
        base=1700000000
        def assessment(q,t,score):
            with patch('time.time',return_value=t):
                a=submit(path,'synthetic-a',q,'Synthetic answer','none_reported');review(path,a,score,'Synthetic teacher mark',True)
        steps=[]
        with db(path) as c:steps.append({'stage':'before_history','decision':recommendation(c,'synthetic-a','binary-to-denary',DEFAULT,now=base)})
        for i in range(6):
            t=base+i*8*DAY;q=f'synthetic-{2*i:02}';follow=f'synthetic-{2*i+1:02}';assessment(q,t,0);m=MockTutor();msg='Explain directly' if i<3 else 'Help'
            with patch('time.time',return_value=t+10):
                question_ask(path,'synthetic-a',q,msg,provider=m);episode=dashboard(path,['synthetic-a'])['episodes'][0];decide(path,episode['id'],'confirmed','synthetic-teacher')
            assessment(follow,t+2*DAY,2 if i<3 else 0)
            result=dashboard(path,['synthetic-a'],t+7*DAY+20)['episodes'][0]['outcome']
            steps.append({'stage':'simulated_teaching_episode','episode':i+1,'strategy':m.choice['strategy'],'followup':result['status'],'pre_ratio':result.get('pre_ratio'),'post_ratio':result.get('post_ratio')})
        now=base+49*DAY
        d=dashboard(path,['synthetic-a'],now)
        with db(path) as c:
            winner=recommendation(c,'synthetic-a','binary-to-denary',DEFAULT,now=now)
            override=recommendation(c,'synthetic-a','binary-to-denary',DEFAULT,message='Another example',now=now)
            other=recommendation(c,'synthetic-b','binary-to-denary',DEFAULT,now=now)
        checks={'default_without_evidence':steps[0]['decision']['strategy']=='hint_first', 'local_observed_preference':winner['strategy']=='direct_explanation' and winner['source']=='reviewed_followup_evidence','explicit_request_overrides':override['strategy']=='worked_example','other_learner_isolated':other['strategy']=='hint_first','six_eligible':sum(s['eligible'] for g in d['summaries'] for s in g['strategies'])==6}
        assert all(checks.values()),checks
        return {'scope':'synthetic scenario; teacher scores deliberately assigned, not measured student outcomes; no real model or voice','trajectory':steps,'strategy_summary':d['summaries'][0]['strategies'],'decision_after_history':winner,'explicit_override':override,'other_learner_decision':other,'checks':checks,'passed':sum(checks.values()),'total':len(checks)}
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path);args=p.parse_args();result=run();raw=json.dumps(result,indent=2)+'\n';print(raw,end='')
    if args.output:
        with args.output.open('x',encoding='utf-8') as f:f.write(raw)
