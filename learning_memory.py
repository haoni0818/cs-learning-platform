"""Evidence-based learner memory and deterministic practice planning.

No inferred emotion, personality, raw audio or biometric data. Independent
assessment is only a teacher-confirmed candidate, not proof of exam conditions.
"""
from __future__ import annotations
import math,time
from contextlib import nullcontext
from retention import schedule,daily_progress

SCHEMA = '''
CREATE TABLE IF NOT EXISTS learner_preferences(
 learner TEXT PRIMARY KEY, explanation TEXT NOT NULL, pace TEXT NOT NULL,
 language TEXT NOT NULL, updated REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS attempt_provenance(
 attempt_id TEXT PRIMARY KEY REFERENCES attempts(id),
 help_report TEXT NOT NULL CHECK(help_report IN ('unknown','none_reported','used_help')),
 prior_variant_seen INTEGER NOT NULL CHECK(prior_variant_seen IN (0,1)),
 prior_tutor_contact INTEGER NOT NULL CHECK(prior_tutor_contact IN (0,1)),
 teacher_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(teacher_confirmed IN (0,1))
);
'''
OPTIONS={'explanation':('no_preference','hint_first','worked_example','direct_explanation'),
         'pace':('no_preference','slower','faster'),
         'language':('no_preference','english','chinese_with_english_terms')}
DEFAULT={k:'no_preference' for k in OPTIONS}

def _clean_preferences(row):
    # A corrupt stored preference degrades to the default for that field
    # instead of leaking an unsupported value into planning/tutor context.
    saved=dict(row) if row else {}
    return {k:saved[k] if saved.get(k) in allowed else DEFAULT[k] for k,allowed in OPTIONS.items()}

def preferences(path,learner):
    from platform_core import db
    with db(path) as c:
        row=c.execute('SELECT explanation,pace,language FROM learner_preferences WHERE learner=?',(learner,)).fetchone()
    return _clean_preferences(row)

def set_preferences(path,learner,values):
    from platform_core import db
    if not isinstance(values,dict) or set(values)!=set(OPTIONS) or any(not isinstance(values[k],str) or values[k] not in allowed for k,allowed in OPTIONS.items()):
        raise ValueError('Choose supported learning preferences')
    with db(path) as c:
        c.execute('INSERT INTO learner_preferences VALUES(?,?,?,?,?) ON CONFLICT(learner) DO UPDATE SET explanation=excluded.explanation,pace=excluded.pace,language=excluded.language,updated=excluded.updated',(learner,values['explanation'],values['pace'],values['language'],time.time()))
    return dict(values)

def related_ids(c,question_id):
    tag=c.execute('SELECT type_id,variant_id FROM question_tags WHERE question_id=?',(question_id,)).fetchone()
    if tag is None:return [question_id]
    return [r[0] for r in c.execute('SELECT question_id FROM question_tags WHERE type_id=? AND variant_id=?',tuple(tag))]

def exposure(c,learner,ids):
    """Only observable prior use of this variant; not surveillance or proof of help."""
    marks=','.join('?' for _ in ids); args=(learner,*ids)
    seen=c.execute(f'SELECT 1 FROM attempts WHERE learner=? AND question_id IN ({marks}) LIMIT 1',args).fetchone() is not None
    contact=any(c.execute(sql,args).fetchone() is not None for sql in (
        f'SELECT 1 FROM question_tutor_turns WHERE learner=? AND question_id IN ({marks}) LIMIT 1',
        f'SELECT 1 FROM voice_sessions WHERE learner=? AND question_id IN ({marks}) LIMIT 1',
        f'SELECT 1 FROM tutor_turns t JOIN attempts a ON a.id=t.attempt_id WHERE a.learner=? AND a.question_id IN ({marks}) LIMIT 1'))
    return seen,contact

def capture(c,attempt_id,learner,question_id,help_report):
    if help_report not in ('unknown','none_reported','used_help'):raise ValueError('Invalid help report')
    seen,contact=exposure(c,learner,related_ids(c,question_id))
    # Called before the new attempt is inserted; foreign key is deferred by the caller
    # writing the provenance only after insertion. Return the immutable snapshot.
    return (attempt_id,help_report,int(seen),int(contact),0)

def _finite(v):return type(v) in (int,float) and math.isfinite(v)

def eligible(row):
    return bool(row and row['help_report']=='none_reported' and row['prior_variant_seen']==0 and row['prior_tutor_contact']==0)

def verify(c,aid,confirmed):
    if type(confirmed) is not bool:raise ValueError('Invalid independent assessment confirmation')
    row=c.execute('SELECT * FROM attempt_provenance WHERE attempt_id=?',(aid,)).fetchone()
    if confirmed and not eligible(row):raise ValueError('This submission is not eligible for independent confirmation')
    if row:c.execute('UPDATE attempt_provenance SET teacher_confirmed=? WHERE attempt_id=?',(int(confirmed),aid))

def plan(path,learner,*,connection=None,now=None,include_context=False):
    """Rank new variants based on approved evidence; never invent or reveal questions.
    Each recommendation includes its rationale and catalog/evidence limitations.
    """
    from platform_core import db
    with (db(path) if connection is None else nullcontext(connection)) as c:
        if connection is None:c.execute('BEGIN')
        pref=c.execute('SELECT explanation,pace,language FROM learner_preferences WHERE learner=?',(learner,)).fetchone()
        saved_preferences=_clean_preferences(pref)
        types=[dict(r) for r in c.execute('SELECT k.id,k.title,k.topic_id,t.title AS topic,t.position AS topic_order,k.position AS type_order FROM taxonomy_types k JOIN taxonomy_topics t ON t.id=k.topic_id ORDER BY t.position,k.position,k.id')]
        items=[dict(r) for r in c.execute('SELECT g.question_id,g.type_id,g.variant_id,q.max_marks FROM question_tags g JOIN questions q ON q.id=g.question_id ORDER BY g.question_id')]
        rows=[dict(r) for r in c.execute('''SELECT a.id,a.question_id,a.created,r.score,p.help_report,p.prior_variant_seen,p.prior_tutor_contact,p.teacher_confirmed
             FROM attempts a LEFT JOIN reviews r ON r.attempt_id=a.id LEFT JOIN attempt_provenance p ON p.attempt_id=a.id
             WHERE a.learner=? ORDER BY a.created DESC,a.id DESC''',(learner,))]
        # Read exposure once per learner, not four queries per variant. No answer,
        # feedback or transcript content is loaded on this planning path.
        touched={r[0] for r in c.execute('''SELECT question_id FROM attempts WHERE learner=?
            UNION SELECT question_id FROM question_tutor_turns WHERE learner=?
            UNION SELECT question_id FROM voice_sessions WHERE learner=?
            UNION SELECT a.question_id FROM tutor_turns t JOIN attempts a ON a.id=t.attempt_id WHERE a.learner=?''',(learner,)*4)}
        exposed={(q['type_id'],q['variant_id']):False for q in items}
        for q in items:
            if q['question_id'] in touched:exposed[(q['type_id'],q['variant_id'])]=True
    now=time.time() if now is None else now
    qmap={q['question_id']:q for q in items}; latest={}; independent={};pending=set();events=[]
    for a in rows:
        q=qmap.get(a['question_id'])
        if q is None:continue
        k=(q['type_id'],q['variant_id'])
        if a['score'] is None:
            pending.add(k);continue
        # Corrupt rows (text/NaN score, marks or timestamp) degrade to no
        # evidence instead of crashing the whole plan for the learner.
        if not (_finite(a['score']) and _finite(q['max_marks']) and q['max_marks']>0 and 0<=a['score']<=q['max_marks'] and _finite(a['created'])):continue
        ratio=a['score']/q['max_marks']
        if ratio!=ratio or ratio in (float('inf'),float('-inf')):continue
        e={'attempt_id':a['id'],'question_id':q['question_id'],'variant_id':q['variant_id'],'ratio':ratio,'created':a['created']}
        is_independent=a['teacher_confirmed']==1 and eligible(a)
        if include_context:
            e['independent']=is_independent
            e['help_report']=a['help_report'] if a['help_report'] in ('none_reported','used_help') else 'unknown'
            e['recorded_prior_contact']=bool(a['prior_tutor_contact']) if a['prior_tutor_contact'] is not None else None
        latest.setdefault(k,e)
        events.append({**e,'type_id':q['type_id'],'independent':is_independent})
        if is_independent:independent.setdefault(k,e)
    states=[]; candidates=[]
    for t in types:
        tid=t['id']; qs=[q for q in items if q['type_id']==tid]; variants={q['variant_id'] for q in qs}
        reviewed=sorted([e for (k,_),e in latest.items() if k==tid],key=lambda e:(e['created'],str(e['attempt_id'])),reverse=True)
        verified=sorted([e for (k,_),e in independent.items() if k==tid],key=lambda e:(e['created'],str(e['attempt_id'])),reverse=True)
        unseen=[q for q in qs if not exposed[(tid,q['variant_id'])]]
        waiting=sum(k==tid for k,v in pending)
        if not qs:state='no_questions';why='No questions assigned to this type.';rank=99
        elif reviewed and any(e['ratio']<.8 for e in reviewed[:2]):state='needs_practice';why='A recent reviewed variant scored below the practice target.';rank=0
        elif len(verified)>=2 and all(e['ratio']>=.8 for e in verified[:2]):state='independent_target_met';why='Two distinct teacher-confirmed independent candidates met the provisional target.';rank=99
        elif waiting:state='awaiting_review';why='An unreviewed attempt is waiting for a teacher.';rank=99
        elif reviewed:state='verify_independence';why='Reviewed practice exists, but two eligible independent variants have not met the target.';rank=1
        else:state='not_assessed';why='No teacher-reviewed practice for this type.';rank=2
        out={'type_id':tid,'title':t['title'],'topic':t['topic'],'state':state,'reason':why,'reviewed_variants':len(reviewed),'independent_variants':len(verified),'unseen_variants':len({q['variant_id'] for q in unseen}),'available_variants':len(variants),'pending_variants':waiting,
             'recent_independent_evidence':[{k:v for k,v in e.items() if k in ('attempt_id','question_id','variant_id','ratio')} for e in verified[:2]]}
        if include_context:
            out['_context']={'topic_id':t['topic_id'],'latest_reviewed':reviewed[:3]}
        retention=schedule([e for e in events if e['type_id']==tid],now)
        out['retention']=retention
        if state=='independent_target_met':
            if retention['due']:
                why='Spaced review is due. Verify retention on a new independent variant.';rank=1
            elif retention['due_at'] is None:
                why='Collect new independent passes after the last reviewed weakness.';rank=1
            out['reason']=why
        if rank<99 and not unseen:out['inventory_gap']=True
        if rank<99 and unseen and not waiting:
            q=unseen[0];candidates.append((rank,t['topic_order'] if _finite(t['topic_order']) else 0,t['type_order'] if _finite(t['type_order']) else 0,str(tid),{'question_id':q['question_id'],'type_id':tid,'title':t['title'],'topic':t['topic'],'reason':why,'mode':'try_without_tutor_first','unseen_in_platform':True,'review_due':retention['due']}))
        states.append(out)
    candidates.sort(key=lambda v:v[:4])
    return {'policy_version':'evidence-plan-v2','progress':daily_progress(events,now),'due_count':sum(s['retention']['due'] for s in states),'preferences':saved_preferences,'types':states,'next':candidates[0][-1] if candidates else None,'inventory_gaps':sum(s.get('inventory_gap',False) for s in states), 'note':'Provisional practice targets, not calibrated mastery. Unseen means no prior recorded submission or tutor contact for this variant in this platform.'}
