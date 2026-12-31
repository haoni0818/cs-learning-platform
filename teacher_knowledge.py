"""Versioned, class-local teacher knowledge. Drafts are not teaching authority.
Annotations describe reviewed answers, never personality, emotion or mastery.
"""
from __future__ import annotations
import json, re, time
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SCHEMA='''
CREATE TABLE IF NOT EXISTS knowledge_cards(
 type_id TEXT NOT NULL REFERENCES taxonomy_types(id), version INTEGER NOT NULL,
 payload TEXT NOT NULL, actor TEXT NOT NULL, created REAL NOT NULL,
 PRIMARY KEY(type_id,version));
CREATE TABLE IF NOT EXISTS knowledge_active(
 type_id TEXT PRIMARY KEY REFERENCES taxonomy_types(id), version INTEGER NOT NULL,
 FOREIGN KEY(type_id,version) REFERENCES knowledge_cards(type_id,version));
CREATE TABLE IF NOT EXISTS knowledge_annotations(
 attempt_id TEXT NOT NULL REFERENCES attempts(id), type_id TEXT NOT NULL,
 version INTEGER NOT NULL, misconception_id TEXT NOT NULL, evidence TEXT NOT NULL,
 actor TEXT NOT NULL, created REAL NOT NULL, review_updated REAL NOT NULL,
 PRIMARY KEY(attempt_id,type_id,version,misconception_id),
 FOREIGN KEY(type_id,version) REFERENCES knowledge_cards(type_id,version));
CREATE TABLE IF NOT EXISTS knowledge_events(
 id INTEGER PRIMARY KEY, type_id TEXT NOT NULL, version INTEGER NOT NULL,
 action TEXT NOT NULL, actor TEXT NOT NULL, created REAL NOT NULL);
'''

def text(value,n):
    if not isinstance(value,str) or not value.strip() or len(value)>n:raise ValueError('Required text is empty or too long')
    try:value.encode('utf-8')
    except UnicodeEncodeError:raise ValueError('Required text is empty or too long') from None
    return value.strip()

def validate(card):
    if not isinstance(card,dict) or set(card)!={'summary','misconceptions','marking_notes','source'}:raise ValueError('Invalid teaching card fields')
    m=card['misconceptions'];ids=set()
    if not isinstance(m,list) or not 1<=len(m)<=4:raise ValueError('Provide 1–4 misconception examples')
    out=[]
    for v in m:
        if not isinstance(v,dict) or set(v)!={'id','pattern','hint','explanation','transfer_check'}:raise ValueError('Invalid misconception fields')
        k=text(v['id'],40)
        if not re.fullmatch(r'[a-z0-9][a-z0-9-]*',k) or k in ids:raise ValueError('Invalid or duplicate misconception ID')
        ids.add(k);out.append({'id':k,**{f:text(v[f],400) for f in ('pattern','hint','explanation','transfer_check')}})
    return {'summary':text(card['summary'],500),'misconceptions':out,'marking_notes':text(card['marking_notes'],1000),'source':text(card['source'],500)}

def seeds():
    # Bounded read: this runs on every dashboard load, so a replaced or
    # oversize seed file must not be swallowed whole before validation.
    with (ROOT/'knowledge_seeds.json').open('rb') as f:raw_bytes=f.read(1_000_001)
    if len(raw_bytes)>1_000_000:raise ValueError('Invalid knowledge seeds')
    try:raw=json.loads(raw_bytes.decode('utf-8'))
    except (ValueError,UnicodeDecodeError,RecursionError):raise ValueError('Invalid knowledge seeds') from None
    if not isinstance(raw,dict) or len(raw)>1000:raise ValueError('Invalid knowledge seeds')
    return {k:validate(v) for k,v in raw.items()}

def _db(path):
    from platform_core import db
    return db(path)

def _active(c,tid):
    return c.execute('SELECT k.* FROM knowledge_active a JOIN knowledge_cards k USING(type_id,version) WHERE a.type_id=?',(tid,)).fetchone()

def _latest(c,tid):
    return c.execute('SELECT COALESCE(MAX(version),0) FROM knowledge_cards WHERE type_id=?',(tid,)).fetchone()[0]

def _require_type(c,tid):
    if not isinstance(tid,str) or not c.execute('SELECT 1 FROM taxonomy_types WHERE id=?',(tid,)).fetchone():raise ValueError('Unknown question type')

def publish(path,tid,card,expected_version,actor,*,seed_only=False):
    """Explicit publication; optimistic revision guards. Never updates questions or rubrics."""
    actor=text(actor,128);card=validate(card)
    if not isinstance(tid,str):raise ValueError('Unknown question type')
    if seed_only and card!=seeds().get(tid):raise ValueError('External demo permits only bundled synthetic teaching cards')
    with _db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        return publish_in_transaction(c,tid,card,expected_version,actor)

def publish_in_transaction(c,tid,card,expected_version,actor):
    """Caller owns the write transaction and has validated the card and actor."""
    _require_type(c,tid);v=_latest(c,tid)
    if type(expected_version) is not int or expected_version!=v:raise ValueError('Knowledge version changed; refresh first')
    new=v+1;now=time.time()
    c.execute('INSERT INTO knowledge_cards VALUES(?,?,?,?,?)',(tid,new,json.dumps(card,ensure_ascii=False,sort_keys=True),actor,now))
    c.execute('INSERT INTO knowledge_active VALUES(?,?) ON CONFLICT(type_id) DO UPDATE SET version=excluded.version',(tid,new))
    c.execute('INSERT INTO knowledge_events(type_id,version,action,actor,created) VALUES(?,?,?,?,?)',(tid,new,'publish',actor,now))
    return {'type_id':tid,'version':new}

def withdraw(path,tid,expected_version,actor):
    with _db(path) as c:
        c.execute('BEGIN IMMEDIATE');_require_type(c,tid);r=_active(c,tid)
        if not r or type(expected_version) is not int or r['version']!=expected_version:raise ValueError('Active version changed; refresh first')
        c.execute('DELETE FROM knowledge_active WHERE type_id=?',(tid,))
        c.execute('INSERT INTO knowledge_events(type_id,version,action,actor,created) VALUES(?,?,?,?,?)',(tid,r['version'],'withdraw',text(actor,128),time.time()))
    return {'withdrawn':True}

def annotate(path,attempt_id,misconception_id,evidence,version,actor):
    if not isinstance(attempt_id,str) or not isinstance(misconception_id,str):raise ValueError('Invalid annotation reference')
    evidence=text(evidence,500);actor=text(actor,128)
    with _db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        a=c.execute('''SELECT a.answer,t.type_id,r.updated FROM attempts a JOIN question_tags t ON t.question_id=a.question_id JOIN reviews r ON r.attempt_id=a.id WHERE a.id=?''',(attempt_id,)).fetchone()
        if not a:raise ValueError('Teacher-reviewed tagged attempt required')
        card=_active(c,a['type_id'])
        if not card or type(version) is not int or version!=card['version']:raise ValueError('Active knowledge version changed; refresh first')
        try:published=validate(json.loads(card['payload']))
        except (ValueError,TypeError,KeyError,RecursionError):raise ValueError('Active knowledge card is unavailable; withdraw it first') from None
        if misconception_id not in {m['id'] for m in published['misconceptions']}:raise ValueError('Unknown misconception for this type')
        if not isinstance(a['answer'],str) or evidence not in a['answer']:raise ValueError('Evidence must quote the original student answer exactly')
        c.execute('''INSERT INTO knowledge_annotations VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(attempt_id,type_id,version,misconception_id) DO UPDATE SET evidence=excluded.evidence,actor=excluded.actor,created=excluded.created,review_updated=excluded.review_updated''',(attempt_id,a['type_id'],version,misconception_id,evidence,actor,time.time(),a['updated']))
    return {'saved':True,'changes_marks':False}

def unannotate(path,attempt_id,tid,version,mid):
    if not all(isinstance(x,str) for x in (attempt_id,tid,mid)) or type(version) is not int or not 0<version<2**63:raise ValueError('Annotation not available')
    with _db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        n=c.execute('DELETE FROM knowledge_annotations WHERE attempt_id=? AND type_id=? AND version=? AND misconception_id=?',(attempt_id,tid,version,mid)).rowcount
        if not n:raise ValueError('Annotation not available')
    return {'removed':True}

# Narrow candidate cues: not diagnoses. Negation/context/paraphrases can defeat them.
CUES={
 ('compare-lan-wan','scope-reversed'):r'\bLAN\s+(?:is|covers|has)\s+(?:a\s+)?(?:larger|bigger)(?:\s+(?:geographical\s+)?area)?\s+than\s+(?:a\s+)?WAN\b',
 ('bits-and-bytes','bit-byte-reversed'):r'\b(?:one|1|a)\s+bit\s+(?:contains|has|is)\s+(?:eight|8)\s+bytes?\b',
 ('ipv4-ipv6','digits-bits'):r'\b(?:IPv4\s+(?:has|uses|is)\s+128\s*bits?|IPv6\s+(?:has|uses|is)\s+32\s*bits?)\b',
 ('dns-lookup','dns-page'):r'\bDNS(?:\s+server)?\s+(?:downloads?|supplies?|sends?)\s+(?:the\s+)?web\s*page\b',
 ('volatile-memory','volatile-speed'):r'\bvolatile\s+because\s+(?:it|RAM|memory)\s+is\s+fast\b',
}

def candidate_evidence(c,tid,version,card,seed):
    if not seed:return []
    canonical={m['id']:m for m in seed['misconceptions']}
    patterns=[(m['id'],re.compile(CUES[(tid,m['id'])],re.I)) for m in card['misconceptions'] if canonical.get(m['id'])==m and (tid,m['id']) in CUES]
    if not patterns:return []
    existing={(r['attempt_id'],r['misconception_id']) for r in c.execute('SELECT n.attempt_id,n.misconception_id FROM knowledge_annotations n JOIN reviews r ON r.attempt_id=n.attempt_id AND r.updated=n.review_updated WHERE n.type_id=? AND n.version=?',(tid,version))}
    found=[]
    for a in c.execute('SELECT a.id,a.answer FROM attempts a JOIN question_tags t ON t.question_id=a.question_id JOIN reviews r ON r.attempt_id=a.id WHERE t.type_id=? ORDER BY a.created DESC,a.id DESC LIMIT 200',(tid,)):
        for mid,pattern in patterns:
            if (a['id'],mid) in existing:continue
            if not isinstance(a['answer'],str):continue
            match=pattern.search(a['answer'])
            if match:found.append({'attempt_id':a['id'],'misconception_id':mid,'evidence':match.group(0),'status':'unverified_literal_cue'})
            if len(found)>=20:return found
    return found

def dashboard(path):
    seed=seeds()
    with _db(path) as c:
        from misconception_mining import drafts_for_dashboard
        mined=drafts_for_dashboard(c)
        mining_history={}
        for entry in c.execute('SELECT * FROM mining_publications ORDER BY version DESC'):
            try:evidence=json.loads(entry['evidence']) if isinstance(entry['evidence'],str) and len(entry['evidence'])<=200000 else []
            except (ValueError,TypeError,RecursionError):evidence=[]
            if not isinstance(evidence,list):evidence=[]
            mining_history.setdefault(entry['type_id'],[]).append({'version':entry['version'],'method':entry['method'],'actor':entry['actor'],'evidence':evidence})
        rows=[]
        for t in c.execute('SELECT id,title FROM taxonomy_types ORDER BY topic_id,position,id'):
            tid=t['id'];r=_active(c,tid);v=_latest(c,tid)
            annotations=[]
            if r:
                annotations=[dict(x) for x in c.execute('''SELECT n.attempt_id,n.misconception_id,n.evidence,n.actor,n.created, (r.updated=n.review_updated) AS current_review FROM knowledge_annotations n JOIN reviews r ON r.attempt_id=n.attempt_id WHERE n.type_id=? AND n.version=? ORDER BY n.created DESC''',(tid,r['version']))]
                counts=[dict(x) for x in c.execute('''SELECT n.misconception_id,COUNT(*) AS reviewed_attempts,COUNT(DISTINCT a.learner) AS distinct_students FROM knowledge_annotations n JOIN attempts a ON a.id=n.attempt_id JOIN reviews r ON r.attempt_id=n.attempt_id AND r.updated=n.review_updated WHERE n.type_id=? AND n.version=? GROUP BY n.misconception_id''',(tid,r['version']))]
            else:counts=[]
            published=None
            if r:
                try:
                    if not isinstance(r['payload'],str) or len(r['payload'])>200000:raise ValueError('oversized payload')
                    parsed=json.loads(r['payload'])
                    published=validate(parsed)
                except (ValueError,TypeError,KeyError,RecursionError):published=None
            candidates=candidate_evidence(c,tid,r['version'],published,seed.get(tid)) if r and published else []
            rows.append({'type_id':tid,'title':t['title'],'latest_version':v,'active_version':r['version'] if r else None,'published':published,'draft':seed.get(tid),'counts':counts,'annotations':annotations,'candidates':candidates,'mined_draft':mined.get(tid),'mining_history':mining_history.get(tid,[])})
        tags={r['id']:r['type_id'] for r in c.execute('SELECT a.id,t.type_id FROM attempts a JOIN question_tags t ON t.question_id=a.question_id JOIN reviews r ON r.attempt_id=a.id')}
    return {'types':rows,'reviewed_attempt_types':tags,'coverage':{'published':sum(r['published'] is not None for r in rows),'draft_available':sum(r['draft'] is not None for r in rows),'total':len(rows)},'note':'Teacher-confirmed observations only; counts are not misconception prevalence. Unannotated does not mean absent.'}

def tutor_context(c,learner,question_id):
    """Exact type match only. Exclude scoring notes, raw quotes, author and other learners."""
    if not c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge_active'").fetchone():return None
    if not isinstance(question_id,str):return None
    tag=c.execute('SELECT type_id FROM question_tags WHERE question_id=?',(question_id,)).fetchone()
    if not tag:return None
    tid=tag['type_id'];r=_active(c,tid)
    if not r:return None
    try:card=validate(json.loads(r['payload']))
    except (ValueError,TypeError,KeyError,RecursionError):return None
    prior=[dict(x) for x in c.execute('''SELECT n.misconception_id,COUNT(*) AS observed_answers FROM knowledge_annotations n JOIN attempts a ON a.id=n.attempt_id JOIN reviews rev ON rev.attempt_id=n.attempt_id AND rev.updated=n.review_updated WHERE n.type_id=? AND n.version=? AND a.learner=? GROUP BY n.misconception_id''',(tid,r['version'],learner))]
    return {'type_id':tid,'version':r['version'],'summary':card['summary'],'misconceptions':card['misconceptions'],'prior_teacher_observations':prior,'scope':'Teacher-authored general teaching guidance, not an official mark scheme. Prior answer observations are not stable labels; check current understanding.'}
