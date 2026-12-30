'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const code=readFileSync(__dirname+'/../deploy/vercel/study.js','utf8');
const source=code.slice(code.indexOf('  function trimReviewBatch('),code.indexOf('  function when(d)'));
const today=20817;
function batch(ids,overrides={}){
  return {day:today,ids,scheduled:ids,pos:0,results:[],item:2,hintUsed:true,...overrides};
}
function fixture(run){
  const state={sessions:{scheduled:run,daily:batch([1,4,5]),single:batch([1])},
    days:[today-1],reviews:{1:{due:today+5}},reviewHints:{2:{day:today,index:3}}};
  const trim=vm.runInNewContext(source+'\ntrimReviewBatch',{state,followSkills:new Set(['paper'])});
  return {state,refresh:(...due)=>trim(due.map(id=>typeof id==='object'?id:{id}),today)};
}

test('a check completed singly leaves the other due checks in order, with no inherited hint',()=>{
  const run=batch([1,2,84],{variants:{1:2,84:3}});
  const {state,refresh}=fixture(run);
  const unrelated=()=>JSON.stringify([state.sessions.daily,state.sessions.single,state.reviewHints,state.reviews,state.days]);
  const before=unrelated();
  assert.equal(refresh(84,2,3),true);
  assert.deepEqual(run.ids,[2,84]);
  assert.deepEqual(run.scheduled,[2,84]);
  assert.deepEqual(run.variants,{84:3});
  assert.equal(run.pos,0);
  assert.equal(run.item,undefined);
  assert.equal(run.hintUsed,undefined);
  assert.equal(unrelated(),before);
  assert.equal(refresh(2,84),false);
});
test('a valid current draft keeps its identity until checked, then feedback keeps its item and hint',()=>{
  const run=batch([1,2,3],{pos:1,results:[false],variants:{1:1}});
  const {refresh}=fixture(run);
  const draft=JSON.stringify(run);
  assert.equal(refresh(2),false);
  assert.equal(JSON.stringify(run),draft);
  run.results.push(true);run.reviewed=true;run.variants[2]=2;
  assert.equal(refresh(),true);
  assert.deepEqual(run.ids,[1,2]);
  assert.deepEqual(run.results,[false,true]);
  assert.equal(run.pos,1);
  assert.equal(run.item,2);
  assert.equal(run.hintUsed,true);
  assert.equal(run.reviewed,true);
  assert.deepEqual(run.variants,{1:1,2:2});
});
test('an obsolete homework variant is skipped without losing a distinct outstanding review',()=>{
  const run=batch(['paper',2],{variants:{paper:2}});
  const {refresh}=fixture(run);
  assert.equal(refresh({id:'paper',index:2},2),false);
  assert.equal(refresh({id:'paper',index:3},2),true);
  assert.deepEqual(run.ids,[2]);
  assert.deepEqual(run.variants,{});
});
test('remove an empty batch, keep a prior result, and leave yesterday to normal rollover',()=>{
  const empty=fixture(batch([1,2]));
  assert.equal(empty.refresh(),true);
  assert.equal(empty.state.sessions.scheduled,undefined);
  const partial=batch([1,2],{pos:1,results:[true]});
  assert.equal(fixture(partial).refresh(),true);
  assert.deepEqual(partial.ids,[1]);
  assert.deepEqual(partial.results,[true]);
  assert.equal(partial.pos,1);
  const old=batch([1,2],{day:today-1});
  assert.equal(fixture(old).refresh(2),false);
  assert.deepEqual(old.ids,[1,2]);
});

test('a card application returns to the current entry point and clears only the application',()=>{
  const origin=code.slice(code.indexOf('  function applyingFromMistakes('),code.indexOf('  function backToDeck('));
  const advance=code.slice(code.indexOf('  function advance('),code.indexOf('  function finish(panel)'));
  for(const [mode,fromGoalReview,expected] of [['mistakes',false,'mistakes'],['cards',false,'cards'],
      ['skills',true,'today'],['mistakes',true,'today']]){
    const sessions={apply:{},daily:{day:today}};
    const route=vm.runInNewContext(origin+advance+'\nadvance()',{
      state:{sessions},session:sessions.apply,slot:'apply',mode,fromGoalReview,save(){},
      backToDeck:()=>'cards',backToToday:()=>'today',backToMistakes:()=>'mistakes',
    });
    assert.equal(route,expected);
    assert.deepEqual(sessions,{daily:{day:today}});
  }
});
