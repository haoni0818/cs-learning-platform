'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const source=file=>readFileSync(__dirname+'/../deploy/vercel/'+file+'.js','utf8');
const study=source('study');
const block=(from,to)=>study.slice(study.indexOf(from),study.indexOf(to,study.indexOf(from)));
function fixture(state,today,weekOne=false){
  const window={};
  for(const name of ['recall','paper-focus','card-plan','chapter-review','personal-review']){
    vm.runInNewContext(source(name),{window});
  }
  // The short bank has two operations per skill. Keep the actual Shanghai
  // clock, evidence, suggestion order and Daily rotation.
  const sameOperation=(_,a,b)=>a%2===b%2;
  const recall=window.GuestRecall=weekOne?window.GuestRecall:{...window.GuestRecall,sameOperation};
  const items=Array.from({length:16},(_,i)=>({prompt:'Example '+i}));
  const topics=Array.from({length:6},()=>({skills:Array.from({length:4},()=>({items}))}));
  const context={state,topics,window,recall,day:()=>today,followSkills:new Set(),
    currentSkill:id=>id<24,inCourse:(_,id)=>id<24,plannedDay:()=>null,profiles:{cloud:false},
    followRows:()=>[],reviewRows:()=>recall.queue(state,today),mastered:id=>recall.mastered(state,id),
    start:key=>key,home:()=>null};
  if(weekOne){
    context.profiles.cloud=true;
    context.guideStep=()=>null;
    context.paperIndex=()=>3;
    context.homePaper={summary:{version:1,returnedDay:today-2,
      gaps:[{id:'9618_s25_12_q2',mark:5,max:7,skill:6}]}};
    if(state.chapter===3){
      window.ClassCloud={g12:true};
      window.G12Week={items:[{id:'log',marks:5}]};
      window.GuestNetworks=context.networks={topics:Array(18),links:new Map(),
        inChapter:(_,topic)=>topic>=15&&topic<24,cycle:()=>[60,84,64],mixG12:()=>[60,84,64]};
      for(let i=6;i<24;i++)topics.push({skills:Array.from({length:3},()=>({items:items.slice(0,4)}))});
      context.homePaper.summary={version:1,graded:1,returnedDay:today-2,marks:{log:2}};
      vm.runInNewContext(source('g12-focus'),{window});
    }
  }
  const script=block('  const dueNow=','  function trimReviewBatch(')+
    block('  function skillPlan(',study.includes('  function pinDailyItem(')?
      '  function pinDailyItem(':'  function rebuildSession(');
  const routines=vm.runInNewContext(script+'\n({personalDue,skillPlan,startDueCheck})',context);
  return {...routines,recall,items,topics,window,plan:window.PersonalReview};
}
const stateOf=()=>({days:[],logs:{},tries:{},sessions:{}});
function log(state,d,index,hintUsed){
  state.days.push(d);
  state.logs[d]=[{total:1,id:3,index,hintUsed,correct:true}];
}

test('a Week 1 suggestion leaves the last unseen example for a delayed chapter check',()=>{
  const today=20804,state=stateOf(),f=fixture(state,today,true);
  const miss={index:0,via:4,corrected:true,quickCheck:true,quickDay:today-1};
  state.skillMisses={6:[miss]};
  state.recent={6:0};
  state.checkSeen={6:f.items.map((_,i)=>i).filter(i=>i!==8)};
  const due=f.recall.dueFor(miss.quickDay,0,false);
  const teacher=()=>f.window.PaperFocus.example(state,6,today,f.items.length,'9618_s25_12_q2');
  state.tries[6]=0;
  while(state.tries[6]<64&&teacher()!==8)state.tries[6]++;
  assert.equal(teacher(),8);
  const planned=()=>f.skillPlan(today,false);
  const before=JSON.stringify(state);
  assert.equal(planned().pick,null);
  assert.equal(JSON.stringify(state),before);
  assert.equal(f.window.ChapterReview.pick(state,6,due,f.topics).index,8);
  state.checkSeen[6]=state.checkSeen[6].filter(i=>i!==9);
  assert.equal(planned().pick,6);
  state.checkSeen[6].push(9);
  miss.quickDay=today-7;
  assert.equal(planned().pick,6);
});
test('declining an early programming transfer keeps the original three G12 slots',()=>{
  const today=20804,state={...stateOf(),chapter:3,recent:{86:0}};
  const f=fixture(state,today,true);
  const i=f.window.PaperFocus.example(state,86,today,4);
  assert.ok(i>0);
  state.skillMisses={86:[{index:0,via:4,corrected:true,quickCheck:true,quickDay:today-1}]};
  state.checkSeen={86:[0,1,2,3].filter(n=>n!==i)};
  const early=f.skillPlan(today,false);
  assert.equal(early.pick,null);
  assert.deepEqual([...early.ids],[60,84,64]);
  delete state.checkSeen;
  assert.equal(f.skillPlan(today,false).pick,86);
});
test('a hinted answer comes back in the same direction with different wording',()=>{
  const state=stateOf(),{items,plan,skillPlan}=fixture(state,102);
  log(state,100,2,true);
  log(state,101,3,false); // Independent, but in the opposite direction.
  items[4]={prompt:' example  ２ '};
  state.sessions.single={day:102,ids:[3],item:6,pos:0,results:[]};
  const before=JSON.stringify(state);
  assert.ok(skillPlan(102,false).ids.includes(3));
  assert.equal(plan.focus(state,102,[3]).reason,'Used a hint');
  for(const preferred of [1,2,4,6,8]){
    const picked=plan.afterHint(state,3,102,items,preferred);
    assert.equal(picked%2,0);
    assert.ok(![2,4,6].includes(picked));
  }
  assert.equal(JSON.stringify(state),before);
  log(state,102,8,false);
  assert.equal(plan.afterHint(state,3,103,items,1),1);
  assert.equal(plan.focus(state,103,[3]),null);
});

test('a hint cannot override a scheduled check or an incomplete log',()=>{
  const state=stateOf(),{items,plan,recall}=fixture(state,102);
  log(state,100,2,true);
  state.logs[100][0].total=2;
  assert.equal(plan.afterHint(state,3,102,items,1),1);
  state.logs[100][0].total=1;
  recall.record(state,3,1,101,false,false,false);
  assert.equal(plan.afterHint(state,3,102,items,1),1);
});

test('three same-day wins keep a formal review due and a paused Practice owns the prompt',()=>{
  const state=stateOf(),f=fixture(state,102);
  f.recall.record(state,3,0,100,false,false,false);
  for(const i of [2,4,6])f.recall.assess(state,3,i,true,false);
  assert.equal(f.recall.mastered(state,3),true);
  assert.deepEqual(Array.from(f.personalDue(102),r=>r.id),[3]);
  assert.deepEqual(Array.from(f.skillPlan(102,false).due),[3]);
  assert.equal(f.plan.focus(state,102,[3]).reason,'Review due');
  const run=state.sessions['skills-0']={ids:[3,0,1,2],pos:0,item:8,results:[],
    day:102,scheduled:[3],hintUsed:true};
  const before=JSON.stringify(state);
  const daily=f.skillPlan(102,false);
  assert.ok(!daily.ids.includes(3));
  assert.equal(daily.ids.length,3);
  assert.equal(f.startDueCheck(3,102),'skills-0');
  assert.equal(JSON.stringify(state),before);
  run.day=101;
  assert.deepEqual(Array.from(f.skillPlan(102,false).due),[3]);
});

test('a waiting schedule does not hide a different overdue operation in Daily',()=>{
  const state=stateOf(),f=fixture(state,103);
  state.skillMisses={3:[{index:0,via:4,quickCheck:true,quickDay:94,corrected:false}]};
  f.recall.record(state,3,1,102,false,false,false);
  const prior=JSON.stringify(state.reviews);
  const lesson=f.skillPlan(103,false);
  assert.equal(lesson.quick?.id,3);
  assert.equal(lesson.quick.index%2,0);
  assert.notEqual(lesson.quick.index,0);
  assert.ok(lesson.ids.includes(3)&&!lesson.due.includes(3));
  assert.equal(JSON.stringify(state.reviews),prior);
  state.sessions['skills-0']={ids:[3],day:103,pos:0,item:lesson.quick.index,results:[]};
  const held=f.skillPlan(103,false);
  assert.equal(held.quick,undefined);
  assert.ok(!held.ids.includes(3));
});
