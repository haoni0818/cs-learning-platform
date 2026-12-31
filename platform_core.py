"""Local demo: online submissions, persistent agent jobs and teacher-approved evidence."""
from __future__ import annotations
import json, sqlite3, time, uuid
from contextlib import contextmanager
import mastery, learning_memory, activity, answer_formats, drafts, study_planner, teacher_knowledge, misconception_mining, adaptive_teaching

@contextmanager
def db(path):
    conn=sqlite3.connect(path, timeout=10)
    conn.row_factory=sqlite3.Row
    conn.execute('PRAGMA foreign_keys=ON')
    try:
        with conn: yield conn
    finally:
        # A close failure must not mask the committed result or the
        # in-flight exception from the block above.
        try:conn.close()
        except Exception:pass

SCHEMA='''
CREATE TABLE IF NOT EXISTS questions(id TEXT PRIMARY KEY, topic TEXT NOT NULL, prompt TEXT NOT NULL, rubric TEXT NOT NULL, max_marks INTEGER NOT NULL CHECK(max_marks>0), accepted TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY, learner TEXT NOT NULL, question_id TEXT NOT NULL REFERENCES questions(id), answer TEXT NOT NULL, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS jobs(attempt_id TEXT PRIMARY KEY REFERENCES attempts(id), state TEXT NOT NULL DEFAULT 'pending', tries INTEGER NOT NULL DEFAULT 0, lease_until REAL, token TEXT, result TEXT, error TEXT);
CREATE TABLE IF NOT EXISTS reviews(attempt_id TEXT PRIMARY KEY REFERENCES attempts(id), score INTEGER NOT NULL, feedback TEXT NOT NULL, updated REAL NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_learner ON attempts(learner,created);
'''

def init(path, questions=None, taxonomy=None):
    with db(path) as c:
        from tutor import SCHEMA as TUTOR_SCHEMA
        c.executescript(SCHEMA+mastery.SCHEMA+TUTOR_SCHEMA+learning_memory.SCHEMA+activity.SCHEMA+answer_formats.SCHEMA+drafts.SCHEMA+study_planner.SCHEMA+teacher_knowledge.SCHEMA+misconception_mining.SCHEMA+adaptive_teaching.SCHEMA)
        if questions:
            # Bounded read (same 50MB cap as the pilot bundle): a FIFO or
            # oversize operator file must not hang/OOM class creation.
            with open(questions,'rb') as f:raw=f.read(50_000_001)
            if len(raw)>50_000_000:raise ValueError('Questions file too large')
            rows=json.loads(raw.decode('utf-8'))
            if not isinstance(rows,list):raise ValueError('Invalid question')
            for q in rows:
                if not isinstance(q,dict) or not all(isinstance(q.get(k),str) and q[k].strip() for k in ('id','topic','prompt','rubric')) or type(q.get('max_marks')) is not int or q['max_marks']<1 or not isinstance(q.get('accepted_exact',[]),list) or not all(isinstance(x,str) for x in q.get('accepted_exact',[])):
                    raise ValueError('Invalid question')
                c.execute('INSERT OR IGNORE INTO questions VALUES(?,?,?,?,?,?)',(q['id'],q['topic'],q['prompt'],q['rubric'],q['max_marks'],json.dumps(q.get('accepted_exact',[]))))
                if 'answer_format' in q:
                    cfg=json.dumps(answer_formats.config(q['answer_format']),sort_keys=True)
                    old=c.execute('SELECT config FROM answer_formats WHERE question_id=?',(q['id'],)).fetchone()
                    if old and old['config']!=cfg:raise ValueError('Answer format changed; use a new question ID')
                    if not old:
                        if c.execute('SELECT 1 FROM attempts WHERE question_id=?',(q['id'],)).fetchone():raise ValueError('Existing answers require a new question ID')
                        c.execute('INSERT INTO answer_formats VALUES(?,?)',(q['id'],cfg))
        if taxonomy:mastery.load_catalog(c,taxonomy)

def submit(path, learner, question_id, answer, help_report="unknown", *, structured=None, activity_id=None, draft_revision=None):
    if not isinstance(question_id,str) or (activity_id is not None and not isinstance(activity_id,str)):raise ValueError('Unknown question')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        if not c.execute('SELECT 1 FROM questions WHERE id=?',(question_id,)).fetchone(): raise ValueError('Unknown question')
        activity.check_submit(c,learner,question_id,activity_id)
        if draft_revision is not None:
            saved=c.execute('SELECT revision FROM answer_drafts WHERE learner=? AND scope=? AND question_id=?',(learner,activity_id or '',question_id)).fetchone()
            if type(draft_revision) is not int or draft_revision!=(saved['revision'] if saved else 0):raise ValueError('Draft changed in another tab; refresh before submitting')
        cfg=c.execute('SELECT config FROM answer_formats WHERE question_id=?',(question_id,)).fetchone()
        if cfg:
            # A corrupt stored format fails cleanly, like drafts, instead of
            # leaking a raw JSON parse error to the student.
            try:stored=answer_formats.config(json.loads(cfg['config']))
            except (ValueError,TypeError,KeyError,RecursionError):raise ValueError('Invalid stored answer format') from None
            answer=answer_formats.normalize(stored,structured)
        elif structured is not None:raise ValueError('This question requires text')
        if not isinstance(answer,str) or not answer.strip() or len(answer)>12000:raise ValueError('Answer must contain 1–12000 characters.')
        return insert_attempt(c,learner,question_id,answer,help_report,structured,activity_id)


def insert_attempt(c,learner,question_id,answer,help_report,structured,activity_id):
    """Internal only: caller owns transaction and validates scope and answer."""
    aid=uuid.uuid4().hex
    provenance=learning_memory.capture(c,aid,learner,question_id,help_report)
    c.execute('INSERT INTO attempts VALUES(?,?,?,?,?)',(aid,learner,question_id,answer,time.time()))
    c.execute('INSERT INTO attempt_provenance VALUES(?,?,?,?,?)',provenance)
    c.execute('INSERT INTO jobs(attempt_id) VALUES(?)',(aid,))
    if structured is not None:c.execute('INSERT INTO structured_answers VALUES(?,?)',(aid,json.dumps(structured,ensure_ascii=False)))
    activity.link_attempt(c,activity_id,question_id,aid)
    if activity_id is not None:
        c.execute('DELETE FROM answer_drafts WHERE learner=? AND scope=? AND question_id=?',(learner,activity_id,question_id))
    else:
        # Empty tombstone retains the revision across submissions and stale tabs.
        empty={'answer':'','structured':None,'help_report':'unknown'}
        fmt=c.execute('SELECT config FROM answer_formats WHERE question_id=?',(question_id,)).fetchone()
        if fmt:
            try:cfg=answer_formats.config(json.loads(fmt['config']))
            except (ValueError,TypeError,KeyError,RecursionError):raise ValueError('Invalid stored answer format') from None
            kind=cfg['kind']
            empty['structured']={'kind':'working','working':'','result':''} if kind=='working' else ({'kind':'truth_table','outputs':[[None]*(len(cfg['columns'])-cfg['inputs']) for _ in range(2**cfg['inputs'])]} if kind=='truth_table' else {'kind':'diagram','nodes':[],'edges':[]})
        c.execute('INSERT INTO answer_drafts VALUES(?,?,?,?,?,?) ON CONFLICT(learner,scope,question_id) DO UPDATE SET payload=excluded.payload,revision=answer_drafts.revision+1,updated=excluded.updated',(learner,'',question_id,json.dumps(empty,sort_keys=True),1,time.time()))
    return aid

def _stored_json(text):
    # A malformed stored row must not take the whole demo view down.
    try:value=json.loads(text)
    except (ValueError,TypeError,RecursionError):return None
    return value if isinstance(value,dict) else None

def student_view(path, learner):
    with db(path) as c:
        questions=[dict(r) for r in c.execute('SELECT q.id,q.topic,q.prompt,q.max_marks,g.type_id,g.variant_id FROM questions q LEFT JOIN question_tags g ON q.id=g.question_id ORDER BY q.topic,q.id')]
        formats={r['question_id']:_stored_json(r['config']) for r in c.execute('SELECT * FROM answer_formats')}
        for q in questions:
            if formats.get(q['id']) is not None:q['answer_format']=formats[q['id']]
        taxonomy_topics=[dict(r) for r in c.execute('SELECT * FROM taxonomy_topics ORDER BY position,id')]
        taxonomy_types=[dict(r) for r in c.execute('SELECT * FROM taxonomy_types ORDER BY topic_id,position,id')]
        attempts=[dict(r) for r in c.execute('''SELECT a.id,a.question_id,a.answer,a.created,j.state,r.score,r.feedback FROM attempts a JOIN jobs j ON j.attempt_id=a.id LEFT JOIN reviews r ON r.attempt_id=a.id WHERE a.learner=? ORDER BY a.created DESC,a.id DESC''',(learner,))]
    return {'learner':learner,'questions':questions,'attempts':attempts,'topics':mastery.build_map(taxonomy_topics,taxonomy_types,questions,attempts),'untagged_count':sum(q['type_id'] is None for q in questions)}

def teacher_view(path):
    with db(path) as c:
        rows=[dict(r) for r in c.execute('''SELECT a.id,a.learner,a.question_id,a.answer,a.created,q.topic,q.prompt,q.rubric,q.max_marks,j.state,j.result,j.error,r.score,r.feedback,p.help_report,p.prior_variant_seen,p.prior_tutor_contact,p.teacher_confirmed FROM attempts a JOIN questions q ON q.id=a.question_id JOIN jobs j ON j.attempt_id=a.id LEFT JOIN reviews r ON r.attempt_id=a.id LEFT JOIN attempt_provenance p ON p.attempt_id=a.id ORDER BY a.created DESC,a.id DESC''')]
        imported=bool(c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='imported_history'").fetchone())
        audited=bool(c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='review_audit'").fetchone())
        for a in rows:
            if audited:
                last=c.execute('SELECT reviewer,created FROM review_audit WHERE attempt_id=? ORDER BY id DESC LIMIT 1',(a['id'],)).fetchone()
                if last:a['last_review_audit']=dict(last)
            if imported:
                old=c.execute('SELECT source_id,old_ai_score,old_ai_feedback FROM imported_history WHERE attempt_id=?',(a['id'],)).fetchone()
                if old:a['imported_history']=dict(old)
            r=c.execute('SELECT payload FROM structured_answers WHERE attempt_id=?',(a['id'],)).fetchone()
            if r and _stored_json(r['payload']) is not None:
                a['structured']=_stored_json(r['payload'])
                cfg=c.execute('SELECT config FROM answer_formats WHERE question_id=?',(a['question_id'],)).fetchone()
                if cfg and _stored_json(cfg['config']) is not None:a['answer_format']=_stored_json(cfg['config'])
            link=c.execute('SELECT ac.mode,ac.title FROM activities ac JOIN activity_questions aq ON aq.activity_id=ac.id WHERE aq.attempt_id=?',(a['id'],)).fetchone()
            if link:a['activity']=dict(link)
        return rows

def review(path, aid, score, feedback, independent=False, *, actor=None):
    if type(score) is not int or not isinstance(feedback,str) or len(feedback)>12000 or type(independent) is not bool: raise ValueError('Invalid mark or feedback')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        if not isinstance(aid,str):raise ValueError('Invalid attempt or mark outside rubric')
        q=c.execute('SELECT q.max_marks FROM attempts a JOIN questions q ON q.id=a.question_id WHERE a.id=?',(aid,)).fetchone()
        if q is None or type(q['max_marks']) is not int or not 0<=score<=q['max_marks']: raise ValueError('Invalid attempt or mark outside rubric')
        if actor is not None:
            previous=c.execute('SELECT score FROM reviews WHERE attempt_id=?',(aid,)).fetchone()
            c.execute('INSERT INTO review_audit(attempt_id,reviewer,previous_score,new_score,independent,created) VALUES(?,?,?,?,?,?)',(aid,actor,previous[0] if previous else None,score,int(independent),time.time()))
        learning_memory.verify(c,aid,independent)
        c.execute('INSERT INTO reviews VALUES(?,?,?,?) ON CONFLICT(attempt_id) DO UPDATE SET score=excluded.score,feedback=excluded.feedback,updated=excluded.updated',(aid,score,feedback,time.time()))

class BaselineAssessor:
    """Replaceable assessor. No LLM, no network calls, no official grading."""
    def assess(self, record):
        try:accepted=json.loads(record['accepted'])
        except (ValueError,TypeError,RecursionError):accepted=[]
        if not isinstance(accepted,list):accepted=[]
        accepted=[x for x in accepted if isinstance(x,str)]
        normalize=lambda x:' '.join(x.strip().casefold().split())
        # A BLOB answer or corrupt max_marks abstains for teacher review
        # instead of crashing the job into its retry/failure path.
        if accepted and isinstance(record.get('answer'),str) and type(record.get('max_marks')) is int and record['max_marks']>0 and normalize(record['answer']) in {normalize(x) for x in accepted}:
            return {'suggested_score':record['max_marks'],'evidence':'Exact match with an accepted demo answer.','next_action':'teacher_review','assessor':'exact_match_v1'}
        return {'suggested_score':None,'evidence':'No verified automatic match. An answer may still be correct.','next_action':'teacher_review','assessor':'exact_match_v1'}

def process_one(path, assessor=None):
    assessor=assessor or BaselineAssessor(); now=time.time(); token=uuid.uuid4().hex
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        c.execute("UPDATE jobs SET state='failed',error='Lease expired after retry limit' WHERE state='running' AND lease_until<? AND tries>=3",(now,))
        job=c.execute("SELECT attempt_id FROM jobs WHERE state='pending' OR (state='running' AND lease_until<? AND tries<3) ORDER BY rowid LIMIT 1",(now,)).fetchone()
        if job is None:return False
        aid=job['attempt_id']
        c.execute("UPDATE jobs SET state='running',tries=tries+1,lease_until=?,token=?,error=NULL WHERE attempt_id=?",(now+120,token,aid))
        # Do not pass learner ID, teacher marks or previous AI output to the assessor.
        row=c.execute('SELECT a.answer,q.prompt,q.rubric,q.max_marks,q.accepted FROM attempts a JOIN questions q ON a.question_id=q.id WHERE a.id=?',(aid,)).fetchone()
        if row is None:
            # Orphan job (attempt/question gone): fail it in this transaction
            # instead of crashing and rolling the claim back forever.
            c.execute("UPDATE jobs SET state='failed',error='Attempt or question missing',lease_until=NULL WHERE attempt_id=?",(aid,))
            return True
        record=dict(row)
        fmt=c.execute('SELECT f.config FROM attempts a JOIN answer_formats f ON f.question_id=a.question_id WHERE a.id=?',(aid,)).fetchone()
    try:
        stored=_stored_json(fmt['config']) if fmt else None
        if stored and stored.get('kind')=='diagram':
            result={'suggested_score':None,'evidence':'Diagram requires teacher visual review; text assessor not used.','next_action':'teacher_review','assessor':'diagram_abstention'}
        else:result=assessor.assess(record)
        if not isinstance(result,dict) or result.get('next_action')!='teacher_review' or not isinstance(result.get('evidence'),str) or not result['evidence'].strip() or not isinstance(result.get('assessor'),str): raise ValueError('Invalid assessor result')
        mark=result.get('suggested_score')
        if mark is not None and (type(mark) is not int or type(record.get('max_marks')) is not int or not 0<=mark<=record['max_marks']): raise ValueError('Invalid suggested mark')
        payload=json.dumps({k:result.get(k) for k in ('suggested_score','evidence','next_action','assessor')},ensure_ascii=False)
        with db(path) as c:c.execute("UPDATE jobs SET state='complete',result=?,lease_until=NULL WHERE attempt_id=? AND token=? AND state='running'",(payload,aid,token))
    except Exception:
        with db(path) as c:c.execute("UPDATE jobs SET state=CASE WHEN tries<3 THEN 'pending' ELSE 'failed' END,error='Assessment failed; teacher review available',lease_until=NULL WHERE attempt_id=? AND token=? AND state='running'",(aid,token))
    return True
