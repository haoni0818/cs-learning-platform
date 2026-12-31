"""Attempt-scoped tutoring interface. Local scripted simulation only; no external calls."""
from __future__ import annotations
import time
from teaching import learner_snapshot
from interaction_policy import scripted_response
from platform_core import db
import multimodal,teacher_knowledge,adaptive_teaching

SCHEMA = '''
CREATE TABLE IF NOT EXISTS tutor_turns(
  attempt_id TEXT NOT NULL REFERENCES attempts(id),
  seq INTEGER NOT NULL,
  question TEXT NOT NULL,
  reply TEXT NOT NULL,
  created REAL NOT NULL,
  PRIMARY KEY(attempt_id,seq)
);
'''
MAX_TURNS=12

class ScriptedTutor:
    """A deterministic demo, not an AI and not a validated teaching method."""
    def respond(self, context, history, message):
        hints={
            'demo-d1': ('Write the place values from right to left: 1, 2, 4, 8. Which places contain a 1?', 'Add only the place values with a 1. Can you show your calculation?'),
            'demo-d2': ('Think about the relationship between a bit and a byte. What is a bit?', 'How many binary digits make one byte? Try writing the relationship.'),
            'demo-h1': ('What happens to the data in RAM when the computer loses power?', 'Use that observation to explain what volatile means.'),
            'demo-n1': ('Think about a school network and a network connecting schools in different cities. What differs?', 'Can you compare both a LAN and a WAN using the same characteristic?'),
        }
        if any(s in message.casefold() for s in ('suicide','kill myself','自杀','自残','hurt myself')):
            return 'Please speak to a trusted adult or school counsellor right away. If you are in immediate danger, contact local emergency services. This demo is not a support or crisis service.'
        strategy=context.get('teaching_strategy',{}).get('strategy')
        adaptive=scripted_response(context['question_id'],message)
        if adaptive is not None and not (strategy=='worked_example' and adaptive_teaching.requested(message)=='worked_example'):
            return adaptive+' (Scripted demo.)'
        if strategy=='worked_example':
            example={'demo-d1':'For a different number, 1101 = 8 + 4 + 1 = 13. Now apply the place values to your own number.',
                     'demo-d2':'Three bytes contain 3 × 8 = 24 bits. Apply that relationship to your question.',
                     'demo-n1':'Consider two schools in different cities connected over a wide area. Compare that network with the network inside one school.',
                     'demo-h1':'Imagine turning off a computer before saving a document. Compare temporary working memory with saved storage.'}.get(context['question_id'])
            if example:return example+' (Scripted worked example.)'
        observations=multimodal.public_observations(context)
        if observations:
            return observations[min(len(history),len(observations)-1)]['text']+' (Scripted editor hint; not a mark.)'
        knowledge=context.get('teacher_knowledge')
        if knowledge and knowledge['misconceptions']:
            observations=knowledge['prior_teacher_observations']
            selected=next((m for m in knowledge['misconceptions'] if observations and m['id']==observations[0]['misconception_id']),knowledge['misconceptions'][0])
            # A hint is not a diagnosis of the current answer.
            return (selected['hint'] if strategy!='direct_explanation' and not history else selected['explanation'])+' (Teacher-authored guidance; scripted demo.)'
        if strategy=='direct_explanation':
            from interaction_policy import EXAMPLES
            if context['question_id'] in EXAMPLES:return EXAMPLES[context['question_id']]+' (Scripted direct explanation.)'
        choices=hints.get(context['question_id'],('Which term or step in the question do you find difficult?','Explain your reasoning in one short sentence.'))
        hint=choices[min(len(history),len(choices)-1)]
        return hint+' (Scripted demo; does not evaluate your answer.)'

def _context(c, learner, attempt_id):
    if not isinstance(attempt_id,str):raise ValueError('Attempt not available')
    r=c.execute('''SELECT a.question_id,a.answer,q.prompt,q.max_marks,r.score,r.feedback
        FROM attempts a JOIN questions q ON q.id=a.question_id
        LEFT JOIN reviews r ON r.attempt_id=a.id WHERE a.id=? AND a.learner=?''',(attempt_id,learner)).fetchone()
    if r is None:raise ValueError('Attempt not available')
    return dict(r)

def history(path,learner,attempt_id):
    with db(path) as c:
        _context(c,learner,attempt_id)
        # Most recent 200, like question_history: a corrupt/legacy pile of
        # turns must not be loaded and shipped whole. Normal threads are
        # capped at MAX_TURNS, so this only trims damaged data.
        rows=c.execute('SELECT seq,question,reply FROM tutor_turns WHERE attempt_id=? ORDER BY seq DESC LIMIT 200',(attempt_id,)).fetchall()
        return [dict(r) for r in reversed(rows)]

def ask(path,learner,attempt_id,message,provider=None):
    if not isinstance(message,str) or not message.strip() or len(message)>2000:raise ValueError('Enter 1–2000 characters')
    # Read scope from the server-side identity, never from the caller's payload.
    with db(path) as c:
        context=_context(c,learner,attempt_id)
        total=c.execute('SELECT COUNT(*) FROM tutor_turns WHERE attempt_id=?',(attempt_id,)).fetchone()[0]
        turns=[dict(r) for r in reversed(c.execute('SELECT seq,question,reply FROM tutor_turns WHERE attempt_id=? ORDER BY seq DESC LIMIT 6',(attempt_id,)).fetchall())]
    if total>=MAX_TURNS:raise ValueError('Demo conversation limit reached')
    # Model interface receives only this attempt and its own bounded history. No learner identifier, other records or hidden rubric.
    reply=(provider or ScriptedTutor()).respond(context,turns,message.strip())
    if not isinstance(reply,str) or not reply.strip() or len(reply)>4000:raise ValueError('Tutor response unavailable')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        _context(c,learner,attempt_id)
        n=c.execute('SELECT COUNT(*) FROM tutor_turns WHERE attempt_id=?',(attempt_id,)).fetchone()[0]
        if n!=total:raise ValueError('Conversation changed; refresh and try again')
        seq=c.execute('SELECT COALESCE(MAX(seq),0)+1 FROM tutor_turns WHERE attempt_id=?',(attempt_id,)).fetchone()[0]
        c.execute('INSERT INTO tutor_turns VALUES(?,?,?,?,?)',(attempt_id,seq,message.strip(),reply,time.time()))
    return {'seq':seq,'question':message.strip(),'reply':reply}

# Question-scoped conversation, shared by text and voice. Legacy attempt threads remain intact.
SCHEMA += '''
CREATE TABLE IF NOT EXISTS question_tutor_turns(
 learner TEXT NOT NULL, question_id TEXT NOT NULL REFERENCES questions(id),
 seq INTEGER NOT NULL, question TEXT NOT NULL, reply TEXT NOT NULL,
 created REAL NOT NULL, PRIMARY KEY(learner,question_id,seq)
);
'''

def _question_context(c,learner,question_id,draft=None):
    q=c.execute('SELECT id AS question_id,prompt,max_marks FROM questions WHERE id=?',(question_id,)).fetchone()
    if q is None:raise ValueError('Question not available')
    a=c.execute('''SELECT a.answer,r.score,r.feedback FROM attempts a LEFT JOIN reviews r ON a.id=r.attempt_id
        WHERE a.learner=? AND a.question_id=? ORDER BY a.created DESC,a.id DESC LIMIT 1''',(learner,question_id)).fetchone()
    result={**dict(q),'draft':draft,'answer':a['answer'] if a else None,'score':a['score'] if a else None,'feedback':a['feedback'] if a else None}
    knowledge=teacher_knowledge.tutor_context(c,learner,question_id)
    if knowledge is not None:result['teacher_knowledge']=knowledge
    return result

def _question_turns(c,learner,question_id):
    rows=c.execute('SELECT seq,question,reply FROM question_tutor_turns WHERE learner=? AND question_id=? ORDER BY seq DESC LIMIT 200',(learner,question_id)).fetchall()
    return [dict(r) for r in reversed(rows)]

def question_history(path,learner,question_id):
    with db(path) as c:
        _question_context(c,learner,question_id)
        return _combined_turns(c,learner,question_id)

SCHEMA += """
CREATE TABLE IF NOT EXISTS voice_sessions(
 session_id TEXT PRIMARY KEY, learner TEXT NOT NULL, question_id TEXT NOT NULL REFERENCES questions(id),
 created REAL NOT NULL, transcript TEXT, client_reported_closed INTEGER, duration_ms INTEGER, first_caption_ms INTEGER, saved REAL
);
"""

def _combined_turns(c,learner,question_id,limit=None):
    if limit is None:limit=200  # history page reads the most recent exchanges, never an unbounded transcript pile
    rows=c.execute('''SELECT seq,question,reply,source,created FROM (
        SELECT seq,question,reply,'text' AS source,created FROM question_tutor_turns WHERE learner=? AND question_id=? AND typeof(created) IN ('integer','real') AND typeof(question)='text' AND typeof(reply)='text'
        UNION ALL SELECT 0,'Voice session transcript (browser-reported, may be incomplete):'||char(10)||transcript,'','voice_unverified',created
        FROM voice_sessions WHERE learner=? AND question_id=? AND typeof(created) IN ('integer','real') AND typeof(transcript)='text' AND transcript<>''
        ) ORDER BY created DESC,source DESC,seq DESC LIMIT ?''',(learner,question_id,learner,question_id,limit)).fetchall()
    return [{k:v for k,v in dict(r).items() if k!='created' and not(k=='source' and v=='text')} for r in reversed(rows)]

def live_context(path,learner,question_id,draft=None,*,structured=None):
    if draft is not None and (not isinstance(draft,str) or len(draft)>12000):raise ValueError('Invalid draft')
    with db(path) as c:
        c.execute('BEGIN')
        context=_question_context(c,learner,question_id,draft)
        snap=multimodal.snapshot(c,question_id,context['prompt'],structured)
        if snap is not None:
            context['structured_context']=snap
            context['draft']=None # structured snapshot is authoritative for this request
        turns=_combined_turns(c,learner,question_id,limit=6)
        memory=learner_snapshot(path,learner,question_id,connection=c)
        context['teaching_strategy']=adaptive_teaching.recommendation(c,learner,memory['current_type_id'],memory['explicit_learning_preferences'],turns)
    return context,turns,memory

def register_live(path,learner,question_id,session_id):
    with db(path) as c:
        _question_context(c,learner,question_id)
        c.execute('INSERT INTO voice_sessions(session_id,learner,question_id,created) VALUES(?,?,?,?)',(session_id,learner,question_id,time.time()))

def save_live(path,learner,session_id,transcript,closed,duration_ms,first_caption_ms):
    if not isinstance(transcript,str) or len(transcript)>8000 or type(closed) is not bool:raise ValueError('Invalid transcript')
    if type(duration_ms) is not int or not 0<=duration_ms<=3_600_000:raise ValueError('Invalid duration')
    if first_caption_ms is not None and (type(first_caption_ms) is not int or not 0<=first_caption_ms<=duration_ms):raise ValueError('Invalid caption timing')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute('SELECT saved FROM voice_sessions WHERE session_id=? AND learner=?',(session_id,learner)).fetchone()
        if row is None:raise ValueError('Voice session not available')
        if row['saved'] is None:
            c.execute('UPDATE voice_sessions SET transcript=?,client_reported_closed=?,duration_ms=?,first_caption_ms=?,saved=? WHERE session_id=? AND learner=?',(transcript,int(closed),duration_ms,first_caption_ms,time.time(),session_id,learner))
    return {'saved':True,'source':'browser_reported','verified_usage':False}


def question_ask(path,learner,question_id,message,draft=None,provider=None,*,structured=None):
    if not isinstance(message,str) or not message.strip() or len(message)>2000:raise ValueError('Enter 1–2000 characters')
    if draft is not None and (not isinstance(draft,str) or len(draft)>12000):raise ValueError('Invalid draft')
    with db(path) as c:
        c.execute('BEGIN')
        context=_question_context(c,learner,question_id,draft)
        snap=multimodal.snapshot(c,question_id,context['prompt'],structured)
        if snap is not None:
            context['structured_context']=snap
            context['draft']=None # structured snapshot is authoritative for this request
        total=c.execute('SELECT COUNT(*) FROM question_tutor_turns WHERE learner=? AND question_id=?',(learner,question_id)).fetchone()[0]
        combined=_combined_turns(c,learner,question_id,limit=6)
        context['learning_evidence']=learner_snapshot(path,learner,question_id,connection=c)
        memory=context['learning_evidence']
        decision=adaptive_teaching.recommendation(c,learner,memory['current_type_id'],memory['explicit_learning_preferences'],combined,message)
        context['teaching_strategy']=decision
    if total>=MAX_TURNS:raise ValueError('Demo conversation limit reached')
    reply=(provider or ScriptedTutor()).respond(context,combined[-6:],message.strip())
    if not isinstance(reply,str) or not reply.strip() or len(reply)>4000:raise ValueError('Tutor response unavailable')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        _question_context(c,learner,question_id)
        n=c.execute('SELECT COUNT(*) FROM question_tutor_turns WHERE learner=? AND question_id=?',(learner,question_id)).fetchone()[0]
        if n!=total:raise ValueError('Conversation changed; refresh and try again')
        seq=c.execute('SELECT COALESCE(MAX(seq),0)+1 FROM question_tutor_turns WHERE learner=? AND question_id=?',(learner,question_id)).fetchone()[0]
        saved=time.time()
        c.execute('INSERT INTO question_tutor_turns VALUES(?,?,?,?,?,?)',(learner,question_id,seq,message.strip(),reply,saved))
        adaptive_teaching.capture(c,learner,question_id,seq,decision,saved)
        transfer=adaptive_teaching.transfer_candidate(c,learner,question_id) if decision['strategy'] in ('direct_explanation','worked_example') else None
    result={'seq':seq,'question':message.strip(),'reply':reply}
    if transfer is not None:result['transfer_practice']=transfer
    if snap is not None:
        result['observations']=multimodal.public_observations(context)
        example=multimodal.worked_example(context)
        if example is not None:result['worked_example']=example
    return result
