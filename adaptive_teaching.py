"""Conservative, teacher-reviewed strategy evidence; no affect inference or experiments.

An episode is a proposed strategy on a successful text turn after an independently
reviewed weak baseline. Teacher confirms actual delivery. First subsequent distinct
variant is evaluated, never selected for its score. Further tutoring/practice before
that outcome makes the attribution ambiguous. Observational evidence is not causal.
"""
from __future__ import annotations
import math, time, uuid, statistics
from retention import DAY
from learning_memory import eligible
from interaction_policy import DEMO_ACTIONS

STRATEGIES=('hint_first','direct_explanation','worked_example')
POLICY_VERSION='adaptive-teaching-v1'
WINDOW=7*DAY
MIN_ELIGIBLE=3
MIN_COVERAGE=.75
MIN_GAIN_ADVANTAGE=.15
SCHEMA='''
CREATE TABLE IF NOT EXISTS teaching_episodes(
 id TEXT PRIMARY KEY, learner TEXT NOT NULL, question_id TEXT NOT NULL,
 turn_seq INTEGER NOT NULL, baseline_id TEXT NOT NULL UNIQUE REFERENCES attempts(id),
 baseline_updated REAL NOT NULL, type_id TEXT NOT NULL, variant_id TEXT NOT NULL,
 strategy TEXT NOT NULL CHECK(strategy IN ('hint_first','direct_explanation','worked_example')),
 source TEXT NOT NULL, started REAL NOT NULL,
 decision TEXT NOT NULL DEFAULT 'pending' CHECK(decision IN ('pending','confirmed','rejected')),
 reviewer TEXT, decided REAL,
 FOREIGN KEY(learner,question_id,turn_seq) REFERENCES question_tutor_turns(learner,question_id,seq)
);
CREATE INDEX IF NOT EXISTS teaching_episodes_scope ON teaching_episodes(learner,type_id,started);
'''

# Use only literal explicit requests for the deterministic demo, never emotion/tone.
def requested(message):
    if not isinstance(message,str):return None
    action=DEMO_ACTIONS.get(message.strip().casefold().rstrip(' .!?。！？'))
    return {'explain':'direct_explanation','example':'worked_example','wait':'pause','stop':'pause','slow':'pace'}.get(action)

def _rows(c,learner,kind):
    return c.execute('''SELECT e.*,a.created AS baseline_created,r.updated AS current_updated,r.score AS pre_score,
          q.max_marks AS pre_max,p.help_report,p.prior_variant_seen,p.prior_tutor_contact,p.teacher_confirmed
          FROM teaching_episodes e JOIN attempts a ON a.id=e.baseline_id
          JOIN questions q ON q.id=a.question_id LEFT JOIN reviews r ON r.attempt_id=a.id
          LEFT JOIN attempt_provenance p ON p.attempt_id=a.id
          WHERE e.learner=? AND e.type_id=? ORDER BY e.started,e.id''',(learner,kind)).fetchall()

def _finite(v):return type(v) in (int,float) and math.isfinite(v)

def _outcome(c,e,now):
    # Corrupt numeric cells (NULL decided, text/zero max_marks, NaN score)
    # degrade to baseline_changed instead of crashing the dashboard.
    if not _finite(e['started']):return {'status':'baseline_changed'}
    base_ok=(_finite(e['current_updated']) and e['current_updated']==e['baseline_updated'] and e['current_updated']<=now and e['teacher_confirmed']==1 and eligible(e)
             and _finite(e['pre_score']) and _finite(e['pre_max']) and e['pre_max']>0 and e['pre_score']/e['pre_max']<.8)
    if not base_ok:return {'status':'baseline_changed'}
    # No later successful attempt can replace an earlier unsuccessful one.
    upper=min(now,e['started']+WINDOW)
    follow=c.execute('''SELECT a.id,a.question_id,a.created,g.variant_id,r.score,q.max_marks,r.updated AS followup_updated,
        p.help_report,p.prior_variant_seen,p.prior_tutor_contact,p.teacher_confirmed
        FROM attempts a JOIN question_tags g ON g.question_id=a.question_id JOIN questions q ON q.id=a.question_id
        LEFT JOIN reviews r ON r.attempt_id=a.id LEFT JOIN attempt_provenance p ON p.attempt_id=a.id
        WHERE a.learner=? AND g.type_id=? AND g.variant_id<>? AND a.created>? AND a.created<=?
        ORDER BY a.created,a.id LIMIT 1''',(e['learner'],e['type_id'],e['variant_id'],e['started'],upper)).fetchone()
    if not follow:return {'status':'missing' if now>=e['started']+WINDOW else 'open'}
    result={'followup_id':follow['id'],'days_after':round((follow['created']-e['started'])/DAY,3)}
    if e['decision']=='confirmed' and _finite(e['decided']) and e['decided']>=follow['created']:return {**result,'status':'late_strategy_review'}
    if follow['created']-e['started']<DAY:return {**result,'status':'too_soon'}
    # Conservatively exclude any additional same-type practice or tutoring before
    # the first follow-up. Multi-turn strategy attribution is not yet supported.
    args=(e['learner'],e['type_id'],e['started'],follow['created'])
    mixed=any(c.execute(sql,args).fetchone() for sql in (
        '''SELECT 1 FROM question_tutor_turns t JOIN question_tags g ON g.question_id=t.question_id WHERE t.learner=? AND g.type_id=? AND t.created>? AND t.created<=? LIMIT 1''',
        '''SELECT 1 FROM voice_sessions t JOIN question_tags g ON g.question_id=t.question_id WHERE t.learner=? AND g.type_id=? AND t.created>? AND t.created<=? LIMIT 1''',
        '''SELECT 1 FROM tutor_turns t JOIN attempts a ON a.id=t.attempt_id JOIN question_tags g ON g.question_id=a.question_id WHERE a.learner=? AND g.type_id=? AND t.created>? AND t.created<=? LIMIT 1''',
        '''SELECT 1 FROM attempts a JOIN question_tags g ON g.question_id=a.question_id WHERE a.learner=? AND g.type_id=? AND a.created>? AND a.created<? LIMIT 1'''))
    if mixed:return {**result,'status':'mixed_interventions'}
    if not eligible(follow):return {**result,'status':'not_independent'}
    if follow['score'] is None or not _finite(follow['followup_updated']) or follow['followup_updated']>now:return {**result,'status':'awaiting_review'}
    if not _finite(follow['score']) or not _finite(follow['max_marks']) or follow['max_marks']<=0:return {**result,'status':'awaiting_review'}
    if follow['teacher_confirmed']!=1:return {**result,'status':'not_independent'}
    pre=e['pre_score']/e['pre_max'];post=follow['score']/follow['max_marks']
    return {**result,'status':'eligible','pre_ratio':pre,'post_ratio':post,'gain':post-pre,'passed':post>=.8}

def evidence(c,learner,kind,now=None):
    if kind is None:return []
    now=time.time() if now is None else now
    groups={}
    for e in _rows(c,learner,kind):
        if e['decision']!='confirmed' or not _finite(e['decided']) or e['decided']>now or not _finite(e['started']) or e['started']>now:continue
        outcome=_outcome(c,e,now)
        # Mature cohorts only, to avoid favoring a strategy with quick successes.
        if now<e['started']+WINDOW:continue
        groups.setdefault(e['strategy'],[]).append(outcome)
    result=[]
    for strategy,items in sorted(groups.items()):
        valid=[r for r in items if r['status']=='eligible'];n=len(items);k=len(valid)
        result.append({'strategy':strategy,'episodes':n,'eligible':k,'coverage':k/n,
                       'mean_gain':statistics.mean(r['gain'] for r in valid) if k else None,
                       'pass_rate':sum(r['passed'] for r in valid)/k if k else None})
    return result

def recommendation(c,learner,kind,preferences,history=(),message=None,now=None):
    """Current explicit request > current interaction > saved preference > evidence > default.
    Recommendation, not a permanent preference or policy rewrite.
    """
    req=requested(message)
    if req in ('pause','pace'):return {'strategy':req,'source':'explicit_request','version':POLICY_VERSION}
    if req in STRATEGIES:return {'strategy':req,'source':'explicit_request','version':POLICY_VERSION}
    # Only text turns count here; prior voice transcript is not evidence of a hint.
    if history and any(h.get('source','text')=='text' and h.get('reply') and requested(h.get('question')) not in ('pause','pace') for h in history):
        # A first hint is sufficient; do not repeatedly force guessing.
        return {'strategy':'direct_explanation','source':'followup_exchange','version':POLICY_VERSION}
    pref=preferences.get('explanation')
    if pref in STRATEGIES:return {'strategy':pref,'source':'explicit_preference','version':POLICY_VERSION}
    rows=evidence(c,learner,kind,now)
    # At least two sufficiently observed strategies and a clear descriptive advantage.
    # Incomplete groups, ties and disagreement in gain/pass rate fall back to default.
    good=[x for x in rows if x['eligible']>=MIN_ELIGIBLE and x['coverage']>=MIN_COVERAGE]
    good.sort(key=lambda x:(-x['mean_gain'],-x['pass_rate'],x['strategy']))
    if len(good)>=2 and good[0]['mean_gain']-good[1]['mean_gain']>=MIN_GAIN_ADVANTAGE and all(good[0]['pass_rate']>=x['pass_rate'] for x in good[1:]):
        return {'strategy':good[0]['strategy'],'source':'reviewed_followup_evidence','version':POLICY_VERSION,
                'eligible_followups':good[0]['eligible'],'note':'Observational evidence only; adapt if the learner requests another approach.'}
    return {'strategy':'hint_first','source':'insufficient_evidence_default','version':POLICY_VERSION}

def capture(c,learner,qid,seq,decision,now):
    """Server-generated candidate, atomically saved with a successful text turn."""
    if decision['strategy'] not in STRATEGIES:return
    # Only first text turn after a reviewed, independent weak attempt on this question.
    a=c.execute('''SELECT a.id,a.created,r.updated,r.score,q.max_marks,g.type_id,g.variant_id,
           p.help_report,p.prior_variant_seen,p.prior_tutor_contact,p.teacher_confirmed
           FROM attempts a JOIN questions q ON q.id=a.question_id JOIN question_tags g ON g.question_id=a.question_id
           LEFT JOIN reviews r ON r.attempt_id=a.id LEFT JOIN attempt_provenance p ON p.attempt_id=a.id
           WHERE a.learner=? AND a.question_id=? AND a.created<=? ORDER BY a.created DESC,a.id DESC LIMIT 1''',(learner,qid,now)).fetchone()
    if not a or a['score'] is None or not _finite(a['updated']) or a['updated']>now or a['teacher_confirmed']!=1 or not eligible(a) or not _finite(a['score']) or not _finite(a['max_marks']) or a['max_marks']<=0 or a['score']/a['max_marks']>=.8:return
    # Prevent overlapping attribution windows and reuse of a baseline.
    if c.execute('SELECT 1 FROM teaching_episodes WHERE baseline_id=? OR (learner=? AND type_id=? AND started>?) LIMIT 1',(a['id'],learner,a['type_id'],now-WINDOW)).fetchone():return
    # Do not label a later turn as the first intervention.
    if seq!=1 or c.execute('SELECT 1 FROM voice_sessions WHERE learner=? AND question_id=? LIMIT 1',(learner,qid)).fetchone() or c.execute('SELECT 1 FROM tutor_turns WHERE attempt_id=? LIMIT 1',(a['id'],)).fetchone():return
    c.execute('''INSERT INTO teaching_episodes(id,learner,question_id,turn_seq,baseline_id,baseline_updated,type_id,variant_id,strategy,source,started)
                VALUES(?,?,?,?,?,?,?,?,?,?,?)''',(uuid.uuid4().hex,learner,qid,seq,a['id'],a['updated'],a['type_id'],a['variant_id'],decision['strategy'],decision['source'],now))

def decide(path,episode_id,decision,actor):
    from platform_core import db
    if decision not in ('confirmed','rejected') or not isinstance(actor,str) or not actor or not isinstance(episode_id,str):raise ValueError('Invalid strategy review')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        e=c.execute('SELECT learner,type_id FROM teaching_episodes WHERE id=?',(episode_id,)).fetchone()
        if e is None:raise ValueError('Teaching episode not available')
        c.execute('UPDATE teaching_episodes SET decision=?,reviewer=?,decided=? WHERE id=?',(decision,actor,time.time(),episode_id))
    return {'saved':True}

def dashboard(path,roster,now=None):
    from platform_core import db
    if isinstance(roster,(str,bytes,dict)):raise ValueError('An explicit roster is required')
    try:roster=list(roster)
    except TypeError:raise ValueError('An explicit roster is required') from None
    if any(not isinstance(x,str) or not x for x in roster):raise ValueError('An explicit roster is required')
    now=time.time() if now is None else now
    records=[];summaries=[]
    with db(path) as c:
        c.execute('BEGIN')
        for learner in roster:
            kinds=[r[0] for r in c.execute('SELECT DISTINCT type_id FROM teaching_episodes WHERE learner=? ORDER BY type_id',(learner,))]
            for kind in kinds:
                for e in _rows(c,learner,kind):
                    if not _finite(e['started']) or e['started']>now:continue
                    t=c.execute('SELECT reply FROM question_tutor_turns WHERE learner=? AND question_id=? AND seq=?',(learner,e['question_id'],e['turn_seq'])).fetchone()
                    # Only the selected AI reply, not the student's utterance or full chat.
                    records.append({**{k:e[k] for k in ('id','learner','question_id','type_id','strategy','source','started','decision','reviewer')},
                                    'reply':t['reply'] if t else None,'outcome':_outcome(c,e,now) if e['decision']=='confirmed' else {'status':'strategy_review_required'}})
                stats=evidence(c,learner,kind,now)
                if stats:summaries.append({'learner':learner,'type_id':kind,'strategies':stats})
    records.sort(key=lambda r:(r['started'],str(r['id'])),reverse=True)
    return {'episodes':records[:100],'total':len(records),'summaries':summaries,'policy_version':POLICY_VERSION,
            'note':'Local observational prototype; only delivered strategies confirmed before the follow-up submission, first distinct variant 1–7 days later, no extra same-type interventions. No causal inference or automatic global policy changes. Voice is not scored for strategy effectiveness.'}


def transfer_candidate(c,learner,qid):
    from activity import current
    if current(c,learner):return None
    tag=c.execute('SELECT type_id,variant_id FROM question_tags WHERE question_id=?',(qid,)).fetchone()
    if tag is None:return None
    row=c.execute('''WITH touched AS (
        SELECT question_id FROM attempts WHERE learner=?
        UNION SELECT question_id FROM question_tutor_turns WHERE learner=?
        UNION SELECT question_id FROM voice_sessions WHERE learner=?
        UNION SELECT a.question_id FROM tutor_turns t JOIN attempts a ON a.id=t.attempt_id WHERE a.learner=?
        ), exposed AS (SELECT DISTINCT g.variant_id FROM question_tags g JOIN touched t ON t.question_id=g.question_id WHERE g.type_id=?)
        SELECT g.question_id,g.type_id FROM question_tags g
        WHERE g.type_id=? AND g.variant_id<>? AND g.variant_id NOT IN (SELECT variant_id FROM exposed)
        ORDER BY g.question_id LIMIT 1''',(learner,learner,learner,learner,tag['type_id'],tag['type_id'],tag['variant_id'])).fetchone()
    return {**dict(row),'mode':'independent_new_variant','note':'A new recorded variant for independent practice; not proof of mastery.'} if row else None
