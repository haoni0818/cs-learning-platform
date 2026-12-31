"""Bounded, evidence-driven teaching workflow. Local tools only, no LLM decisions.

The planner chooses one approved task at a time. A submission is an observation,
not mastery. Only the existing teacher-reviewed evidence policy changes mastery.
All writes are scoped to the authenticated learner and are transactional.
"""
from __future__ import annotations
import math, time, uuid
from collections import Counter
import activity
from learning_memory import plan, exposure, eligible

POLICY='study-session-v1'
MINUTES=(5,10,15,20,30)
GOALS=('balanced','weaknesses','due_review','coverage')
MAX_STEPS=6
SCHEMA='''
CREATE TABLE IF NOT EXISTS study_sessions(
 id TEXT PRIMARY KEY, learner TEXT NOT NULL, goal TEXT NOT NULL,
 focus_type TEXT REFERENCES taxonomy_types(id), minutes INTEGER NOT NULL,
 created REAL NOT NULL, deadline REAL NOT NULL, ended REAL, reason TEXT,
 policy TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_study_session ON study_sessions(learner) WHERE ended IS NULL;
CREATE INDEX IF NOT EXISTS study_session_history ON study_sessions(learner,created);
CREATE TABLE IF NOT EXISTS study_steps(
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES study_sessions(id),
 position INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('review_feedback','practice')),
 type_id TEXT NOT NULL REFERENCES taxonomy_types(id), question_id TEXT NOT NULL REFERENCES questions(id),
 variant_id TEXT NOT NULL, reason TEXT NOT NULL, source_attempt TEXT REFERENCES attempts(id),
 created REAL NOT NULL, ended REAL, outcome TEXT, observed_attempt TEXT REFERENCES attempts(id),
 UNIQUE(session_id,position)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_study_step ON study_steps(session_id) WHERE ended IS NULL;
'''


def _deadline_ok(s):return type(s['deadline']) in (int,float) and math.isfinite(s['deadline'])

def _now(now):
    now=time.time() if now is None else now
    # NaN/inf would crash the remaining-time math or mint a session whose
    # deadline never arrives; reject instead of storing it.
    if type(now) not in (int,float) or not math.isfinite(now):raise ValueError('Invalid current time')
    return now

def _session(c,learner,active=True):
    clause='AND ended IS NULL' if active else ''
    return c.execute(f'SELECT * FROM study_sessions WHERE learner=? {clause} ORDER BY created DESC,rowid DESC LIMIT 1',(learner,)).fetchone()


def _steps(c,sid):
    return [dict(r) for r in c.execute('''SELECT s.*,t.title AS title,topic.title AS topic
      FROM study_steps s JOIN taxonomy_types t ON t.id=s.type_id
      JOIN taxonomy_topics topic ON topic.id=t.topic_id WHERE s.session_id=? ORDER BY s.position''',(sid,))]


def _rank(t,goal):
    # Distinct goals change priority, not evidence criteria. Never recommend a
    # mastered, not-due type or a type that already has work awaiting review.
    state=t['state']
    if t['pending_variants'] or state in ('no_questions','awaiting_review'):return None
    if state=='needs_practice':kind='weak'
    elif t['retention']['due']:kind='due'
    elif state=='verify_independence' or (state=='independent_target_met' and t['retention']['due_at'] is None):kind='verify'
    elif state=='not_assessed':kind='coverage'
    else:return None
    order={'balanced':('weak','due','verify','coverage'), 'weaknesses':('weak','verify','due','coverage'),
           'due_review':('due','weak','verify','coverage'), 'coverage':('coverage','weak','due','verify')}.get(goal if isinstance(goal,str) else '')
    if order is None:return None  # corrupt stored goal: recommend nothing
    return order.index(kind),kind


def _weak_source(c,learner,tid):
    # Match learning_memory's most recent reviewed attempt per variant. No AI
    # score, answer or rubric enters the planner's trace.
    rows=c.execute('''SELECT a.id,a.question_id,g.variant_id,r.score,q.max_marks
       FROM attempts a JOIN reviews r ON r.attempt_id=a.id JOIN question_tags g ON g.question_id=a.question_id
       JOIN questions q ON q.id=a.question_id WHERE a.learner=? AND g.type_id=?
       ORDER BY a.created DESC,a.id DESC''',(learner,tid))
    seen=set()
    for row in rows:
        if row['variant_id'] in seen:continue
        seen.add(row['variant_id'])
        if len(seen)>2:break
        if type(row['score']) in (int,float) and type(row['max_marks']) in (int,float) and math.isfinite(row['score']) and math.isfinite(row['max_marks']) and row['max_marks']>0 and row['score']/row['max_marks']<.8:return dict(row)
    return None


def _choose(path,c,s,steps,now):
    memory=plan(path,s['learner'],connection=c,now=now)
    types=[t for t in memory['types'] if s['focus_type'] is None or t['type_id']==s['focus_type']]
    reviewed_types={v['type_id'] for v in steps if v['kind']=='review_feedback'}
    attempted_variants={(v['type_id'],v['variant_id']) for v in steps if v['kind']=='practice'}
    candidates=[]
    for i,t in enumerate(types):
        priority=_rank(t,s['goal'])
        if priority is not None:candidates.append((priority[0],i,priority[1],t))
    remaining_skipped=False
    for _,_,kind,t in sorted(candidates,key=lambda x:x[:2]):
        tid=t['type_id']
        if kind=='weak' and tid not in reviewed_types:
            source=_weak_source(c,s['learner'],tid)
            if source:
                return {'kind':'review_feedback','type_id':tid,'question_id':source['question_id'], 'variant_id':source['variant_id'],
                        'reason':'reviewed_weakness','source_attempt':source['id']},None
        grouped={}
        for q in c.execute('SELECT question_id,variant_id FROM question_tags WHERE type_id=? ORDER BY question_id',(tid,)):
            grouped.setdefault(q['variant_id'],[]).append(q['question_id'])
        for variant,ids in grouped.items():
            if any(exposure(c,s['learner'],ids)):continue
            if (tid,variant) in attempted_variants:
                remaining_skipped=True;continue
            return {'kind':'practice','type_id':tid,'question_id':ids[0],'variant_id':variant,
                    'reason':{'weak':'verify_after_weakness','due':'spaced_review_due','verify':'independent_evidence_needed','coverage':'unassessed_type'}[kind],
                    'source_attempt':None},None
    # No endless repetition, fabricated questions or automatic mastery updates.
    if not types:return None,'no_catalog_types'
    if any(t['pending_variants'] for t in types):return None,'awaiting_teacher_review'
    if remaining_skipped:return None,'remaining_tasks_skipped'
    if any(t['state']=='no_questions' or _rank(t,s['goal']) is not None for t in types):return None,'additional_variants_needed'
    return None,'no_practice_due'


def _finish(c,sid,now,reason):
    # Record a matching submission already made within the budget, even if the
    # browser was closed before it advanced the plan. Never auto-grade it.
    s=c.execute('SELECT * FROM study_sessions WHERE id=?',(sid,)).fetchone()
    step=c.execute('SELECT * FROM study_steps WHERE session_id=? AND ended IS NULL',(sid,)).fetchone()
    if step:
        row=_observed(c,s,step) if step['kind']=='practice' else None
        c.execute('UPDATE study_steps SET ended=?,outcome=?,observed_attempt=? WHERE id=?',
                  (now,_outcome(row) if row else 'session_ended',row['id'] if row else None,step['id']))
    c.execute('UPDATE study_sessions SET ended=?,reason=? WHERE id=? AND ended IS NULL',(now,reason,sid))


def _next(path,c,s,now):
    steps=_steps(c,s['id'])
    if not _deadline_ok(s) or now>=s['deadline']:_finish(c,s['id'],now,'time_budget_reached');return
    if len(steps)>=MAX_STEPS:_finish(c,s['id'],now,'task_budget_reached');return
    task,reason=_choose(path,c,s,steps,now)
    if not task:_finish(c,s['id'],now,reason);return
    c.execute('''INSERT INTO study_steps(id,session_id,position,kind,type_id,question_id,variant_id,reason,source_attempt,created)
        VALUES(?,?,?,?,?,?,?,?,?,?)''',(uuid.uuid4().hex,s['id'],len(steps)+1,task['kind'],task['type_id'],task['question_id'],task['variant_id'],task['reason'],task['source_attempt'],now))


def _observed(c,s,step):
    # Only this learner's post-selection free-practice submission can close the
    # selected task. Assignment submissions and other learners never close it.
    return c.execute('''SELECT a.id,r.score,q.max_marks,p.help_report,p.prior_variant_seen,p.prior_tutor_contact,p.teacher_confirmed
       FROM attempts a JOIN questions q ON q.id=a.question_id LEFT JOIN reviews r ON r.attempt_id=a.id
       LEFT JOIN attempt_provenance p ON p.attempt_id=a.id LEFT JOIN activity_questions aq ON aq.attempt_id=a.id
       WHERE a.learner=? AND a.question_id=? AND a.created>=? AND a.created<=? AND aq.attempt_id IS NULL
       ORDER BY a.created,a.id LIMIT 1''',(s['learner'],step['question_id'],step['created'],s['deadline'])).fetchone()


def _outcome(row):
    if row['score'] is None:return 'submitted_awaiting_review'
    # Corrupt score/max_marks cannot prove a pass; treat as below target.
    if type(row['score']) not in (int,float) or type(row['max_marks']) not in (int,float) \
            or not math.isfinite(row['score']) or not math.isfinite(row['max_marks']) \
            or row['max_marks']<=0 or row['score']/row['max_marks']<.8:return 'reviewed_below_target'
    if row['teacher_confirmed']==1 and eligible(row):return 'reviewed_independent_pass'
    return 'reviewed_pass_not_independent'


def _view(c,learner,now):
    s=_session(c,learner,active=False)
    if not s:return {'session':None,'policy':POLICY}
    steps=_steps(c,s['id']);current=next((v for v in steps if v['ended'] is None),None)
    # Expose the historical observation plus the current teacher review status.
    # The latter can change after the plan moved on; do not freeze old marks.
    for v in steps:
        if v['observed_attempt']:
            row=c.execute('''SELECT a.id,r.score,q.max_marks,p.help_report,p.prior_variant_seen,p.prior_tutor_contact,p.teacher_confirmed FROM attempts a
             JOIN questions q ON q.id=a.question_id LEFT JOIN reviews r ON r.attempt_id=a.id
             LEFT JOIN attempt_provenance p ON p.attempt_id=a.id WHERE a.id=? AND a.learner=?''',(v['observed_attempt'],learner)).fetchone()
            v['current_evidence_status']=_outcome(row) if row else 'unavailable'
    # A corrupt deadline (inf/NaN/text) reads as expired with 0 remaining
    # instead of crashing int()/comparison in the view.
    deadline_ok=_deadline_ok(s)
    state='finished' if s['ended'] is not None else 'expired' if not deadline_ok or now>=s['deadline'] else 'active'
    observed=_observed(c,s,current) if current and current['kind']=='practice' else None
    return {'session':{k:s[k] for k in ('id','goal','focus_type','minutes','created','deadline','ended','reason','policy')},
            'state':state,'steps':steps,'current':current if state=='active' else None,
            'ready_to_advance':bool(observed) and state=='active', 'max_steps':MAX_STEPS,
            'remaining_seconds':max(0,int(s['deadline']-now)) if state=='active' else 0,
            'note':'A completed task is not mastery. Only eligible, teacher-confirmed independent evidence counts. The timer limits this plan, not your ability to practise.'}


def view(path,learner,*,now=None):
    from platform_core import db
    now=_now(now)
    with db(path) as c:
        c.execute('BEGIN')
        if activity.current(c,learner):raise ValueError('Finish the assigned activity first')
        return _view(c,learner,now)


def start(path,learner,minutes=15,goal='balanced',focus_type=None,*,now=None):
    from platform_core import db
    now=_now(now)
    if type(minutes) is not int or minutes not in MINUTES or goal not in GOALS or (focus_type is not None and not isinstance(focus_type,str)):
        raise ValueError('Choose a supported study goal and time budget')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        if activity.current(c,learner):raise ValueError('Finish the assigned activity first')
        if focus_type is not None and not c.execute('SELECT 1 FROM taxonomy_types WHERE id=?',(focus_type,)).fetchone():raise ValueError('Unknown question type')
        old=_session(c,learner)
        if old:
            if _deadline_ok(old) and now<old['deadline']:return _view(c,learner,now) # retry/resume; do not overwrite
            _finish(c,old['id'],now,'time_budget_reached')
        sid=uuid.uuid4().hex
        c.execute('INSERT INTO study_sessions(id,learner,goal,focus_type,minutes,created,deadline,policy) VALUES(?,?,?,?,?,?,?,?)',
                  (sid,learner,goal,focus_type,minutes,now,now+minutes*60,POLICY))
        _next(path,c,_session(c,learner),now)
        return _view(c,learner,now)


def advance(path,learner,sid,step_id,command='check',*,now=None):
    from platform_core import db
    now=_now(now)
    if command not in ('check','complete_review','skip','stop'):raise ValueError('Unknown study action')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        if activity.current(c,learner):raise ValueError('Finish the assigned activity first')
        s=_session(c,learner)
        if not s or s['id']!=sid:raise ValueError('Study session is no longer active')
        step=next((v for v in _steps(c,sid) if v['ended'] is None),None)
        if not step or step['id']!=step_id:raise ValueError('Study task changed; refresh the plan')
        if not _deadline_ok(s) or now>=s['deadline']:_finish(c,sid,now,'time_budget_reached')
        elif command=='stop':_finish(c,sid,now,'student_stopped')
        else:
            observed=_observed(c,s,step) if step['kind']=='practice' else None
            if observed:outcome=_outcome(observed)
            elif command=='skip':outcome='student_skipped'
            elif command=='complete_review' and step['kind']=='review_feedback':outcome='review_acknowledged'
            elif command=='check':return _view(c,learner,now)
            else:raise ValueError('Submit the practice answer before advancing')
            c.execute('UPDATE study_steps SET ended=?,outcome=?,observed_attempt=? WHERE id=?',(now,outcome,observed['id'] if observed else None,step['id']))
            _next(path,c,s,now)
        return _view(c,learner,now)


def class_summary(path,roster):
    """Teacher aggregate only; no answers, conversations or inferred emotions."""
    from platform_core import db
    if isinstance(roster,(str,bytes,dict)):raise ValueError('An explicit roster is required')
    try:roster=list(roster)
    except TypeError:raise ValueError('An explicit roster is required') from None
    if any(not isinstance(x,str) or not x for x in roster):raise ValueError('An explicit roster is required')
    with db(path) as c:
        c.execute('BEGIN')
        states=Counter();outcomes=Counter();reasons=Counter()
        for learner in roster:
            sessions=list(c.execute('SELECT id,ended,deadline,reason FROM study_sessions WHERE learner=?',(learner,)))
            for s in sessions:
                states['active' if s['ended'] is None and _deadline_ok(s) and s['deadline']>time.time() else 'ended_or_expired']+=1
                if s['reason']:reasons[s['reason']]+=1
                outcomes.update(r[0] for r in c.execute('SELECT outcome FROM study_steps WHERE session_id=? AND outcome IS NOT NULL',(s['id'],)))
        return {'sessions':dict(states),'task_outcomes':dict(outcomes),'stop_reasons':dict(reasons),'policy':POLICY,
                'note':'Historical task observations, not current grades or evidence of causal learning gains.'}
