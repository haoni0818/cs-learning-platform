"""Teacher-configured local demo activities; deadline and help policy are server-owned.

Not an exam security/proctoring product. One open assignment per demo learner.
"""
import math,time,uuid
SCHEMA='''
CREATE TABLE IF NOT EXISTS activities(id TEXT PRIMARY KEY, learner TEXT NOT NULL, title TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('homework','exam')), tutor_allowed INTEGER NOT NULL CHECK(tutor_allowed IN (0,1)), duration_seconds INTEGER, created REAL NOT NULL, started REAL, ended REAL);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_activity ON activities(learner) WHERE ended IS NULL;
CREATE TABLE IF NOT EXISTS activity_questions(activity_id TEXT NOT NULL REFERENCES activities(id), question_id TEXT NOT NULL REFERENCES questions(id), position INTEGER NOT NULL, attempt_id TEXT UNIQUE REFERENCES attempts(id), PRIMARY KEY(activity_id,question_id));
'''

def create(path,learner,title,mode,questions,tutor_allowed,duration_seconds):
    from platform_core import db
    if not isinstance(learner,str) or not learner or len(learner)>48 or learner=='teacher' or mode not in ('homework','exam') or not isinstance(title,str) or not 1<=len(title.strip())<=120 or type(tutor_allowed) is not bool:
        raise ValueError('Invalid activity settings')
    if not isinstance(questions,list) or not 1<=len(questions)<=100 or not all(isinstance(q,str) for q in questions) or len(set(questions))!=len(questions):raise ValueError('Select unique questions')
    if mode=='exam':
        if tutor_allowed or type(duration_seconds) is not int or not 60<=duration_seconds<=10800:raise ValueError('Exam requires 1–180 minutes and no tutor')
    elif duration_seconds is not None:raise ValueError('Homework has no timer in this version')
    aid=uuid.uuid4().hex
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        if current(c,learner):raise ValueError('Finish the existing activity first')
        if any(not c.execute('SELECT 1 FROM questions WHERE id=?',(q,)).fetchone() for q in questions):raise ValueError('Unknown question')
        c.execute('INSERT INTO activities VALUES(?,?,?,?,?,?,?,?,?)',(aid,learner,title.strip(),mode,int(tutor_allowed),duration_seconds,time.time(),None,None))
        c.executemany('INSERT INTO activity_questions(activity_id,question_id,position) VALUES(?,?,?)',[(aid,q,i) for i,q in enumerate(questions)])
    return aid

def current(c,learner):
    r=c.execute('SELECT * FROM activities WHERE learner=? AND ended IS NULL',(learner,)).fetchone()
    return dict(r) if r else None

def deadline(a):
    if not isinstance(a,dict):return None
    started,duration=a.get('started'),a.get('duration_seconds')
    # A corrupt row must not crash viewing/submitting; no deadline then.
    # A non-positive duration or pre-epoch start is corruption, not an
    # already-expired exam.
    try:
        valid=(type(started) in (int,float) and type(duration) in (int,float)
               and math.isfinite(started) and math.isfinite(duration)
               and started>=0 and duration>0)
    except OverflowError:
        valid=False
    if valid:
        result=started+duration
        # inf/NaN would make the exam never expire and leak illegal JSON.
        return result if math.isfinite(result) else None
    return None

def view(path,learner):
    from platform_core import db
    with db(path) as c:
        a=current(c,learner)
        if not a:return None
        return {**a,'deadline':deadline(a),'server_time':time.time(),'questions':[dict(r) for r in c.execute('SELECT question_id,attempt_id FROM activity_questions WHERE activity_id=? ORDER BY position',(a['id'],))]}

def start(path,learner,aid):
    from platform_core import db
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE');a=current(c,learner)
        if not a or a['id']!=aid:raise ValueError('Activity not available')
        if a['started'] is None:c.execute('UPDATE activities SET started=? WHERE id=?',(time.time(),aid))
    return view(path,learner)

def finish(path,learner,aid):
    from drafts import finish as submit_paper
    return submit_paper(path,learner,aid)

def allow_help(path,learner,question_id=None):
    from platform_core import db
    with db(path) as c:
        a=current(c,learner)
        if not a:return True
        if not a['tutor_allowed'] or a['started'] is None:return False
        return question_id is None or c.execute('SELECT 1 FROM activity_questions WHERE activity_id=? AND question_id=?',(a['id'],question_id)).fetchone() is not None

def check_submit(c,learner,qid,activity_id):
    a=current(c,learner)
    if a is None:
        if activity_id is not None:raise ValueError('Activity no longer open')
        return
    if a['id']!=activity_id or a['started'] is None:raise ValueError('Start the assigned activity before submitting')
    if deadline(a) is not None and time.time()>=deadline(a):raise ValueError('Exam time expired; no further submissions accepted')
    q=c.execute('SELECT attempt_id FROM activity_questions WHERE activity_id=? AND question_id=?',(activity_id,qid)).fetchone()
    if q is None or q['attempt_id'] is not None:raise ValueError('Question is not assigned or already submitted')

def link_attempt(c,activity_id,qid,attempt_id):
    if activity_id is not None:c.execute('UPDATE activity_questions SET attempt_id=? WHERE activity_id=? AND question_id=?',(attempt_id,activity_id,qid))

def teacher_list(path):
    from platform_core import db
    with db(path) as c:
        return [dict(r) for r in c.execute('''SELECT a.*,COUNT(q.question_id) AS total,COUNT(q.attempt_id) AS submitted FROM activities a JOIN activity_questions q ON q.activity_id=a.id GROUP BY a.id ORDER BY a.created DESC''')]
