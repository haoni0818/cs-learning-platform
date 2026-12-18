"""One to five synchronized opt-in OpenAI Realtime turns using fixed synthetic audio."""
import argparse
import asyncio
from collections import Counter
from contextlib import AsyncExitStack
import json
import math
from pathlib import Path
import sys
import time
from urllib.parse import urlsplit
import wave

import httpx
from websockets.asyncio.client import connect
from websockets.exceptions import WebSocketException


def synthetic_sample():
    fixture = Path(__file__).resolve().parents[1] / "eval_data" / "voice_network_question.wav"
    with wave.open(str(fixture),"rb") as wav:
        assert (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) == (1,2,24000)
        pcm = wav.readframes(wav.getnframes()).rstrip(b"\x00")
    pcm += bytes(len(pcm)%2)
    samples = pcm + bytes(72000)
    return samples + bytes((-len(samples))%1920), len(pcm)


async def turn(ws, samples, voiced_bytes, start):
    last_sample = None
    first = None
    total = 0
    async def microphone():
        nonlocal last_sample
        for pos in range(0,len(samples),1920):
            frame = samples[pos:pos+1920]
            await asyncio.sleep(max(0,start+(pos+len(frame))/48000-time.monotonic()))
            await ws.send(frame)
            if pos < voiced_bytes <= pos+len(frame):
                last_sample = time.monotonic() - (pos+len(frame)-voiced_bytes)/48000
    sender = asyncio.create_task(microphone())
    outcome = "no_audio"
    terminal = {}
    try:
        async with asyncio.timeout(32):
            while True:
                packet = await ws.recv()
                if isinstance(packet,bytes):
                    total += len(packet)
                    if first is None and any(packet):
                        first = time.monotonic()
                    continue
                event = json.loads(packet)
                if event.get("type") in ("turn_complete","turn_ended"):
                    terminal = {k:event[k] for k in ("reason","usage") if k in event}
                if event["type"] == "interrupt":
                    await ws.send(json.dumps({"type":"played","turn":event["turn"],"ms":0}))
                elif event["type"] == "turn_complete":
                    outcome = "completed" if first is not None else "no_audio"
                    break
                elif event["type"] == "turn_ended":
                    outcome = event["status"]
                    break
        await ws.send("stop")
        if json.loads(await asyncio.wait_for(ws.recv(),6)) != {"type":"closed"}:
            outcome = "close_unconfirmed"
    except TimeoutError:
        outcome = "timeout"
    except (OSError,WebSocketException,ValueError):
        outcome = "disconnected"
    finally:
        sender.cancel()
        await asyncio.gather(sender,return_exceptions=True)
    elapsed = None
    if first is not None and last_sample is not None:
        elapsed = round((first-last_sample)*1000,2)
        if elapsed < 0:
            outcome = "response_started_during_input"
    return {"outcome":outcome,"nonzero_output":first is not None,
            "pcm_bytes":total,"last_input_sample_to_first_nonzero_pcm_ms":elapsed,**terminal}


async def run(port,tokens):
    samples,voiced = synthetic_sample()
    async with AsyncExitStack() as stack:
        client = await stack.enter_async_context(httpx.AsyncClient(trust_env=False,follow_redirects=False,timeout=10))
        async def open_session(token):
            try:
                ticket = await client.post(f"http://127.0.0.1:{port}/v1/voice/tickets",
                    headers={"Authorization":"Bearer "+token},json={"consent":True})
                if ticket.status_code != 200:
                    return None, {"outcome":f"ticket_http_{ticket.status_code}"}
                info = ticket.json()
                ws = await stack.enter_async_context(connect(f"ws://127.0.0.1:{port}/v1/voice/stream",
                    proxy=None, compression=None,subprotocols=[info["protocol"],"ticket."+info["ticket"]]))
                if json.loads(await asyncio.wait_for(ws.recv(),20)).get("type") != "ready":
                    return None, {"outcome":"not_ready"}
                return ws, None
            except (OSError,TimeoutError,httpx.HTTPError,WebSocketException,ValueError):
                return None, {"outcome":"handshake_failed"}
        opened = await asyncio.gather(*(open_session(token) for token in tokens))
        ready = [ws for ws,_ in opened if ws is not None]
        start = time.monotonic() + .15
        turns = await asyncio.gather(*(turn(ws,samples,voiced,start) for ws in ready))
        results = list(turns)+[failure for _,failure in opened if failure]
    timings = sorted(r["last_input_sample_to_first_nonzero_pcm_ms"] for r in turns
        if r["last_input_sample_to_first_nonzero_pcm_ms"] is not None and r["last_input_sample_to_first_nonzero_pcm_ms"] >= 0)
    complete = sum(r["outcome"]=="completed" for r in results)
    return {"requested":len(tokens),"upstream_ready":len(ready),"completed":complete,
        "success_rate":complete/len(tokens),"outcomes":dict(Counter(r["outcome"] for r in results)),
        "first_pcm_sample_count":len(timings),"first_pcm_p95_ms":timings[math.ceil(.95*len(timings))-1] if timings else None,
        "turns":results,"measurement":"loopback client receive time; excludes physical speaker and campus network"}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--api-url",required=True)
    p.add_argument("--sessions",type=int,choices=range(1,6),default=1)
    p.add_argument("--send-synthetic-to-openai",action="store_true",required=True)
    p.add_argument("--output",type=Path)
    args = p.parse_args()
    url = urlsplit(args.api_url)
    if url.scheme != "http" or url.hostname != "127.0.0.1" or not url.port or url.path not in ("","/"):
        p.error("Run against an isolated loopback school API")
    tokens = [line.strip() for line in sys.stdin if line.strip()]
    if len(tokens) != args.sessions or len(set(tokens)) != args.sessions or any(len(t)!=43 for t in tokens):
        p.error("Supply one distinct synthetic student bearer per requested session on stdin, one per line")
    report = asyncio.run(run(url.port,tokens))
    data = json.dumps(report,indent=2)
    print(data)
    if args.output:
        args.output.write_text(data+"\n",encoding="utf-8")
    raise SystemExit(0 if report["completed"]==args.sessions else 2)
