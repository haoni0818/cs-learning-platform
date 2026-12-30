"""Invitation-based accounts for an existing classroom. No passwords or invite values in logs."""
import asyncio
import hashlib
import hmac
import secrets
from datetime import timedelta

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

SCHEMA = """
CREATE TABLE school_accounts(
    tenant_id text NOT NULL, learner_id text NOT NULL, login_name text UNIQUE NOT NULL,
    pass_key bytea NOT NULL, salt bytea NOT NULL, active boolean NOT NULL DEFAULT true,
    last_login timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,learner_id),
    FOREIGN KEY(tenant_id,learner_id) REFERENCES school_revision_profiles(tenant_id,learner_id)
);
CREATE TABLE school_registration(
    digest bytea PRIMARY KEY, tenant_id text NOT NULL, learner_id text NOT NULL,
    expires_at timestamptz NOT NULL, UNIQUE(tenant_id,learner_id),
    FOREIGN KEY(tenant_id,learner_id) REFERENCES school_revision_profiles(tenant_id,learner_id)
);
CREATE TABLE school_login_sessions(
    digest bytea PRIMARY KEY, tenant_id text NOT NULL, learner_id text NOT NULL,
    expires_at timestamptz NOT NULL,
    FOREIGN KEY(tenant_id,learner_id) REFERENCES school_accounts(tenant_id,learner_id)
);
CREATE INDEX account_sessions ON school_login_sessions(tenant_id,learner_id);
"""
COOKIE = "cs_study"
HASH_SLOTS = asyncio.Semaphore(3)
SESSION_HOURS = 12
LIMIT = """
local i=redis.call('INCR',KEYS[1])
if i==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end
return i
"""

class Login(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    username:str=Field(pattern=r'^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$')
    password:str=Field(min_length=10,max_length=128)

class Registration(Login):
    invite:str=Field(pattern=r'^[a-zA-Z0-9_-]{24}$')

class Invite(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    view:str=Field(min_length=1,max_length=70)
    reset:bool=False

def digest(text):
    return hashlib.sha256(text.encode()).digest()

def session_tag(token):
    # This tag can detect a replaced browser cookie. It cannot authenticate a request.
    return hashlib.sha256(b"browser/"+digest(token)).hexdigest()[:24]

def account_slot(tenant,learner):
    return digest("roster/"+tenant+"/"+learner).hex()[:32]

def local(request):
    return request.url.hostname in ("127.0.0.1","::1","localhost","test","testserver")

def same_origin(request):
    origin=request.headers.get("origin")
    if request.headers.get('sec-fetch-site','same-origin') not in ("same-origin","none"):
        raise HTTPException(403,"Open this page on the school site.")
    if origin:
        host=request.headers.get('host','')
        if origin!="https://"+host and not (local(request) and origin=="http://"+host):
            raise HTTPException(403,"Open from the school platform.")
    elif not local(request) and request.method not in ("GET","HEAD"):
        raise HTTPException(403,"Open from the school platform.")

async def throttle(request, key):
    client = request.client.host if request.client else 'unknown'
    for token, maximum in (("addr-"+client,60), ("user-"+key,12)):
        used = await request.app.state.redis.eval(LIMIT,1,"school:auth:"+digest(token).hex(),120)
        if used>maximum:
            raise HTTPException(429,"Too many attempts. Try again in two minutes.",headers={"Retry-After":"120"})

async def hash_password(password,salt):
    await HASH_SLOTS.acquire()
    task=asyncio.ensure_future(asyncio.to_thread(hashlib.scrypt,password.encode(),salt=salt,n=32768,r=8,p=3,
                                      dklen=32,maxmem=64*1024*1024))
    try:
        return await asyncio.shield(task)
    finally:
        # A cancelled await does not stop the scrypt thread; releasing the
        # slot early would let retries exceed the memory bound.
        if task.done():HASH_SLOTS.release()
        else:task.add_done_callback(lambda _:HASH_SLOTS.release())

async def session_principal(request):
    raw=request.cookies.get(COOKIE,'')
    if len(raw)!=43 or not raw.isascii():
        return None
    same_origin(request)
    tag=session_tag(raw)
    received=request.headers.get("x-cs-session-tag")
    if received is not None and (not received.isascii() or not hmac.compare_digest(tag,received)):
        raise HTTPException(401,'Session changed. Sign in again.')
    request.state.session_tag=tag
    return await request.app.state.pool.fetchrow("""SELECT s.tenant_id,s.learner_id AS subject_id,
              'student'::text AS role FROM school_login_sessions s
          JOIN school_accounts a USING(tenant_id,learner_id)
          WHERE s.digest=$1 AND a.active AND s.expires_at>now()""", digest(raw))

async def end_session(request,response):
    """Revoke only this browser's session. Other devices stay signed in."""
    if request.headers.get("authorization"):
        return
    await request.app.state.pool.execute("DELETE FROM school_login_sessions WHERE digest=$1",
                                         digest(request.cookies.get(COOKIE,'')))
    response.delete_cookie(COOKIE,path='/',httponly=True,secure=not local(request),samesite='strict')

async def issue(db,request,response,tenant,learner):
    # Serialize prune+insert per account (same lock as register/invite, and
    # re-entrant within this transaction): concurrent logins must not each
    # prune to four sessions and then all insert past the session cap.
    await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",tenant+"/"+learner)
    token=secrets.token_urlsafe(32)
    previous=request.cookies.get(COOKIE,'')
    if len(previous)==43 and previous.isascii():
        # A browser switching accounts must not retain an authorised old stream.
        await db.execute("DELETE FROM school_login_sessions WHERE digest=$1",digest(previous))
    await db.execute("""DELETE FROM school_login_sessions WHERE tenant_id=$1 AND learner_id=$2
        AND (expires_at<=now() OR digest IN (SELECT digest FROM school_login_sessions
         WHERE tenant_id=$1 AND learner_id=$2 ORDER BY expires_at DESC OFFSET 4))""",tenant,learner)
    await db.execute("INSERT INTO school_login_sessions VALUES($1,$2,$3,now()+$4::interval)",
                     digest(token),tenant,learner,timedelta(hours=SESSION_HOURS))
    response.set_cookie(COOKIE,token,max_age=SESSION_HOURS*3600,httponly=True,
                        secure=not local(request),samesite='strict',path='/')
    return {"role":"student","session_tag":session_tag(token)}

def make_accounts_router(teacher,budget):
    router=APIRouter()

    @router.post("/v1/teacher/invites")
    async def invite(body:Invite,request:Request,who=Depends(teacher)):
        await budget(request,who,"invites",32)
        tenant=who["tenant_id"]
        slots=getattr(request.app.state,"local_slots",None)
        async with request.app.state.pool.acquire() as db, db.transaction():
            ids=await db.fetch("SELECT learner_id FROM school_revision_profiles WHERE tenant_id=$1",tenant)
            subject=next((r["learner_id"] for r in ids if body.view==(
                slots.get((tenant,r["learner_id"])) if slots is not None else account_slot(tenant,r["learner_id"]))),None)
            if not subject:
                raise HTTPException(404,"Student not found in class.")
            await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",tenant+"/"+subject)
            active=await db.fetchval("SELECT active FROM school_accounts WHERE tenant_id=$1 AND learner_id=$2",
                                     tenant,subject)
            if active and not body.reset:
                raise HTTPException(409,"Account already exists. Confirm reset.")
            if body.reset and active is None:
                raise HTTPException(409,"Student not registered yet.")
            if active:
                await db.execute("UPDATE school_accounts SET active=false WHERE tenant_id=$1 AND learner_id=$2",tenant,subject)
                await db.execute("DELETE FROM school_login_sessions WHERE tenant_id=$1 AND learner_id=$2",tenant,subject)
            code=secrets.token_urlsafe(18)
            expires=await db.fetchval("""INSERT INTO school_registration VALUES($1,$2,$3,now()+interval '24 hours')
                ON CONFLICT(tenant_id,learner_id) DO UPDATE SET digest=EXCLUDED.digest,expires_at=EXCLUDED.expires_at
                RETURNING expires_at""",digest(code),tenant,subject)
        return {"invite":code,"expires_at":expires}

    @router.post("/v1/auth/register")
    async def register(body:Registration,request:Request,response:Response):
        same_origin(request)
        name=body.username.lower()
        await throttle(request,name)
        if name==body.password.casefold() or not body.password.strip():
            raise HTTPException(422,"Use a separate password.")
        key=digest(body.invite)
        dbpool=request.app.state.pool
        invalid=HTTPException(400,"Invite invalid, used or expired. Ask your teacher for a new one.")
        profile=await dbpool.fetchrow("""SELECT tenant_id,learner_id FROM school_registration
            WHERE digest=$1 AND expires_at>now()""",key)
        if not profile:
            raise invalid
        tenant,learner=profile["tenant_id"],profile["learner_id"]
        salt=secrets.token_bytes(24)
        encoded=await hash_password(body.password,salt)
        try:
            async with dbpool.acquire() as db, db.transaction():
                await db.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",tenant+"/"+learner)
                if not await db.fetchval("""DELETE FROM school_registration WHERE digest=$1 AND tenant_id=$2
                    AND learner_id=$3 AND expires_at>now() RETURNING true""",key,tenant,learner):
                    raise invalid
                saved=await db.fetchval("""INSERT INTO school_accounts AS a(tenant_id,learner_id,login_name,pass_key,salt)
                    VALUES($1,$2,$3,$4,$5) ON CONFLICT(tenant_id,learner_id) DO UPDATE SET
                    login_name=EXCLUDED.login_name,pass_key=EXCLUDED.pass_key,salt=EXCLUDED.salt,
                    active=true,last_login=now() WHERE NOT a.active RETURNING true""",
                    tenant,learner,name,encoded,salt)
                if not saved:
                    raise invalid
                return await issue(db,request,response,tenant,learner)
        except asyncpg.UniqueViolationError:
            raise HTTPException(409,"Username taken. Try another.") from None

    @router.post("/v1/auth/login")
    async def login(body:Login,request:Request,response:Response):
        same_origin(request)
        name=body.username.lower()
        await throttle(request,name)
        pool=request.app.state.pool
        a=await pool.fetchrow("SELECT salt,pass_key FROM school_accounts WHERE login_name=$1 AND active",name)
        hashed=await hash_password(body.password,a['salt'] if a else bytes(24))
        failed=HTTPException(401,"Incorrect credentials or account disabled.")
        if not a or not hmac.compare_digest(a['pass_key'],hashed):
            raise failed
        async with pool.acquire() as db, db.transaction():
            current=await db.fetchrow("""UPDATE school_accounts SET last_login=now() WHERE login_name=$1
                AND active AND pass_key=$2 RETURNING tenant_id,learner_id""",name,hashed)
            if not current:
                raise failed
            return await issue(db,request,response,*current.values())
    return router
