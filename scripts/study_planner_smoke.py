"""Replay a synthetic network revision session, with evidence visible at each step."""
import argparse,json,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from platform_core import init,db,submit,review
from study_planner import start,advance,view
from tutor import question_ask
from learning_memory import plan


def run():
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'study.db';learner='synthetic-student';tid='compare-lan-wan'
        init(path,ROOT/'demo_questions.json',ROOT/'taxonomy_demo.json')
        questions=[('net-v2','Compare the geographic coverage of a LAN and a WAN.'),('net-v3','Explain why computers in a single school usually form a LAN rather than a WAN.'),('net-v4','Explain why a network linking branches in different cities is usually a WAN rather than a LAN.')]
        with db(path) as c:
            for q,prompt in questions:
                c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Communication',prompt,'1 for geographic scope; 1 for correct comparison.',2,'[]'))
                c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,tid,q))
        def state():
            t=next(t for t in plan(path,learner)['types'] if t['type_id']==tid)
            return {k:t[k] for k in ('state','independent_variants','unseen_variants','pending_variants','retention')}
        old=submit(path,learner,'demo-n1','A LAN is bigger than a WAN.','none_reported');review(path,old,0,'Compare geographic coverage.',True)
        trace=[];p=start(path,learner,15,'balanced',tid)
        def record(event,p):
            cur=p['current'];trace.append({'event':event,'next_task':{k:cur[k] for k in ('kind','question_id','reason')} if cur else None,'session_state':p['state'],'stop_reason':p['session']['reason'],'step_history':[{k:v.get(k) for k in ('question_id','kind','outcome','current_evidence_status')} for v in p['steps']],'learning_evidence':state()})
        def go(command='check'):
            return advance(path,learner,p['session']['id'],p['current']['id'],command)
        record('Initial teacher-reviewed misconception',p)
        p=go('complete_review');record('Feedback acknowledged, not a mastery check',p)
        assert p['current']['question_id']=='net-v2'
        question_ask(path,learner,'net-v2','Explain the difference');a=submit(path,learner,'net-v2','LAN is local. WAN covers a much larger area.','used_help');review(path,a,2,'correct after help',False)
        p=go();record('Full marks with tutor help',p)
        a=submit(path,learner,'net-v3','A school is a limited local area; a WAN links distant areas.','none_reported');review(path,a,2,'correct',True)
        p=go();record('First independent pass',p)
        a=submit(path,learner,'net-v4','The branches are geographically distant; a LAN covers a local area.','none_reported')
        p=go();record('Second candidate submitted but not yet reviewed',p)
        review(path,a,2,'correct',True);p=view(path,learner);record('Teacher confirms second independent pass',p)
        checks={'feedback_before_new_variant':trace[0]['next_task']['kind']=='review_feedback','review_ack_not_mastery':trace[1]['learning_evidence']['state']=='needs_practice','assisted_full_mark_not_independent_pass':trace[2]['step_history'][-2]['outcome']=='reviewed_pass_not_independent','distinct_new_variants':[trace[i]['next_task']['question_id'] for i in (1,2,3)]==['net-v2','net-v3','net-v4'],'pending_blocks_mastery':trace[4]['stop_reason']=='awaiting_teacher_review' and trace[4]['learning_evidence']['state']!='independent_target_met','teacher_review_updates_evidence':trace[5]['learning_evidence']['state']=='independent_target_met' and trace[5]['learning_evidence']['retention']['interval_days']==3}
        return {'scope':'synthetic offline, manually supplied reviews; not measured student improvement','policy':'study-session-v1','checks':checks,'passed':sum(checks.values()),'total':len(checks),'trace':trace}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--output',required=True);a=p.parse_args();report=run();out=Path(a.output)
    with out.open('x',encoding='utf-8') as f:json.dump(report,f,ensure_ascii=False,indent=2)
    print(json.dumps({'checks':report['checks'],'passed':report['passed'],'total':report['total']},indent=2));sys.exit(0 if all(report['checks'].values()) else 1)
