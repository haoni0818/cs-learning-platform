"""A bounded Responses transport observer, for explicitly authorized synthetic eval runs.
Only numeric usage and duration are retained; no prompts, answers or API keys.
"""
import time
from eval_harness import token_cost,percentile


class ResponsesTutor:
    def __init__(self,model,profile,transport):
        self.model=model
        self.profile=profile
        self.transport=transport

    def respond(self,context,history,message):
        from production_tutor import build_messages
        from openai_responses import response_text
        payload=build_messages(context,context.get('learning_evidence',{}),history,message,
                               self.model,profile=self.profile)
        return response_text(self.transport('/v1/responses',payload),max_chars=4000)

class ObservedTransport:
    def __init__(self,transport,*,max_calls,prices=None):
        if type(max_calls) is not int or not 1<=max_calls<=100:raise ValueError('Explicit 1–100 call limit required')
        self.transport=transport;self.max_calls=max_calls;self.prices=prices;self.rows=[]
    def __call__(self,endpoint,payload):
        if endpoint!='/v1/responses':raise ValueError('Only text Responses requests permitted in this eval')
        if len(self.rows)>=self.max_calls:raise RuntimeError('Evaluation call budget exhausted')
        start=time.monotonic();r=None;ok=False
        try:
            r=self.transport(endpoint,payload);ok=isinstance(r,dict) and r.get('status')=='completed';return r
        finally:
            usage=r.get('usage') if isinstance(r,dict) else None
            self.rows.append({'completed':ok,'elapsed_ms':round((time.monotonic()-start)*1000,3),'cost_usd':token_cost(usage,self.prices)})
    def report(self):
        costs=[r['cost_usd'] for r in self.rows if r['cost_usd'] is not None];times=[r['elapsed_ms'] for r in self.rows if r['completed']]
        return {'calls':len(self.rows),'completed':sum(r['completed'] for r in self.rows),'latency_p50_ms':percentile(times,.5),'latency_p95_ms':percentile(times,.95),'calls_with_cost':len(costs),'estimated_cost_usd':sum(costs) if self.rows and len(costs)==len(self.rows) else None,'known_cost_subtotal_usd':sum(costs) if costs else None,'note':'Estimated from explicit user-supplied rates and returned token counts, not an invoice. Failed calls may still incur costs.'}
