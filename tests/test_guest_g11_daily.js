'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const day=Date.UTC(2026,11,28)/86400000;
const topic=(i=6)=>({name:'Topic '+i,cards:Array([4,4,3,5,4,4][i]??4).fill({}),
  skills:Array.from({length:i<6?4:3},()=>({items:Array(4).fill({})}))});
function classroom(){
  const window={ClassCloud:{g12:false},G11Extension:[2,3,3,6,3,5,3,3].map((count,i)=>({
    key:i+6,title:'Chapter '+(i+5),topics:Array.from({length:count},()=>topic()),
    links:Array(count).fill([0,1,2,0])
  }))};
  const extra=JSON.stringify(Array.from({length:18},(_,i)=>topic(i+6)));
  for(const file of ['as-hardware-bank','as-processor-bank','networks','recall','card-plan','week-one',
    'transfer','follow-up','paper-focus','personal-review','weekly-goal','g11-plan','g11-daily']){
    const source=readFileSync(__dirname+'/../deploy/vercel/'+file+'.js','utf8');
    vm.runInNewContext(source.replace('/*NETWORK_TOPICS*/[]',extra),{window});
  }
  const topics=Array.from({length:6},(_,i)=>topic(i)).concat(window.GuestNetworks.topics);
  return {...window,topics};
}
const allSkills=Array.from({length:24},(_,i)=>i);
const fresh=()=>({days:[],goalCards:{},logs:{},tries:{},sessions:{},cards:{}});

test('the visible lesson follows actual progress and leaves a different practice chapter selected',()=>{
  const {G11Daily:d,ClassCloud}=classroom();
  const state={...fresh(),chapter:3,days:[day],goalCards:{[day]:0}};
  const today=day+2,skill=id=>({name:'Skill '+id});
  const original=JSON.stringify(state);
  assert.equal(d.describe(state,today,{ids:[5,7,4]},skill),'Ch. 1 · Complements and overflow');
  assert.equal(d.describe(state,today,{ids:[12,13,5]},skill),'Start with · Skill 12');
  assert.equal(d.describe(state,today,{ids:[12]},skill),'Focus · Skill 12');
  assert.equal(JSON.stringify(state),original);
  state.sessions.daily={day:today,ids:[5,7,4],results:[true],pos:1};
  assert.equal(d.describe(state,today,null,skill),'1 of 3 answered · Ch. 1 · Complements and overflow');
  state.sessions.daily.pos=0;
  assert.equal(d.describe(state,today,null,skill),'1 of 3 answered · Review your feedback');
  state.days.push(today);
  assert.equal(d.describe(state,today,null,skill),'');
  ClassCloud.g12=true;
  assert.equal(d.describe(fresh(),today,{ids:[0,1,2]},skill),'');
});

test('the first school week advances on completed days across New Year, including late starts',()=>{
  const {G11Daily:d,GuestCards:cards,GoalCard,topics}=classroom();
  const state={...fresh(),chapter:3};
  for(const [n,offset] of [1,2,4,5,6].entries()){
    const today=day+offset,plan=d.current(state,today,true);
    assert.equal(plan.step,n);
    assert.equal(plan.scope.chapter,undefined);
    const rows=d.mix(plan,today,allSkills,[]);
    assert.equal(new Set(rows).size,3);
    assert.ok(rows.every(id=>[[0,1,2,3],[4,5,6,7],[12,13,14,15],[16,17,18,19],
      [20,21,22,23,8,9,10,11]][n].includes(id)));
    const card=d.card(plan,today,topics,rows);
    assert.equal(Math.floor(card.id/10),[0,1,3,4,5][n]);
    assert.ok(rows.every(id=>!GoalCard.cardsFor(id).includes(card.id)));
    state.days.push(today);
    assert.equal(d.current(state,today,true).step,n);
    cards.record(state,card.id,today,true);state.goalCards[today]=card.id;
    assert.equal(d.current(state,today,true).step,n);
    assert.equal(state.chapter,3);
  }
  assert.equal(d.current(state,day+7,true).step,0);
  assert.match(d.current(state,day+7,true).label,/Bitmap/);
});

test('only scheduled G11 days use a temporary course, with separate weeks for SQL, files and assembly',()=>{
  const {G11Daily:d,ClassCloud,GuestNetworks:net,G11Plan}=classroom();
  const state={...fresh(),chapter:2,days:[day-1,day,day+1],goalCards:{[day-1]:1,[day+1]:2}};
  const before=JSON.stringify(state);
  assert.equal(d.current(state,day+3,true).step,1);
  assert.equal(d.current(state,day,false),null);
  assert.equal(d.current(state,day-1,true),null);
  ClassCloud.g12=true;
  assert.equal(d.current(state,day,true),null);
  ClassCloud.g12=false;
  for(const w of G11Plan.weeks){
    const plan=d.current(state,w.start,true);
    if(!w.chapter){assert.equal(plan,null);continue;}
    const key=w.chapter<3?w.chapter:w.chapter+1;
    assert.equal(plan.scope.chapter||1,key);
    assert.ok(plan.ids.length>=3);
    assert.ok(plan.ids.every(id=>net.inChapter(plan.scope,Math.floor(id/4))));
    if(w.week===5)assert.ok(plan.ids.every(id=>id<132));
    if(w.week===6)assert.ok(plan.ids.every(id=>id>=132));
    if([10,11,13,14].includes(w.week)){
      const split=4*(net.course(key).first+3);
      assert.ok(plan.ids.every(id=>(id>=split)===[11,14].includes(w.week)));
    }
  }
  assert.equal(JSON.stringify(state),before);
});

test('due skills are reserved and teacher and personal selections can still replace ordinary practice',()=>{
  const {G11Daily:d,GuestRecall,PersonalReview}=classroom();
  const state=fresh();
  state.skillWins={1:[0,1,2]};
  const pool=allSkills.filter(i=>i!==0);
  const reserved=d.mix(d.current(state,day,true),day,pool,[14],3);
  assert.equal(reserved[0],14);
  assert.ok(reserved.every(id=>![0,1,3].includes(id)));
  GuestRecall.remember(state,18,0,false,4);
  const plan=d.current(state,day,true),ids=d.mix(plan,day,allSkills,[]);
  ids[2]=12;
  PersonalReview.personalise({state:plan.scope,today:day,ids,due:[],pool:allSkills,pick:12});
  assert.ok(ids.includes(12)&&ids.includes(18));
});

test('two-topic chapters still allow two distinct make-ups without repeating the daily variant or card',()=>{
  const {G11Daily:d,G11Plan,GuestNetworks:net,WeeklyGoal,GuestRecall,topics}=classroom();
  const today=G11Plan.weeks.find(w=>w.chapter===5).start+3;
  const {scope}=d.current(fresh(),today,true);
  const first=net.course(6).first;
  scope.goalCards[today]=10*first;
  const log=scope.logs[today]=[0,1,2].map(k=>({id:first*4+k,index:GuestRecall.pick(scope,first*4+k,today,4)}));
  const before=JSON.stringify(scope),used=new Set(log.map(r=>r.id+'/'+r.index));
  const cards=new Set([scope.goalCards[today]]);
  for(const target of [today-1,today-2]){
    const round=WeeklyGoal.plan(scope,topics,today,target);
    assert.equal(round.ids.length,3);
    assert.ok(!cards.has(round.card));
    cards.add(round.card);
    for(const id of round.ids){
      const key=id+'/'+round.variants[id];
      assert.ok(!used.has(key));
      used.add(key);
    }
  }
  assert.equal(used.size,9);
  assert.equal(JSON.stringify(scope),before);
});
