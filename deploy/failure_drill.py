"""Local synthetic fault injection helpers for deploy.recovery_drill."""
import asyncio
from contextlib import suppress
import json
import secrets
import socket
from unittest.mock import AsyncMock, Mock, patch

import asyncpg
from fastapi import FastAPI
import httpx
from redis.asyncio import Redis
import uvicorn
from websockets.asyncio.client import connect
from websockets.exceptions import InvalidStatus

from production_store import process_batch
from production_voice import PROTOCOL, make_voice_router
from openai_responses import post_response


async def disconnect_claimed_worker(owner, source, args, worker_role):
    """Only called with freshly created, dedicated recovery-drill resources."""
    key = secrets.randbelow(2**62)
    await owner.execute(f"""CREATE FUNCTION drill_pause() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN PERFORM pg_advisory_xact_lock({key}); RETURN NEW; END $$;
        CREATE TRIGGER drill_wait BEFORE UPDATE OF state ON school_jobs
        FOR EACH ROW WHEN (OLD.state='claimed' AND NEW.state='sending') EXECUTE FUNCTION drill_pause()""")
    await owner.fetchval("SELECT pg_advisory_lock($1)", key)
    worker = await asyncpg.connect(database=source, **args)
    task = None
    try:
        await worker.execute("SET ROLE " + worker_role)
        pid = worker.get_server_pid()
        async def never_send(client, payload):
            raise RuntimeError("Provider called before dispatch commit")
        task = asyncio.create_task(process_batch(worker, transport=never_send))
        # The before-update trigger can run only after the worker has selected and
        # locked the job in its transaction. Wait for that specific backend.
        async with asyncio.timeout(6):
            while not await owner.fetchval("""SELECT EXISTS (SELECT 1 FROM pg_locks
                        WHERE pid=$1 AND locktype='advisory' AND NOT granted)""", pid):
                if task.done():
                    await task
                    raise RuntimeError("Worker passed the injected barrier unexpectedly")
                await asyncio.sleep(.02)
        if not await owner.fetchval("SELECT pg_terminate_backend($1, 2000)", pid):
            raise RuntimeError("Could not disconnect the drill worker")
        try:
            await task
        except (asyncpg.PostgresConnectionError, asyncpg.InterfaceError, asyncpg.AdminShutdownError):
            pass
        else:
            raise RuntimeError("Terminated claim unexpectedly succeeded")
    finally:
        await owner.fetchval("SELECT pg_advisory_unlock($1)", key)
        await worker.close()
        if task is not None:
            await asyncio.gather(task, return_exceptions=True)
        await owner.execute("DROP TRIGGER drill_wait ON school_jobs; DROP FUNCTION drill_pause()")
    pending = await owner.fetchval("SELECT count(*) FROM school_jobs WHERE state='claimed' AND result IS NULL")
    if pending != 1:
        raise RuntimeError("Interrupted claim was partially committed")
    await owner.execute("UPDATE school_jobs SET lease_until=now()-interval '1 second' WHERE state='claimed'")
    calls = 0
    def protocol(request):
        nonlocal calls
        calls += 1
        if str(request.url) != "https://api.openai.com/v1/responses":
            raise RuntimeError("Unexpected grading endpoint")
        body = json.loads(request.content)
        if body["store"] is not False or body["text"]["format"]["type"] != "json_schema":
            raise RuntimeError("Expected strict Responses rubric request")
        result = {"suggested_score":1,"evidence":"Synthetic review","mark_points":[
                  {"criterion":"Synthetic criterion","awarded":1,"quote":"synthetic answer"}]}
        return httpx.Response(200,json={"status":"completed","output":[{"type":"message","role":"assistant",
                              "content":[{"type":"output_text","text":json.dumps(result)}]}]})
    async def send(client,payload):
        return await post_response(client,payload,key="offline-fixture-no-credential")
    await owner.execute("SET ROLE " + worker_role)
    try:
        async with httpx.AsyncClient(transport=httpx.MockTransport(protocol)) as client:
            completed = await process_batch(owner, client=client, transport=send)
            replayed = await process_batch(owner, client=client, transport=send)
    finally:
        await owner.execute("RESET ROLE")
    if (completed, replayed) != (1, 0):
        raise RuntimeError("Replacement worker did not commit exactly one job")
    if calls != 1:
        raise RuntimeError("Unexpected number of Responses protocol calls")
    return {"claimed_after_disconnect": pending, "replacement_completed": completed,
            "next_poll_completed": replayed, "synthetic_protocol_calls": calls}


async def voice_without_redis():
    async def synthetic_identity():
        return "isolated-drill"

    # Simulate an authorized login with Redis lost after API startup. The
    # provider factory is instrumented and cannot reach any network endpoint.
    with socket.socket() as failed, socket.socket() as api_sock:
        failed.bind(("127.0.0.1", 0))
        api_sock.bind(("127.0.0.1", 0))
        api_sock.listen(16)
        host = "127.0.0.1:" + str(api_sock.getsockname()[1])
        cache = Redis(host="127.0.0.1", port=failed.getsockname()[1], socket_connect_timeout=.2)
        app = FastAPI()
        app.state.redis = cache
        app.include_router(make_voice_router(synthetic_identity))
        upstream = Mock(side_effect=AssertionError("Unexpected upstream OpenAI connection"))
        server = uvicorn.Server(uvicorn.Config(app, lifespan="off", ws="websockets", ws_max_size=4800,
                                               ws_max_queue=8, access_log=False, log_level="critical"))
        with patch("production_voice.api_key",return_value="offline-fixture-no-credential"), \
             patch("production_voice.require_openai_access",new=AsyncMock()), \
             patch("production_voice.upstream",new=upstream):
            task = asyncio.create_task(server.serve(sockets=[api_sock]))
            try:
                async with asyncio.timeout(5):
                    while not server.started:
                        if task.done():
                            await task
                            raise RuntimeError("Drill voice server stopped early")
                        await asyncio.sleep(.02)
                async with httpx.AsyncClient(trust_env=False, timeout=5) as client:
                    resp = await client.post(f"http://{host}/v1/voice/tickets", json={"consent":True})
                if resp.status_code != 503:
                    raise RuntimeError("Ticket admission did not return 503")
                protocols = [PROTOCOL, "ticket." + secrets.token_urlsafe(32)]
                try:
                    async with connect(f"ws://{host}/v1/voice/stream", subprotocols=protocols, proxy=None,
                                       open_timeout=5):
                        raise RuntimeError("WebSocket unexpectedly admitted")
                except InvalidStatus as exc:
                    status = exc.response.status_code
                if status != 503 or upstream.call_count:
                    raise RuntimeError("Redis outage did not fail closed")
                return {"ticket_http_status":resp.status_code,"websocket_http_status":status,
                        "upstream_openai_calls":upstream.call_count}
            finally:
                server.should_exit = True
                with suppress(OSError):
                    await task
                await cache.aclose()
