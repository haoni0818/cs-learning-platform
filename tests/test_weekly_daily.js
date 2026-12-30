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
test('an independent result in bits cannot close a bytes review or substitute for a KiB conversion',t=>{
  const real=window.GuestRecall,focus=window.PaperFocus;
  t.after(()=>{window.GuestRecall=real;window.PaperFocus=focus;});
  // On the original bank supply the two capabilities from the expanded
  // bank. In the combined build exercise its actual log validator.
  if(!real.size||real.size(14)<24){
    window.GuestRecall={...real,size:id=>id===14?24:13};
    window.PaperFocus={...focus,complete:rows=>rows?.length===1&&rows[0].id===14&&
      rows[0].total===1&&[16,17].includes(rows[0].index)};
  }
  const x=example();
  x.topics=structuredClone(topics);
  x.topics[0].skills[0].items.length=13;
  x.topics[3].skills[2].items=Array(24).fill({prompt:'Pixel data'});
  x.plan.ids=[0,5,14];
  x.rows[0].returnedDay=today-6;
  record(x,3,14,16);
  record(x,2,14,17);
  x.rows[0].key='pixels1';
  assert.equal(evidence(x).status,'retained');
  assert.equal(choose(x),null);
  x.rows[0].key='bits1';
  assert.equal(evidence(x).status,'none');
  const b=choose(x);
  assert.equal(b.id,14);assert(b.index>=20&&b.index<=23);
  x.rows[0].key='kib1';
  const k=choose(x);
  assert.equal(k.id,0);assert(k.index>=9&&k.index<=12);
  x.topics[0].skills[0].items.length=9;
  assert.equal(choose(x),null);
});
test('new storage examples count for the matching weekly operation and prevent a redundant assignment',t=>{
  const real=window.GuestRecall,focus=window.PaperFocus;
  // The original build predates these indices. Only simulate its missing
  // size and index bounds here. Installed 17/32 banks use the real validator.
  if(real.size?.(14)!==32||real.size(0)!==17){
    t.after(()=>{window.GuestRecall=real;window.PaperFocus=focus;});
    const size=id=>id===0?17:id===14?32:16;
    window.GuestRecall={...real,size};
    window.PaperFocus={...focus,complete:rows=>rows.every(r=>r.index<size(r.id))&&
      focus.complete(rows.map(r=>r.id===0||r.id===14?{...r,index:0}:r))};
  }
  for(const [key,id,first,next,other] of [
    ['pixels1',14,16,24,28],['bits1',14,20,28,24],['kib1',0,9,13,15]
  ]){
    const x=example();
    x.plan.ids=[0,5,14];
    x.topics=structuredClone(topics);
    x.topics[Math.floor(id/4)].skills[id%4].items=Array(window.GuestRecall.size(id)).fill({prompt:'File size'});
    x.rows[0]={week:3,number:2,returnedDay:today-6,key};
    for(const [ago,index] of [[4,first],[2,next]]){
      record(x,ago,id,index);
      x.state.logs[today-ago].push({id:1,index:0,correct:true,hintUsed:false},{id:9,index:1,correct:true,hintUsed:false});
    }
    assert.equal(evidence(x).status,'retained',key);
    assert.equal(evidence(x).day,today-2);
    assert.equal(choose(x),null,key);
    const latest=x.state.logs[today-2][0];
    latest.index=other;
    assert.equal(evidence(x).day,today-4);
    const assigned=choose(x);
    assert.equal(assigned.id,id);
    assert.notEqual(assigned.index,other);
    latest.index=next;
    latest.correct=false;
    assert.equal(evidence(x).status,'miss');
    latest.correct=true;latest.hintUsed=true;
    assert.equal(evidence(x).status,'helped');
    x.state.skillMisses={[id]:[0,1,2,3].map(n=>({index:first+n,corrected:false}))};
    const fresh=choose(x);
    assert.equal(fresh.id,id);
    assert.ok(fresh.index>next&&fresh.index<next+4&&fresh.index!==other);
  }
});
test('a new homework suggestion cannot spend a reserved check or relabel the earlier retry as fresh',()=>{
  const x=example();
  const candidates=window.WeeklyTargets.targets('g11','signed1')[0].indices;
  const spare=candidates.at(-1),retry=candidates[1],other=candidates[2];
  x.state.checkSeen={6:candidates.filter(i=>i!==spare)};
  const before=JSON.stringify(x);
  const due=today+1;
  window.ChapterReview={practiceIndex(state,id,d,bank,i,options){
    assert.equal(state,x.state);assert.equal(bank,x.topics);
    assert.equal(id,6);assert.equal(options.daily,true);
    return d<due&&i===spare?retry:i;
  }};
  try{
    assert.equal(choose(x),null);
    assert.equal(JSON.stringify(x),before);
    x.state.checkSeen[6]=x.state.checkSeen[6].filter(i=>i!==other);
    assert.equal(choose(x).index,other);
    x.state.checkSeen[6].push(other);
    x.today=due;
    assert.equal(choose(x).index,spare);
    x.plan.pick=5;
    assert.equal(choose(x),null);
  }finally{delete window.ChapterReview;}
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

function setterReview(key,expanded=true){
  // Deliberately reorder the parallel prompts. The bank, not the item
  // number, identifies which examples cover the same operation.
  const ops=expanded?[0,1,2,3,3,2,1,0,1,3,2,0,3,2,1,0]:[0,1,2,3];
  const client={GuestNetworks:{...window.GuestNetworks,topics:Array(18),
    variantCount:id=>id===86?ops.length:4,
    choiceLabel:(id,i)=>id===86&&ops[i]===3?'Testing boundary values':undefined,
    programmingOperation:expanded?((id,i)=>id===86?ops[i]:undefined):undefined}};
  for(const f of ['recall','paper-focus','weekly-targets','weekly-daily'])vm.runInNewContext(src(f),{window:client});
  const {complete}=client.PaperFocus;
  // The older validator only knows the four original item positions.
  if(expanded&&!complete([{id:86,index:4,total:1,correct:true}])){
    client.PaperFocus={...client.PaperFocus,complete:rows=>complete(rows?.map(r=>({...r,index:ops[r.index]})))};
  }
  const x=example();
  x.course='g12';x.state.chapter=3;x.rows[0]={week:4,number:1,key,returnedDay:today-7};
  x.plan.ids=[60,92,337];x.topics=topics.slice();
  x.topics[21]={skills:[{},{},{items:ops.map(()=>({prompt:'Setter'}))}]};
  return {x,next:()=>client.WeeklyDaily.choose(x),
    report:()=>client.WeeklyDaily.evidence('g12',key,x.state,today-7,today)};
}
test('a missed or assisted setter boundary check requires fresh independent boundary checks',()=>{
  for(const key of ['py-setter','keep1','py-bookmark']){
    for(const helped of [false,true]){
      const {x,next,report}=setterReview(key);
      record(x,6,86,3,helped,helped);
      record(x,5,86,0);
      record(x,4,86,1);
      const before=JSON.stringify(x);
      assert.equal(report().status,helped?'helped':'miss');
      assert.equal(report().title,'Testing boundary values');
      assert.equal(report().day,today-6);
      const first=next();
      assert.equal(first.slot,1);
      assert.ok([4,9,12].includes(first.index));
      assert.equal(JSON.stringify(x),before);
      record(x,3,86,first.index);
      record(x,2,86,2);
      assert.equal(report().status,'independent');
      const second=next();
      assert.ok([4,9,12].includes(second.index));
      assert.notEqual(second.index,first.index);
      x.plan.due=[92];assert.equal(next(),null);x.plan.due=[];
      record(x,1,86,second.index);
      assert.equal(report().status,'retained');
      assert.equal(report().title,undefined);
      assert.equal(next(),null);
    }
  }
});
test('a second setter gap cannot mask an unresolved one or borrow its passes',()=>{
  const {x,next,report}=setterReview('py-setter');
  record(x,6,86,3,false);
  record(x,5,86,0,false);
  record(x,4,86,7);
  record(x,3,86,11);
  assert.equal(report().status,'miss');
  assert.equal(report().day,today-6);
  assert.ok([4,9,12].includes(next().index));
  x.state.checkSeen={86:[4,9,12]};
  assert.equal(next(),null);
  delete x.state.logs[today-4];
  assert.equal(report(),null);
});
test('unaltered setter passes and a four-item bank keep existing homework evidence',()=>{
  for(const expanded of [true,false]){
    const {x,next,report}=setterReview('py-setter',expanded);
    if(!expanded)record(x,6,86,3,false);
    record(x,5,86,0);record(x,3,86,1);
    assert.equal(report().status,'retained');
    assert.equal(next(),null);
  }
});

test('the installed G12 traces replace one programming slot and retain the two later successes',()=>{
  const w={};
  const early=JSON.stringify(Array.from({length:18},()=>({
    cards:Array(4).fill({}),skills:Array.from({length:3},()=>({items:Array(4).fill({prompt:'Example'})}))
  })));
  const data=readFileSync(__dirname+'/../bank_data/exam_points_v1.json','utf8');
  for(const name of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
    'exam-points','networks','recall','paper-focus','weekly-targets','weekly-daily']){
    vm.runInNewContext(src(name).replace('/*NETWORK_TOPICS*/[]',early).replace('/*EXAM_BANK*/null',()=>data),{window:w});
  }
  const daily=w.WeeklyDaily,bank=topics.slice(0,6).concat(w.GuestNetworks.topics);
  const installed=JSON.parse(data).topics.length>20;
  for(const [key,id] of Object.entries({'py-walk':352,'py-binary':353,'py-recursive':354,'py-queue':356,
    'py-stack':357,'py-collection':360,'py-inheritance':361,'py-polymorphism':362})){
    const x=example();
    x.state.chapter=3;x.course='g12';x.topics=bank;
    const after=today-6;
    x.rows=[{week:4,number:1,returnedDay:after,key}];
    x.plan.ids=[60,84,336];
    const first=daily.choose(x);
    if(!installed){assert.equal(first,null);continue;}
    assert.equal(first.id,id);
    assert.equal(first.slot,1);
    assert.equal(first.reason,'Week 4 · Q1 · Homework review');
    assert.ok(bank[Math.floor(id/4)].skills[id%4].items[first.index].prompt);
    x.plan.due=[84];assert.equal(daily.choose(x),null);x.plan.due=[];
    const record=(day,index)=>{
      x.state.days.push(day);
      x.state.logs[day]=[60,id,336].map(n=>({id:n,index:n===id?index:0,total:3,correct:true,hintUsed:false}));
    };
    record(today-5,first.index);
    const second=daily.choose(x);
    assert.equal(second.id,id);
    assert.notEqual(second.index,first.index);
    record(today-2,second.index);
    assert.equal(daily.evidence('g12',key,x.state,after,today).status,'retained');
    assert.equal(daily.choose(x),null);
    x.state.logs[today-2][1].hintUsed=true;
    assert.equal(daily.evidence('g12',key,x.state,after,today).status,'helped');
    const third=daily.choose(x);
    assert.equal(third.id,id);
    assert.equal(new Set([first.index,second.index,third.index]).size,3);
  }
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
