"""Canonical JSON import for already digitized, synthetic historical work.
Dry-run performs the same transaction and rolls it back. Never publishes old AI marks.
"""
import hashlib,json,time,uuid
from platform_core import db
import answer_formats, mastery
from migration import upgrade

def canonical(x):return json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def fingerprint(x):return hashlib.sha256(canonical(x).encode()).hexdigest()
def string(x,limit,empty=False):
    if not isinstance(x,str) or len(x)>limit or (not empty and not x.strip()):raise ValueError('Invalid or oversized text field')
    try:x.encode('utf-8')
    except UnicodeEncodeError:raise ValueError('Invalid or oversized text field')
    return x

def import_bundle(identity,class_id,bundle,*,commit=False):
    if class_id not in identity.classes():raise ValueError('Unknown class')
    if not isinstance(bundle,dict) or type(bundle.get('schema')) is not int or bundle.get('schema')!=1 or set(bundle)-{'schema','questions','taxonomy','attempts'}:raise ValueError('Use canonical import schema 1')
    qs=bundle.get('questions',[]);attempts=bundle.get('attempts',[])
    if not isinstance(qs,list) or not isinstance(attempts,list) or len(qs)>10000 or len(attempts)>50000:raise ValueError('Invalid batch size')
    path=identity.class_path(class_id);upgrade(path);roster=set(identity.roster(class_id))
    result={'questions_added':0,'questions_existing':0,'attempts_added':0,'attempts_existing':0,'unreviewed_imports':0,'committed':commit}
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        seen=set()
        for q in qs:
            if not isinstance(q,dict) or set(q)-{'id','topic','prompt','rubric','max_marks','accepted_exact','answer_format'}:raise ValueError('Invalid question fields')
            qid=string(q.get('id'),128)
            if qid in seen:raise ValueError('Duplicate question in bundle')
            seen.add(qid);marks=q.get('max_marks');accepted=q.get('accepted_exact',[])
            if type(marks) is not int or not 1<=marks<=100 or not isinstance(accepted,list) or len(accepted)>100:raise ValueError('Invalid question marks or answers')
            for a in accepted:string(a,12000)
            fields=(qid,string(q.get('topic'),200),string(q.get('prompt'),20000),string(q.get('rubric'),20000),marks)
            fmt=answer_formats.config(q['answer_format']) if 'answer_format' in q else None
            old=c.execute('SELECT * FROM questions WHERE id=?',(qid,)).fetchone()
            if old:
                prev=c.execute('SELECT config FROM answer_formats WHERE question_id=?',(qid,)).fetchone()
                try:
                    same=json.loads(old['accepted'])==accepted and (json.loads(prev[0]) if prev else None)==fmt
                except (ValueError,TypeError,RecursionError):
                    same=False  # corrupt stored row: report as a conflict
                if tuple(old)[:5]!=fields or not same:raise ValueError(f'Question conflict: {qid}; use a new ID')
                result['questions_existing']+=1
            else:
                c.execute('INSERT INTO questions VALUES(?,?,?,?,?,?)',(*fields,canonical(accepted)))
                if fmt:c.execute('INSERT INTO answer_formats VALUES(?,?)',(qid,canonical(fmt)))
                result['questions_added']+=1
        if 'taxonomy' in bundle:
            tags=bundle['taxonomy']
            if not isinstance(tags,dict) or not isinstance(tags.get('question_tags'),list) or any(not isinstance(t,dict) or not isinstance(t.get('question_id'),str) for t in tags['question_tags']):raise ValueError('Invalid taxonomy: expected question_tags list of objects with question_id')
            # Retagging a previously answered untagged question would change the
            # interpretation of old evidence; require a separate reviewed migration.
            for t in tags['question_tags']:
                qid=t['question_id']
                if not c.execute('SELECT 1 FROM question_tags WHERE question_id=?',(qid,)).fetchone() and c.execute('SELECT 1 FROM attempts WHERE question_id=?',(qid,)).fetchone():raise ValueError('Cannot retrospectively tag an answered question')
            mastery.load_catalog_data(c,tags)
        seen=set()
        for a in attempts:
            if not isinstance(a,dict) or set(a)-{'source_id','learner','question_id','answer','created','old_ai_score','old_ai_feedback'}:raise ValueError('Invalid historical attempt fields')
            sid=string(a.get('source_id'),200);learner=string(a.get('learner'),48);qid=string(a.get('question_id'),128);answer=string(a.get('answer'),12000);created=a.get('created')
            if sid in seen:raise ValueError('Duplicate source ID in bundle')
            seen.add(sid)
            if learner not in roster:raise ValueError('Historical learner is not enrolled in this class')
            q=c.execute('SELECT max_marks FROM questions WHERE id=?',(qid,)).fetchone()
            if not q:raise ValueError('Historical question not found')
            if type(created) not in (int,float) or not 0<created<=time.time()+60:raise ValueError('Invalid historical timestamp (Unix seconds)')
            score=a.get('old_ai_score');feedback=string(a.get('old_ai_feedback',''),12000,True)
            if score is not None and (type(score) is not int or not 0<=score<=q['max_marks']):raise ValueError('Invalid historical AI score')
            fp=fingerprint(a);old=c.execute('SELECT fingerprint FROM imported_history WHERE source_id=?',(sid,)).fetchone()
            if old:
                if old[0]!=fp:raise ValueError(f'Historical source conflict: {sid}')
                result['attempts_existing']+=1;continue
            aid=uuid.uuid4().hex
            c.execute('INSERT INTO attempts VALUES(?,?,?,?,?)',(aid,learner,qid,answer,created))
            # Never claim the original attempt was independent. No review row.
            c.execute('INSERT INTO attempt_provenance VALUES(?,?,?,?,?)',(aid,'unknown',0,0,0))
            c.execute("INSERT INTO jobs(attempt_id,state) VALUES(?,'pending')",(aid,))
            c.execute('INSERT INTO imported_history VALUES(?,?,?,?,?)',(sid,fp,aid,score,feedback))
            result['attempts_added']+=1;result['unreviewed_imports']+=1
        if not commit:c.rollback()
    return result
