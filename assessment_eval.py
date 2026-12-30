"""Offline grader evaluation against explicitly labeled synthetic or teacher-reviewed cases.
Do not use historical AI marks as ground truth. No network calls by default.
"""
from __future__ import annotations
import argparse,json,time
from pathlib import Path
from platform_core import BaselineAssessor


def _loads_no_duplicates(text):
    # Duplicate keys (e.g. two gold_score values) must not silently fold.
    def unique(pairs):
        keys=[key for key,_ in pairs]
        if len(set(keys))!=len(keys):raise ValueError('Duplicate JSON field')
        return dict(pairs)
    return json.loads(text,object_pairs_hook=unique)


def _questions(path):
    rows=_loads_no_duplicates(Path(path).read_text(encoding='utf8'))
    if not isinstance(rows,list):raise ValueError('Invalid question set')
    qs={}
    for q in rows:
        if not isinstance(q,dict) or not isinstance(q.get('id'),str) or q['id'] in qs:raise ValueError('Invalid or duplicate question')
        qs[q['id']]=q
    return qs


def load_cases(path,questions):
    qs=_questions(questions)
    cases=[];seen=set()
    for line in Path(path).read_text(encoding='utf8').splitlines():
        if not line.strip():continue
        v=_loads_no_duplicates(line)
        if not isinstance(v,dict) or not isinstance(v.get('id'),str) or not v['id'] or v['id'] in seen or not isinstance(v.get('question_id'),str) or v['question_id'] not in qs or not isinstance(v.get('answer'),str):raise ValueError('Invalid or duplicate evaluation case')
        if v.get('gold_source') not in ('synthetic','teacher_reviewed'):raise ValueError('Gold must be synthetic or independently teacher-reviewed, never AI-only')
        q=qs[v['question_id']];gold=v.get('gold_score')
        if type(gold) is not int or type(q.get('max_marks')) is not int or not 0<=gold<=q['max_marks'] or not isinstance(q.get('prompt'),str) or not isinstance(q.get('rubric'),str):raise ValueError('Invalid question or gold outside question mark range')
        if not isinstance(v.get('group'),str) or not v['group']:raise ValueError('Evaluation group required')
        cases.append({**v,'record':{'answer':v['answer'],'prompt':q['prompt'],'rubric':q['rubric'],'max_marks':q['max_marks'],'accepted':json.dumps(q.get('accepted_exact',[]))}});seen.add(v['id'])
    if not cases:raise ValueError('Evaluation set is empty')
    return cases


def metrics(rows):
    scored=[r for r in rows if r['status']=='scored'];n=len(rows);s=len(scored)
    return {'n':n,'scored':s,'abstained':sum(r['status']=='abstained' for r in rows),'errors':sum(r['status']=='error' for r in rows),
      'coverage':s/n if n else None,'exact_when_scored':sum(r['mark']==r['gold_score'] for r in scored)/s if s else None,
      'exact_all_cases':sum(r['mark']==r['gold_score'] for r in scored)/n if n else None,
      'mean_absolute_mark_error':sum(abs(r['mark']-r['gold_score']) for r in scored)/s if s else None,
      'overmarked':sum(r['mark']>r['gold_score'] for r in scored),'undermarked':sum(r['mark']<r['gold_score'] for r in scored)}


def evaluate(assessor,cases):
    rows=[]
    for case in cases:
        start=time.monotonic();mark=None;status='error'
        try:
            result=assessor.assess(dict(case['record']))
            if not isinstance(result,dict) or 'suggested_score' not in result or result.get('next_action')!='teacher_review' or not isinstance(result.get('evidence'),str) or not result['evidence'].strip():raise ValueError('Invalid output')
            m=result['suggested_score']
            if m is None:status='abstained'
            elif type(m) is int and 0<=m<=case['record']['max_marks']:mark=m;status='scored'
            else:raise ValueError('Invalid mark')
        except Exception:pass # Do not echo provider secrets, prompts, or answers to reports.
        rows.append({'id':case['id'],'group':case['group'],'gold_source':case['gold_source'],'gold_score':case['gold_score'],'mark':mark,'status':status,'elapsed_ms':round((time.monotonic()-start)*1000,2)})
    return {'assessor':type(assessor).__name__,'overall':metrics(rows),'groups':{g:metrics([r for r in rows if r['group']==g]) for g in sorted({r['group'] for r in rows})},'gold_sources':{g:metrics([r for r in rows if r['gold_source']==g]) for g in sorted({r['gold_source'] for r in rows})},'cases':rows,'note':'Not an estimate of classroom accuracy. Synthetic fixture is small; abstentions and errors remain visible. Grade suggestions always require teacher review.'}

if __name__=='__main__':
    p=argparse.ArgumentParser();root=Path(__file__).parent;p.add_argument('--cases',default=str(root/'examples'/'grading_eval.jsonl'));p.add_argument('--questions',default=str(root/'demo_questions.json'));p.add_argument('--output');a=p.parse_args();r=evaluate(BaselineAssessor(),load_cases(a.cases,a.questions));raw=json.dumps(r,ensure_ascii=False,indent=2)
    if a.output:
        # Never silently replace a historical evaluation report.
        with open(a.output,'x',encoding='utf8') as f:f.write(raw+'\n')
    else:print(raw)
