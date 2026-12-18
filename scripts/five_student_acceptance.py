"""End-to-end five-seat run against two local ASGI workers and a local validation DB.

Uses synthetic identities only and requires a dedicated Redis database. API subprocesses
are deliberately started without provider credentials. Realtime and Responses protocol
validation and opt-in live provider validation are separate tests.
"""
import argparse
import asyncio
from contextlib import AsyncExitStack
import json
import os
from pathlib import Path
import socket
import sys
import time
from urllib.parse import urlsplit
from uuid import uuid4

import asyncpg
import httpx
from redis.asyncio import Redis

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from ai_permissions import set_permissions
from production_store import issue_token,migrate
from student_presence import ACTIVE, LIMIT, scope_id, renew

def free_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        return sock.getsockname()[1]

async def stop(process):
    if process.returncode is None:
        process.terminate()
    await process.wait()

async def run():
    db=urlsplit(os.environ['DATABASE_URL'])
    cache_url=urlsplit(os.environ['REDIS_URL'])
    if db.hostname!='127.0.0.1' or not db.path.startswith('/cs_validation') or cache_url.hostname!='127.0.0.1' or cache_url.path in ('','/0','/7'):
        raise ValueError('Use a dedicated loopback validation database and isolated Redis DB')
    env={k:v for k,v in os.environ.items() if k not in ('OPENAI_API_KEY','OPENAI_API_KEY_FILE','SCHOOL_OPENAI_DPAPI_FILE')}
    env['PYTHONDONTWRITEBYTECODE']='1'
    now=time.monotonic()
    async with AsyncExitStack() as stack:
        conn=await asyncpg.connect(os.environ['DATABASE_URL'])
        stack.push_async_callback(conn.close)
        cache=Redis.from_url(os.environ['REDIS_URL'])
        stack.push_async_callback(cache.aclose)
        if await cache.zcount(ACTIVE,time.time()*1000,'+inf'):
            raise RuntimeError('Existing classroom is using this Redis DB')
        await cache.zremrangebyscore(ACTIVE, '-inf', time.time()*1000)
        await migrate(conn)
        tenant=str(uuid4())
        subjects=[str(uuid4()) for _ in range(LIMIT+1)]
        tokens=[await issue_token(conn,tenant,s,'student',1) for s in subjects]
        teacher=await issue_token(conn,tenant,str(uuid4()),'teacher',1)
        for who in subjects:
            await set_permissions(conn,tenant,who,['tutor','voice','grading'])
        urls=[]
        for _ in range(2):
            port=free_port()
            p=await asyncio.create_subprocess_exec(sys.executable,'-m','uvicorn','production_api:app','--port',str(port),
                            '--host','127.0.0.1','--no-access-log','--log-level','warning',cwd=ROOT,env=env)
            stack.push_async_callback(stop,p)
            urls.append('http://127.0.0.1:'+str(port))
        client=await stack.enter_async_context(httpx.AsyncClient(timeout=10,trust_env=False))
        for url in urls:
            async with asyncio.timeout(20):
                while True:
                    try:
                        if (await client.get(url+'/health/ready')).status_code==200:
                            break
                    except httpx.TransportError:
                        pass
                    await asyncio.sleep(.1)
        def call(i,path,method='GET',body=None,worker=0):
            return client.request(method,urls[worker]+path,headers={'Authorization':'Bearer '+tokens[i]},json=body)
        async def teacher_call(path):
            response=await client.get(urls[1]+path,headers={'Authorization':'Bearer '+teacher})
            response.raise_for_status()
            return response.json()
        async def cleanup():
            from student_presence import PREFIX
            for subject in subjects:
                scope = scope_id(tenant, subject)
                await cache.zrem(ACTIVE,scope)
                await cache.delete(PREFIX+scope)
            async with conn.transaction():
                await conn.execute("""DELETE FROM school_jobs WHERE attempt_id IN
                                      (SELECT id FROM school_attempts WHERE tenant_id=$1)""",tenant)
                await conn.execute("DELETE FROM school_attempts WHERE tenant_id=$1",tenant)
                await conn.execute("DELETE FROM school_ai_permissions WHERE tenant_id=$1",tenant)
                await conn.execute("DELETE FROM school_tokens WHERE tenant_id=$1",tenant)
        stack.push_async_callback(cleanup)
        first=await asyncio.gather(*(call(i,'/v1/session',worker=i%2) for i in range(6)))
        admitted=[i for i,r in enumerate(first) if r.status_code==200]
        denied=[i for i,r in enumerate(first) if r.status_code==429]
        assert len(admitted)==5 and len(denied)==1
        assert all(not first[i].json()['ai_key_configured'] for i in admitted)
        assert (await teacher_call('/v1/session'))['role']=='teacher'
        assert await cache.zcard(ACTIVE)==5
        duplicates=await asyncio.gather(*(call(i,'/v1/session',worker=1-i%2) for i in admitted))
        assert all(r.status_code==200 for r in duplicates) and await cache.zcard(ACTIVE)==5
        sample=(await teacher_call('/v1/questions?limit=1'))['items'][0]['id']
        attempts={}
        latencies=[]
        async def practice(index):
            body={'question_id':sample,'request_id':str(uuid4()),'answer':'Synthetic classroom practice answer'}
            for turn in range(10):
                start=time.monotonic()
                resp=await call(index,'/v1/attempts','POST',body,worker=turn%2)
                resp.raise_for_status()
                latencies.append(1000*(time.monotonic()-start))
                aid=resp.json()['attempt_id']
                if index in attempts:
                    assert attempts[index]==aid
                attempts[index]=aid
                rows=(await call(index,'/v1/attempts',worker=1-turn%2)).json()
                assert len(rows)==1 and rows[0]['id']==aid
        await asyncio.gather(*(practice(i) for i in admitted))
        assert len(set(attempts.values()))==5
        ids=await conn.fetchrow("""SELECT count(*) n,count(j.attempt_id) jobs FROM school_attempts a
                                   JOIN school_jobs j ON j.attempt_id=a.id WHERE tenant_id=$1""",tenant)
        assert ids['n']==ids['jobs']==5
        assert (await call(denied[0],'/v1/questions')).status_code==429
        old=admitted[0]
        from student_presence import PREFIX
        generation=(await cache.get(PREFIX+scope_id(tenant,subjects[old]))).decode()
        assert (await call(old,'/v1/session','DELETE')).status_code==200
        assert (await call(denied[0],'/v1/session',worker=1)).status_code==200
        assert not await renew(cache,scope_id(tenant,subjects[old]),generation)
        assert (await call(old,'/v1/session')).status_code==429
        for i in [*admitted[1:],denied[0]]:
            assert (await call(i,'/v1/session','DELETE')).status_code==200
        assert await cache.zcard(ACTIVE)==0
        return dict(api_processes=2,simultaneous_student_logins=6,students_admitted=5,sixth_status=429,
                    teacher_admitted_at_capacity=True,repeat_tabs_share_seat=True,submissions_including_replays=50,
                    durable_attempts=5,durable_jobs=5,cross_student_history_rows=0,
                    submit_p95_ms=round(sorted(latencies)[47],2),released_seat_reassigned=True,
                    stale_voice_generation_rejected=True,final_online=0,openai_network_calls=0,
                    seconds=round(time.monotonic()-now,2))
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    report=asyncio.run(run())
    args.output.write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report))

