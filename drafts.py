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


def save(path,learner,qid,activity_id,payload,revision):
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
        c.execute('INSERT INTO answer_drafts VALUES(?,?,?,?,?,?) ON CONFLICT(learner,scope,question_id) DO UPDATE SET payload=excluded.payload,revision=excluded.revision,updated=excluded.updated',(learner,scope,qid,raw,current+1,time.time()))
        return {'revision':current+1}


def get(path,learner,activity_id=None):
    from platform_core import db
    with db(path) as c:
        out={}
        for r in c.execute('SELECT question_id,revision,payload FROM answer_drafts WHERE learner=? AND scope=?',(learner,activity_id or '')):
            if not isinstance(r['payload'],str) or len(r['payload'])>1_000_000:continue
            try:payload=json.loads(r['payload'])
            except (ValueError,TypeError,RecursionError):continue  # skip a corrupt draft instead of failing the page
            # Only the canonical draft keys round-trip; a corrupt payload must
            # not overwrite the DB revision the client saves against.
            if isinstance(payload,dict) and isinstance(payload.get('answer'),str):
                out[r['question_id']]={'revision':r['revision'],**{k:payload[k] for k in ('answer','structured','help_report') if k in payload}}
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
                try:p=json.loads(d['payload'])
                except (ValueError,TypeError,RecursionError):continue
                try:
                    text,structured=canonical(c,q['question_id'],p)
                    help_report=p['help_report']
                except (ValueError,TypeError,KeyError,RecursionError):
                    # A draft whose shape no longer matches the stored
                    # format (config changed/removed, old payload) but
                    # still carries a plain answer: submit that text
                    # instead of failing the whole paper. With no
                    # usable answer text the payload is corrupt and
                    # finish still rolls back as before.
                    if not isinstance(p,dict) or not isinstance(p.get('answer'),str) \
                            or not p['answer'].strip() or len(p['answer'])>12000:raise
                    text,structured=p['answer'].strip(),None
                    help_report=p.get('help_report') if p.get('help_report') in ('unknown','none_reported','used_help') else 'unknown'
                if text:insert_attempt(c,learner,q['question_id'],text,help_report,structured,aid)
            c.execute('UPDATE activities SET ended=? WHERE id=?',(time.time(),aid))
            c.execute('DELETE FROM answer_drafts WHERE learner=? AND scope=?',(learner,aid))
        count=c.execute('SELECT COUNT(attempt_id) FROM activity_questions WHERE activity_id=?',(aid,)).fetchone()[0]
        return {'finished':True,'submitted':count,'blank':len(rows)-count}
