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
  assert.equal(topics.length,24);
  const state=fresh();
  assert.equal(FirstSteps.phase(state,'#today'),null);
  assert.equal(pick(state,24).id,150);
  state.sessions.daily={...session([60,61,62]),day:24};
  assert.equal(pick(state,24).id,160);
  // Sunday day 24 miss, due Monday day 25, so the concept card links today.
  assert.ok(GuestRecall.record(state,60,0,24,false));
  assert.equal(pick(state,24).id,160);
  state.sessions.daily.results.push(false);
  assert.deepEqual({...pick(state,24)},{id:150,reason:'From a missed question'});
  state.chapter=2;
  assert.equal(pick(state,24).id,60);
  delete state.chapter;
  assert.equal(pick(state,24).id,0);
});

test('fresh cards alternate the new topics with theory while protecting pending answers',()=>{
  const s=fresh();
  s.cardReviews={};
  for(const [n,id] of [150,210,160,170,220,180,190,230,200].entries()){
    assert.equal(pick(s,20+n).id,id);
    s.cards[id]=true;
    s.cardReviews[id]={day:20+n,stage:4,due:34+n};
  }
  const early=fresh();
  early.cardReviews={150:{day:19,stage:2,due:22}};early.cards[150]=true;
  assert.equal(GoalCard.pick(early,20,topics,[84]).id,211);
});

test('due cards and recent misses follow the selected track and avoid an early repeat',()=>{
  const state=fresh();
  for(const id of [2,63,203])assert.ok(GuestCards.record(state,id,19,false));
  assert.deepEqual({...pick(state,24)},{id:203,reason:'Marked Again'});
  assert.ok(GuestCards.record(state,203,24,true));
  // Sunday day 24 miss, due Monday day 25, so the concept card links today.
  assert.ok(GuestRecall.record(state,82,0,24,false));
  assert.deepEqual({...pick(state,24)},{id:202,reason:'From a missed question'});
  assert.ok(GuestCards.record(state,202,24,true));
  const before=structuredClone(state);
  assert.ok(![202,203].includes(pick(state,24).id));
  state.chapter=2;
  assert.equal(pick(state,24).id,63);
  delete state.chapter;
  assert.equal(pick(state,24).id,2);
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
  assert.equal(practice(),21);
  for(let i=21;i<24;i++)for(let j=0;j<3;j++)state.passed[4*i+j]=true;
  assert.equal(practice(),15);
  assert.equal(closest(),null);
});

test('all G12 choices share both hint styles with no sender fields and retain valid bookmarks',()=>{
  const state=fresh(), hints=new Set();
  for(let i=15;i<24;i++){
    for(let j=0;j<4;j++){
      assert.ok(StudyMarks.toggle(state,{kind:'card',id:10*i+j}));
      const skill=4*i+j;
      const ref={kind:'practice',id:skill,index:skill<84?3:15};
      if(j===3){
        assert.equal(StudyMarks.toggle(state,ref),false);
        assert.equal(PeerQuestion.url({skill,index:0,style:0}),null);
        continue;
      }
      assert.ok(StudyMarks.toggle(state,ref));
      for(let index=0;index<(skill<84?4:16);index++){
        const item=topics[i].skills[j].items[index];
        const related=skill<84?[0,1,2,3]:[0,4,8,12].map(n=>n+index%4);
        assert.deepEqual([...PeerQuestion.options(topics,skill,index)],related.filter(n=>n!==index));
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
  assert.equal(hints.size,216);
  assert.equal(StudyMarks.list(state).length,63);
  for(const suffix of ['1/60/0/0','3/60/0/0','2/96/0/0','2/82/4/1','2/82/0/2']){
    assert.equal(PeerQuestion.parse(topics,'#challenge/'+suffix),null);
  }
  for(const suffix of ['1/23/15/0','2/24/0/1','2/58/3/1'])assert.ok(PeerQuestion.parse(topics,'#challenge/'+suffix));
});

test('daily G12 rotation mixes programming and Paper 3 without exhausting either strand',()=>{
  const {GuestNetworks:bank}=window;
  const state={...fresh(),tries:{}},tracked=new Set();
  const all=bank.skills.filter(id=>id>=60);
  for(let day=0;day<9;day++){
    for(const extra of [true,false]){
      const pool=bank.cycle(state,day,extra);
      assert.deepEqual([...pool].sort((a,b)=>a-b),[...all]);
      assert.ok(pool[0]<84&&pool[1]>=84&&pool[2]<84);
      if(!extra)for(const id of pool.slice(0,3)){
        tracked.add(id);state.tries[id]=(state.tries[id]||0)+1;
      }
    }
  }
  assert.equal(tracked.size,27);
  for(const id of all)state.tries[id]=id>=84?5:0;
  assert.ok(bank.cycle(state,55,false)[1]>=84);
  const links=[[84,85,86,84],[88,89,90,89],[92,93,94,92]];
  for(const [i,row] of links.entries()){
    for(const [j,id] of row.entries())assert.equal(bank.links.get(210+i*10+j),id);
    assert.ok(bank.sketches[i+15]?.startsWith('M'));
  }
  state.chapter=2;
  assert.ok(bank.cycle(state,55,false).every(id=>id>=24&&id<60));
});
