"""Server-side draft storage and atomic paper submission (synthetic local demo)."""
import json,time
import activity,answer_formats
SCHEMA='''CREATE TABLE IF NOT EXISTS answer_drafts(
 learner TEXT NOT NULL, scope TEXT NOT NULL, question_id TEXT NOT NULL REFERENCES questions(id),
 payload TEXT NOT NULL, revision INTEGER NOT NULL, updated REAL NOT NULL,
 PRIMARY KEY(learner,scope,question_id));'''


def canonical(c,qid,payload):
    """Accept incomplete but structurally valid drafts. Return canonical answer + original editor data."""
    if not isinstance(payload,dict) or set(payload)!={'answer','structured','help_report'}:raise ValueError('Invalid draft')
    text,structured,help=payload['answer'],payload['structured'],payload['help_report']
    if not isinstance(text,str) or len(text)>12000 or help not in ('unknown','none_reported','used_help'):raise ValueError('Invalid draft answer')
    row=c.execute('SELECT config FROM answer_formats WHERE question_id=?',(qid,)).fetchone()
    if not row:
        if structured is not None:raise ValueError('Expected plain answer')
        return text.strip(),None
    try:cfg=answer_formats.config(json.loads(row['config']))
    except (ValueError,TypeError,KeyError,RecursionError):raise ValueError('Invalid stored answer format')
    kind=cfg['kind']
    if not isinstance(structured,dict) or structured.get('kind')!=kind:raise ValueError('Invalid structured draft')
    if kind=='working':
        if set(structured)!={'kind','working','result'}:raise ValueError('Invalid working draft')
        w,r=structured['working'],structured['result']
        if not isinstance(w,str) or not isinstance(r,str) or len(w)>9000 or len(r)>1000:raise ValueError('Invalid calculation draft')
        return (f'Working:\n{w}\nFinal answer:\n{r}' if w.strip() or r.strip() else ''),structured
    if kind=='truth_table':
        n=cfg['inputs'];width=len(cfg['columns'])-n;rows=structured.get('outputs')
        if set(structured)!={'kind','outputs'} or not isinstance(rows,list) or len(rows)!=2**n or any(not isinstance(row,list) or len(row)!=width or any(x is not None and (type(x) is not int or x not in (0,1)) for x in row) for row in rows):raise ValueError('Invalid table draft')
        if all(x is None for row in rows for x in row):return '',structured
        return '\n'.join([' | '.join(cfg['columns'])]+[' | '.join(list(format(i,f'0{n}b'))+[str(x) if x is not None else '[blank]' for x in row]) for i,row in enumerate(rows)]),structured
    if structured=={'kind':'diagram','nodes':[],'edges':[]}:return '',structured
    return answer_formats.normalize(cfg,structured),structured


def read_saved(c,qid,raw):
    """Expose an incompatible snapshot for its owner's review, never as editor input."""
    try:
        payload=json.loads(raw)
    except RecursionError:
        # Omit unusable rows from the editor without silently discarding
        # the stored work during a paper submission.
        return None
    except ValueError:
        return {'recovery':raw}
    try:
        canonical(c,qid,payload)
    except (ValueError,RecursionError):
        if isinstance(payload,dict) and payload.get('structured') is None and isinstance(payload.get('answer'),str):
            return {'recovery':payload['answer']}
        try:return {'recovery':json.dumps(payload,ensure_ascii=False,indent=2)}
        except RecursionError:return None
    return payload


def require_compatible(c,qid,raw):
    saved=read_saved(c,qid,raw)
    if saved is None:
        raise ValueError('A saved draft cannot be opened. Ask your teacher for help before submitting.')
    if 'recovery' in saved:
        raise ValueError('Review the saved draft before replacing it or submitting.')
    return saved


def save(path,learner,qid,activity_id,payload,revision,*,replace_incompatible=False):
    from platform_core import db
    if not isinstance(qid,str) or type(revision) is not int or revision<0:raise ValueError('Invalid draft revision')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        if not c.execute('SELECT 1 FROM questions WHERE id=?',(qid,)).fetchone():raise ValueError('Unknown question')
        activity.check_submit(c,learner,qid,activity_id)
        canonical(c,qid,payload)
        scope=activity_id or ''
        old=c.execute('SELECT revision,payload FROM answer_drafts WHERE learner=? AND scope=? AND question_id=?',(learner,scope,qid)).fetchone()
        raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,allow_nan=False)
        current=old['revision'] if old else 0
        if old and old['payload']==raw:return {'revision':current}
        if revision!=current:raise ValueError('Draft changed in another tab; refresh before overwriting')
        saved=read_saved(c,qid,old['payload']) if old else {}
        if saved is None:
            raise ValueError('A saved draft cannot be opened. Ask your teacher for help before replacing it.')
        incompatible='recovery' in saved
        if incompatible and replace_incompatible is not True:
            raise ValueError('Review the saved draft before replacing it or submitting.')
        if not incompatible and replace_incompatible is True:
            raise ValueError('Draft format changed again. Refresh before editing.')
        c.execute('INSERT INTO answer_drafts VALUES(?,?,?,?,?,?) ON CONFLICT(learner,scope,question_id) DO UPDATE SET payload=excluded.payload,revision=excluded.revision,updated=excluded.updated',(learner,scope,qid,raw,current+1,time.time()))
        return {'revision':current+1}


def get(path,learner,activity_id=None,*,include_recovery=False):
    """Return editable rows. Only the owner's recovery UI opts into read-only snapshots."""
    from platform_core import db
    with db(path) as c:
        out={}
        for r in c.execute('SELECT question_id,revision,payload FROM answer_drafts WHERE learner=? AND scope=?',(learner,activity_id or '')):
            saved=read_saved(c,r['question_id'],r['payload'])
            if saved is None or ('recovery' in saved and not include_recovery):continue
            out[r['question_id']]={'revision':r['revision'],**saved}
        return out


def finish(path,learner,aid):
    """Finalize saved snapshots, including partial answers; blank items remain unattempted.
    One transaction prevents partial paper commits. Retries return existing counts.
    Expired papers use only drafts accepted before the server deadline.
    """
    from platform_core import db,insert_attempt
    if not isinstance(aid,str):raise ValueError('Start the activity first')
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        a=c.execute('SELECT * FROM activities WHERE learner=? AND id=?',(learner,aid)).fetchone()
        if not a or a['started'] is None:raise ValueError('Start the activity first')
        rows=c.execute('SELECT question_id,attempt_id FROM activity_questions WHERE activity_id=? ORDER BY position',(aid,)).fetchall()
        if a['ended'] is None:
            for q in rows:
                if q['attempt_id']:continue
                d=c.execute('SELECT payload FROM answer_drafts WHERE learner=? AND scope=? AND question_id=?',(learner,aid,q['question_id'])).fetchone()
                if not d:continue
                p=require_compatible(c,q['question_id'],d['payload'])
                text,structured=canonical(c,q['question_id'],p)
                if text:insert_attempt(c,learner,q['question_id'],text,p['help_report'],structured,aid)
            c.execute('UPDATE activities SET ended=? WHERE id=?',(time.time(),aid))
            c.execute('DELETE FROM answer_drafts WHERE learner=? AND scope=?',(learner,aid))
        count=c.execute('SELECT COUNT(attempt_id) FROM activity_questions WHERE activity_id=?',(aid,)).fetchone()[0]
        return {'finished':True,'submitted':count,'blank':len(rows)-count}
