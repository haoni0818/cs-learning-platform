"""Committed job/review notifications. The event stream contains no classroom data."""
import asyncio
from collections import defaultdict
from contextlib import asynccontextmanager, suppress
import hashlib
import time

import asyncpg
from fastapi import HTTPException
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask

import student_presence


SCHEMA = """
CREATE FUNCTION school_attempt_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    class_key text;
    student_key text;
BEGIN
    SELECT encode(sha256(convert_to(tenant_id, 'UTF8')), 'hex'),
           encode(sha256(convert_to(tenant_id || '/' || learner_id, 'UTF8')), 'hex')
    INTO class_key, student_key FROM school_attempts WHERE id=NEW.attempt_id;
    IF FOUND THEN
        PERFORM pg_notify('school_attempt_changed', class_key || ':' || student_key);
    END IF;
    RETURN NULL;
END
$$;
CREATE TRIGGER school_job_changed AFTER INSERT OR UPDATE OF state ON school_jobs
    FOR EACH ROW EXECUTE FUNCTION school_attempt_changed();
CREATE TRIGGER school_review_changed AFTER INSERT ON school_reviews
    FOR EACH ROW EXECUTE FUNCTION school_attempt_changed();
"""


class _Pulse(asyncio.Event):
    def __init__(self):
        super().__init__()
        self.sync=False
        self.club=False
        self.daily=False
        self.started=False
        self.reserved=time.monotonic()


class AttemptUpdates:
    """One LISTEN connection per API process. Coalesce changes while a reader is busy."""
    def __init__(self, dsn):
        self.dsn = dsn
        self.watchers = defaultdict(set)
        self.online = False

    def changed(self, conn, pid, channel, payload):
        if not isinstance(payload, str):
            return
        if channel == 'school_daily_changed':
            # Keep teacher subscriptions in a separate namespace. A tenant
            # hash may also be a student's tenant/subject scope hash.
            for event in self.watchers.get((channel, payload), ()):
                event.daily=True
                event.set()
            return
        for key in payload.split(':', 1):
            for event in self.watchers.get(key, ()):
                if channel=='school_community_changed':
                    event.club=True
                else:
                    event.sync=True
                event.set()

    async def listen(self):
        while True:
            conn = None
            lost = asyncio.Event()
            try:
                conn = await asyncpg.connect(self.dsn, timeout=5, command_timeout=6)
                conn.add_termination_listener(lambda _: lost.set())
                await conn.add_listener('school_attempt_changed', self.changed)
                await conn.add_listener('school_community_changed', self.changed)
                await conn.add_listener('school_daily_changed', self.changed)
                self.online = True
                while not lost.is_set():
                    try:
                        await asyncio.wait_for(lost.wait(), 30)
                    except TimeoutError:
                        await conn.fetchval('SELECT 1')
            except (asyncpg.PostgresError, asyncpg.InterfaceError, OSError, TimeoutError):
                pass
            finally:
                self.online = False
                for events in self.watchers.values():
                    for event in events:
                        event.set()
                if conn:
                    # A terminate failure must not kill the reconnect
                    # loop and leave live updates down until restart.
                    with suppress(Exception):
                        conn.terminate()
            await asyncio.sleep(2)

    @asynccontextmanager
    async def running(self):
        task = asyncio.create_task(self.listen())
        try:
            yield
        finally:
            task.cancel()
            # Retrieve any stale listen() failure here so it cannot
            # mask the lifespan error during shutdown.
            with suppress(asyncio.CancelledError, Exception):
                await task

    def subscribe(self, request, who):
        if not self.online:
            raise HTTPException(503, 'Restoring live updates')
        class_key = hashlib.sha256(who['tenant_id'].encode()).hexdigest()
        learner = who['role'] == 'student'
        if learner:
            key = student_presence.scope_id(who['tenant_id'], who['subject_id'])
        else:
            key = class_key
        # A reservation whose stream never started (response-start
        # failure or cancellation can bypass cleanup) must not hold a
        # slot forever; live streams mark themselves started.
        now = time.monotonic()
        for scope, signals in list(self.watchers.items()):
            for stale in [s for s in signals
                          if not s.started and now - s.reserved > 30]:
                signals.discard(stale)
            if not signals:
                self.watchers.pop(scope, None)
        if len(self.watchers.get(key, ())) >= 16:
            raise HTTPException(429, 'Too many open live windows for this user or class.')
        # The shared class-community scope also needs a bound: the
        # per-user cap alone lets it grow without limit as more
        # students join, and every community notify walks the set.
        if len(self.watchers.get('c' + class_key, ())) >= 4096:
            raise HTTPException(429, 'Too many open live windows for this user or class.')
        authorization=request.headers.get('authorization','')
        digest = hashlib.sha256(authorization[7:].encode()).digest() if authorization else None

        async def valid():
            # Headers are already sent when this runs; a session/DB
            # failure must close the stream cleanly, not abort it.
            try:
                state = request.app.state
                if digest is None:
                    from student_accounts import session_principal
                    fresh=await session_principal(request)
                    return bool(fresh and fresh['tenant_id']==who['tenant_id'] and fresh['subject_id']==who['subject_id'])
                return await state.pool.fetchval(
                    'SELECT 1 FROM school_tokens WHERE digest=$1 AND expires_at>now()', digest)
            except (HTTPException, asyncpg.PostgresError,
                    asyncpg.InterfaceError, OSError, TimeoutError):
                return False

        # Reserve the slot synchronously: registering inside events()
        # let concurrent subscribers all pass the 16-stream check
        # before any generator started iterating.
        signal = _Pulse()
        scopes = [key, 'c'+class_key]
        if who['role'] == 'teacher':
            scopes.append(('school_daily_changed', class_key))
        for scope in scopes:
            self.watchers[scope].add(signal)

        # Starlette runs synchronous background callbacks in a worker thread.
        # Keep registry checks and mutations on the same loop as subscribe().
        async def release():
            for scope in scopes:
                signals = self.watchers.get(scope)
                if signals is None:
                    continue
                signals.discard(signal)
                if not signals:
                    self.watchers.pop(scope, None)

        async def events():
            # Another request may have reclaimed this slot while the response
            # headers were in flight. End the stream so the client reconnects.
            if signal not in self.watchers.get(key, ()):
                return
            signal.started = True
            try:
                # Subscribe before the snapshot. A commit during the read sets the signal again.
                yield b'data: sync\n\n'
                while self.online:
                    try:
                        await asyncio.wait_for(signal.wait(), 15)
                    except TimeoutError:
                        pass
                    if not self.online or not await valid():
                        return
                    if signal.is_set():
                        sync,club,daily=signal.sync,signal.club,signal.daily
                        signal.sync=signal.club=signal.daily=False
                        signal.clear()
                        if sync:
                            yield b'data: sync\n\n'
                        if club:
                            yield b'data: club\n\n'
                        if daily:
                            yield b'data: daily\n\n'
                    else:
                        yield b': keepalive\n\n'
            finally:
                await release()

        # Background release covers a response that is never iterated
        # (client gone before the first chunk); release() is idempotent.
        return StreamingResponse(events(), media_type='text/event-stream',
                                 headers={'X-Accel-Buffering': 'no'},
                                 background=BackgroundTask(release))
