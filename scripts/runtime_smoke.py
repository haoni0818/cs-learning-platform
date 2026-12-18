"""Deterministic synthetic concurrency smoke, no network/model calls.
Metrics measure a fake 120 ms provider, NOT actual OpenAI or classroom capacity.
Run: python scripts/runtime_smoke.py --output eval_data/runtime_smoke_v013.json
"""
import argparse, hashlib, json, sys, time, threading
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from agent_runtime import AgentRuntime,GatewayError

def run():
    r=AgentRuntime(queue_timeout=2)
    gate=threading.Barrier(3);release=threading.Event();started=threading.Event()
    def held():
        gate.wait(timeout=2);started.set()
        if not release.wait(2):raise RuntimeError('Test gate timed out')
        time.sleep(.12);return 'ok',None
    def fake():time.sleep(.12);return 'ok',None
    begin=time.monotonic()
    with ThreadPoolExecutor(max_workers=12) as pool:
        active=[pool.submit(r.run,'text',f'fake-{i}',1000,held) for i in range(3)]
        try:
            if not started.wait(2):raise RuntimeError('Three text slots did not fill')
            waiting=[pool.submit(r.run,'text',f'fake-{i}',1000,fake) for i in range(3,9)]
            deadline=time.monotonic()+2
            while r.report()['lanes']['text']['waiting']!=6 and time.monotonic()<deadline:time.sleep(.005)
            if r.report()['lanes']['text']['waiting']!=6:raise RuntimeError('Six text queue slots did not fill')
            rejected=False
            try:r.run('text','overflow',1000,fake)
            except GatewayError as e:rejected='queue full' in str(e)
            voice=pool.submit(r.run,'live','fake-voice',1000,fake)
            voice_completed_while_text_held=voice.result(1)=='ok' and r.report()['lanes']['text']['active']==3 and not any(f.done() for f in active)
        finally:release.set()
        completed=sum(f.result(3)=='ok' for f in active+waiting)
    report=r.report()
    checks={'nine_text_completed':completed==9,'text_concurrency_capped_at_three':report['lanes']['text']['peak_active']==3,'overflow_rejected':rejected,'live_start_completed_during_text_saturation':voice_completed_while_text_held,'no_usage_invented':all(v['estimated_cost_usd'] is None for v in report['lanes'].values())}
    return {'scope':'synthetic_fake_transport_no_api_calls','simulated_provider_delay_ms':120,'elapsed_ms':round((time.monotonic()-begin)*1000,3),'checks':checks,'metrics':report,'runtime_source_sha256':hashlib.sha256((ROOT/'agent_runtime.py').read_bytes()).hexdigest(),'note':'Local fake-provider concurrency only. Not actual latency, throughput, usage or cost.'}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--output',required=True);a=p.parse_args();report=run()
    with open(a.output,'x',encoding='utf8') as f:json.dump(report,f,indent=2)
    print(json.dumps(report['checks'],indent=2))
    if not all(report['checks'].values()):sys.exit(1)
