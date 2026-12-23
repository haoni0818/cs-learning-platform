'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const {readFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const root = path.join(__dirname,'..');
const [first,choices] = JSON.parse(execFileSync(process.platform==='win32'?'python':'python3',[
  '-B','-c','import json; from scripts.build_vercel import bank; from scripts.guest_advanced import public_topics; print(json.dumps([bank()["topics"], public_topics()]))',
],{cwd:root,encoding:'utf8'}));
const window = {};
for(const module of ['networks','recall','week-one','transfer','follow-up','card-plan',
  'first-steps','topic-plan','marks','week-insight','challenge']) {
  const code=readFileSync(path.join(root,'deploy/vercel/'+module+'.js'),'utf8');
  vm.runInNewContext(code.replace('/*NETWORK_TOPICS*/[]',()=>JSON.stringify(choices)),{window});
}
const topics=first.concat(window.GuestNetworks.topics);
const {FirstSteps,GoalCard,GuestCards,GuestRecall,TopicPlan,StudyMarks,WeekInsight,PeerQuestion}=window;
const pick=(state,day=20)=>GoalCard.pick(state,day,topics);
const fresh=()=>({chapter:3,days:[],cards:{},passed:{},sessions:{}});
const session=ids=>({ids,day:20,results:[],pos:0});

test('a new Paper 3 learner gets a card outside the pending questions, never the Chapter 1 guide',()=>{
  assert.equal(topics.length,21);
  const state=fresh();
  assert.equal(FirstSteps.phase(state,'#today'),null);
  assert.equal(pick(state).id,150);
  state.sessions.daily=session([60,61,62]);
  assert.equal(pick(state).id,160);
  assert.ok(GuestRecall.record(state,60,0,20,false));
  assert.equal(pick(state).id,160);
  state.sessions.daily.results.push(false);
  assert.deepEqual({...pick(state)},{id:150,reason:'From a missed question'});
  state.chapter=2;
  assert.equal(pick(state).id,60);
  delete state.chapter;
  assert.equal(pick(state).id,0);
});

test('due cards and recent misses follow the selected track and avoid an early repeat',()=>{
  const state=fresh();
  for(const id of [2,63,203])assert.ok(GuestCards.record(state,id,19,false));
  assert.deepEqual({...pick(state)},{id:203,reason:'Marked Again'});
  assert.ok(GuestCards.record(state,203,20,true));
  assert.ok(GuestRecall.record(state,82,0,20,false));
  assert.deepEqual({...pick(state)},{id:202,reason:'From a missed question'});
  assert.ok(GuestCards.record(state,202,20,true));
  const before=structuredClone(state);
  assert.ok(![202,203].includes(pick(state).id));
  state.chapter=2;
  assert.equal(pick(state).id,63);
  delete state.chapter;
  assert.equal(pick(state).id,2);
  state.chapter=3;
  assert.deepEqual(structuredClone(state),before);
});

test('Paper 3 practice uses absolute topic IDs and keeps paused work through a track change',()=>{
  const state=fresh();
  const practice=()=>WeekInsight.next({state,today:20,topics,practice:i=>i}).go();
  const closest=()=>TopicPlan.closest(state,topics,20);
  assert.equal(practice(),15);
  assert.equal(closest().topic,15);
  state.passed={60:true,61:true,62:true};
  assert.equal(practice(),16);
  state.sessions['skills-20']=session([80,81,82]);
  assert.equal(closest().key,'skills-20');
  state.sessions.focus=session([77,78]);
  assert.equal(closest().topic,19);
  state.chapter=2;
  assert.equal(practice(),6);
  assert.equal(closest().topic,6);
  state.chapter=3;
  assert.equal(TopicPlan.pending(state,topics,20).topic,19);
  for(let i=15;i<21;i++)for(let j=0;j<3;j++)state.passed[4*i+j]=true;
  assert.equal(practice(),15);
  assert.equal(closest(),null);
});

test('all Paper 3 choices share both hint styles with no sender fields and retain valid bookmarks',()=>{
  const state=fresh(), hints=new Set();
  for(let i=15;i<=20;i++){
    for(let j=0;j<4;j++){
      assert.ok(StudyMarks.toggle(state,{kind:'card',id:10*i+j}));
      const skill=4*i+j;
      const ref={kind:'practice',id:skill,index:3};
      if(j===3){
        assert.equal(StudyMarks.toggle(state,ref),false);
        assert.equal(PeerQuestion.url({skill,index:0,style:0}),null);
        continue;
      }
      assert.ok(StudyMarks.toggle(state,ref));
      for(let index=0;index<4;index++){
        const item=topics[i].skills[j].items[index];
        assert.deepEqual([...PeerQuestion.options(topics,skill,index)],[0,1,2,3].filter(n=>n!==index));
        for(const style of [0,1]){
          const hash='#challenge/2/'+skill+'/'+index+'/'+style;
          const q=PeerQuestion.parse(topics,hash);
          assert.equal(q.item,item);
          assert.equal(PeerQuestion.url({...q,answer:'private',score:1}),'https://haoni0818.github.io/cs-learning-platform/'+hash);
          if(style===0)assert.equal(q.hint,item.hint);
          else{
            assert.ok(q.hint.trim() && q.hint!==item.hint);
            assert.ok(item.options.every(o=>!q.hint.toLowerCase().includes(o.toLowerCase())),q.hint);
            hints.add(q.hint);
          }
        }
      }
    }
  }
  assert.equal(hints.size,72);
  assert.equal(StudyMarks.list(state).length,42);
  for(const suffix of ['1/60/0/0','3/60/0/0','2/84/0/0','2/82/4/1','2/82/0/2']){
    assert.equal(PeerQuestion.parse(topics,'#challenge/'+suffix),null);
  }
  for(const suffix of ['1/23/15/0','2/24/0/1','2/58/3/1'])assert.ok(PeerQuestion.parse(topics,'#challenge/'+suffix));
});
