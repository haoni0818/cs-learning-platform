"""Demo mastery by exam question pattern, not by question count.
All rules are provisional; no claim of calibrated mastery probability.
"""
from __future__ import annotations
import json, math

SCHEMA = '''
CREATE TABLE IF NOT EXISTS taxonomy_topics(id TEXT PRIMARY KEY,title TEXT NOT NULL,position INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS taxonomy_types(id TEXT PRIMARY KEY,topic_id TEXT NOT NULL REFERENCES taxonomy_topics(id),title TEXT NOT NULL,position INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS question_tags(question_id TEXT PRIMARY KEY REFERENCES questions(id),type_id TEXT NOT NULL REFERENCES taxonomy_types(id),variant_id TEXT NOT NULL);
'''


def load_catalog(c, path):
    """Add an explicit, separate taxonomy and item-tag map. Never edit question text.
    Reject conflicting existing definitions, instead of silently reclassifying evidence.
    """
    with open(path,'rb') as f:raw=f.read(50_000_001)
    if len(raw)>50_000_000:raise ValueError('Taxonomy file too large')
    return load_catalog_data(c,json.loads(raw.decode('utf-8')))

def load_catalog_data(c,data):
    seen_topics=set();seen_types=set();seen_q=set()
    def required(row,*keys):
        def ok(v):
            if not isinstance(v,str) or not v.strip() or len(v)>500:return False
            try:v.encode('utf-8')
            except UnicodeEncodeError:return False
            return True
        if not isinstance(row,dict) or not all(ok(row.get(k)) for k in keys):
            raise ValueError('Invalid taxonomy row')
    # Validate the whole shape before inserting anything, so a malformed
    # bundle fails with a readable ValueError instead of a TypeError /
    # KeyError part-way through (and leaves no partial taxonomy behind).
    if not isinstance(data,dict) or not isinstance(data.get('topics'),list) \
            or not isinstance(data.get('question_tags'),list) \
            or len(data['topics'])>1000 or len(data['question_tags'])>100000:
        raise ValueError('Invalid taxonomy')
    for t in data['topics']:
        required(t,'id','title')
        if not isinstance(t.get('types'),list) or len(t['types'])>1000:raise ValueError('Invalid taxonomy row')
        for k in t['types']:required(k,'id','title')
    for tag in data['question_tags']:
        required(tag,'question_id','type_id','variant_id')
    def stable_insert(table,key,values):
        old=c.execute(f'SELECT * FROM {table} WHERE {key}=?',(values[0],)).fetchone()
        if old is not None:
            if tuple(old)!=values:raise ValueError(f'Conflicting taxonomy definition: {values[0]}')
        else:c.execute(f'INSERT INTO {table} VALUES({",".join("?" for _ in values)})',values)
    for i,t in enumerate(data['topics']):
        required(t,'id','title')
        if t['id'] in seen_topics:raise ValueError('Duplicate topic ID')
        seen_topics.add(t['id']);stable_insert('taxonomy_topics','id',(t['id'],t['title'],i))
        for j,k in enumerate(t['types']):
            required(k,'id','title')
            if k['id'] in seen_types:raise ValueError('Duplicate type ID')
            seen_types.add(k['id']);stable_insert('taxonomy_types','id',(k['id'],t['id'],k['title'],j))
    for tag in data['question_tags']:
        required(tag,'question_id','type_id','variant_id')
        if tag['question_id'] in seen_q:raise ValueError('Duplicate question tag')
        if tag['type_id'] not in seen_types:raise ValueError('Unknown question type')
        if not c.execute('SELECT 1 FROM questions WHERE id=?',(tag['question_id'],)).fetchone():raise ValueError('Unknown tagged question')
        seen_q.add(tag['question_id']);stable_insert('question_tags','question_id',(tag['question_id'],tag['type_id'],tag['variant_id']))


def build_map(topics, types, questions, attempts):
    """Latest teacher-reviewed submission per variant; two recent distinct variant groups.
    Inputs are already scoped to a learner. Unreviewed answers provide no mastery evidence.
    """
    topics=topics if isinstance(topics,(list,tuple)) else []
    types=types if isinstance(types,(list,tuple)) else []
    questions=questions if isinstance(questions,(list,tuple)) else []
    attempts=attempts if isinstance(attempts,(list,tuple)) else []
    out=[];by_type={}
    # Non-text ids (BLOB rows) cannot be map keys or JSON values; such
    # questions degrade to untagged instead of crashing the whole map.
    questions=[q for q in questions if isinstance(q,dict) and isinstance(q.get('id'),str)]
    question_by_id={q['id']:q for q in questions}
    for q in questions:
        if isinstance(q.get('type_id'),str):by_type.setdefault(q['type_id'],[]).append(q)
    evidence={}
    # Corrupt attempts/questions degrade to no evidence instead of crashing
    # the whole map (unknown question, zero/text max_marks, NaN score,
    # mixed-type created). bool is excluded via type() checks.
    def num(v):
        if type(v) not in (int,float):return False
        try:return math.isfinite(v)
        except OverflowError:return False
    usable=[a for a in attempts if isinstance(a,dict) and num(a.get('created'))]
    for a in sorted(usable,key=lambda a:(a['created'],str(a.get('id'))),reverse=True):
        q=question_by_id.get(a.get('question_id')) if isinstance(a.get('question_id'),str) else None
        if q is None or not isinstance(q.get('type_id'),str) or not isinstance(q.get('variant_id'),str):continue
        if not isinstance(a.get('id'),(str,int)) or not num(a.get('score')) or not num(q.get('max_marks')) or q['max_marks']<=0 or not 0<=a['score']<=q['max_marks']:continue
        key=(q['type_id'],q['variant_id'])
        ratio=a['score']/q['max_marks']
        if not math.isfinite(ratio):continue
        evidence.setdefault(key,{'question_id':q['id'],'variant_id':q['variant_id'],'created':a['created'],'attempt_id':a['id'],'ratio':ratio})
    for t in topics:
        if not isinstance(t,dict) or not isinstance(t.get('id'),str):continue
        rows=[]
        for k in types:
            if not isinstance(k,dict) or not isinstance(k.get('id'),str) or k.get('topic_id')!=t['id']:continue
            qs=by_type.get(k['id'],[])
            ev=sorted((e for (tid,_),e in evidence.items() if tid==k['id']),key=lambda e:(e['created'],str(e['attempt_id'])),reverse=True)
            last_two=ev[:2]
            if not qs:state='no_questions'
            elif not ev:state='not_assessed'
            elif any(e['ratio']<.8 for e in last_two):state='needs_practice'
            elif len(last_two)<2:state='more_evidence'
            else:state='target_met'
            rows.append({'id':k['id'],'title':k.get('title') if isinstance(k.get('title'),str) else '','state':state,'question_count':len(qs),'available_variants':len({q['variant_id'] for q in qs if isinstance(q.get('variant_id'),str)}),'reviewed_variants':len(ev),'recent_evidence':[{'variant_id':e['variant_id'],'question_id':e['question_id'],'ratio':e['ratio']} for e in last_two]})
        out.append({'id':t['id'],'title':t.get('title') if isinstance(t.get('title'),str) else '','total_types':len(rows),'covered_types':sum(r['reviewed_variants']>0 for r in rows),'target_met_types':sum(r['state']=='target_met' for r in rows),'types':rows})
    return out
