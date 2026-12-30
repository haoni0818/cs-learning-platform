'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const browser = {};
for (const name of ['recall','topic-plan']) {
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),{window:browser});
}
const topics = ['Number systems','Signed integers','Character encoding','Images','Sound sampling','Data compression']
  .map(name => ({name,skills:Array.from({length:4},()=>({items:[{},{}]}))}));
const copy = value => JSON.parse(JSON.stringify(value));
const pick = (state,day=30) => copy(browser.TopicPlan.closest(state,topics,day));
const pending = state => copy(browser.TopicPlan.pending(state,topics,30));
const pass = (...ids) => Object.fromEntries(ids.map(id=>[id,true]));
const session = (ids,rest={}) => ({day:28,ids,cards:false,pos:0,results:[],...rest});

test('only credit-bearing practice results count, including the end of the bank', () => {
  const state = {
    passed:{0:1,1:'true',2:false}, cards:{0:true,1:true,2:true}, tries:{3:4},
    skillMisses:{0:[{index:1,corrected:true}]}, days:[28],
    homework:{draft:{current:1}}, sessions:{daily:session([4,5,6])},
  };
  assert.deepEqual(pick(state),{
    topic:0,name:'Number systems',passed:0,total:4,remaining:[0,1,2,3],resume:false,key:'focus',
  });
  state.passed = pass(...Array.from({length:23},(_,i)=>i));
  const before = copy(state);
  assert.deepEqual(pick(state),{
    topic:5,name:'Data compression',passed:3,total:4,remaining:[23],resume:false,key:'focus',
  });
  assert.deepEqual(state,before);
  state.passed[23] = true;
  assert.equal(pick(state),null);
});

test('a due unpassed skill wins ties on its due day, leaving the review intact', () => {
  const state = {passed:pass(1,2,8,9)};
  // Skill 10 is due Monday day 32; skill 18 has been due since day 25.
  browser.GuestRecall.record(state,10,0,31,false);
  browser.GuestRecall.record(state,18,1,24,false);
  const before = copy(state);
  assert.equal(pick(state,31).topic,0);
  assert.equal(pick(state,32).topic,2);
  assert.deepEqual(copy(state),before);
  browser.GuestRecall.record(state,10,1,32,true,true);
  assert.equal(pick(state,32).topic,0);
  browser.GuestRecall.record(state,8,0,30,false);
  assert.equal(pick(state,32).topic,0);
});

test('an unfinished focus takes precedence over a regular paused unit and nearer new work', () => {
  const state = {passed:pass(0,1,2,12,19), sessions:{
    'skills-3':session([12,13,14,15],{pos:1,results:[true]}),
    focus:session([16,17,18],{results:[false],item:0}),
  }};
  const before = copy(state);
  assert.deepEqual(pick(state),{
    topic:4,name:'Sound sampling',passed:1,total:4,remaining:[16,17,18],resume:true,key:'focus',
  });
  assert.deepEqual(state,before);
  delete state.sessions.focus;
  assert.deepEqual(pick(state),{
    topic:3,name:'Images',passed:1,total:4,remaining:[13,14,15],resume:true,key:'skills-3',
  });
  // Other practice has passed every question left in this session.
  state.passed = pass(0,1,2,13,14,15);
  assert.equal(pick(state).topic,0);
});

test('legacy retries, completed sessions and malformed entries cannot displace genuine progress', () => {
  const state = {passed:pass(5,6,7),sessions:{}};
  for (const bad of [
    {title:'Review'}, {optional:true}, {cards:true}, {day:31}, {ids:[8,9,10,12]},
    {ids:[8,8,10,11]}, {ids:[8,9]}, {pos:1}, {results:['yes']}, {results:[true]},
    {results:[true],item:99}, {pos:3,results:[false,false,false,false],item:1},
  ]) {
    state.sessions['skills-2'] = session([8,9,10,11],bad);
    assert.equal(pick(state).topic,1);
  }
  for (const bad of [{title:'Review'}, {optional:true}, {ids:[10,'11']}, {ids:[9,10,12]}]) {
    state.sessions.focus = session([9,10],bad);
    assert.equal(pending(state),null);
    assert.equal(pick(state).topic,1);
  }
});

test('final feedback remains resumable even after earning the final skill', () => {
  const state = {passed:pass(...Array.from({length:24},(_,i)=>i)),sessions:{
    focus:session([23],{results:[true],item:1}),
  }};
  assert.equal(pick(state),null);
  assert.deepEqual(pending(state),{
    topic:5,name:'Data compression',passed:4,total:4,remaining:[],resume:true,key:'focus',
  });
  state.sessions.focus.pos = 1;
  delete state.sessions.focus.item;
  assert.ok(pending(state)?.resume);
  delete state.sessions.focus;
  assert.equal(pending(state),null);
});

test('only one pinned skill may move ahead of a topic in normal bank order', () => {
  const key='skills-2', state={sessions:{},passed:pass(5,6,7)};
  const resume=(ids,variants)=>{
    state.sessions[key]=session(ids,{variants});
    return pick(state);
  };
  assert.equal(resume([10,8,9,11],{10:0}).key,key);
  assert.equal(resume([11,8,9,10],{11:1}).key,key);
  for(const [ids,variants] of [
    [[10,8,9,11],undefined], [[10,8,9,11],{8:0}], [[10,8,9,11],{10:2}],
    [[10,8,9,11],{10:'0'}], [[10,8,11,9],{10:1}], [[11,10,8,9],{11:0,10:1}],
    [[10,8,8,11],{10:1}], [[10,8,11],{10:1}], [[10,8,9,12],{10:1}],
  ]) {
    assert.equal(resume(ids,variants).topic,1,JSON.stringify({ids,variants}));
  }
});
