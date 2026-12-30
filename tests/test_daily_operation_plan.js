'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const source=file=>readFileSync(__dirname+'/../deploy/vercel/'+file+'.js','utf8');
const study=source('study');
const block=(from,to)=>study.slice(study.indexOf(from),study.indexOf(to,study.indexOf(from)));
function fixture(state,today){
  const window={};
  for(const name of ['recall','paper-focus','card-plan','chapter-review','personal-review']){
    vm.runInNewContext(source(name),{window});
  }
  // The short bank has two operations per skill. Keep the actual Shanghai
  // clock, evidence, suggestion order and Daily rotation.
  const sameOperation=(_,a,b)=>a%2===b%2;
  const recall=window.GuestRecall={...window.GuestRecall,sameOperation};
  const items=Array.from({length:16},(_,i)=>({prompt:'Example '+i}));
  const topics=Array.from({length:6},()=>({skills:Array.from({length:4},()=>({items}))}));
  const context={state,topics,window,recall,day:()=>today,followSkills:new Set(),
    currentSkill:id=>id<24,inCourse:(_,id)=>id<24,plannedDay:()=>null,profiles:{cloud:false},
    followRows:()=>[],reviewRows:()=>recall.queue(state,today),mastered:id=>recall.mastered(state,id),
    start:key=>key,home:()=>null};
  const script=block('  const dueNow=','  function trimReviewBatch(')+
    block('  function skillPlan(',study.includes('  function pinDailyItem(')?
      '  function pinDailyItem(':'  function rebuildSession(');
  const routines=vm.runInNewContext(script+'\n({personalDue,skillPlan,startDueCheck})',context);
  return {...routines,recall,items,plan:window.PersonalReview};
}
const stateOf=()=>({days:[],logs:{},tries:{},sessions:{}});
function log(state,d,index,hintUsed){
  state.days.push(d);
  state.logs[d]=[{total:1,id:3,index,hintUsed,correct:true}];
}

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
