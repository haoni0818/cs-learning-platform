"""OpenAI Realtime audio transport and Redis-backed session ownership."""
from __future__ import annotations

import asyncio
import hashlib
import json
import re
import secrets
import time
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request, WebSocket
from asyncpg import PostgresError
from fastapi.responses import FileResponse, JSONResponse, HTMLResponse
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from redis.exceptions import RedisError
from starlette.websockets import WebSocketDisconnect
from websockets.exceptions import WebSocketException

from ai_permissions import require_openai_access
from openai_settings import api_key
from openai_realtime import VoiceError, duplex, initialize, upstream
import student_presence

PREFIX = "cs:{voice-v023}:"
SLOTS = PREFIX + "active"
EPOCH = PREFIX + "epoch"
LEASE_MS = 30000
RECOVERY_MS = LEASE_MS + 5000
MAX_SESSIONS = 5
TICKET_TTL = 30
PROTOCOL = "cs.voice.v2"
WEB = Path(__file__).resolve().parent / "web"

# All keys in a script share a Redis Cluster hash slot. Redis time establishes
# lease expiry across workers with different clocks. A new owner always has a
# different token, so a departing worker cannot release its replacement.
ISSUE = """
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], 60) end
if count > 12 then return 0 end
redis.call('SET', KEYS[2], ARGV[1], 'EX', ARGV[2])
return 1
"""
CONSUME = """
local ticket = redis.call('GET', KEYS[1])
redis.call('DEL', KEYS[1])
return ticket
"""
CLOCK = """
redis.replicate_commands()
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
"""
EPOCH_FUNCTION = """
local function warmup(key, guard)
    local started = redis.call('GET', key)
    if not started then
        redis.call('SET', key, now)
        return guard
    end
    return math.max(0, tonumber(started) + guard - now)
end
"""
WARMUP = CLOCK + EPOCH_FUNCTION + "return warmup(KEYS[1], tonumber(ARGV[1]))"
ADMIT = CLOCK + EPOCH_FUNCTION + """
if warmup(KEYS[3], tonumber(ARGV[4])) > 0 then return -2 end
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
if redis.call('EXISTS', KEYS[2]) == 1 then return -1 end
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then return 0 end
redis.call('PSETEX', KEYS[2], ARGV[3], ARGV[1])
redis.call('ZADD', KEYS[1], now + tonumber(ARGV[3]), ARGV[1])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return 1
"""
RENEW = CLOCK + """
local deadline = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not deadline or tonumber(deadline) <= now or redis.call('GET', KEYS[2]) ~= ARGV[1] then return 0 end
redis.call('PEXPIRE', KEYS[2], ARGV[2])
redis.call('ZADD', KEYS[1], now + tonumber(ARGV[2]), ARGV[1])
redis.call('PEXPIRE', KEYS[1], ARGV[2])
return 1
"""
RELEASE = """
redis.call('ZREM', KEYS[1], ARGV[1])
if redis.call('GET', KEYS[2]) == ARGV[1] then redis.call('DEL', KEYS[2]) end
return 1
"""


class VoiceInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    consent: StrictBool = False
    question_id: str | None = Field(default=None, min_length=1, max_length=160)


def ticket_key(ticket):
    return PREFIX + "ticket:" + hashlib.sha256(ticket.encode()).hexdigest()


def question_snapshot(record):
    context = {"prompt": record["prompt"][:2400]}
    if type(record.get("max_marks")) is int:
        context["max_marks"] = record["max_marks"]
    return context


class Lease:
    def __init__(self, redis, pool, ticket):
        self.pool = pool
        self.ticket = ticket
        self.redis = redis
        self.owner_key = PREFIX + "owner:" + ticket["owner"]
        self.session = secrets.token_hex(24)
        self.until = 0.0

    async def acquire(self):
        before = time.monotonic()
        result = await asyncio.wait_for(self.redis.eval(
            ADMIT, 3, SLOTS, self.owner_key, EPOCH, self.session, MAX_SESSIONS, LEASE_MS, RECOVERY_MS
        ), 2)
        if result == 1:
            self.until = before + LEASE_MS / 1000
        return result

    def check(self):
        if time.monotonic() >= self.until:
            raise VoiceError(1013)

    async def authorized(self):
        async with asyncio.timeout(3):
            valid = await self.pool.fetchval("""SELECT 1 FROM school_tokens t
                JOIN school_ai_permissions p USING(tenant_id,subject_id)
                WHERE t.digest=$1 AND t.tenant_id=$2 AND t.subject_id=$3 AND t.role='student'
                  AND t.expires_at>now() AND p.purpose='voice' AND p.grant_version::text=$4""",
                bytes.fromhex(self.ticket["token_digest"]),self.ticket["tenant"],self.ticket["subject"],
                self.ticket["grant_version"])
            return bool(valid) and await student_presence.renew(
                self.redis,self.ticket["owner"],self.ticket["generation"])

    async def heartbeat(self):
        while True:
            await asyncio.sleep(LEASE_MS / 3000)
            self.check()
            if not await self.authorized():
                raise VoiceError(1008)
            before = time.monotonic()
            renewed = await asyncio.wait_for(self.redis.eval(
                RENEW, 2, SLOTS, self.owner_key, self.session, LEASE_MS
            ), 2)
            if not renewed:
                raise VoiceError(1013)
            self.until = before + LEASE_MS / 1000

    async def release(self):
        await asyncio.wait_for(self.redis.eval(RELEASE, 2, SLOTS, self.owner_key, self.session), 2)


async def recovery_seconds(redis):
    millis = await asyncio.wait_for(redis.eval(WARMUP, 1, EPOCH, RECOVERY_MS), 2)
    return (millis + 999) // 1000


def make_voice_router(student_dependency, *, context_loader=None):
    @asynccontextmanager
    async def startup(app):
        await recovery_seconds(app.state.redis)
        yield

    router = APIRouter(prefix="/v1/voice", tags=["voice"], lifespan=startup)

    @router.get("/", include_in_schema=False)
    async def voice_page(request: Request):
        page = WEB / "school-voice.html"
        headers = {
            "Content-Security-Policy": (
                "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; "
                "connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
            ),
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
        }
        if getattr(request.state, "personal_workspace", False):
            html = page.read_text(encoding="utf8").replace("<body>", "<body data-personal>")
            return HTMLResponse(html.replace('<p>\n          <label class="form-label" for="token">',
                '<p hidden>\n          <label class="form-label" for="token">'), headers=headers)
        return FileResponse(page, headers=headers)

    @router.get("/school-voice.css", include_in_schema=False)
    async def voice_styles():
        return FileResponse(WEB / "school-voice.css", media_type="text/css")

    @router.get("/client.js", include_in_schema=False)
    async def voice_client():
        return FileResponse(WEB / "school-voice.js", media_type="application/javascript")

    @router.get("/pcm.js", include_in_schema=False)
    async def audio_worklet():
        return FileResponse(WEB / "school-pcm.js", media_type="application/javascript")

    @router.post("/tickets")
    async def create_ticket(request: Request, body: VoiceInput | None = None, actor: str = Depends(student_dependency)):
        if not body or not body.consent:
            raise HTTPException(403, "Explicit OpenAI voice consent required")
        grant = await require_openai_access(request, actor, "voice")
        if not api_key():
            raise HTTPException(503, "OpenAI Realtime is not configured")
        try:
            wait = await recovery_seconds(request.app.state.redis)
        except (RedisError, TimeoutError):
            raise HTTPException(503, "Voice admission unavailable") from None
        if wait:
            raise HTTPException(503, "Voice admission warming", headers={"Retry-After": str(wait)})
        context = {}
        if body and body.question_id:
            if not context_loader:
                raise HTTPException(503, "Voice question context unavailable")
            record = await context_loader(request, actor, body.question_id)
            context = question_snapshot(record)
        subject = actor
        ticket = secrets.token_urlsafe(32)
        identity = request.state.principal
        try:
            # Only a consented, authorised call needs a revocable generation.
            # Neither the generation nor a ticket reserves a WebSocket slot.
            redis = request.app.state.redis
            async with asyncio.timeout(2):
                generation = await student_presence.claim(redis, subject)
                value = json.dumps({"owner":subject,"generation":generation,
                    "tenant":identity["tenant_id"],"subject":identity["subject_id"],
                    "token_digest":hashlib.sha256(request.headers["authorization"][7:].encode()).hexdigest(),
                    "grant_version":grant,"context":context}, ensure_ascii=False)
                issued = await redis.eval(
                    ISSUE, 2, PREFIX + "issue:" + subject, ticket_key(ticket), value, TICKET_TTL)
        except (RedisError, TimeoutError):
            raise HTTPException(503, "Voice admission unavailable") from None
        if not issued:
            raise HTTPException(429, "Voice ticket rate exceeded", headers={"Retry-After": "60"})
        return JSONResponse({"ticket": ticket, "expires_in": TICKET_TTL, "protocol": PROTOCOL},
                            headers={"Cache-Control": "no-store"})

    async def deny(ws, status, detail, headers=None):
        if "websocket.http.response" in ws.scope.get("extensions", {}):
            await ws.send_denial_response(JSONResponse({"detail": detail}, status_code=status, headers=headers))
        else:
            await ws.close(1008)

    @router.websocket("/stream")
    async def voice_stream(ws: WebSocket):
        offered = ws.scope["subprotocols"]
        origin = ws.headers.get("origin")
        if origin:
            try:
                parsed = urlsplit(origin)
            except ValueError:
                return await deny(ws, 403, "Origin denied")
            if parsed.scheme not in ("https", "http") or parsed.netloc != ws.headers.get("host"):
                return await deny(ws, 403, "Origin denied")
        if (len(offered) != 2 or offered[0] != PROTOCOL or not
                re.fullmatch(r"ticket\.[A-Za-z0-9_-]{43}", offered[1])):
            return await deny(ws, 401, "Voice ticket required")
        key = api_key()
        if not key:
            return await deny(ws, 503, "OpenAI Realtime is not configured")
        redis = ws.app.state.redis
        lease = None
        accepted = False
        code = 1000
        try:
            wait = await recovery_seconds(redis)
            if wait:
                return await deny(ws, 503, "Voice admission warming", {"Retry-After": str(wait)})
            raw = await asyncio.wait_for(redis.eval(CONSUME, 1, ticket_key(offered[1][7:])), 2)
            if raw is None:
                return await deny(ws, 401, "Voice ticket expired or used")
            data = json.loads(raw)
            lease = Lease(redis, ws.app.state.pool, data)
            if not await lease.authorized():
                return await deny(ws, 403, "Student session expired")
            admitted = await lease.acquire()
            if admitted == -2:
                return await deny(ws, 503, "Voice admission warming", {"Retry-After": str(RECOVERY_MS//1000)})
            if admitted != 1:
                return await deny(ws, 409 if admitted == -1 else 429, "Voice session unavailable")
            await ws.accept(subprotocol=PROTOCOL)
            accepted = True
            async with upstream(key) as peer:
                await initialize(peer,data["context"])
                lease.check()
                await ws.send_json({"type":"ready","sample_rate":24000})
                stopped = await duplex(ws,peer,lease)
            if stopped:
                await ws.send_json({"type":"closed"})
        except VoiceError as exc:
            code = exc.code
        except (RedisError, PostgresError, TimeoutError, ConnectionError):
            code = 1013
            if not accepted:
                return await deny(ws, 503, "Voice admission unavailable")
        except (OSError, ValueError, TypeError, KeyError, AttributeError, RecursionError, WebSocketException, WebSocketDisconnect):
            code = 1011
            if not accepted:
                # e.g. a corrupt ticket payload: answer the handshake with a
                # denial instead of leaving the client hanging unaccepted.
                with suppress(RuntimeError, OSError, WebSocketDisconnect):
                    return await deny(ws, 401, "Voice ticket invalid")
        finally:
            if lease:
                with suppress(RedisError, TimeoutError):
                    await lease.release()
            if accepted:
                with suppress(RuntimeError, WebSocketDisconnect, OSError):
                    await ws.close(code=code)

    return router
