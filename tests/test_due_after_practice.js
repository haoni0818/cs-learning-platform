'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

function load(){
  const window={};
  for(const file of ['deploy/vercel/recall','deploy/vercel/review-progress','web/school-ui/mastery-map'])
    vm.runInNewContext(readFileSync(__dirname+'/../'+file+'.js','utf8'),{window});
  return window;
}

test('three practice wins cannot replace the first independent scheduled review',()=>{
  const {GuestRecall:r,ReviewProgress:progress,MasteryMap:map}=load();
  const state={},id=3,day=21000;
  const [source,a,b,c]=r.variant(id,16)?[16,25,27,18]:[0,1,2,3];
  r.remember(state,id,source,false,2,undefined,day);
  r.assess(state,id,source,false,false);
  assert.ok(r.record(state,id,source,day,false,false,false));
  for(const index of [a,b,c]){
    r.assess(state,id,index,true,false);
    assert.equal(r.record(state,id,index,day,true,false,false),false);
  }
  const check=()=>{
    const before=JSON.stringify(state);
    assert.equal(r.mastered(state,id),true);
    assert.deepEqual([...r.wins(state,id)],[a,b,c]);
    assert.equal(r.currentMastery(state,id),false);
    assert.equal(r.currentMastery(state,id,c),false);
    assert.equal(map.guestSkill(state,id,r).pendingReview,true);
    assert.doesNotMatch(progress.mastery(state,id,c)||'',/Mastered/);
    assert.doesNotMatch(progress.mastery(state,id,c,true),/Mastered/);
    assert.equal(r.queue(state,state.reviews[id].due)[0].status,'due');
    assert.equal(JSON.stringify(state),before);
  };
  check();
  const review=hint=>{
    const due=state.reviews[id].due;
    const next=r.pick(state,id,due,r.size?.(id)??16);
    r.assess(state,id,next,true,hint);
    assert.ok(r.record(state,id,next,due,true,true,hint));
  };
  review(true);
  check();
  for(const stage of [1,2,3]){
    review(false);
    assert.equal(state.reviews[id].stage,stage);
    assert.equal(r.currentMastery(state,id),true);
    assert.equal(r.currentMastery(state,id,c),true);
    assert.equal(map.guestSkill(state,id,r).state,'delayed');
  }
});

test('ignore malformed review dates and unvalidated extra rows',()=>{
  const r=load().GuestRecall,state={skillWins:{3:[0,1,2]}};
  assert.ok(r.record(state,3,3,100,false,false,false));
  const row=state.reviews[3];
  row.due=42;
  assert.equal(r.currentMastery(state,3),true);
  row.due=r.dueFor(100,0,false);
  assert.equal(r.currentMastery(state,3),false);
  assert.ok(r.record(state,3,4,row.due,true,true,false));
  state.reviews[3].others=[{...row,due:42},{stage:0,due:104}];
  assert.equal(r.currentMastery(state,3),true);
});

test('an outstanding operation pauses only matching sources and the whole skill',()=>{
  const window=load(),r=window.GuestRecall,state={skillWins:{3:[0,1,2]}};
  assert.ok(r.record(state,3,3,100,false,false,false));
  const pending=state.reviews[3];
  assert.ok(r.record(state,3,4,pending.due,true,true,false));
  // Supply the operation classifier and validated schedule used by expanded banks.
  const head=state.reviews[3];
  head.others=[{...pending,sourceItem:8,lastItem:8,day:head.day,due:head.due}];
  window.GuestRecall={...r,cleanReview:()=>head,sameOperation:(_,a,b)=>(a<8)===(b<8)};
  assert.equal(r.currentMastery(state,3),false);
  assert.equal(r.currentMastery(state,3,1),true);
  assert.equal(r.currentMastery(state,3,8),false);
  head.others=[];
  assert.equal(r.currentMastery(state,3),true);
});
