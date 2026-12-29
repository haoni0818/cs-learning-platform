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
  const start=()=>window.GoalSync.start(api,'tab',()=>saved);
  return {day,api,start,reported,state,queue,storage,confirm:s=>saved=s,offline:x=>offline=x};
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
