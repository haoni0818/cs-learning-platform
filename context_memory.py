"""Layered, deterministic learner retrieval. No inferred traits or generated memories.
Source data stays in the class DB; all summaries are recomputed from current reviews.
No raw cross-question answers, transcripts, feedback, student IDs or hidden rubric.
"""
from __future__ import annotations
from contextlib import nullcontext
import time
from retention import DAY

MAX_TYPES=6
MAX_EPISODES=3
VERSION='layered-memory-v1'

def retrieve(path,learner,question_id,*,connection=None,now=None):
    from platform_core import db
    from learning_memory import plan
    now=time.time() if now is None else now
    with (db(path) if connection is None else nullcontext(connection)) as c:
        if connection is None:c.execute('BEGIN')
        q=c.execute('''SELECT q.id,g.type_id,k.topic_id FROM questions q
            LEFT JOIN question_tags g ON g.question_id=q.id
            LEFT JOIN taxonomy_types k ON k.id=g.type_id WHERE q.id=?''',(question_id,)).fetchone()
        if not q:raise ValueError('Question not available')
        active=q['type_id'];topic=q['topic_id']
        data=plan(path,learner,connection=c,now=now,include_context=True)
    rows=[];episodes=[]
    for t in data['types']:
        local=t['_context'];recent=local['latest_reviewed'];tid=t['type_id']
        if tid!=active and not recent:continue
        relevance='current_type' if tid==active else 'same_topic' if topic is not None and local['topic_id']==topic else 'other_reviewed_type'
        ratios=[e['ratio'] for e in recent[:2]]
        if not ratios:state='no_questions' if not t['available_variants'] else 'not_assessed'
        elif min(ratios)<.8:state='needs_practice'
        elif len(ratios)<2:state='more_evidence'
        else:state='target_met'
        row={'type_id':tid,'topic':t['topic'],'type':t['title'],'state':state,'reviewed_variants':t['reviewed_variants'],
             'recent_ratios':ratios,'independent_status':t['state'],'independent_variants':t['independent_variants'],
             'review_due':t['retention']['due'],'relevance':relevance}
        rank={'current_type':0,'same_topic':1,'other_reviewed_type':2}[relevance]
        # Relevance precedes need; within a tier favor weak/due and recent evidence.
        need=0 if state=='needs_practice' else 1 if row['review_due'] else 2
        rows.append(((rank,need,-max((e['created'] for e in recent),default=0),tid),row))
        if tid==active:
            for e in recent[:MAX_EPISODES]:
                age=(now-e['created'])/DAY if isinstance(e['created'],(int,float)) else 0
                episodes.append({'type_id':tid,'age_days':max(0,int(age)) if age==age and abs(age)<1e15 else 0,
                                 'score_ratio':e['ratio'],'teacher_confirmed_independent':e['independent'],
                                 'help_report':e['help_report'],'recorded_prior_tutor_contact':e['recorded_prior_contact']})
    rows.sort(key=lambda x:x[0]);chosen=[r for _,r in rows[:MAX_TYPES]]
    return {'source':'teacher-reviewed practice, provisional thresholds; assistance may have been used',
            'retrieval_version':VERSION,'current_type_id':active,'question_types':chosen,
            'reviewed_episodes':episodes,'explicit_learning_preferences':data['preferences'],
            'next_practice':data['next'],
            'retrieval_limits':{'type_limit':MAX_TYPES,'episode_limit':MAX_EPISODES,
                                'omitted_type_count':max(0,len(rows)-MAX_TYPES),
                                'episodes_scope':'latest reviewed distinct variants of current type only',
                                'preference_source':'student_selected_not_inferred'}}
