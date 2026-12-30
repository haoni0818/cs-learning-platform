'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const window={};
const src=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
for(const name of ['week-one','transfer','recall','follow-up','clean-profile','paper-focus',
  'card-plan','personal-review','weekly-targets','weekly-daily'])vm.runInNewContext(src(name),{window});
const today=20816;
const topics=Array.from({length:90},(_,i)=>({
  skills:Array.from({length:4},()=>({items:Array.from({length:i<6?16:4},()=>({prompt:'Synthetic variant'}))})),
  examChapter:i===84?17:undefined
}));
window.GuestNetworks={
  inChapter:(s,t)=>s.chapter===3?t>=15&&t<24||t===84:s.chapter===11?t===58:t<6,
  isProgramming:t=>t>=21&&t<24,links:new Map(),skills:[84,85,86,232,233,234,337],
  variantCount:id=>id<24?16:4
};
function example(){
  return {state:{sessions:{},days:[],logs:{},tries:{},recent:{}},course:'g11',today,topics,
    rows:[{week:3,number:2,returnedDay:today-2,key:'signed1'}],
    plan:{ids:[5,7,4],due:[],pick:null}};
}
const choose=window.WeeklyDaily.choose;
function record(x,ago,id,index,correct=true,hintUsed=false){
  const date=today-ago;
  x.state.days.push(date);
  x.state.logs[date]=[{id,index,correct,hintUsed,total:1}];
}
const evidence=x=>window.WeeklyDaily.evidence(x.course,x.rows[0].key,x.state,x.rows[0].returnedDay,today);
function laterLoss(){
  const x=example(),r=window.GuestRecall;
  let day=20781;
  for(const i of [15,6,10,11]){
    const pass=i!==15;
    if(pass)day=x.state.reviews[6].due;
    r.assess(x.state,6,i,pass,false);
    assert.ok(r.record(x.state,6,i,day,pass,pass,false));
    x.state.recent[6]=i;
  }
  assert.equal(r.mastered(x.state,6),true);
  x.rows[0].submittedDay=today-4;
  assert.ok(day<x.rows[0].submittedDay);
  return x;
}
test('a later submission can confirm an earlier mastery once with the last unused matching example',()=>{
  const x=laterLoss(),snapshot=JSON.stringify(x);
  const next=choose(x);
  assert.equal(next?.id,6);
  assert.equal(next.index,12);
  assert.equal(JSON.stringify(x),snapshot);
  x.rows[0].returnedDay=today-4;
  record(x,3,6,12);
  assert.equal(choose(x),null);
  x.state.logs[today-3][0].hintUsed=true;
  assert.equal(choose(x),null);
});
test('old work, uncertain evidence, another operation and reserved rounds cannot reopen mastery',()=>{
  for(const change of [
    (x,r)=>x.rows[0].submittedDay=r.day,
    (x,r)=>x.rows[0].submittedDay=r.day-1,
    x=>delete x.rows[0].submittedDay,
    x=>x.rows[0].submittedDay=today-1,
    (x,r)=>delete r.independent,
    (x,r)=>r.independent=2,
    (x,r)=>r.sourceItem=3,
    (x,r)=>r.sourceItem=6,
    (x,r)=>{r.used=[0,10,11];r.passes=[0,10,11];},
    x=>x.state.sessions.daily={day:today},
    x=>x.state.sessions.extra={ids:[6],item:12,pos:0},
    x=>x.state.sessions['skills-1']={ids:[5,6],item:0,pos:0,results:[]},
    x=>x.plan.pick=5,
    x=>record(x,3,6,11),
    x=>x.state.days.push(today-2)
  ]){
    const x=laterLoss();
    change(x,x.state.reviews[6]);
    assert.equal(choose(x),null,String(change));
  }
});
test('a new gap gets the slot before a post-mastery confirmation',()=>{
  const x=laterLoss();
  const client={...window,WeeklyTargets:{...window.WeeklyTargets,
    supports:()=>true,targets:(course,key)=>key==='fresh'?[{id:7,indices:[1,2]}]:window.WeeklyTargets.targets(course,key)}};
  vm.runInNewContext(src('weekly-daily'),{window:client});
  x.rows.push({...x.rows[0],key:'fresh',number:3});
  assert.equal(client.WeeklyDaily.choose(x)?.id,7);
});
test('a later miss reopens a weekly skill even after two independent passes',()=>{
  const x=example();
  x.rows[0].returnedDay=today-7;
  record(x,6,6,6);
  const next=choose(x);
  assert.equal(next.id,6);
  assert.notEqual(next.index,6);
  record(x,3,6,next.index);
  assert.equal(evidence(x).status,'retained');
  assert.equal(choose(x),null);
  record(x,2,6,10,false);
  assert.equal(evidence(x).status,'miss');
  const fresh=choose(x);
  assert.equal(fresh.id,6);
  assert(![6,10,next.index].includes(fresh.index));
  x.state.logs[today-2][0].correct=true;
  x.state.logs[today-2][0].hintUsed=true;
  assert.equal(evidence(x).status,'helped');
  assert.equal(choose(x).id,6);
});
test('repeats, opposite operations, same-day answers and incomplete logs do not certify recall',t=>{
  const real=window.GuestRecall;
  t.after(()=>{window.GuestRecall=real;});
  window.GuestRecall={...real,networks:window.GuestNetworks};
  const x=example();
  Object.assign(x.rows[0],{returnedDay:today-7,key:'stack1'});
  record(x,7,232,3);
  record(x,6,232,1);
  record(x,5,232,1);
  record(x,4,233,2);
  assert.equal(evidence(x).status,'independent');
  assert.equal(evidence(x).day,today-5);
  record(x,3,234,0);
  assert.equal(evidence(x).status,'retained');
  record(x,2,232,1);
  delete x.state.logs[today-2][0].hintUsed;
  assert.equal(evidence(x).status,'unknown');
  delete x.state.logs[today-2];
  assert.equal(evidence(x),null);
  assert.equal(window.WeeklyDaily.evidence('g12','stack1',x.state,today-4,today),null);
});
test('a paused chapter check keeps its exact prompt, even for a single-variant homework target',()=>{
  const x=example();
  x.course='g12';x.state.chapter=3;x.rows[0].key='limits1';x.plan.ids=[60,92,337];
  const real=window.GuestRecall;
  const held=new Set([3]);
  window.GuestRecall={...real,chapterHolds:(state,id,day)=>{
    assert.equal(state,x.state);assert.equal(id,86);assert.equal(day,today);
    return held;
  }};
  try{
    assert.equal(choose(x),null);
    x.rows[0].key='keep1';
    assert.notEqual(choose(x).index,3);
    held.clear();x.rows[0].key='limits1';
    assert.equal(choose(x).index,3);
  }finally{window.GuestRecall=real;}
});
test('a due slot cannot hide another selected personal review from the weekly planner',()=>{
  const x=example();
  x.state.reviews={0:{day:today-1,stage:0,due:today,sourceItem:0,lastItem:0}};
  x.state.skillMisses={7:[{index:1,via:8,corrected:false}]};
  const ids=[0,5,7];
  x.plan={ids,due:[0],focus:window.PersonalReview.focus(x.state,today,ids)};
  assert.equal(x.plan.focus.id,0);
  assert.equal(window.PersonalReview.focus(x.state,today,[5,7]).id,7);
  assert.equal(choose(x),null);
  x.state.skillMisses={};
  assert.equal(choose(x).slot,2);
});
test('one eligible return fills a normal slot while preserving the lesson and scheduled reviews',()=>{
  const x=example();
  x.plan={ids:[0,5,7],due:[0],focus:{id:0}};
  x.state.chapter=3;
  x.planned={scope:{...x.state,chapter:undefined},chapter:1,ids:[5,7,6],point:5};
  const before=JSON.stringify(x);
  const v=choose(x);
  assert.equal(v.slot,2);
  assert.equal(v.id,6);
  assert.match(v.reason,/Week 3 · Q2/);
  assert.ok([6,10,11,12,15].includes(v.index));
  assert.equal(JSON.stringify(x),before);
  x.plan.ids=[0,5,8];
  assert.equal(choose(x),null);
});
test('existing checks, teacher picks, first attempts and a short round keep their exact slots',()=>{
  for(const diff of [{pick:5},{quick:{id:4}},{due:[5,7]},{ids:[5,7]},
    {ids:['review',5,4]},{focus:{id:5}},{due:[6],ids:[6,4,5]}]){
    const x=example();Object.assign(x.plan,diff);assert.equal(choose(x),null);
  }
  for(const diff of [{sessions:{daily:{day:today}}},{days:[today]},{chapter:2},
    {reviews:{6:{due:today+1}}},{skillWins:{6:[0,1,2]}}]){
    const x=example();Object.assign(x.state,diff);assert.equal(choose(x),null);
  }
  for(const days of [-1,0,8]){
    const x=example();x.rows[0].returnedDay=today-days;assert.equal(choose(x),null);
  }
});
test('mastery of unrelated operations leaves a fresh assigned example eligible',()=>{
  // Match the G12 release with 18 appended bank topics.
  window.GuestNetworks.topics=Array(18);
  try{
    const x=example();x.course='g12';x.state.chapter=3;x.rows[0].key='py-counter';
    x.plan.ids=[60,92,337];x.state.skillWins={84:[0,1,3]};
    assert.equal(window.GuestRecall.mastered(x.state,84),true);
    assert.equal(choose(x).index,2);
    x.state.skillWins[84]=[0,1,2];
    assert.equal(choose(x),null);
    x.rows[0].key='py-setter';x.state.skillWins={86:[0,1,2]};
    assert.equal(choose(x),null);
  }finally{delete window.GuestNetworks.topics;}
});
test('on a mixed skill, only fresh examples of the marked operation can be used',()=>{
  const x=example();
  x.state.chapter=11;x.rows[0].key='stack1';x.plan.ids=[232,233,234];
  x.state.sessions.extra={ids:[232],pos:0,item:1};
  assert.equal(choose(x).index,3);
  x.state.recent[232]=3;
  assert.equal(choose(x).id,233);
  x.rows[0].key='fifo1';
  const next=choose(x);
  assert.equal(next.id,232);
  assert.ok([0,2].includes(next.index));
  x.planned={chapter:10,scope:x.state,weekPoints:[232,233,234],ids:[236,237,238]};
  assert.equal(choose(x),null);
});
test('after the original traces are used, Daily can only select a new trace of the assigned type',()=>{
  const expanded={...window,GuestNetworks:{...window.GuestNetworks,variantCount:()=>8}};
  for(const file of ['weekly-targets','weekly-daily'])vm.runInNewContext(src(file),{window:expanded});
  for(const [key,pair] of [['stack1',[4,5]],['fifo1',[6,7]]]){
    const x=example();
    x.state.chapter=11;x.rows[0].key=key;x.plan.ids=[232,233,234];
    x.topics=topics.slice();
    x.topics[58]={skills:x.plan.ids.map(()=>({items:Array(8).fill({prompt:'Trace'})}))};
    const seen=x.state.skillMisses={};
    for(const id of x.plan.ids){
      seen[id]=[0,1,2,3].map(index=>({index,corrected:false}));
    }
    for(const id of x.plan.ids){
      for(let i=0;i<2;i++){
        const next=expanded.WeeklyDaily.choose(x);
        assert.equal(next.id,id);assert(pair.includes(next.index));
        assert(!seen[id].some(row=>row.index===next.index));
        seen[id].push({index:next.index,corrected:false});
      }
    }
    assert.equal(expanded.WeeklyDaily.choose(x),null);
  }
});
test('an independent response pauses the transfer, a hint leaves a different question available',()=>{
  const x=example();
  x.rows[0].returnedDay=today-5;
  const prior={id:6,index:6,total:1,correct:true,hintUsed:false};
  x.state.days=[today-2];x.state.logs[today-2]=[prior];
  assert.equal(choose(x),null);
  prior.hintUsed=true;
  const v=choose(x);assert.equal(v.id,6);assert.notEqual(v.index,6);
  x.state.days=[today-1];x.state.logs[today-1]=[prior];
  assert.equal(choose(x),null);
});
test('G12 preserves a Paper 3 example and avoids reusing a paused Python concept',()=>{
  const x=example();x.course='g12';x.state.chapter=3;x.rows[0].key='py-counter';
  x.plan.ids=[60,92,337];
  const v=choose(x);
  assert.deepEqual([v.id,v.index,v.slot],[84,2,1]);
  x.state.sessions.focus={ids:[84],pos:0,variants:{84:2}};
  assert.equal(choose(x),null);
  x.state.sessions={};x.plan.due=[92];
  assert.equal(choose(x),null);
});
test('session cleanup keeps the pinned numeric skill only, never grades or the reason',()=>{
  const daily={day:today,ids:[0,5,6],pos:0,results:[],variants:{6:10},weeklySkill:6,
    grade:1,reason:'Private feedback',comment:'Do not sync'};
  const saved=()=>window.CleanProfile.copy({sessions:{daily}}).sessions.daily;
  assert.equal(saved().weeklySkill,6);
  assert.equal(saved().variants[6],10);
  assert.doesNotMatch(JSON.stringify(saved()),/feedback|grade|comment|reason/i);
  for(const v of [7,'6',{}]){daily.weeklySkill=v;assert.equal(saved().weeklySkill,undefined);}
  daily.weeklySkill=6;daily.scheduled=[6];assert.equal(saved().weeklySkill,undefined);
});
