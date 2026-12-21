"""Loopback GA contract check using temporary SQL tables and a dedicated Redis DB."""
import argparse
import asyncio
import base64
from contextlib import AsyncExitStack
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4
import wave

import asyncpg
import httpx
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from redis.asyncio import Redis
from websockets.asyncio.client import connect
from websockets.asyncio.server import serve
from websockets.exceptions import InvalidStatus

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import production_voice as voice
import student_presence as presence
from openai_realtime import turn_summary


async def check(browser=False):
    incomplete = turn_summary({"status":"incomplete","status_details":{"reason":"max_output_tokens","private":"ignored"},
        "usage":{"input_tokens":2,"output_tokens":4,"total_tokens":6,"unexpected":"ignored"}})
    assert incomplete == {"type":"turn_ended","status":"incomplete","reason":"max_output_tokens",
                          "usage":{"input_tokens":2,"output_tokens":4,"total_tokens":6}}
    summary = turn_summary({"status":"completed","usage":{
        "input_token_details":{"text_tokens":165,"audio_tokens":20,"private":"ignored"},
        "output_token_details":{"text_tokens":55,"audio_tokens":111,"reasoning_tokens":22,"cached_tokens":-1}}})
    assert summary["usage"] == {
        "input_token_details":{"text_tokens":165,"audio_tokens":20},
        "output_token_details":{"text_tokens":55,"audio_tokens":111,"reasoning_tokens":22}}
    redis_url, pg_url = os.environ["CS_VOICE_TEST_REDIS"], os.environ["CS_VOICE_TEST_POSTGRES"]
    for address in (redis_url,pg_url):
        if urlsplit(address).hostname not in ("localhost","127.0.0.1","::1"):
            raise ValueError("This fixture uses loopback services only")
    if urlsplit(redis_url).path in ("","/","/0"):
        raise ValueError("Use a dedicated nonzero Redis DB")
    tenant = str(uuid4())
    learners = [str(uuid4()) for _ in range(6)]
    tokens = [secrets.token_urlsafe(32) for _ in learners]
    private = ["DO_NOT_SEND",tenant,*learners,*tokens]
    called = 0
    open_peers = 0
    verified_truncation = False
    fake_errors = []
    mode = "events"
    browser_ack = asyncio.Event()
    with wave.open(str(ROOT/"eval_data/voice_network_question.wav"),"rb") as wav:
        wav.setpos(12000)
        pcm = wav.readframes(2400)
    assert len(pcm) == 4800 and any(pcm)

    async def fixture(peer):
        nonlocal called,open_peers,verified_truncation
        called += 1
        open_peers += 1
        answered = False
        input_size = 0
        try:
            await peer.send('{"type":"session.created","session":{"id":"test"}}')
            cfg = json.loads(await peer.recv())
            assert cfg["type"] == "session.update"
            assert cfg["session"]["max_output_tokens"] == 1024
            assert not any(x in json.dumps(cfg) for x in private)
            session = cfg["session"]
            assert session["audio"]["input"]["turn_detection"]["interrupt_response"] is True
            assert session["audio"]["output"]["format"] == {"type":"audio/pcm","rate":24000}
            await peer.send(json.dumps({"type":"session.updated","session":session}))
            async for msg in peer:
                event = json.loads(msg)
                assert not any(x in msg for x in private)
                if event["type"] == "conversation.item.create":
                    assert "Public exercise" in msg
                elif event["type"] == "input_audio_buffer.append":
                    if mode != "events":
                        input_size += len(base64.b64decode(event["audio"],validate=True))
                        if answered or (mode == "load" and input_size < 140000):
                            continue
                        answered = True
                        await peer.send('{"type":"response.created","response":{"id":"q"}}')
                        out = pcm*4 if mode=="browser" else pcm
                        await peer.send(json.dumps({"type":"response.output_audio.delta","response_id":"q",
                            "item_id":"a","content_index":0,"delta":base64.b64encode(out).decode()}))
                        if mode=="browser":
                            await asyncio.sleep(.08)
                            await peer.send('{"type":"input_audio_buffer.speech_started"}')
                        else:
                            await peer.send('{"type":"response.done","response":{"id":"q","status":"completed"}}')
                        continue
                    assert base64.b64decode(event["audio"]) == pcm
                    await peer.send('{"type":"response.created","response":{"id":"r1"}}')
                    delta = {"type":"response.output_audio.delta","response_id":"r1",
                             "item_id":"i1","content_index":0,"delta":event["audio"]}
                    await peer.send(json.dumps(delta))
                    await peer.send('{"type":"input_audio_buffer.speech_started","item_id":"user"}')
                    cut = json.loads(await peer.recv())
                    assert cut == {"type":"conversation.item.truncate","item_id":"i1","content_index":0,"audio_end_ms":10}
                    verified_truncation = True
                    await peer.send(json.dumps(delta))  # late cancelled audio must not play
                    await peer.send('{"type":"response.done","response":{"id":"r1","status":"cancelled"}}')
                    await peer.send('{"type":"response.created","response":{"id":"r2"}}')
                    await peer.send(json.dumps({**delta,"item_id":"i2","response_id":"r2"}))
                    await peer.send('{"type":"response.output_audio.done","item_id":"i2","response_id":"r2"}')
                    await peer.send('{"type":"response.done","response":{"id":"r2","status":"completed"}}')
                elif event["type"]=="conversation.item.truncate" and mode=="browser":
                    assert 0 <= event["audio_end_ms"] < 400 and event["item_id"]=="a"
                    browser_ack.set()
        except Exception as exc:
            fake_errors.append(type(exc).__name__)
        finally:
            open_peers -= 1

    async with AsyncExitStack() as stack:
        db = Redis.from_url(redis_url)
        stack.push_async_callback(db.aclose)
        if await db.exists(voice.SLOTS):
            raise ValueError("The chosen DB has active voice sessions")
        pg = await asyncpg.connect(pg_url)
        stack.push_async_callback(pg.close)
        await pg.execute("""CREATE TEMP TABLE school_tokens (digest bytea,tenant_id text,subject_id text,role text,expires_at timestamptz);
            CREATE TEMP TABLE school_ai_permissions(tenant_id text,subject_id text,purpose text,grant_version uuid DEFAULT gen_random_uuid());""")
        await pg.executemany("INSERT INTO school_tokens VALUES($1,$2,$3,'student',now()+interval '1 hour')",
            [(hashlib.sha256(t.encode()).digest(),tenant,s) for t,s in zip(tokens,learners)])
        await pg.executemany("INSERT INTO school_ai_permissions VALUES($1,$2,'voice')",[(tenant,s) for s in learners])
        lock = asyncio.Lock()
        class Pool:
            async def fetchval(self,*args):
                async with lock:
                    return await pg.fetchval(*args)
        async def identity(request: Request):
            auth = request.headers.get("authorization","")
            if not auth.startswith("Bearer ") or auth[7:] not in tokens:
                raise HTTPException(401)
            subject = learners[tokens.index(auth[7:])]
            request.state.principal = {"tenant_id":tenant,"subject_id":subject,"role":"student"}
            return presence.scope_id(tenant,subject)
        async def question(*_):
            return {"prompt":"Public exercise","max_marks":2,"rubric":"DO_NOT_SEND","learning_evidence":{"name":"DO_NOT_SEND"}}
        app = FastAPI()
        app.state.redis = db
        app.state.pool = Pool()
        app.include_router(voice.make_voice_router(identity,context_loader=question))
        provider = await stack.enter_async_context(serve(fixture,"127.0.0.1",0))
        endpoint = f"ws://127.0.0.1:{provider.sockets[0].getsockname()[1]}"
        stack.enter_context(patch.object(voice,"upstream",lambda _:connect(endpoint,proxy=None,compression=None)))
        stack.enter_context(patch.object(voice,"api_key",return_value="fixture-key"))
        server = uvicorn.Server(uvicorn.Config(app,host="127.0.0.1",port=0,ws="websockets-sansio",
            access_log=False,log_level="error",ws_max_size=4800))
        runner = asyncio.create_task(server.serve())
        while not server.started:
            if runner.done():
                await runner
                raise RuntimeError("API startup failed")
            await asyncio.sleep(.02)
        async def close_server():
            server.should_exit = True
            await runner
        stack.push_async_callback(close_server)
        port = server.servers[0].sockets[0].getsockname()[1]
        client = await stack.enter_async_context(httpx.AsyncClient(trust_env=False))
        async def ticket(i,consent=True):
            return await client.post(f"http://127.0.0.1:{port}/v1/voice/tickets",
                headers={"Authorization":"Bearer "+tokens[i]},json={"question_id":"synthetic","consent":consent})
        def conn(ticket):
            return connect(f"ws://127.0.0.1:{port}/v1/voice/stream",subprotocols=[voice.PROTOCOL,"ticket."+ticket],proxy=None)
        async def deny(ticket,status):
            try:
                async with conn(ticket):
                    raise AssertionError("Expected handshake rejection")
            except InvalidStatus as exc:
                assert exc.response.status_code == status
        try:
            assert (await ticket(0,False)).status_code == 403
            wait = await voice.recovery_seconds(db)
            if wait:
                await asyncio.sleep(wait+.1)
            with patch.object(voice,"api_key",return_value=None):
                assert (await ticket(0)).status_code == 503
            assert not await db.exists(presence.PREFIX+presence.scope_id(tenant,learners[0]))
            unsigned = (await ticket(0)).json()["ticket"]
            assert not await db.zcard(voice.SLOTS)
            await pg.execute("DELETE FROM school_ai_permissions WHERE subject_id=$1",learners[0])
            assert (await ticket(0)).status_code == 403
            await deny(unsigned,403)
            assert called == 0
            await pg.execute("INSERT INTO school_ai_permissions VALUES($1,$2,'voice')",tenant,learners[0])
            calls = []
            for i in range(5):
                r = await ticket(i)
                r.raise_for_status()
                handle = r.json()["ticket"]
                ws = await stack.enter_async_context(conn(handle))
                assert json.loads(await ws.recv())["type"] == "ready"
                calls.append(ws)
            await deny(handle,401)
            await deny((await ticket(0)).json()["ticket"],409)
            sixth = await ticket(5)
            assert sixth.status_code == 200
            await deny(sixth.json()["ticket"],429)
            assert open_peers == await db.zcard(voice.SLOTS) == 5
            ws = calls[0]
            await ws.send(pcm)
            assert json.loads(await ws.recv()) == {"type":"audio_start","turn":1}
            assert await ws.recv() == pcm
            assert json.loads(await ws.recv()) == {"type":"interrupt","turn":1}
            await ws.send('{"type":"played","turn":1,"ms":10}')
            assert json.loads(await ws.recv()) == {"type":"turn_ended","status":"cancelled"}
            assert json.loads(await ws.recv()) == {"type":"audio_start","turn":2}
            assert await ws.recv() == pcm
            assert json.loads(await ws.recv()) == {"type":"turn_complete"}
            # Sign out the fourth caller, then request a fresh ticket. Neither the
            # previous socket nor a previously issued ticket may join the new generation.
            old_ticket = (await ticket(3)).json()["ticket"]
            await presence.leave(db,presence.scope_id(tenant,learners[3]))
            assert (await ticket(3)).status_code == 200
            await deny(old_ticket,403)
            # Revoke and restore approval independently while the fifth socket is alive.
            await pg.execute("DELETE FROM school_ai_permissions WHERE subject_id=$1",learners[4])
            await pg.execute("INSERT INTO school_ai_permissions VALUES($1,$2,'voice')",tenant,learners[4])
            await asyncio.wait_for(asyncio.gather(*(ws.wait_closed() for ws in calls[3:])),15)
            assert calls[3].close_code == calls[4].close_code == 1008
            for ws in calls[:3]:
                await ws.send("stop")
                assert json.loads(await ws.recv()) == {"type":"closed"}
                await ws.wait_closed()
            assert await db.zcard(voice.SLOTS) == 0 and open_peers == 0 and verified_truncation and not fake_errors
            # Run exactly the same synchronized client used in paid acceptance.
            import realtime_voice_live
            mode = "load"
            five = await realtime_voice_live.run(port,tokens[:5])
            assert five["completed"] == five["first_pcm_sample_count"] == 5
            if browser:
                mode = "browser"
                await check_browser(port,tokens[0],browser_ack)
            assert not fake_errors
            return {"upstream":"local Realtime GA event fixture","paid_api_calls":0,"simultaneous_sessions":5,
                "sixth_ticket_http":200,"sixth_stream_http":429,"consent_required":True,"missing_key_http":503,
                "replay_http":401,"duplicate_socket_http":409,"revoked_ticket_http":403,
                "sign_out_close":1008,"stale_ticket_after_sign_out_http":403,
                "active_revocation_close":1008,"heard_audio_truncated_ms":10,"pcm_rate_hz":24000,
                "private_canary_absent":True,"cancelled_audio_discarded":True,"remaining_voice_leases":0,
                "five_client_synthetic_completions":five["completed"],"browser_microphone_and_interrupt_verified":browser}
        finally:
            for s in learners:
                await presence.leave(db,presence.scope_id(tenant,s))


async def check_browser(port,token,barge_in):
    from playwright.async_api import async_playwright, expect
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),headless=True,
            args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--disable-background-networking"])
        context = await browser.new_context(permissions=["microphone"])
        await context.add_init_script("""{
          window.micCalls = 0;
          const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          navigator.mediaDevices.getUserMedia = (...args) => { window.micCalls++; return g(...args); };
        }""")
        page = await context.new_page()
        await page.goto(f"http://127.0.0.1:{port}/v1/voice/")
        await page.locator("#token").fill(token)
        await page.locator("#start").click()
        assert await page.evaluate("window.micCalls") == 0
        await page.locator("#consent").check()
        await page.locator("#start").click()
        await expect(page.locator("#state")).to_have_text("Listening…",timeout=10000)
        await asyncio.wait_for(barge_in.wait(),6)
        assert await page.evaluate("window.micCalls") == 1
        await page.locator("#stop").click()
        await expect(page.locator("#state")).to_have_text("The server closed this voice session.")
        assert not await page.locator("#consent").is_checked()
        await browser.close()


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output",type=Path)
    p.add_argument("--browser",action="store_true",help="Also exercise a Chromium virtual microphone and playback")
    args = p.parse_args()
    raw = json.dumps(asyncio.run(check(args.browser)),indent=2)
    print(raw)
    if args.output:
        args.output.write_text(raw+"\n",encoding="utf-8")
