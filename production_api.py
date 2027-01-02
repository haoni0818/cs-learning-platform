"""Practice and review API. Each bearer credential is bound to one class and subject."""
import asyncio
import hashlib
import json
import os
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from uuid import UUID, uuid4

import asyncpg
import httpx
import redis.asyncio as redis
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, HTMLResponse
from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator
from redis.exceptions import RedisError

from production_store import SCHEMA_VERSION, db_url
from production_bank import make_bank_router, published_image_available
import paper_chapters
from bank_grading import release_text
from reading_layout import question_pages
from attempt_updates import AttemptUpdates
from attempt_history import history_router
from student_feedback import LEGACY_INVALID, student_attempts
from production_voice import make_voice_router
from openai_settings import api_key
from openai_responses import SensitiveText, screen_local_names
from exam_privacy import ensure_exam_answer
import student_presence
import revision
import student_accounts
from course_materials import make_materials_router
import community
import class_quest
import study_growth
import card_path
import peer_checkpoint
import relay_lesson
import writer_impact
import card_drafts
import daily_path
import daily_history
import teacher_daily
import teacher_lessons
import chapter_run
import network_run
import recall
import chapter_class
import quick_checks
import paper_practice
import timed_paper
import timed_marking
import diagnostics
import followups
import homework_drafts
import homework_edits
import feedback_reads
import feedback_checks
import question_flags
import learning_impact
import learning_links
import student_path
import skill_progress
import exam_badges
import school_assets
import metrics
import notes

ROOT = Path(__file__).parent

def _stored_json(raw):
    """Corrupt stored JSON degrades to None instead of 500ing the queue."""
    if not raw:
        return None
    try:
        return json.loads(raw)
    except (ValueError, TypeError, RecursionError):
        return None
RATE = """local n=redis.call('INCR',KEYS[1])
if n==1 then redis.call('EXPIRE',KEYS[1],60) end
return n"""


class RequestLimits:
    """Bound chunked and fixed-length bodies before JSON parsing, including the voice ticket."""
    def __init__(self, app):
        self.app=app

    @staticmethod
    def _json_shape_ok(data):
        """Reject bodies json.loads cannot survive: nesting deep enough to
        hit RecursionError, or an integer literal past Python's digit limit
        (plain ValueError, which FastAPI's JSON error handling misses).
        Strings are skipped, so brackets/digits inside text never count."""
        depth = digits = 0
        in_string = escaped = False
        for byte in data:
            if in_string:
                if escaped:
                    escaped = False
                elif byte == 0x5C:  # backslash
                    escaped = True
                elif byte == 0x22:  # quote
                    in_string = False
                continue
            if byte == 0x22:
                in_string = True
                digits = 0
            elif byte in (0x5B, 0x7B):  # [ {
                depth += 1
                digits = 0
                if depth > 200:
                    return False
            elif byte in (0x5D, 0x7D):  # ] }
                depth -= 1
                digits = 0
            elif 0x30 <= byte <= 0x39:
                digits += 1
                if digits > 4300:
                    return False
            else:
                digits = 0
        return True

    @staticmethod
    def _json_no_duplicates(data):
        """Reject duplicate object keys: json.loads silently keeps the last
        value, so {"score":0,"score":5} or a repeated consent flag would be
        ambiguous. Unparseable bodies pass through to the usual error path."""
        import json as _json
        class DuplicateKey(ValueError):
            pass
        def unique(pairs):
            keys = [key for key, _ in pairs]
            if len(set(keys)) != len(keys):
                raise DuplicateKey
            return dict(pairs)
        try:
            _json.loads(data, object_pairs_hook=unique)
        except DuplicateKey:
            return False
        except (ValueError, RecursionError):
            return True  # malformed/deep bodies keep the downstream 422 path
        return True

    async def __call__(self,scope,receive,send):
        if scope['type']!='http':
            return await self.app(scope,receive,send)
        size=0
        max_body=8454144 if scope["method"]=="POST" and scope["path"]=="/v1/teacher/materials" else 65536
        # Trusted ASGI state set only by the disposable home preview, never a request header.
        if scope.get("state",{}).get("park_upload"):
            max_body=12*1024*1024
        parts=[]
        try:
            async with asyncio.timeout(15):
                while True:
                    event=await receive()
                    if event['type']=='http.disconnect':
                        return
                    size+=len(event['body'])
                    if size>max_body:
                        return await JSONResponse({'detail':'Request too large'},413)(scope,receive,send)
                    parts.append(event['body'])
                    if not event.get('more_body'):
                        break
        except TimeoutError:
            return await JSONResponse({'detail':'Request body timed out'},408)(scope,receive,send)
        content_type = next((value.decode('latin-1').lower()
                             for name, value in scope.get('headers', [])
                             if name.lower() == b'content-type'), '')
        if parts and (not content_type or 'json' in content_type) \
                and not self._json_shape_ok(b''.join(parts)):
            return await JSONResponse({'detail':'Invalid request fields'},422)(scope,receive,send)
        # request.json() ignores Content-Type, so check every body that
        # parses as JSON; binary uploads fail parsing and pass through.
        if parts and not content_type.startswith('application/octet-stream') \
                and not self._json_no_duplicates(b''.join(parts)):
            return await JSONResponse({'detail':'Invalid request fields'},422)(scope,receive,send)
        async def replay():
            if parts:
                data=b''.join(parts)
                parts.clear()
                return {'type':'http.request','body':data,'more_body':False}
            return await receive()
        async def headers(event):
            if event['type']=='http.response.start':
                # A second Cache-Control would cancel the immutable bundle
                # policy set by the asset route; only default to no-store.
                if not any(name.lower()==b'cache-control' for name,_ in event.get('headers',[])):
                    event['headers'] = [(b'cache-control', b'no-store')] + list(event.get('headers',[]))
                event['headers'] += [(b'x-content-type-options', b'nosniff'),
                                     (b'referrer-policy',b'no-referrer'),(b'x-frame-options',b'DENY')]
            await send(event)
        return await self.app(scope,replay,headers)

def _pool_size():
    raw=os.getenv('PG_POOL_SIZE','12')
    try:
        size=int(raw)
    except ValueError:
        raise RuntimeError('PG_POOL_SIZE must be an integer of at least 2') from None
    if size<2:
        raise RuntimeError('PG_POOL_SIZE must be an integer of at least 2')
    return size

@asynccontextmanager
async def lifespan(app):
    pool=await asyncpg.create_pool(db_url(),min_size=2,max_size=_pool_size(),
                                   command_timeout=8,timeout=5)
    cache=None
    try:
        cache=redis.Redis.from_url(os.environ['REDIS_URL'],socket_connect_timeout=2,socket_timeout=2,
                               max_connections=256)
        if await pool.fetchval('SELECT max(version) FROM school_schema')!=SCHEMA_VERSION:
            raise RuntimeError('Database migration required')
        await cache.ping()
        app.state.pool=pool
        app.state.redis=cache
        app.state.updates = AttemptUpdates(db_url())
        async with app.state.updates.running(), httpx.AsyncClient(trust_env=False,follow_redirects=False,timeout=20) as client:
            app.state.model_http=client
            yield
    finally:
        # Close independently: a Redis close error must not leak the
        # pool or mask the startup/shutdown error already in flight.
        if cache is not None:
            with suppress(Exception):
                await cache.aclose()
        with suppress(Exception):
            await pool.close()

app=FastAPI(title='CS Learning Platform',version='0.65',lifespan=lifespan,
            docs_url=None,redoc_url=None,openapi_url=None)
app.add_middleware(RequestLimits)

@app.exception_handler(RequestValidationError)
async def invalid_input(request,exc):
    return JSONResponse({'detail':'Invalid request fields'},422)

app.add_exception_handler(asyncpg.DataError,invalid_input)
# Lone surrogates from JSON escapes (\ud800) blow up .encode() deep in
# handlers; deep nesting can still recurse in validation. Both are the
# client's malformed input, not a server fault.
app.add_exception_handler(UnicodeEncodeError,invalid_input)
app.add_exception_handler(RecursionError,invalid_input)
app.add_exception_handler(asyncpg.CharacterNotInRepertoireError,invalid_input)

async def unavailable(request,exc):
    return JSONResponse({'detail':'Dependency unavailable'},503,headers={'Retry-After':'2'})

for failure in (RedisError,asyncpg.PostgresConnectionError,asyncpg.CannotConnectNowError,
                asyncpg.TooManyConnectionsError,asyncio.TimeoutError,ConnectionError):
    app.add_exception_handler(failure,unavailable)

async def authenticated(request:Request):
    header=request.headers.get('authorization','')
    if not header:
        account=await student_accounts.session_principal(request)
        if not account:
            raise HTTPException(401,'Sign in first.')
        request.state.principal=account
        return account
    if not header.startswith('Bearer ') or len(header)!=50 or not header.isascii():
        raise HTTPException(401,'Valid bearer credential required')
    digest=hashlib.sha256(header[7:].encode()).digest()
    row=await request.app.state.pool.fetchrow("""SELECT tenant_id,subject_id,role FROM school_tokens
        WHERE digest=$1 AND expires_at>now()""",digest)
    if not row:
        raise HTTPException(401,'Expired or unknown credential')
    request.state.principal=row
    return row

async def principal(request:Request, identity=Depends(authenticated)):
    # Normal study is request-based. Database authentication is independent
    # of voice capacity and of other users' browser activity.
    return identity

async def student(identity=Depends(principal)):
    if identity['role']!='student':
        raise HTTPException(403,'Student access required')
    return identity

async def teacher(identity=Depends(principal)):
    if identity['role']!='teacher':
        raise HTTPException(403,'Teacher access required')
    return identity

async def budget(request,identity,lane,calls):
    key=f"school:rate:{lane}:{identity['tenant_id']}:{identity['subject_id']}"
    if await request.app.state.redis.eval(RATE,1,key)>calls:
        raise HTTPException(429,'Try again later',headers={'Retry-After':'60'})

async def voice_student(request:Request,identity=Depends(student)):
    # Voice ticket renewal currently requires a server-issued bearer token.
    if not request.headers.get("authorization"):
        raise HTTPException(403,"Voice tutoring is disabled for student accounts.")
    return student_presence.scope_id(identity['tenant_id'],identity['subject_id'])

async def question_context(request,scope,question_id):
    question = await request.app.state.pool.fetchrow(
        "SELECT prompt,max_marks FROM school_questions WHERE id=$1", question_id)
    if question is None:
        raise HTTPException(404,'Unknown question')
    return dict(question)

app.include_router(make_voice_router(voice_student,context_loader=question_context))
app.include_router(make_bank_router(teacher,student))
app.include_router(revision.routes(student,teacher,budget))
app.include_router(class_quest.routes(student,budget))
app.include_router(community.routes(student,teacher,budget))
app.include_router(study_growth.routes(student,teacher,budget))
app.include_router(card_path.routes(student,budget))
app.include_router(peer_checkpoint.routes(student,teacher,budget))
app.include_router(relay_lesson.routes(student,teacher,budget))
app.include_router(writer_impact.routes(student,budget))
app.include_router(card_drafts.routes(student,budget))
app.include_router(daily_path.routes(student,teacher,budget))
app.include_router(daily_history.routes(student,budget))
app.include_router(teacher_daily.routes(teacher,budget,lesson=teacher_lessons.lesson))
app.include_router(chapter_run.routes(student,budget))
app.include_router(network_run.routes(student,budget))
app.include_router(recall.routes(student,budget))
app.include_router(recall.teacher_routes(teacher,budget))
app.include_router(chapter_class.routes(teacher,budget))
app.include_router(quick_checks.routes(student,teacher,budget))
app.include_router(paper_practice.routes(student,budget))
app.include_router(timed_paper.routes(student,budget))
app.include_router(diagnostics.routes(student,teacher,budget))
app.include_router(followups.routes(student,teacher,budget))
app.include_router(homework_drafts.routes(student,budget))
app.include_router(homework_edits.routes(student,budget))
app.include_router(feedback_reads.routes(student,budget))
app.include_router(feedback_checks.routes(student,budget))
app.include_router(question_flags.routes(student,budget))
app.include_router(learning_impact.routes(teacher,budget))
app.include_router(student_path.routes(student,teacher,budget))
app.include_router(skill_progress.routes(student,teacher,budget))
app.include_router(exam_badges.routes(student,budget))
app.include_router(metrics.routes(student,teacher,budget))
app.include_router(notes.routes(principal,budget))


@app.get('/v1/study-links')
async def published_links(request: Request, who=Depends(principal)):
    """Use one reviewed topic map for the learner and the teacher pickers."""
    await budget(request, who, 'study-links', 45)
    ids = sorted({qid for links in learning_links.LINKS.values() for qid in links})
    rows = await request.app.state.pool.fetch(
        "SELECT id FROM school_questions WHERE id=ANY($1::text[])", ids)
    available = {row['id'] for row in rows}
    return {topic: [dict(question_id=qid,focus=learning_links.FOCUS.get((topic,qid), ''),
                         chapter=learning_links.CHAPTERS[topic])
                    for qid in refs if qid in available]
            for topic,refs in learning_links.LINKS.items()}

@app.get('/health/live')
async def live():
    return {'live':True}

@app.get('/health/ready')
async def ready(request:Request):
    try:
        async with asyncio.timeout(3):
            await asyncio.gather(request.app.state.pool.fetchval('SELECT 1'),request.app.state.redis.ping())
    except Exception:
        return JSONResponse({'ready':False},503)
    return {'ready':True}

@app.get('/')
async def index(request:Request):
    page=ROOT/'web'/'school.html'
    headers={'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff',
        'Referrer-Policy':'no-referrer'}
    if getattr(request.state,'personal_workspace',False) and request.query_params.get('login')!='1':
        html=school_assets.render(page.read_text(encoding='utf8'))
        if getattr(request.state,'park_pilot',False):
            html=html.replace('</head>', '<meta name="park-pilot" content="1">\n</head>', 1)
        if getattr(request.state,'class_examples',False):
            html=html.replace('</head>', '<meta name="class-examples" content="1">\n</head>', 1)
        start=html.index('<form id="student-login">')
        end=html.index('</form>',start)+len('</form>')
        return HTMLResponse(html[:start]+'<p id="personal-entry" role="status">Opening your workspace…</p>'+html[end:],headers=headers)
    return HTMLResponse(school_assets.render(page.read_text(encoding='utf8')),headers=headers)
    
@app.get('/school.js')
async def javascript():
    return FileResponse(ROOT/'web'/'school.js',media_type='text/javascript')

@app.get('/ui/{asset}')
async def ui_asset(asset: str):
    bundle=school_assets.lookup(asset)
    if bundle is not None:
        kind=asset.rsplit('.',1)[1]
        return Response(bundle,media_type='text/css' if kind=='css' else 'text/javascript',
                        headers={'Cache-Control':school_assets.IMMUTABLE})
    types = {
        'tabler.min.css': 'text/css', 'icons.css': 'text/css',
        'tabler-icons.woff2': 'font/woff2', 'workspace.css': 'text/css',
        'navigation.js': 'text/javascript', 'review.js': 'text/javascript', 'review.css': 'text/css',
        'revision.js':'text/javascript', 'revision.css':'text/css', 'studio.css':'text/css',
        'bit-stack.svg':'image/svg+xml',
        'accounts.js':'text/javascript', 'accounts.css':'text/css',
        'materials.js':'text/javascript', 'materials.css':'text/css',
        'practice-sets.js':'text/javascript', 'practice-sets.css':'text/css',
        'attempt-history.js':'text/javascript',
        'homework-editor.js':'text/javascript', 'homework-editor.css':'text/css',
        'feedback-check.js':'text/javascript', 'feedback-check.css':'text/css',
        'flag-review.js':'text/javascript', 'flag-review.css':'text/css',
        'term-help.js':'text/javascript', 'term-help.css':'text/css',
        'class-quest.js':'text/javascript','class-quest.css':'text/css',
        'community.js':'text/javascript', 'community.css':'text/css', 'cards.svg':'image/svg+xml',
        'daily-history.js':'text/javascript', 'daily-history.css':'text/css',
        'daily.js':'text/javascript', 'daily.css':'text/css', 'trail.svg':'image/svg+xml',
        'insights.js':'text/javascript', 'insights.css':'text/css',
        'daily-brief.js':'text/javascript', 'daily-brief.css':'text/css',
        'class-screen.js':'text/javascript', 'class-screen.css':'text/css',
        'study-plan.js':'text/javascript', 'study-plan.css':'text/css', 'summit.svg':'image/svg+xml',
        'study-map.js':'text/javascript', 'study-map.css':'text/css', 'meadow.svg':'image/svg+xml',
        'progress.js':'text/javascript', 'progress.css':'text/css', 'sprout.svg':'image/svg+xml',
        'creator.js':'text/javascript', 'creator.css':'text/css', 'creator.svg':'image/svg+xml',
        'card-trail.js':'text/javascript', 'card-trail.css':'text/css', 'trek.svg':'image/svg+xml',
        'exam-badges.js':'text/javascript', 'exam-badges.css':'text/css', 'medals.svg':'image/svg+xml',
        'today-focus.js':'text/javascript','today-focus.css':'text/css','study-tools.svg':'image/svg+xml',
        'focus.js':'text/javascript','focus.css':'text/css',
        'class-relay.js':'text/javascript','class-relay.css':'text/css','relay.svg':'image/svg+xml',
        'relay-lesson.js':'text/javascript','relay-lesson.css':'text/css',
        'writer-impact.js':'text/javascript','writer-impact.css':'text/css','impact.svg':'image/svg+xml',
        'card-drafts.js':'text/javascript','card-drafts.css':'text/css',
        'resubmit.js':'text/javascript','resubmit.css':'text/css',
        'timed-paper.js':'text/javascript','timed-paper.css':'text/css',
        'timed-feedback.js':'text/javascript','timed-feedback.css':'text/css',
        'paper-drill.js':'text/javascript','paper-drill.css':'text/css',
        'chapter-class.js':'text/javascript','chapter-class.css':'text/css',
        'quick-check.js':'text/javascript','quick-check.css':'text/css',
        'lesson-path.js':'text/javascript','lesson-path.css':'text/css',
        'mobile-nav.js':'text/javascript','mobile-nav.css':'text/css',
        'due-queue.js':'text/javascript','recall.js':'text/javascript','recall.css':'text/css','recall-book.svg':'image/svg+xml',
        'chapter-run.js':'text/javascript','chapter-run.css':'text/css','chapter-flag.svg':'image/svg+xml',
        'network-run.js':'text/javascript','network-run.css':'text/css','signal-hill.svg':'image/svg+xml',
        'mistake-guide.js':'text/javascript','mistake-guide.css':'text/css',
        'peer-checkpoint.js':'text/javascript','peer-checkpoint.css':'text/css','checkpoint.svg':'image/svg+xml',
        'parts.js':'text/javascript', 'parts.css':'text/css',
        'paper-filter.js':'text/javascript','paper-filter.css':'text/css','paper-filter-data.js':'text/javascript',
        'route-titles.js':'text/javascript',
        'mastery-map.js':'text/javascript','mastery-map.css':'text/css',
        'confusable.js':'text/javascript','confusable.css':'text/css',
        'notes.js':'text/javascript','notes.css':'text/css',
        'today-task.js':'text/javascript','today-task.css':'text/css',
        'evidence-signal.js':'text/javascript','evidence-signal.css':'text/css','metrics.js':'text/javascript',
    }
    if asset not in types:
        raise HTTPException(404)
    return FileResponse(ROOT/'web'/'school-ui'/asset, media_type=types[asset])

@app.get('/v1/card-topics')
async def card_topics(request:Request,identity=Depends(principal)):
    import card_prompts
    await budget(request,identity,'card_topics',60)
    return card_prompts.catalog()

@app.get('/v1/session')
async def session(request:Request,identity=Depends(principal)):
    return {'role':identity['role'],'version':app.version,
            **({'session_tag':request.state.session_tag} if getattr(request.state,'session_tag',None) else {}),
            'ai_provider':'OpenAI','ai_key_configured':bool(api_key())}

@app.get('/v1/attempt-events')
async def attempt_events(request:Request,who=Depends(principal)):
    await budget(request,who,'attempt-events',30)
    return request.app.state.updates.subscribe(request,who)

@app.delete('/v1/session')
async def sign_out(request:Request,response:Response,identity=Depends(authenticated)):
    await student_accounts.end_session(request,response)
    if identity['role']=='student' and request.headers.get('authorization'):
        await student_presence.leave(request.app.state.redis,
             student_presence.scope_id(identity['tenant_id'],identity['subject_id']))
    return {'signed_out':True}

@app.get('/v1/questions')
async def questions(request:Request, after:str=Query('',max_length=120),limit:int=Query(25,ge=1,le=100),
                    paper:int|None=Query(None,ge=1,le=4),task_type:str|None=Query(None,max_length=100),
                    identity=Depends(principal)):
    rows=await request.app.state.pool.fetch("""SELECT id,topic,task_type,paper,max_marks,fingerprint FROM school_questions
        WHERE id>$1 AND ($2::smallint IS NULL OR paper=$2) AND ($3::text IS NULL OR task_type=$3)
        ORDER BY id LIMIT $4""",after,paper,task_type,limit+1)
    return {'items':[paper_chapters.public_row(r) for r in rows[:limit]],'next':rows[limit-1]['id'] if len(rows)>limit else None}

@app.get('/v1/questions/{question_id}')
async def question(question_id:str,request:Request,identity=Depends(principal),reading:bool=False):
    row=await request.app.state.pool.fetchrow("""SELECT id,prompt,topic,task_type,max_marks,paper,fingerprint,
        (provenance->'question_image'='true'::jsonb) IS TRUE AS has_image,
        (provenance->'full_bank'='true'::jsonb) IS TRUE AS full_bank
        FROM school_questions WHERE id=$1""",question_id)
    if not row:
        raise HTTPException(404,'Unknown question')
    result = paper_chapters.public_row(row)
    # Preserve the established prompt API. Reading mode sends one representation
    # only, and never includes the teacher rubric or any other question.
    pages = (await asyncio.to_thread(question_pages,question_id,row["fingerprint"],row["max_marks"])
              if reading else None)
    if pages:
        result.pop("prompt")
        result["reading"] = pages
    else:
        fixed=await asyncio.to_thread(release_text,question_id,row["fingerprint"],row["max_marks"])
        if fixed:
            result["prompt"]=fixed["prompt"]
    result['has_image'] = await published_image_available(question_id, row['fingerprint'], result['has_image'], result['full_bank'])
    return result

class StrictBody(BaseModel):
    model_config=ConfigDict(extra='forbid',str_strip_whitespace=True)

class Submission(StrictBody):
    model_config=ConfigDict(str_strip_whitespace=False)
    request_id:UUID
    question_id:str=Field(min_length=1,max_length=120)
    homework_version:str | None=Field(None,pattern=homework_drafts.VERSION)
    answer:str=Field(min_length=1,max_length=12000,repr=False)
    ai_grading_consent:bool=Field(default=False,strict=True)
    practice_only:bool=Field(default=False,strict=True)

    @field_validator('question_id','answer',mode='before')
    @classmethod
    def preserve_homework(cls,value,info):
        if isinstance(value,str):
            if info.field_name=='answer' and info.data.get('homework_version'):
                if not value.strip() or '\x00' in value:
                    raise ValueError('Enter your answer.')
                return value
            return value.strip()
        return value

@app.post('/v1/attempts')
async def submit(body:Submission,request:Request,who=Depends(student)):
    await budget(request,who,'submit',30)
    practice=body.practice_only if 'practice_only' in body.model_fields_set else body.ai_grading_consent
    if body.homework_version is not None and (practice or body.ai_grading_consent):
        raise HTTPException(422,'Send a saved assignment to your teacher only.')
    if body.ai_grading_consent:
        try:
            ensure_exam_answer(body.answer, body.question_id)
            screen_local_names(body.answer,getattr(request.app.state,'local_names',{}).values())
        except SensitiveText:
            raise HTTPException(422,'Remove names and contact details or save this answer privately.') from None
    try:
        # Shared across students, exclusive against followups._lock. Take the
        # submission timestamp after any in-flight assignment has committed.
        query="""WITH guard AS MATERIALIZED (
            SELECT pg_advisory_xact_lock_shared(hashtextextended($2,9618029)),
                   pg_advisory_xact_lock(hashtextextended($2::text||':'||$3::text,9618049))
        ), accepted AS (
            INSERT INTO school_attempts AS a(id,tenant_id,learner_id,request_id,question_id,answer,
                                            ai_grading_consent,practice_only,ai_grading_grant_version,created_at)
            SELECT $1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7 THEN (
                SELECT p.grant_version FROM school_ai_permissions p
                WHERE p.tenant_id=$2 AND p.subject_id=$3 AND p.purpose='grading'
            ) END,clock_timestamp() FROM guard
            ON CONFLICT(tenant_id,learner_id,request_id)
            DO UPDATE SET request_id=a.request_id
            WHERE a.question_id=EXCLUDED.question_id AND a.answer=EXCLUDED.answer
              AND a.practice_only=EXCLUDED.practice_only
              AND a.ai_grading_consent=EXCLUDED.ai_grading_consent RETURNING id
        ), queued AS (
            INSERT INTO school_jobs(attempt_id,state)
            SELECT id,CASE WHEN $8 AND NOT $7 THEN 'complete' ELSE 'pending' END FROM accepted
            ON CONFLICT(attempt_id) DO NOTHING
        ) SELECT id FROM accepted"""
        args=(uuid4(),who['tenant_id'],who['subject_id'],body.request_id,
              body.question_id,body.answer,body.ai_grading_consent,practice)
        state=request.app.state
        if not practice and homework_drafts.relevant(body):
            async with state.pool.acquire() as conn, conn.transaction():
                aid=await homework_drafts.prepare_submit(conn,state,who['tenant_id'],who['subject_id'],body)
                if not aid:
                    aid=await conn.fetchval(query,*args)
                    if not aid:
                        raise HTTPException(409,'Request ID already used for another answer')
        else:
            aid=await state.pool.fetchval(query,*args)
    except asyncpg.ForeignKeyViolationError:
        raise HTTPException(404,'Unknown question') from None
    if not aid:
        raise HTTPException(409,'Request ID already used for another answer')
    return {'attempt_id':aid}

ATTEMPT_VIEW="""SELECT a.id,a.question_id,coalesce(edited.answer,a.answer) AS answer,
    coalesce(edited.revision,0) AS answer_revision,(""" + homework_edits.ELIGIBLE + """) AS can_edit,
    a.created_at,j.state,r.score,r.feedback,r.revision,
    q.max_marks,q.fingerprint,r.part_scores,a.ai_grading_consent,j.tries,a.practice_only,
    (g.grant_version IS NOT NULL) AS current_grant,
    CASE WHEN g.grant_version IS NOT NULL AND a.ai_grading_consent AND j.state='complete'
              AND j.result->>'validation_code'='ok' AND j.result->>'assessor'='openai_responses_rubric_v2'
         THEN j.result->'learner' END AS released_ai,
    j.result->>'failure_kind' AS failure_kind,
    CASE WHEN a.practice_only THEN (
        SELECT t.reply FROM school_turns t JOIN school_ai_permissions p
        ON p.tenant_id=a.tenant_id AND p.subject_id=a.learner_id AND p.purpose='tutor'
           AND p.grant_version=t.self_feedback_grant
        WHERE t.attempt_id=a.id AND t.request_id=a.request_id
    ) END AS self_feedback,
    j.result->>'validation_code' AS validation_code,j.result->>'study_tip' AS study_tip,
    (j.result->>'evidence'=$3) AS legacy_invalid,
    (j.result->>'evidence' IN ('Input requires private teacher review.',
       'External assessment not authorized or already reviewed.')) AS private_only
    FROM school_attempts a JOIN school_jobs j ON j.attempt_id=a.id
    JOIN school_questions q ON q.id=a.question_id
    LEFT JOIN school_ai_permissions g ON g.tenant_id=a.tenant_id AND g.subject_id=a.learner_id
      AND g.purpose='grading' AND g.grant_version=a.ai_grading_grant_version
    LEFT JOIN LATERAL (SELECT revision,score,feedback,part_scores FROM school_reviews WHERE attempt_id=a.id
    ORDER BY revision DESC LIMIT 1) r ON true """ + homework_edits.LATEST

@app.get('/v1/attempts')
async def history(request:Request,who=Depends(student)):
    rows=await request.app.state.pool.fetch(ATTEMPT_VIEW+"""WHERE a.tenant_id=$1 AND a.learner_id=$2
        ORDER BY a.created_at DESC,a.id DESC LIMIT 50""",who['tenant_id'],who['subject_id'], LEGACY_INVALID)
    return await student_attempts(rows)

app.include_router(history_router(student, ATTEMPT_VIEW))
app.include_router(timed_marking.routes(student,budget,ATTEMPT_VIEW))

@app.get('/v1/teacher/queue')
async def queue(request:Request,response:Response,who=Depends(teacher),limit:int=Query(50,ge=1,le=100)):
    import part_marks
    rows=await request.app.state.pool.fetch("""SELECT a.id,a.learner_id,a.question_id,
        coalesce(edited.answer,a.answer) AS answer,coalesce(edited.revision,0) AS answer_revision,
        q.prompt,q.rubric,q.fingerprint,
        s.login_name,NOT a.ai_grading_consent AS teacher_marking,
        q.max_marks,j.state,j.result,count(*) OVER () AS total FROM school_attempts a JOIN school_questions q ON q.id=a.question_id
        LEFT JOIN school_accounts s ON s.tenant_id=a.tenant_id AND s.learner_id=a.learner_id
        JOIN school_jobs j ON j.attempt_id=a.id
        """ + homework_edits.LATEST + """ WHERE a.tenant_id=$1 AND NOT a.practice_only
        AND NOT EXISTS(SELECT 1 FROM school_reviews WHERE attempt_id=a.id)
        ORDER BY a.created_at,a.id LIMIT $2""",who['tenant_id'],limit)
    response.headers['X-Queue-Total'] = str(rows[0]['total'] if rows else 0)
    names=getattr(request.app.state,'local_names',{})
    def present():
        rendered=[]
        corrections={}
        for row in rows:
            qid=row['question_id']
            if qid not in corrections:
                material=(qid,row['fingerprint'],row['max_marks'])
                corrections[qid]={**release_text(*material),'part_limits':part_marks.limits(*material)}
            item={k:v for k,v in row.items() if k not in ('total','result','learner_id','fingerprint','login_name')}
            item.update(corrections[qid])
            label=names.get((who['tenant_id'],row['learner_id'])) or row['login_name']
            if label:
                item['display_name']=label
            item['result']=_stored_json(row['result'])
            rendered.append(item)
        return rendered
    return await asyncio.to_thread(present)

class Review(StrictBody):
    answer_revision:int=Field(default=0,ge=0,le=2_147_483_647,strict=True)
    previous_revision:int=Field(ge=0,strict=True)
    score:int=Field(ge=0,strict=True)
    feedback:str=Field(min_length=1,max_length=3000)
    part_scores:dict[str,StrictInt] | None=None

    @field_validator("part_scores",mode="before")
    @classmethod
    def explicit_parts(cls,value):
        # Reject a blank split and keys which could collapse after trimming.
        # Omitting this field entirely is the whole-question workflow.
        if not isinstance(value,dict) or not value or any(
                not isinstance(k,str) or k.strip()!=k or not k.isascii() or not k.isprintable()
                for k in value):
            raise ValueError("Invalid question parts")
        return value

@app.put('/v1/teacher/reviews/{attempt_id}')
async def review(attempt_id:UUID,body:Review,request:Request,who=Depends(teacher)):
    async with request.app.state.pool.acquire() as conn, conn.transaction(isolation='read_committed'):
        question=await conn.fetchrow("""SELECT q.id,q.fingerprint,q.max_marks,a.learner_id FROM school_attempts a JOIN school_questions q
                ON q.id=a.question_id WHERE a.tenant_id=$1 AND a.id=$2 AND NOT a.practice_only FOR UPDATE OF a""",who['tenant_id'],attempt_id)
        if question is None:
            raise HTTPException(404,'Unknown attempt')
        # An edit can commit while the attempt row is locked. Check again
        # from a fresh statement snapshot after acquiring that same lock.
        answer_revision=await conn.fetchval("""
            SELECT revision FROM school_homework_edits
            WHERE tenant_id=$1 AND learner_id=$2 AND attempt_id=$3 ORDER BY revision DESC LIMIT 1
        """,who["tenant_id"],question["learner_id"],attempt_id)
        if body.answer_revision!=(answer_revision or 0):
            raise HTTPException(409,"The student changed this answer. Review the latest submission before marking.")
        if body.score>question['max_marks']:
            raise HTTPException(422,'Score exceeds question total')
        previous=await conn.fetchrow("""SELECT revision,score,feedback,reviewer,part_scores
            FROM school_reviews WHERE attempt_id=$1 ORDER BY revision DESC LIMIT 1""",attempt_id)
        revision=previous['revision'] if previous else 0
        if revision!=body.previous_revision:
            # A lost acknowledgement can be replayed by the same reviewer.
            if (previous and revision==body.previous_revision+1 and previous['reviewer']==who['subject_id']
                    and previous['score']==body.score and previous['feedback']==body.feedback and
                    _stored_json(previous['part_scores'])==body.part_scores
                    and (not previous['part_scores'] or _stored_json(previous['part_scores']) is not None)):
                return {'revision':revision}
            raise HTTPException(409,'Review changed')
        encoded=None
        if body.part_scores is not None:
            import part_marks
            caps=await asyncio.to_thread(part_marks.limits,question['id'],question['fingerprint'],question['max_marks'])
            scores=part_marks.validated(body.part_scores,caps,body.score)
            if not scores:
                raise HTTPException(422,'Check all part marks, maximum marks and the total. If part marks are unreliable, publish only the overall mark.')
            encoded=json.dumps(scores)
        await conn.execute("""INSERT INTO school_reviews(attempt_id,revision,score,feedback,reviewer,part_scores)
            VALUES($1,$2,$3,$4,$5,$6::jsonb)""",attempt_id,revision+1,body.score,body.feedback,who['subject_id'],encoded)
    return {'revision':revision+1}

from production_tutor import make_tutor_router
app.include_router(make_tutor_router(student,budget))
app.include_router(student_accounts.make_accounts_router(teacher,budget))
app.include_router(make_materials_router(student,teacher,budget))
