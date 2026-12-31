"""Process-local admission, bounded context and content-free telemetry.
No live API is used by default. Byte budgets are not tokenizer or billing quotas.
"""
from __future__ import annotations
import json, math, sys, time, threading
from collections import Counter, deque
from dataclasses import dataclass

class GatewayError(ValueError):
    pass

class RateRejected(GatewayError):
    """Only a definite provider HTTP 429; not a timeout or unknown outcome."""
    def __init__(self, retry_after=None):
        super().__init__('Provider rate limit; retry later')
        self.retry_after=retry_after

@dataclass(frozen=True)
class Lane:
    concurrent:int
    waiting:int
    per_scope_calls:int
    global_calls:int
    per_scope_units:int
    global_units:int
    def __post_init__(self):
        if any(type(x) is not int or x<=0 for x in (self.concurrent,self.waiting,self.per_scope_calls,self.global_calls,self.per_scope_units,self.global_units)):
            raise ValueError('Positive integer runtime limits required')

DEFAULT_LANES={'text':Lane(3,6,20,80,160_000,640_000), 'live':Lane(1,2,3,12,60_000,240_000)}

def bytesize(value):
    # Deep/circular/NaN payloads are over budget, not a crash: callers
    # compare against a limit and reject cleanly.
    try:
        return len(json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf-8'))
    except (ValueError,TypeError,RecursionError):
        return 1<<62

def payload_units(payload,kind):
    # Exclude transport SDP; it is not model input. Output allowance counted as a
    # conservative *policy weight*, not a claim of token equivalence.
    if not isinstance(payload,dict):return 1<<62
    allowance=payload.get('max_output_tokens',0) if kind=='text' else 0
    # A malformed allowance is over budget, matching bytesize's contract,
    # not a TypeError/NaN leaking into admission comparisons.
    if type(allowance) is not int or allowance<0:return 1<<62
    body=payload if kind=='text' else {k:v for k,v in payload.items() if k!='transport'}
    return bytesize(body)+allowance

def bounded_payload(context, history, memory, build, kind, *, budget=18000):
    """Preserve current question, explicit preferences and latest message.
    Add optional material in priority order; retain only whole history exchanges.
    The supplied builder is pure; its fixed policy and message count in the budget.
    """
    if not isinstance(context,dict) or not isinstance(history,list):
        raise GatewayError('Malformed tutor context')
    core={k:context.get(k) for k in ('question_id','prompt','max_marks')}
    mem=memory if isinstance(memory,dict) else {}
    selected={'source':mem.get('source','No reviewed evidence supplied'),
              'question_types':[], 'current_type_id':mem.get('current_type_id'), 'explicit_learning_preferences':mem.get('explicit_learning_preferences',{}),
              'next_practice':None}
    core['context_limits']={'optional_material_may_be_omitted':True}
    strategy=context.get('teaching_strategy')
    if isinstance(strategy,dict):core['teaching_strategy']=strategy
    turns=[]
    def candidate(c=core,m=selected,h=turns):return build(c,m,h)
    def fits(p):return payload_units(p,kind)<=budget
    if not fits(candidate()):raise GatewayError('Current question or request exceeds context budget; no model call made')
    # Structured editor data is atomic; do not truncate JSON or imply an
    # omitted portion of a graph is the whole answer.
    snap=context.get('structured_context')
    if snap is not None:
        trial={**core,'structured_context':snap}
        if fits(candidate(c=trial)):core['structured_context']=snap
        else:core['context_limits']['structured_snapshot_omitted']=True
    # Current draft and reviewed answer/feedback have priority over cross-question history.
    for k in ('draft','answer','score','feedback'):
        value=context.get(k)
        if value is None:continue
        if isinstance(value,str) and len(value)>1500:value=value[:1500]+' [truncated]'
        trial={**core,k:value}
        if fits(candidate(c=trial)):core[k]=value;continue
        if isinstance(value,str):
            # Bound the search and clearly mark truncation; never clip the current question.
            low,high=0,len(value)
            while low<high:
                mid=(low+high+1)//2
                trial={**core,k:value[:mid]+' [truncated]'}
                if fits(candidate(c=trial)):low=mid
                else:high=mid-1
            if low:core[k]=value[:low]+' [truncated]'
    knowledge=context.get('teacher_knowledge')
    if isinstance(knowledge,dict):
        trial={**core,'teacher_knowledge':knowledge}
        if fits(candidate(c=trial)):core['teacher_knowledge']=knowledge
        else:core['context_limits']['teacher_knowledge_omitted']=True
    types=mem.get('question_types',[])
    # learner_snapshot sorts active type first. Keep complete, typed evidence rows.
    if isinstance(types,list) and types:
        trial={**selected,'question_types':[types[0]]}
        if fits(candidate(m=trial)):selected.update(trial)
    # Keep contiguous most recent exchanges; never splice unrelated old turns into a gap.
    for t in reversed(history[-4:]):
        if not isinstance(t,dict):break
        clean={'question':t.get('question',''),'reply':t.get('reply',''),'source':t.get('source','text')}
        if not isinstance(clean['question'],str) or not isinstance(clean['reply'],str):break
        trial=[clean]+turns
        if not fits(candidate(h=trial)):break
        turns[:]=trial
    # Add whole current-type reviewed episodes; never raw cross-question content.
    episodes=mem.get('reviewed_episodes',[])
    if isinstance(episodes,list):
        for row in episodes[:3]:
            if not isinstance(row,dict) or row.get('type_id')!=selected['current_type_id']:continue
            trial={**selected,'reviewed_episodes':selected.get('reviewed_episodes',[])+[row]}
            if fits(candidate(m=trial)):selected.update(trial)
    if isinstance(types,list):
        for row in types[1:6]:
            trial={**selected,'question_types':selected['question_types']+[row]}
            if fits(candidate(m=trial)):selected.update(trial)
    next_item=mem.get('next_practice')
    if isinstance(next_item,dict):
        # Recommendation metadata only; do not send a future question or its answer.
        short={k:next_item[k] for k in ('type_id','title','topic','reason','review_due') if k in next_item}
        trial={**selected,'next_practice':short}
        if fits(candidate(m=trial)):selected.update(trial)
    limits=mem.get('retrieval_limits')
    if isinstance(limits,dict):
        trial={**selected,'retrieval_limits':{**limits,'version':mem.get('retrieval_version'),'types_in_payload':len(selected['question_types']),'episodes_in_payload':len(selected.get('reviewed_episodes',[]))}}
        if fits(candidate(m=trial)):selected.update(trial)
    final=candidate()
    if not fits(final):raise GatewayError('Context budget exceeded')
    return final


def _usage(usage):
    if not isinstance(usage,dict):return None
    i,o=usage.get('input_tokens'),usage.get('output_tokens')
    # Retain only integers that clients can read exactly from a JSON trace.
    if any(type(v) is not int or not 0<=v<2**53 for v in (i,o)):return None
    details=usage.get('input_tokens_details');cached=details.get('cached_tokens') if isinstance(details,dict) else None
    if type(cached) is not int or not 0<=cached<=i:cached=None
    return {'input_tokens':i,'output_tokens':o,'cached_input_tokens':cached}

def _valid_prices(prices):
    # Comparing directly avoids converting an unbounded integer to a float.
    return isinstance(prices,dict) and all(
        type(prices.get(key)) in (int,float) and 0<=prices[key]<=sys.float_info.max
        for key in ('input','cached_input','output'))

def _cost(usage,prices):
    if not usage or usage['cached_input_tokens'] is None or not _valid_prices(prices):return None
    i,o,c=(usage[k] for k in ('input_tokens','output_tokens','cached_input_tokens'))
    try:
        total=(i-c)*prices['input']+c*prices['cached_input']+o*prices['output']
        if not 0<=total<=sys.float_info.max:return None
        cost=total/1e6
    except OverflowError:
        # A mixed integer/float sum can overflow before the range check.
        return None
    return None if total and cost==0 else cost

def token_cost(usage,prices):
    """Estimate USD from Responses usage and per-million rates, or None if unknown."""
    return _cost(_usage(usage),prices)

def _finite(v):
    try:return math.isfinite(v)
    except (TypeError,OverflowError):return False

def _percentile(xs,p):
    if type(p) not in (int,float) or not _finite(p):return None
    try:rows=sorted(v for v in xs if type(v) in (int,float) and _finite(v))
    except TypeError:return None
    if not rows:return None
    return rows[max(0,math.ceil(len(rows)*min(1,max(0,p)))-1)]

class AgentRuntime:
    def __init__(self, *, lanes=None, window=600, queue_timeout=3, trace_limit=512, prices=None, retry_text=False):
        self.lanes=dict(DEFAULT_LANES if lanes is None else lanes)
        if set(self.lanes)!= {'text','live'} or not all(isinstance(x,Lane) for x in self.lanes.values()):raise ValueError('Both lanes required')
        if not 0<window<=3600 or not 0<queue_timeout<=30 or type(trace_limit) is not int or not 1<=trace_limit<=10000:raise ValueError('Invalid runtime bounds')
        if prices is not None and (not _valid_prices(prices) or len(prices)!=3):raise ValueError('Invalid explicit USD rates')
        self.window=window;self.queue_timeout=queue_timeout;self.prices=dict(prices) if prices is not None else None;self.retry_text=retry_text
        self.cv=threading.Condition();self.waiting={k:deque() for k in self.lanes};self.active=Counter();self.active_scopes=set();self.peak=Counter()
        self.reservations={k:deque() for k in self.lanes};self.traces=deque(maxlen=trace_limit);self.rejections=Counter();self.total=Counter()
    def _reserve(self,kind,scope,units):
        # Must be called with condition held. Only admitted provider attempts count.
        now=time.monotonic();q=self.reservations[kind];l=self.lanes[kind]
        while q and now-q[0][0]>=self.window:q.popleft()
        own=[x for x in q if x[1]==scope]
        if len(own)>=l.per_scope_calls or len(q)>=l.global_calls or sum(x[2] for x in own)+units>l.per_scope_units or sum(x[2] for x in q)+units>l.global_units:
            self.rejections[(kind,'budget')]+=1;raise GatewayError('Local demo request or context budget limit reached; retry later')
        q.append((now,scope,units))
    def _acquire(self,kind,scope,units):
        start=time.monotonic();ticket=object();l=self.lanes[kind]
        with self.cv:
            # The independent live lane protects session establishment from text saturation.
            q=self.waiting[kind]
            if len(q)>=l.waiting:
                self.rejections[(kind,'queue_full')]+=1;raise GatewayError('Model queue full; retry shortly')
            q.append(ticket)
            try:
                while q[0] is not ticket or self.active[kind]>=l.concurrent or scope in self.active_scopes:
                    left=self.queue_timeout-(time.monotonic()-start)
                    if left<=0:
                        self.rejections[(kind,'queue_timeout')]+=1;raise GatewayError('Model queue timed out; retry shortly')
                    self.cv.wait(left)
                self._reserve(kind,scope,units)
                self.active[kind]+=1;self.active_scopes.add(scope);self.peak[kind]=max(self.peak[kind],self.active[kind]);self.total[(kind,'admitted')]+=1
            finally:
                q.remove(ticket);self.cv.notify_all()
        return (time.monotonic()-start)*1000
    def run(self,kind,scope,units,call):
        if not isinstance(kind,str) or kind not in self.lanes or not isinstance(scope,str) or not scope or len(scope)>256 or type(units) is not int or units<=0:raise GatewayError('Invalid runtime admission')
        wait=self._acquire(kind,scope,units);started=time.monotonic();attempts=0;outcome='failed';usage=None
        try:
            while True:
                attempts+=1
                try:
                    value,raw_usage=call();usage=_usage(raw_usage) if kind=='text' else None;outcome='completed';return value
                except RateRejected as e:
                    # No retries on live starts or ambiguous failures. Retry text once only
                    # when a definite rejection has a short explicit Retry-After.
                    delay=e.retry_after
                    if not (kind=='text' and self.retry_text and attempts==1 and type(delay) in (float,int) and 0<=delay<=1):raise
                    time.sleep(delay)
                    with self.cv:self._reserve(kind,scope,units)
        except GatewayError:
            raise
        except Exception:
            raise GatewayError('Model service unavailable; no successful call confirmed') from None
        finally:
            cost=None
            try:
                if kind=='text' and attempts==1:cost=_cost(usage,self.prices)
            except Exception:
                # Optional telemetry must never replace the provider result or error.
                pass
            finally:
                with self.cv:
                    self.active[kind]-=1;self.active_scopes.remove(scope);self.cv.notify_all()
                    self.total[(kind,outcome)]+=1
                    # Never retain scopes, content, keys, provider errors or SDP.
                    self.traces.append({'kind':kind,'outcome':outcome,'attempts':attempts,
                        'queue_ms':round(wait,3),'service_ms':round((time.monotonic()-started)*1000,3),
                        'reserved_context_units':units*attempts,'usage':usage,'estimated_cost_usd':cost})
    def report(self):
        with self.cv:
            rows=list(self.traces);out={}
            for kind,l in self.lanes.items():
                rs=[r for r in rows if r['kind']==kind];complete=[r for r in rs if r['outcome']=='completed'];known=[r['estimated_cost_usd'] for r in rs if r['estimated_cost_usd'] is not None]
                out[kind]={'active':self.active[kind],'waiting':len(self.waiting[kind]),'peak_active':self.peak[kind],'max_concurrent':l.concurrent,'max_waiting':l.waiting,'admitted_since_start':self.total[(kind,'admitted')],'completed_since_start':self.total[(kind,'completed')],'failed_since_start':self.total[(kind,'failed')],'rejected':{k:self.rejections[(kind,k)] for k in ('budget','queue_full','queue_timeout')},'trace_count':len(rs),'provider_attempts_in_retained_traces':sum(r['attempts'] for r in rs),'queue_p95_ms':_percentile([r['queue_ms'] for r in rs],.95),'service_p50_ms':_percentile([r['service_ms'] for r in complete],.5),'service_p95_ms':_percentile([r['service_ms'] for r in complete],.95),'usage_reported_count':sum(r['usage'] is not None for r in rs),'reported_input_tokens':sum(r['usage']['input_tokens'] for r in rs if r['usage']),'reported_output_tokens':sum(r['usage']['output_tokens'] for r in rs if r['usage']),'cost_known_count':len(known),'known_cost_subtotal_usd':(sum(known) if known and math.isfinite(sum(known)) else None),'estimated_cost_usd':(sum(known) if rs and len(known)==len(rs) and math.isfinite(sum(known)) else None)}
            return {'scope':'process_local_synthetic_runtime','window_seconds':self.window,'trace_capacity':self.traces.maxlen,'lanes':out,'notes':['Context units are serialized UTF-8 bytes plus text output allowance, not actual token counts or a bill cap.','Live metrics measure session establishment only; audio usage and ongoing provider sessions are not metered.','Usage and costs are partial when provider usage is unavailable. Cost requires explicit text rates.','Counters reset on restart; trace latency covers retained calls only. No prompts, transcript or identity in traces.']}
    def recent_traces(self):
        with self.cv:return json.loads(json.dumps(list(self.traces)))
