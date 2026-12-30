'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const key='cs-session:__PUBLIC_PROJECT__:/class/',storageKey=key+':p3:learner';
const row={task:'d15-78_1',rating:'again',outcome:'fixed'};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const ok={ok:true,json:async()=>({writeResults:[{updateTime:'receipt'}]})};
function tab({account={},store=new Map(),answer=()=>ok}={}){
  const issued=Date.now();
  const user={uid:'learner',code:'CS-AAAAAAAA',course:'g12',token:'token',role:'student',issued,
    renew:issued+30000,until:issued+60000,...account};
  store.set(key,JSON.stringify(user));
  const sessionStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const requests=[],timers=new Map(),window=new EventTarget();
  async function fetch(url,options){
    requests.push({url,options});
    return answer(requests.length);
  }
  const ctx=vm.createContext({window,fetch,URL,AbortController,location:new URL('https://example.org/class/'),
    sessionStorage,setTimeout:(fn,ms)=>{timers.set(fn,ms);return fn},clearTimeout:fn=>timers.delete(fn)});
  for(const name of ['p3-pairs','cloud']){
    vm.runInContext(readFileSync(join(__dirname,'..','deploy/vercel/'+name+'.js'),'utf8'),ctx);
  }
  const api=window.ClassCloud;
  api.resume();
  return {api,store,requests,timers,online:()=>window.dispatchEvent(new Event('online'))};
}

test('only a fresh G12 check queues the allowlisted fields, and reconnect cannot duplicate an in-flight write',async()=>{
  const store=new Map([['cs-pending:/class/:student',JSON.stringify({paperRound:{[row.task]:row}})]]);
  const t=tab({store}),states=[];
  t.online();await tick();
  assert.equal(t.requests.length,0);
  for(const bad of [{...row,task:'d13-34_1'},{...row,outcome:'answer'},{...row,rating:'guess'}]){
    assert.equal(t.api.recordP3Check(bad),false);
  }
  const r={...row,answer:'private',code:'private'};
  assert.equal(t.api.recordP3Check(r,x=>states.push(x)),true);
  r.outcome='miss';
  assert.deepEqual(JSON.parse(store.get(storageKey)),[row]);
  assert.equal(t.api.recordP3Check(r),false);
  t.online();await tick();
  assert.equal(t.requests.length,1);
  const {options,url}=t.requests[0];
  assert.match(url,/documents:commit$/);
  assert.equal(options.keepalive,true);
  const {writes}=JSON.parse(options.body);
  assert.equal(writes.length,1);
  assert.match(writes[0].update.name,/\/p3RoundChecks\/learner_d15-78_1$/);
  assert.deepEqual(writes[0].update.fields,Object.fromEntries(Object.entries(row).map(([k,stringValue])=>[k,{stringValue}])));
  assert.deepEqual(writes[0].currentDocument,{exists:false});
  assert.deepEqual(writes[0].updateTransforms,[{fieldPath:'received',setToServerValue:'REQUEST_TIME'}]);
  assert.deepEqual(states,['recorded']);
  assert.equal(store.has(storageKey),false);
  assert.equal(t.timers.size,0);
});

test('an interrupted response retries the same ID after reload, without importing other accounts or replacing a receipt',async()=>{
  const first=tab({answer:()=>{throw Error('offline')}});
  const states=[];
  first.api.recordP3Check(row,s=>states.push(s));await tick();
  assert.deepEqual(states,['pending']);
  assert.deepEqual([...first.timers.values()],[3000]);
  const {store}=first;
  const other=tab({store,account:{uid:'different'}});
  other.online();await tick();
  assert.equal(other.requests.length,0);
  assert.equal(store.has(storageKey),true);
  const again=tab({store,answer:()=>({ok:false,status:409,json:async()=>({error:{status:'ALREADY_EXISTS'}})})});
  await tick();again.online();await tick();
  assert.equal(again.requests.length,1);
  assert.equal(first.requests[0].options.body,again.requests[0].options.body);
  assert.equal(store.has(storageKey),false);
  assert.equal(again.timers.size,0);
});

test('expired, ineligible and signed-out accounts never send a pending report',async()=>{
  for(const account of [{course:'g11'},{role:'teacher'},{until:1}]){
    const t=tab({account,store:new Map([[storageKey,JSON.stringify([row])]])});
    assert.equal(t.api.recordP3Check(row),false);
    t.online();await tick();
    assert.equal(t.requests.length,0);
  }
  const t=tab({answer:()=>{throw Error('offline')}});
  t.api.recordP3Check(row);await tick();
  t.api.logout();t.online();await tick();
  assert.equal(t.requests.length,1);
  assert.equal(t.timers.size,0);
  assert.equal(t.store.has(storageKey),false);
  assert.equal(t.api.recordP3Check(row),false);
});

test('a denied write is never reported as a success and does not retry indefinitely',async()=>{
  const t=tab({answer:()=>({ok:false,status:403})}),states=[];
  t.api.recordP3Check(row,x=>states.push(x));await tick();
  t.online();await tick();
  assert.deepEqual(states,['failed']);
  assert.equal(t.requests.length,1);
  assert.equal(t.timers.size,0);
});
