'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const window={WeekOne:{items:[]}};
const source=file=>readFileSync(path.join(__dirname,'..',file),'utf8');
for(const file of ['paper-focus','recall','clean-profile']){
  vm.runInNewContext(source('deploy/vercel/'+file+'.js'),{window});
}
window.GuestNetworks={topics:[]};
const {PaperFocus:plan,CleanProfile:clean}=window;
const returned=(...skills)=>({version:1,total:38,returnedDay:100,
  gaps:skills.map((skill,i)=>({id:'q'+i,skill,mark:1,max:3}))});
const mix=[2,3,4];
const daily=(day,hintUsed)=>clean.copy({days:[day],logs:{[day]:[0,1,2].map(id=>
  ({id,index:1,correct:true,hintUsed,scheduled:false}))}});

test('teacher menu labels cover the same 24 skill IDs as the Chapter 1 bank',()=>{
  const block=source('scripts/build_vercel.py').split('TOPICS = (')[1].split('\n)')[0];
  const groups=block.split('\n').filter(line=>line.includes('"')).map(line=>{
    const [,name,...skills]=Array.from(line.matchAll(/"([^"]+)"/g),m=>m[1]);
    return {name,skills};
  });
  assert.deepEqual(JSON.parse(JSON.stringify(plan.groups)),groups);
  assert.deepEqual(Array.from({length:24},(_,i)=>plan.name(i)),groups.flatMap(g=>g.skills));
  for(const value of [24,-1,1.5,null,undefined,'0'])assert.equal(plan.name(value),'');
});

test('only teacher-selected partial marks for the current week can influence a fresh Chapter 1 round',()=>{
  const status=returned(0);
  assert.equal(plan.choose(status,{},100,mix),0);
  assert.equal(plan.choose(status,{},106,mix),0);
  for(const day of [99,107])assert.equal(plan.choose(status,{},day,mix),null);
  for(const invalid of [undefined,{version:2},returned(),returned(undefined),returned(-1),returned(24),
    returned('0'),{...status,gaps:[{skill:0,mark:3,max:3}]},{...status,gaps:[{skill:0,mark:null,max:3}]}])
    assert.equal(plan.choose(invalid,{},100,mix),null);
  for(const state of [{chapter:2},{chapter:3},{days:[100]},{sessions:{daily:{day:100}}}])
    assert.equal(plan.choose(status,state,100,mix),null);
});

test('review slots, follow-up skills, paused work and the last ordinary slot stay protected',()=>{
  const status=returned(0);
  const ids=Object.freeze(['follow-up',3,4]),due=['follow-up'];
  assert.equal(plan.slot({},ids,due),2);
  assert.equal(plan.choose(status,{},100,ids,due),0);
  assert.equal(plan.choose(status,{},100,ids,due,new Set([0])),null);
  assert.equal(plan.choose(status,{},100,ids,[...due,3]),null);
  assert.equal(plan.choose(returned(4),{},100,ids,[...due,3]),4);
  const waiting={reviews:{4:{due:101}}};
  assert.equal(plan.slot(waiting,ids,due),-1);
  assert.equal(plan.choose(status,waiting,100,ids,due),null);
  const missed={};
  assert.equal(window.GuestRecall.record(missed,0,1,100,false),true);
  for(const d of [100,101,103])assert.equal(plan.choose(status,clean.copy(missed),d,mix),null);
});

test('rotation uses complete synced logs and never infers independent recall from a hint or a missing flag',()=>{
  const status=returned(0,0,12);
  assert.equal(plan.choose(status,{},100,mix),0);
  assert.equal(plan.choose(status,{},101,mix),12);
  assert.equal(plan.choose(returned(0),daily(99,false),101,mix),0);
  assert.equal(plan.choose(returned(0),daily(100,false),102,mix),0);
  assert.equal(plan.choose(returned(0),daily(101,false),103,mix),null);
  for(const hint of [true,undefined]){
    const state=daily(101,hint);
    assert.equal(plan.choose(returned(0),state,102,mix),null);
    assert.equal(plan.choose(returned(0),state,103,mix),0);
    assert.equal(plan.choose(status,state,104,mix),12);
  }
  assert.equal(plan.choose(returned(0,4),{},100,mix),4);
});
