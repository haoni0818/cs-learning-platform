'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/goal-sync.js'),'utf8');

function fixture(){
  const day=21001;
  let saved,offline=false;
  const reported=[],queue=new Set(),storage=new Map(),window={};
  class Clock extends Date {static now(){return day*86400000;}}
  const sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  vm.runInNewContext(source,{window,sessionStorage,Date:Clock,clearTimeout:id=>queue.delete(id),
    setTimeout:fn=>{queue.add(fn);return fn;}});
  function send(...args){if(offline)throw Error('no connection');reported.push(args);}
  const api={code:'fixture',writeSteps:async(...args)=>send('step',...args),writeGoals:async(...args)=>send('done',...args)};
  const state=n=>n===3?{days:[day]}:{days:[],sessions:{daily:{day,ids:[1,2,3],results:[true,false].slice(0,n)}}};
  const start=updated=>window.GoalSync.start(api,'tab',()=>saved,updated);
  return {day,api,start,reported,state,queue,storage,pending:window.GoalSync.pending,confirm:s=>saved=s,offline:x=>offline=x};
}
test('only confirmed new answers reach the teacher, independently of correctness',async()=>{
  const f=fixture(),sync=f.start();
  f.confirm(f.state(1));
  await sync.flush();
  assert.deepEqual(f.reported,[]); // previously saved work is not a new attempt
  for(let n=1;n<=3;n++){
    sync.capture(f.state(n-1),f.state(n));
    f.confirm(f.state(n));await sync.flush();
  }
  const both={...f.state(3),goalCards:{[f.day]:0}};
  sync.capture(f.state(3),both);f.confirm(both);await sync.flush();
  assert.deepEqual(f.reported,[['step',f.day,1,3],['step',f.day,2,3],['done',f.day,true,false],['done',f.day,false,true]]);
  assert.equal(f.storage.size,0);
});
test('an interrupted count survives a reload and cannot overwrite completion',async()=>{
  const f=fixture(),sync=f.start();
  f.offline(true);
  sync.capture(f.state(0),f.state(1));await sync.flush();
  assert.equal(f.queue.size,0); // main snapshot still unconfirmed
  f.confirm(f.state(1));await sync.flush();
  assert.equal(f.queue.size,1);
  f.queue.clear(); // document discarded, same account and tab
  const resumed=f.start();
  f.offline(false);await resumed.flush();
  assert.deepEqual(f.reported,[['step',f.day,1,3]]);
  let finish;
  f.api.writeSteps=()=>new Promise(resolve=>finish=resolve);
  resumed.capture(f.state(1),f.state(2));f.confirm(f.state(2));
  const slow=resumed.flush();
  resumed.capture(f.state(2),f.state(3));f.confirm(f.state(3));await resumed.flush();
  assert.deepEqual(f.reported.at(-1),['done',f.day,true,false]);
  finish();await slow;
  assert.equal(f.storage.size,0);
});
test('a newer confirmed count or completion retires the old tab report without reporting another device’s answers',async()=>{
  for(const n of [2,3]){
    const f=fixture(),first=f.start(),updates=[];
    first.capture(f.state(0),f.state(1));
    f.confirm(f.state(1));f.offline(true);await first.flush();
    f.queue.clear(); // Reload after a different device advanced the same day.
    f.confirm(f.state(n));f.offline(false);
    const resumed=f.start(ok=>updates.push([ok,f.pending()]));
    assert.equal(f.pending(),true);
    await resumed.flush();await resumed.flush();
    assert.deepEqual(updates,[[true,false]]);
    assert.deepEqual(f.reported,[]);
    assert.equal(f.storage.size,0);
  }
});
test('retiring a stale retry preserves an unconfirmed flashcard goal',async()=>{
  const f=fixture(),sync=f.start();
  sync.capture(f.state(0),{...f.state(1),goalCards:{[f.day]:0}});
  f.confirm(f.state(1));f.offline(true);await sync.flush();
  assert.equal(f.queue.size,1);
  f.confirm(f.state(3));f.offline(false);await sync.flush();
  assert.equal(f.queue.size,0);
  assert.equal(f.pending(),true);
  assert.deepEqual(JSON.parse(f.storage.get('tab')),{day:f.day,flags:2});
  assert.deepEqual(f.reported,[]);
  f.confirm({...f.state(3),goalCards:{[f.day]:0}});await sync.flush();
  assert.deepEqual(f.reported,[['done',f.day,false,true]]);
  assert.equal(f.pending(),false);
});
test('a failed flashcard receipt retains its retry timer and warning after the partial is retired',async()=>{
  const f=fixture(),updates=[],sync=f.start(ok=>updates.push(ok));
  const withCard=n=>({...f.state(n),goalCards:{[f.day]:0}});
  sync.capture(f.state(0),withCard(1));
  f.confirm(withCard(1));f.offline(true);await sync.flush();
  assert.equal(f.queue.size,2);
  f.confirm(withCard(3));await sync.flush();
  assert.equal(f.queue.size,1);
  assert.equal(updates.includes(true),false);
  f.offline(false);await [...f.queue][0]();
  assert.deepEqual(f.reported,[['done',f.day,false,true]]);
  assert.equal(f.pending(),false);
});
test('an older snapshot, a different day and optional work cannot acknowledge a pending local count',async()=>{
  const f=fixture(),sync=f.start();
  sync.capture(f.state(1),f.state(2));
  for(const snapshot of [null,f.state(1),{days:[f.day-1]}, {sessions:{daily:{...f.state(2).sessions.daily,optional:true}}}]){
    f.confirm(snapshot);await sync.flush();
    assert.equal(f.pending(),true);
    assert.deepEqual(f.reported,[]);
  }
  f.confirm(f.state(2));await sync.flush();
  assert.deepEqual(f.reported,[['step',f.day,2,3]]);
});
test('a late step failure cannot requeue superseded work or affect a different account',async()=>{
  const f=fixture(),updates=[],sync=f.start(ok=>updates.push(ok));
  let fail;
  f.api.writeSteps=()=>new Promise((_,reject)=>{fail=reject;});
  sync.capture(f.state(0),f.state(1));f.confirm(f.state(1));
  const slow=sync.flush();
  f.confirm(f.state(3));await sync.flush();
  assert.deepEqual(updates,[true]);
  assert.equal(f.pending(),false);
  f.api.code='different';fail(Error('offline'));await slow;
  assert.deepEqual(updates,[true]);
  assert.equal(f.queue.size,0);
  assert.equal(f.storage.size,0);
});
