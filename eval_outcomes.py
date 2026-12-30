"""Offline analysis of independently teacher-reviewed follow-up practice.
One row per eligible teaching episode. No names, raw answers, transcripts or affect.
Missing outcomes remain in the denominator; results are descriptive, not causal.
"""
from __future__ import annotations
import argparse,json,statistics
from pathlib import Path
FIELDS={'episode_id','strategy','type_id','pre_variant','pre_score','pre_max','post_variant','post_score','post_max','post_independent_confirmed','post_teacher_reviewed','days_after'}

def _loads_no_duplicates(text):
    # Duplicate keys (e.g. two post_score values) must not silently fold.
    def unique(pairs):
        keys=[key for key,_ in pairs]
        if len(set(keys))!=len(keys):raise ValueError('Duplicate JSON field')
        return dict(pairs)
    return json.loads(text,object_pairs_hook=unique)

def valid_mark(score,maximum):
    return type(score) is int and type(maximum) is int and 0<=score<=maximum and maximum>0

def analyze(rows):
    if not rows:raise ValueError('No episodes')
    seen=set();groups={}
    for r in rows:
        if not isinstance(r,dict) or set(r)!=FIELDS:raise ValueError('Invalid episode schema')
        for k in ('episode_id','strategy','type_id','pre_variant'):
            if not isinstance(r[k],str) or not r[k].strip() or len(r[k])>100:raise ValueError('Invalid episode identifier')
        if r['episode_id'] in seen:raise ValueError('Duplicate episode')
        seen.add(r['episode_id'])
        if not valid_mark(r['pre_score'],r['pre_max']):raise ValueError('Invalid pre-test mark')
        if any(type(r[k]) is not bool for k in ('post_independent_confirmed','post_teacher_reviewed')):raise ValueError('Invalid evidence flags')
        post_keys=('post_variant','post_score','post_max','days_after')
        if all(r[k] is None for k in post_keys):
            if r['post_independent_confirmed'] or r['post_teacher_reviewed']:raise ValueError('Missing outcome cannot be confirmed')
            status='missing'
        else:
            if not valid_mark(r['post_score'],r['post_max']) or not isinstance(r['post_variant'],str) or not r['post_variant'].strip() or type(r['days_after']) is not int or r['days_after']<0:raise ValueError('Incomplete follow-up')
            status='eligible' if r['post_variant']!=r['pre_variant'] and r['post_independent_confirmed'] and r['post_teacher_reviewed'] and 1<=r['days_after']<=7 else 'ineligible'
        groups.setdefault((r['strategy'],r['type_id']),[]).append((status,r))
    result=[]
    for (strategy,kind),items in sorted(groups.items()):
        eligible=[r for s,r in items if s=='eligible'];n=len(items);e=len(eligible)
        gain=[r['post_score']/r['post_max']-r['pre_score']/r['pre_max'] for r in eligible]
        pass_count=sum(r['post_score']/r['post_max']>=.8 for r in eligible)
        result.append({'strategy':strategy,'type_id':kind,'episodes':n,'eligible_followups':e,'missing':sum(s=='missing' for s,_ in items),'ineligible':sum(s=='ineligible' for s,_ in items),'followup_coverage':e/n,'mean_pre_ratio_paired':statistics.mean(r['pre_score']/r['pre_max'] for r in eligible) if e else None,'mean_post_ratio_paired':statistics.mean(r['post_score']/r['post_max'] for r in eligible) if e else None,'mean_paired_gain':statistics.mean(gain) if e else None,'pass_rate_among_eligible':pass_count/e if e else None,'observed_pass_lower_bound':pass_count/n,'possible_pass_upper_bound':(pass_count+n-e)/n})
    return {'groups':result,'design':'descriptive; same question type, different variant, teacher-reviewed and independently confirmed follow-up in 1–7 days','limitations':['No causal comparison; assignment, difficulty, repeated learners and missing follow-ups may bias results.','80% is a provisional rule, not a validated mastery threshold.','Use equivalent variants and consented, minimized data; do not use raw student information.','No automatic policy changes.']}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('episodes');a=p.parse_args();rows=[_loads_no_duplicates(l) for l in Path(a.episodes).read_text(encoding='utf8').splitlines() if l.strip()];print(json.dumps(analyze(rows),indent=2))
