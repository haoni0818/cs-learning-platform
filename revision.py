"""Local-only historical snapshots and individual revision progress. No LLM transport."""
import hashlib
import json
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
import chapter_one
import practice_sets
from student_accounts import account_slot

SCHEMA = """
CREATE TABLE school_revision_profiles(
  tenant_id text NOT NULL, learner_id text NOT NULL, evidence jsonb NOT NULL,
  source_digest text NOT NULL, synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,learner_id)
);
CREATE TABLE school_revision_checks(
  tenant_id text NOT NULL, learner_id text NOT NULL, request_id uuid NOT NULL,
  exercise text NOT NULL, answer_digest text NOT NULL, correct boolean NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,learner_id,request_id),
  FOREIGN KEY(tenant_id,learner_id) REFERENCES school_revision_profiles(tenant_id,learner_id)
);
CREATE TABLE school_revision_notes(
  tenant_id text NOT NULL, learner_id text NOT NULL, item text NOT NULL,
  revisited boolean NOT NULL, changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,learner_id,item),
  FOREIGN KEY(tenant_id,learner_id) REFERENCES school_revision_profiles(tenant_id,learner_id)
);
"""


def _valid_snapshot(data):
    # Shape the revision home view can render; other evidence bags stored
    # through save_snapshot are not required to match it.
    if not isinstance(data,dict):return False
    records=data.get('records')
    if not isinstance(records,list) or len(records)>200 or 'topics' not in data or 'materials' not in data:return False
    # Bound the rendered evidence: a corrupt/oversized import degrades to
    # the disabled home view instead of expanding without limit.
    if sum(len(r['items']) for r in records if isinstance(r,dict) and isinstance(r.get('items'),list))>5000:
        return False
    # topics/materials are rendered as-is; bound their encoded size too
    # (deep nesting or a multi-MB string degrades to the disabled view).
    try:
        if len(json.dumps([data['topics'],data['materials']],ensure_ascii=False,allow_nan=False))>1000000:
            return False
    except (ValueError,TypeError,RecursionError):
        return False
    return all(isinstance(r,dict) and isinstance(r.get('items'),list) and
               all(isinstance(x,dict) and isinstance(x.get('id'),str) for x in r['items'])
               for r in records)

async def save_snapshot(conn,tenant,learner,data):
    # Source corrections replace the old view. Local practice does not edit the source.
    try:
        encoded=json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
        encoded.encode()
    except (ValueError,TypeError,RecursionError) as error:
        raise ValueError('Invalid revision snapshot') from error
    return await conn.fetchval("""INSERT INTO school_revision_profiles AS p
        (tenant_id,learner_id,evidence,source_digest) VALUES($1,$2,$3::jsonb,$4)
        ON CONFLICT (tenant_id,learner_id) DO UPDATE
        SET evidence=EXCLUDED.evidence,source_digest=EXCLUDED.source_digest,synced_at=now()
        WHERE p.source_digest<>EXCLUDED.source_digest RETURNING true""",
        tenant,learner,encoded,hashlib.sha256(encoded.encode()).hexdigest())


class Check(BaseModel):
    model_config=ConfigDict(extra='forbid')
    request_id:UUID
    exercise:str=Field(min_length=1,max_length=48)
    answer:str=Field(min_length=1,max_length=48)


class Revisit(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    revisited:bool


def identity(who):
    return who['tenant_id'],who['subject_id']


async def progress_for(pool,who):
    from learning_progress import learning_progress
    tenant,subject=identity(who)
    return (await learning_progress(pool,tenant,subject)).get(subject)


async def profile(pool,who):
    raw=await pool.fetchval("SELECT evidence FROM school_revision_profiles WHERE tenant_id=$1 AND learner_id=$2",*identity(who))
    if not raw or (isinstance(raw,str) and len(raw)>4000000):return None
    try:data=json.loads(raw) if isinstance(raw,str) else raw
    except (ValueError,TypeError,RecursionError):return None
    if not isinstance(data,dict):return None
    if not isinstance(raw,str):
        # jsonb comes back as a dict; apply the same size bound as text.
        try:
            if len(json.dumps(data,ensure_ascii=False,allow_nan=False))>4000000:return None
        except (ValueError,TypeError,RecursionError):
            return None
    return data


async def progress(pool,who):
    rows=await pool.fetch("""SELECT exercise, count(*) AS tries, bool_or(correct) AS passed
      FROM school_revision_checks WHERE tenant_id=$1 AND learner_id=$2 GROUP BY exercise""",*identity(who))
    return {r['exercise']:dict(tries=r['tries'],passed=r['passed']) for r in rows}


def routes(student,teacher,budget):
    api=APIRouter()
    @api.get('/v1/revision')
    async def home(request:Request,who=Depends(student)):
        pool=request.app.state.pool
        data=await profile(pool,who)
        if not _valid_snapshot(data):
            return {'enabled':False}
        marked=await pool.fetch("SELECT item FROM school_revision_notes WHERE tenant_id=$1 AND learner_id=$2 AND revisited",*identity(who))
        valid={x['id'] for record in data['records'] for x in record['items']}
        names=getattr(request.app.state,'local_names',{})
        alias=names.get(identity(who))
        if not alias:
            alias=await pool.fetchval("SELECT login_name FROM school_accounts WHERE tenant_id=$1 AND learner_id=$2",*identity(who))
        return {'enabled':True,'name':alias or 'Student','records':data['records'],'understanding':await progress_for(pool,who),
            'practice_set':await practice_sets.current(pool,*identity(who)),
            'topics':data['topics'],'materials':data['materials'],'exercises':chapter_one.exercises(),
            'progress':await progress(pool,who),'revisited':[r['item'] for r in marked if r['item'] in valid]}

    @api.get('/v1/revision/progress')
    async def understanding(request:Request,who=Depends(student)):
        pool=request.app.state.pool
        return {**await progress_for(pool,who),'practice_set':await practice_sets.current(pool,*identity(who))}

    @api.post('/v1/revision/check')
    async def check(body:Check,request:Request,who=Depends(student)):
        await budget(request,who,'revision',90)
        pool=request.app.state.pool
        try:
            outcome=chapter_one.grade(body.exercise,body.answer)
        except ValueError:
            raise HTTPException(422,'Check the number, length and format.') from None
        digest=hashlib.sha256(body.answer.encode()).hexdigest()
        async with pool.acquire() as db,db.transaction():
            if not await db.fetchval('SELECT 1 FROM school_revision_profiles WHERE tenant_id=$1 AND learner_id=$2',*identity(who)):
                raise HTTPException(404)
            await db.execute("""INSERT INTO school_revision_checks
                (tenant_id,learner_id,request_id,exercise,answer_digest,correct)
                VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING""",
                *identity(who),body.request_id,body.exercise,digest,outcome['correct'])
            row=await db.fetchrow("""SELECT exercise,answer_digest FROM school_revision_checks
                WHERE tenant_id=$1 AND learner_id=$2 AND request_id=$3""",*identity(who),body.request_id)
            if (row['exercise'],row['answer_digest'])!=(body.exercise,digest):
                raise HTTPException(409,'Request already used. Try a new answer.')
            return {**outcome,'progress':await progress(db,who),'understanding':await progress_for(db,who)}

    @api.put('/v1/revision/items/{item}')
    async def revisit(item:str,body:Revisit,request:Request,who=Depends(student)):
        pool=request.app.state.pool
        data=await profile(pool,who)
        if not _valid_snapshot(data) or not any(x['id']==item for record in data['records'] for x in record['items']):
            raise HTTPException(404)
        await pool.execute("""INSERT INTO school_revision_notes(tenant_id,learner_id,item,revisited)
            VALUES($1,$2,$3,$4) ON CONFLICT(tenant_id,learner_id,item) DO UPDATE
            SET revisited=EXCLUDED.revisited,changed_at=now()""",*identity(who),item,body.revisited)
        return {'revisited':body.revisited}

    @api.get('/v1/teacher/revision')
    async def roster(request:Request,who=Depends(teacher)):
        names=getattr(request.app.state,'local_names',{})
        slots=getattr(request.app.state,'local_slots',None)
        from learning_progress import learning_progress
        insights=await learning_progress(request.app.state.pool,who["tenant_id"])
        assigned=await practice_sets.roster(request.app.state.pool,who['tenant_id'])
        rows=await request.app.state.pool.fetch("""SELECT p.learner_id,a.login_name,a.last_login,a.active,
            CASE WHEN jsonb_typeof(p.evidence->'records')='array'
                 THEN jsonb_array_length(p.evidence->'records') ELSE 0 END AS records,
            (SELECT count(DISTINCT exercise) FROM school_revision_checks c
              WHERE c.tenant_id=p.tenant_id AND c.learner_id=p.learner_id AND correct) AS passed,
            (SELECT coalesce(sum(CASE WHEN jsonb_typeof(r->'items')='array'
                                      THEN jsonb_array_length(r->'items') ELSE 0 END),0)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.evidence->'records')='array'
                                            THEN p.evidence->'records' ELSE '[]'::jsonb END) r) AS items
            FROM school_revision_profiles p LEFT JOIN school_accounts a USING(tenant_id,learner_id)
            WHERE p.tenant_id=$1 ORDER BY p.learner_id""",who['tenant_id'])
        students=[]
        for row in rows:
            key=who['tenant_id'],row['learner_id']
            if slots is None or (key in names and key in slots):
                view=account_slot(*key) if slots is None else slots[key]
                students.append(dict(name=names.get(key) or row["login_name"] or ("Student "+view[:6]),view=view,
                    records=row['records'],passed=row['passed'],items=row['items'],registered=bool(row["active"]),
                    practice_set=assigned.get(row["learner_id"]),
                    username=row["login_name"],last_login=row['last_login'],understanding=insights.get(row['learner_id'])))
        return sorted(students,key=lambda s:(s['view']!='student',s['name']))
    return api
