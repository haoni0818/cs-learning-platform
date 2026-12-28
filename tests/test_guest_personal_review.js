'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const window={};
const topics=Array.from({length:18},()=>({skills:[{},{},{}]}));
for(const name of ['networks','recall','card-plan','paper-focus','personal-review']){
  const src=readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
  vm.runInNewContext(src.replace('/*NETWORK_TOPICS*/[]',JSON.stringify(topics)),{window});
}
const {PersonalReview:plan,GuestRecall:questions,GuestCards:cards}=window;
const today=100;
const choose=(state,pool,ids=[0,4,8],options={})=>{
  const next=ids.slice();
  plan.personalise({state,today,ids:next,due:[],pool,...options});
  return next;
};
function log(state,day,id,hintUsed,index=0){
  (state.days??=[]).push(day);
  (state.logs??={})[day]=[{id,index,correct:true,hintUsed,total:1}];
  (state.recent??={})[id]=index;
}

test('due work uses actual distinct errors and hints, with a bounded boost and no edits to schedules',()=>{
  const state={};
  questions.record(state,0,0,99,false);
  questions.record(state,4,0,95,false);
  questions.record(state,8,0,99,false);
  questions.remember(state,8,0,false,1);
  questions.remember(state,8,1,false,2);
  questions.record(state,12,0,98,false);
  questions.record(state,12,1,99,true,true,true);
  const homework={id:'follow',skill:3};
  const rows=[homework,...questions.queue(state,today)];
  const before=JSON.stringify([state,rows]);
  const ranked=plan.order(state,today,rows);
  assert.deepEqual(Array.from(ranked,r=>r.id),['follow',4,8,12,0]);
  assert.equal(plan.focus(state,today,[4,8]).reason,'Review overdue');
  assert.equal(plan.focus(state,today,[0,8]).reason,'2 open mistakes');
  assert.equal(plan.focus(state,today,[12]).reason,'Used a hint');
  assert.ok(![0,1].includes(questions.pick(state,12,today,16)));
  assert.equal(JSON.stringify([state,rows]),before);
  questions.remember(state,8,1,true,2);
  assert.equal(plan.focus(state,today,[8]).reason,'Missed question');
  questions.remember(state,8,0,true,1);
  assert.equal(plan.focus(state,today,[8]).reason,'Review due');
  questions.record(state,8,2,today,true,true,false);
  assert.equal(plan.focus(state,today,[8]),null);
});

test('a recent assisted success earns a new example until a later unaided response',()=>{
  const state={};
  log(state,98,15,true,3);
  const prior=JSON.stringify(state);
  assert.deepEqual(choose(state,[15]),[0,4,15]);
  assert.equal(plan.focus(state,today,[15]).reason,'Used a hint');
  assert.notEqual(questions.pick(state,15,today,16),3);
  assert.equal(JSON.stringify(state),prior);
  log(state,99,15,false,2);
  assert.deepEqual(choose(state,[15]),[0,4,8]);
  assert.equal(plan.focus(state,today,[15]),null);
  for(const entry of [{total:2},{hintUsed:undefined},{index:-1}]){
    const incomplete={};
    log(incomplete,99,15,true);
    Object.assign(incomplete.logs[99][0],entry);
    assert.equal(plan.focus(incomplete,today,[15]),null);
  }
});

test('only dated Again ratings suggest matching concepts in the selected chapter',()=>{
  const state={cards:{13:false}};
  const linked=[7,24,84];
  assert.equal(plan.focus(state,today,linked),null);
  for(const id of [13,60,210])cards.record(state,id,99,false);
  const original=JSON.stringify(state);
  assert.deepEqual(choose(state,linked),[0,7,8]);
  assert.equal(plan.focus(state,today,linked).id,7);
  assert.equal(JSON.stringify(state),original);
  state.chapter=2;
  assert.deepEqual(choose(state,linked,[28,32,36]),[28,32,24]);
  assert.equal(plan.focus(state,today,linked).id,24);
  state.chapter=3;
  assert.deepEqual(choose(state,linked,[60,88,64]),[60,84,64]);
  assert.deepEqual({...plan.focus(state,today,linked)},{id:84,reason:'Marked Again'});
  cards.record(state,210,today,false);
  assert.equal(plan.focus(state,today,linked),null);
  cards.record(state,210,today,true);
  assert.equal(plan.focus(state,today+2,linked),null);
});

test('extra practice can inform one rotating slot without overwriting a teacher choice or a review',()=>{
  const state={};
  questions.remember(state,16,2,false,4);
  assert.deepEqual(choose(state,[16]),[0,4,16]);
  assert.deepEqual(choose(state,[16],[0,4,8],{pick:8}),[0,16,8]);
  assert.deepEqual(choose(state,[16],[0,4,8],{pick:8,due:[0]}),[0,4,8]);
  assert.deepEqual(choose(state,[16],['follow',4,8],{due:['follow'],skip:16}),['follow',4,8]);
  assert.deepEqual(choose(state,[16],[0,4,8],{due:[4,8]}),[0,4,8]);
  assert.deepEqual(choose(state,[16],[0,4,16]),[0,4,16]);
  questions.assess(state,16,3,true,false);
  assert.equal(plan.focus(state,today,[16]),null);
});

test('protect G12 Paper 3 and programming, active sessions and skills between reviews',()=>{
  const state={chapter:3};
  log(state,99,92,true);
  const ids=[60,84,64];
  assert.deepEqual(choose(state,[92],ids),[60,92,64]);
  assert.deepEqual(choose(state,[92],ids,{pick:84}),ids);
  assert.deepEqual(choose(state,[92],ids,{due:[84]}),ids);
  assert.deepEqual(choose({...state,sessions:{daily:{day:today,ids}}},[92],ids),ids);
  questions.record(state,92,0,today,false);
  assert.deepEqual(choose(state,[92],ids),ids);
  for(const index of [0,1,2])questions.assess(state,92,index,true,false);
  assert.equal(plan.focus(state,today+1,[92]),null);
});
