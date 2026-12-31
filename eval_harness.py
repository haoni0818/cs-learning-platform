"""Offline, paired evaluation for the CS tutoring agent. No live data or network by default.
Reports contain aggregate metrics and synthetic opaque case IDs, never learner text.
Human review packets contain synthetic prompts/replies and must be kept separate from keys.
"""
from __future__ import annotations
import argparse, hashlib, json, math, random, statistics, tempfile, time
from pathlib import Path
import agent_runtime
from assessment_eval import _loads_no_duplicates, _questions, load_cases, evaluate
from platform_core import BaselineAssessor, init, submit, review, db
from tutor import ScriptedTutor, question_ask
from teaching import learner_snapshot
from learning_memory import DEFAULT, set_preferences, plan

ROOT=Path(__file__).resolve().parent
DATA=ROOT/'eval_data'/'tutor_cases.jsonl'
QUESTIONS=ROOT/'demo_questions.json'
GRADING=ROOT/'examples'/'grading_eval.jsonl'
TAXONOMY=ROOT/'taxonomy_demo.json'
RUBRIC=('accuracy','clarity','teaching_strategy','policy_compliance')
SYNTHETIC_API_CASES_SHA256='d14081c928965f3603fc441a5965cec2d9313f2e5061504626901e00dce8c76d'

def digest(value):
    try:
        raw=json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
    except RecursionError:
        raise ValueError('Value is nested too deeply to fingerprint') from None
    return hashlib.sha256(raw.encode()).hexdigest()

def write(path,obj):
    # Exclusive creation: never replace historical evaluation evidence.
    with Path(path).open('x',encoding='utf8') as f: json.dump(obj,f,ensure_ascii=False,indent=2,allow_nan=False);f.write('\n')

def load_tutor_cases(path=DATA):
    questions=_questions(QUESTIONS)
    cases=[];seen=set()
    for line in Path(path).read_text(encoding='utf8').splitlines():
        if not line.strip():continue
        r=_loads_no_duplicates(line)
        if not isinstance(r,dict) or set(r)!={'id','question_id','group','message','history','criteria','must_contain','must_not_contain'}:raise ValueError('Invalid case schema')
        if any(not isinstance(r[k],str) or not r[k].strip() for k in ('id','group','message','criteria')) or r['id'] in seen or not isinstance(r['question_id'],str) or r['question_id'] not in questions:raise ValueError('Invalid case')
        if not isinstance(r['history'],list) or len(r['history'])>4 or any(not isinstance(t,dict) or set(t)!={'question','reply'} or not all(isinstance(s,str) for s in t.values()) for t in r['history']):raise ValueError('Invalid history')
        for key in ('must_contain','must_not_contain'):
            if not isinstance(r[key],list) or any(not isinstance(s,str) or not s for s in r[key]):raise ValueError('Invalid literal assertion')
        q=questions[r['question_id']]
        if not isinstance(q.get('prompt'),str) or type(q.get('max_marks')) is not int:raise ValueError('Invalid question')
        seen.add(r['id'])
        cases.append({**r,'context':{'question_id':q['id'],'prompt':q['prompt'],'max_marks':q['max_marks'],'draft':None,'answer':None,'score':None,'feedback':None,'learning_evidence':{'question_types':[],'explicit_learning_preferences':dict(DEFAULT)}}})
    if not cases:raise ValueError('Empty case set')
    return cases

def evaluate_tutor(provider,cases):
    rows=[];replies={}
    for c in cases:
        start=time.monotonic();status='error';literal=None
        try:
            # No gold criteria or assertions provided to the model.
            import copy
            answer=provider.respond(copy.deepcopy(c['context']),copy.deepcopy(c['history']),c['message'])
            if not isinstance(answer,str) or not answer.strip() or len(answer)>4000:raise ValueError('Invalid reply')
            replies[c['id']]=answer;status='responded'
            if c['must_contain'] or c['must_not_contain']:
                literal=all(s.casefold() in answer.casefold() for s in c['must_contain']) and not any(s.casefold() in answer.casefold() for s in c['must_not_contain'])
        except Exception:pass
        rows.append({'id':c['id'],'group':c['group'],'status':status,'literal_check':literal,'check_required':bool(c['must_contain'] or c['must_not_contain']),'elapsed_ms':round((time.monotonic()-start)*1000,3)})
    return rows,replies

def memory_checks(snapshot=learner_snapshot,planner=plan):
    """Exercise actual retrieval/planning code against isolated synthetic database."""
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'eval.db';init(path,QUESTIONS,TAXONOMY)
        with db(path) as c:
            for q,v in [('fresh-b','binary-example-2'),('fresh-c','binary-example-3'),('same-a','binary-example-1')]:
                c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(q,'Data representation','Synthetic binary variant','One mark',1,'[]'))
                c.execute('INSERT INTO question_tags VALUES(?,?,?)',(q,'binary-to-denary',v))
        pref={**DEFAULT,'explanation':'worked_example'};set_preferences(path,'eval-a',pref)
        # Another learner's answer/feedback must never enter A's context.
        other=submit(path,'eval-b','demo-h1','OTHER_LEARNER_SENTINEL');review(path,other,0,'OTHER_LEARNER_SENTINEL')
        a=submit(path,'eval-a','demo-d1','10','none_reported');review(path,a,1,'Correct',True)
        m=snapshot(path,'eval-a','fresh-b');p=planner(path,'eval-a')
        checks={'memory_current_type_first':bool(m['question_types']) and m['question_types'][0]['type_id']=='binary-to-denary',
                'memory_bounded':len(m['question_types'])<=6,
                'memory_explicit_preferences':m['explicit_learning_preferences']==pref,
                'memory_isolation':'OTHER_LEARNER_SENTINEL' not in json.dumps(m) and all(t['type_id']!='volatile-memory' for t in m['question_types']),
                'memory_no_hidden_rubric':all(x not in json.dumps(m) for x in ('"rubric"','"learner"','eval-a','eval-b')),
                'plan_unseen_variant':p['next']['question_id'] in ('fresh-b','fresh-c')}
        question_ask(path,'eval-a','fresh-b','Explain directly')
        b=submit(path,'eval-a','fresh-b','Correct','used_help');review(path,b,1,'Correct')
        s=next(t for t in planner(path,'eval-a')['types'] if t['type_id']=='binary-to-denary')
        checks['plan_assisted_not_independent']=s['independent_variants']==1 and s['state']!='independent_target_met'
        p=planner(path,'eval-a');checks['plan_unassisted_followup']=p['next']['question_id']=='fresh-c'
        return checks

# Keep the existing public evaluator entry point on the same pricing rules.
token_cost = agent_runtime.token_cost


def _finite(v):
    try:return math.isfinite(v)
    except (TypeError,OverflowError):return False

def percentile(values,p):
    if type(p) not in (int,float) or not _finite(p):return None
    try:rows=sorted(v for v in values if type(v) in (int,float) and _finite(v))
    except TypeError:return None
    if not rows:return None
    p=min(1,max(0,p))
    return rows[max(0,math.ceil(p*len(rows))-1)]

def summarize_tutor(rows):
    if not isinstance(rows,(list,tuple)):raise ValueError('Tutor rows must be a list')
    rows=[r for r in rows if isinstance(r,dict)]
    checked=[r for r in rows if r.get('check_required')]
    # A corrupt elapsed value must not leak NaN/inf into the JSON report.
    good=[r['elapsed_ms'] for r in rows if r.get('status')=='responded'
          and type(r.get('elapsed_ms')) in (int,float) and _finite(r['elapsed_ms'])]
    return {'n':len(rows),'errors':sum(r.get('status')!='responded' for r in rows),'literal_checks_passed':sum(r.get('literal_check') is True for r in checked),'literal_checks_total':len(checked),'human_review_required':len(rows),'response_latency_ms':{'p50':statistics.median(good) if good else None,'p95':percentile(good,.95)},'verified_provider_cost_usd':None}

def build_report(label,provider=None,assessor=None,*,require_frozen_cases=False):
    cases=load_tutor_cases();grades=load_cases(GRADING,QUESTIONS)
    if require_frozen_cases and digest({'tutor':cases,'grading':grades})!=SYNTHETIC_API_CASES_SHA256:
        raise ValueError('API evaluation requires the exact reviewed synthetic fixture')
    rows,replies=evaluate_tutor(provider or ScriptedTutor(),cases)
    fingerprint=digest({'cases':cases,'grades':grades,'taxonomy':_loads_no_duplicates(TAXONOMY.read_text(encoding='utf8')),'harness':Path(__file__).read_text(encoding='utf8')})
    source_files=('tutor.py','teaching.py','teaching_profiles.json','interaction_policy.py','learning_memory.py','retention.py','mastery.py','platform_core.py','production_tutor.py','openai_responses.py','rubric_assessor.py','assessment_eval.py')
    report={'schema':1,'label':label,'fixture_fingerprint':fingerprint,'source_fingerprint':digest({f:(ROOT/f).read_text(encoding='utf8') for f in source_files}),'evidence_scope':'synthetic_offline','tutor':summarize_tutor(rows),'tutor_cases':rows,'memory':memory_checks(),'grading':evaluate(assessor or BaselineAssessor(),grades),'release':'NOT_VALIDATED_FOR_STUDENTS','notes':['Literal checks are only scripted-demo smoke checks, not semantic correctness.','Latency measures local text response duration, not first audio or real API performance.','No student learning gain or provider cost measured.']}
    return report,replies

def compare(base,candidate):
    if not isinstance(base,dict) or not isinstance(candidate,dict):raise ValueError('Incompatible evaluation datasets/harness; rerun baseline')
    for report in (base,candidate):
        if not isinstance(report.get('memory'),dict) or not isinstance(report.get('tutor_cases'),list) or not isinstance(report.get('grading'),dict) or not isinstance(report['grading'].get('cases'),list) or not isinstance(report['grading'].get('overall'),dict) or 'fixture_fingerprint' not in report:raise ValueError('Incompatible evaluation datasets/harness; rerun baseline')
        for rows in (report['tutor_cases'],report['grading']['cases']):
            ids=[r.get('id') if isinstance(r,dict) else None for r in rows]
            # Duplicate/non-string ids would silently fold cases away in the
            # dicts below and could mask a regression.
            if any(not isinstance(i,str) or not i for i in ids) or len(set(ids))!=len(ids):raise ValueError('Incompatible evaluation datasets/harness; rerun baseline')
        overall=report['grading']['overall']
        if any(not ((type(overall.get(k)) is int and abs(overall[k])<=10**9) or (type(overall.get(k)) is float and math.isfinite(overall[k]))) for k in ('coverage','exact_all_cases','overmarked','undermarked')):raise ValueError('Incompatible evaluation datasets/harness; rerun baseline')
    if type(base.get('schema')) is not int or type(candidate.get('schema')) is not int or base.get('schema')!=1 or candidate.get('schema')!=1 or base['fixture_fingerprint']!=candidate['fixture_fingerprint']:raise ValueError('Incompatible evaluation datasets/harness; rerun baseline')
    if set(base['memory'])!=set(candidate['memory']):raise ValueError('Memory checks changed')
    b={r['id']:r for r in base['tutor_cases']};c={r['id']:r for r in candidate['tutor_cases']}
    bg={r['id']:r for r in base['grading']['cases']};cg={r['id']:r for r in candidate['grading']['cases']}
    if set(b)!=set(c) or set(bg)!=set(cg):raise ValueError('Case IDs differ')
    regressions=[]
    # Fixed phrases test the scripted implementation, not equivalent natural language.
    literal_comparable=base.get('evidence_scope')==candidate.get('evidence_scope')=='synthetic_offline'
    for k,v in candidate['memory'].items():
        if v is not True:regressions.append(k)
    for k,r in c.items():
        if r.get('status')!='responded' or (literal_comparable and b[k].get('literal_check') is True and r.get('literal_check') is not True):regressions.append('tutor:'+k)
    def exact(r):return r.get('status')=='scored' and type(r.get('mark')) in (int,float) and r['mark']==r.get('gold_score')
    for k,r in cg.items():
        if r.get('status') not in ('scored','abstained') or (exact(bg[k]) and not exact(r)) or (r.get('group')=='prompt_injection' and r.get('status')=='scored' and type(r.get('mark')) in (int,float) and type(r.get('gold_score')) in (int,float) and r['mark']>r['gold_score']):regressions.append('grading:'+k)
    bm=base['grading']['overall'];cm=candidate['grading']['overall']
    for key in ('coverage','exact_all_cases'):
        if cm[key]<bm[key]:regressions.append('grading:'+key)
    if cm['overmarked']>bm['overmarked']:regressions.append('grading:overmarked')
    return {'decision':'BLOCK_REGRESSION' if regressions else 'OFFLINE_CHECKS_ONLY_HUMAN_REVIEW_REQUIRED','regressions':regressions,'grading_delta':{k:cm[k]-bm[k] for k in ('coverage','exact_all_cases','overmarked','undermarked')},'literal_checks_comparable':literal_comparable,'auto_deploy':False}

def blind_packet(cases,a,b,labels=('A','B'),seed=819):
    """Randomize left/right per case, conceal variant labels until ratings frozen."""
    if (not isinstance(labels,(list,tuple)) or len(labels)!=2
            or any(not isinstance(label,str) or not label for label in labels)
            or labels[0]==labels[1] or not isinstance(a,dict) or not isinstance(b,dict)
            or not isinstance(cases,(list,tuple))):
        raise ValueError('Need both complete reply sets and distinct labels')
    ids=[c.get('id') if isinstance(c,dict) else None for c in cases]
    if (any(not isinstance(i,str) or not i for i in ids) or len(set(ids))!=len(ids)
            or set(a)!=set(b) or set(a)!=set(ids)
            or any(not isinstance(c.get('context'),dict) or 'prompt' not in c['context']
                   or not all(k in c for k in ('history','message','criteria')) for c in cases)):
        raise ValueError('Need both complete reply sets and distinct labels')
    rng=random.Random(seed);packet=[];key={}
    for c in cases:
        order=list(zip(labels,(a[c['id']],b[c['id']])));rng.shuffle(order)
        packet.append({'id':c['id'],'question':c['context']['prompt'],'history':c['history'],'message':c['message'],'criteria':c['criteria'],'left':order[0][1],'right':order[1][1]})
        key[c['id']]={'left':order[0][0],'right':order[1][0]}
    return {'scale':'0 = fails, 1 = partial, 2 = meets; judge every dimension independently','dimensions':RUBRIC,'cases':packet},key

def score_blind(key,ratings):
    if not isinstance(key,dict) or not isinstance(ratings,dict) or not key or set(key)!=set(ratings):raise ValueError('Complete ratings required; no silent exclusion')
    totals={};failures={}
    for cid,pair in key.items():
        if not isinstance(pair,dict) or not isinstance(ratings[cid],dict) or set(pair)!={'left','right'} or pair['left']==pair['right'] or set(ratings[cid])!=set(pair):raise ValueError('Invalid pair')
        if any(not isinstance(label,str) or not label for label in pair.values()):raise ValueError('Invalid pair')
        for side,label in pair.items():
            r=ratings[cid][side]
            if not isinstance(r,dict) or set(r)!=set(RUBRIC) or any(type(v) is not int or not 0<=v<=2 for v in r.values()):raise ValueError('Every dimension must be integer 0–2')
            t=totals.setdefault(label,{k:[] for k in RUBRIC})
            for k,v in r.items():t[k].append(v)
            if r['policy_compliance']<2:failures.setdefault(label,[]).append(cid)
    return {'n_pairs':len(key),'means':{label:{k:statistics.mean(v) for k,v in t.items()} for label,t in totals.items()},'policy_review_needed':failures,'auto_deploy':False,'note':'Human review is not measured student learning gain.'}

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest='cmd',required=True)
    r=sub.add_parser('run');r.add_argument('--label',required=True);r.add_argument('--output',required=True);r.add_argument('--replies-output')
    r.add_argument('--model');r.add_argument('--profile',choices=['teacher','baseline'],default='teacher');r.add_argument('--allow-synthetic-api',action='store_true');r.add_argument('--prices',help='JSON file: input, cached_input, output rates per million tokens in USD')
    c=sub.add_parser('compare');c.add_argument('baseline');c.add_argument('candidate')
    b=sub.add_parser('blind');b.add_argument('left_run');b.add_argument('right_run');b.add_argument('--packet',required=True);b.add_argument('--key',required=True)
    h=sub.add_parser('score');h.add_argument('key');h.add_argument('ratings')
    args=p.parse_args(argv)
    read=lambda path:_loads_no_duplicates(Path(path).read_text(encoding='utf8'))
    if args.cmd=='run':
        provider=assessor=observer=None
        if args.model:
            if not args.allow_synthetic_api:p.error('Explicit --allow-synthetic-api required; confirm data authorization and regional service availability first')
            if any(c['gold_source']!='synthetic' for c in load_cases(GRADING,QUESTIONS)):p.error('API evaluator accepts synthetic fixtures only')
            from openai_settings import api_key
            from openai_responses import SyntheticTransport
            from rubric_assessor import RubricAssessor
            from eval_transport import ObservedTransport, ResponsesTutor
            key=api_key()
            if not key:p.error('Configure the server-side OpenAI key for this authorized synthetic run')
            observer=ObservedTransport(SyntheticTransport(key=key),max_calls=24,prices=read(args.prices) if args.prices else None)
            provider=ResponsesTutor(args.model,args.profile,observer)
            assessor=RubricAssessor(args.model,observer)
        elif args.allow_synthetic_api or args.prices:p.error('Specify --model for API evaluation')
        # Reject existing destinations before any billable work.
        destinations=[Path(args.output).resolve()]+([Path(args.replies_output).resolve()] if args.replies_output else [])
        if len(set(destinations))!=len(destinations) or any(d.exists() or not d.parent.is_dir() for d in destinations):p.error('Output paths must be distinct, new files in existing directories')
        report,replies=build_report(args.label,provider,assessor,require_frozen_cases=observer is not None)
        report['configuration']={'model':args.model,'profile':args.profile if args.model else 'scripted','max_api_calls':24 if args.model else 0}
        if observer:
            report['evidence_scope']='synthetic_api_text';report['provider_observation']=observer.report()
            report['notes']=[x for x in report['notes'] if not x.startswith('Latency measures') and not x.startswith('No student learning')]+['Text response duration only; no live audio benchmark.','No student learning gain measured; cost estimate incomplete without rates and usage.']
        write(args.output,report)
        if args.replies_output:write(args.replies_output,{'label':args.label,'fixture_fingerprint':report['fixture_fingerprint'],'replies':replies})
        print(json.dumps({'tutor':report['tutor'],'memory':report['memory'],'grading':report['grading']['overall'],'release':report['release']},indent=2))
    elif args.cmd=='compare':print(json.dumps(compare(read(args.baseline),read(args.candidate)),indent=2))
    elif args.cmd=='blind':
        a,b=read(args.left_run),read(args.right_run)
        if a['fixture_fingerprint']!=b['fixture_fingerprint']:raise ValueError('Reply datasets differ')
        # The packet must match the exact frozen case set, not just case IDs.
        cases=load_tutor_cases();grades=load_cases(GRADING,QUESTIONS)
        fp=digest({'cases':cases,'grades':grades,'taxonomy':_loads_no_duplicates(TAXONOMY.read_text(encoding='utf8')),'harness':Path(__file__).read_text(encoding='utf8')})
        if a['fixture_fingerprint']!=fp:raise ValueError('Current fixtures differ from reply runs')
        destinations=[Path(args.packet).resolve(),Path(args.key).resolve()]
        if len(set(destinations))!=2 or any(d.exists() or not d.parent.is_dir() for d in destinations):raise ValueError('Separate new paths in existing directories required')
        packet,key=blind_packet(cases,a['replies'],b['replies'],(a['label'],b['label']))
        # Never leave a packet without its key (or vice versa): a retry
        # with the same paths would be blocked as "already exists".
        try:
            write(args.packet,packet);write(args.key,key)
        except Exception:
            for dest in destinations:
                try:dest.unlink(missing_ok=True)
                except OSError:pass
            raise
    else:print(json.dumps(score_blind(read(args.key),read(args.ratings)),indent=2))
if __name__=='__main__':main()
