'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const path = require('node:path');

const window = {};
for (const file of ['week-one','transfer','week-insight']) {
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8'),{window});
}
const {summary,next} = window.WeekInsight;
const today = Date.UTC(2027,0,2)/86400000;
const topics = ['Number systems','Signed integers'].map(name=>({
  name,cards:[{},{}],skills:Array.from({length:4},(_,i)=>({name:name+' '+i,items:[{},{}]}))
}));
const miss = (id,index=0) => ({id,index,correct:false,hintUsed:false});
const pass = (id,hintUsed,index=0) => ({id,index,correct:true,hintUsed});

test('attendance counts each goal date once, keeping missing rounds out of the denominator',()=>{
  const logs = {
    [today-7]:[pass(0,false),pass(1,false),pass(2,false)],
    [today-6]:[miss(0),pass(1,true),pass(2)],
    [today-4]:[pass(0,false),pass(1,false),pass(2,false)],
    [today-2]:[miss(0),pass(1,true)],
    [today]:[pass(0,false,1),pass(2,false),miss(3)],
  };
  const state = {days:[today-7,today-6,today-3,today-2,today,today,today+1],logs,
    goalCards:{[today-6]:0,[today-5]:1,[today-4]:99,[today+1]:10},
    skillMisses:{0:[{index:0,corrected:true}]},passed:{0:true}};
  const before = JSON.stringify(state);
  const s = summary({state,today,topics});
  assert.equal(s.active,5);
  assert.equal(s.days.length,7);
  assert.deepEqual(s.days.map(d=>d.total ? d.score+'/'+d.total : null).join(','),'2/3,,,,,,2/3');
  assert.ok(s.days[0].daily && s.days[0].card);
  assert.equal(s.missing,2);
  assert.equal(s.rounds,2);
  assert.equal(s.correct,4);
  assert.equal(s.solo,2);
  assert.equal(s.helped,1);
  assert.equal(s.unknown,1);
  assert.equal(s.gain.skill,'Number systems 0');
  assert.equal(s.gain.from,today-6);
  assert.equal(s.gain.to,today);
  assert.equal(s.gain.helped,false);
  assert.equal(JSON.stringify(state),before);
});

test('History keeps zero scores and separates operations across Monday',()=>{
  const monday = Date.UTC(2027,0,4)/86400000;
  const bank = [{skills:[{name:'Conversions',items:[{},{},{}]}]}];
  const state={days:[monday-2,monday-1,monday],logs:{
    [monday-2]:[{...miss(0),total:1}],
    [monday-1]:[{...pass(0,false,1),total:1}],
    [monday]:[{...pass(0,false,2),total:1}]
  }};
  window.GuestRecall={sameOperation:(_id,a,b)=>a%2===b%2};
  try{
    const before=summary({today:monday-1,topics:bank,state});
    assert.equal(before.gain,null);
    const after=summary({today:monday,topics:bank,state});
    assert.equal(after.days[4].score,0);
    assert.equal(after.days[4].total,1);
    assert.equal(after.gain.from,monday-2);
    assert.equal(after.gain.to,monday);
  }finally{delete window.GuestRecall;}
});

test('homework follow-ups stay distinct and progress needs a fresh prompt with explicit hint evidence',()=>{
  const id = window.WeekOne.items[0].id;
  const view = row=>summary({today,topics,state:{days:[today-1,today],logs:{
    [today-1]:[pass(id,true),miss(0),miss(1)],
    [today]:[row,pass(0,false),pass(1,undefined,1)]
  }}});
  assert.equal(view(pass(id,false,0)).gain,null);
  assert.equal(view(pass(id,true,1)).gain,null);
  assert.equal(view(pass(id,undefined,1)).gain,null);
  assert.equal(view(pass(id,false,1)).gain.skill,window.WeekOne.items[0].topic);
  assert.equal(view(pass(id,false,1)).gain.helped,true);
  assert.equal(view(pass('invalid',false,1)).missing,1);
});

test('a short correction round mixes recent exact misses across dates, without changing first attempts',()=>{
  const logs={
    [today-7]:[miss(7),miss(6),miss(5)],
    [today-5]:[miss(6),miss(5)],
    [today-3]:[miss(0),miss(1),miss(2)],
    [today-2]:[miss(0,1),miss(3),miss(4)],
    [today]:[miss(0),pass(3,false),miss(1)]
  };
  const state={logs,days:Object.keys(logs).map(Number)};
  const before=JSON.stringify(state);
  const {batch,fixed}=window.WeekInsight.corrections({today,state,topics,pending:()=>true,
    corrected:row=>row.id===1});
  assert.equal(fixed,1);
  assert.deepEqual(JSON.parse(JSON.stringify(batch)),[
    {day:today,id:0,index:0},{day:today-2,id:4,index:0},{day:today-3,id:2,index:0}
  ]);
  const {batch:single}=window.WeekInsight.corrections({today,state,topics,pending:id=>id===0});
  assert.equal(single.length,2);
  assert.equal(single[1].index,1);
  assert.equal(window.WeekInsight.corrections({today,state,topics,pending:()=>false}).batch.length,0);
  assert.equal(JSON.stringify(state),before);
});

test('a correction never offers a live question or a stale homework follow-up',()=>{
  const study=readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
  const state={skillMisses:{1:[{index:0,via:1,corrected:false},{index:1,via:5,corrected:false}]},
    sessions:{daily:{day:20,pos:0,ids:[0,1],item:0,results:[],variants:{1:1}}}};
  const helper=study.slice(study.indexOf('  function heldPrompt('),study.indexOf('  function pendingPrompt('));
  const pending=vm.runInNewContext(helper+study.slice(study.indexOf('  function pendingCorrection('),
    study.indexOf('  function openWeek('))+'\npendingCorrection',{state,day:()=>20,
    skillFor:id=>({items:[{prompt:'Q'+id},{prompt:'Another '+id},{prompt:'  Q'+id}]}),
    reviewFor:id=>id==='hw'?{misses:[{index:0,corrected:false}]}:undefined});
  assert.equal(pending(1,0),true);
  assert.equal(pending(1,1),false);
  state.sessions.daily.results=[false];
  assert.equal(pending(1,1),false);
  assert.equal(pending('old',0),false);
  assert.equal(pending('hw',0),true);
  state.sessions.daily={day:20,pos:0,ids:[1],item:0,results:[]};
  assert.equal(pending(1,0),false);
  assert.equal(pending(1,1),true);
  state.sessions.daily.item=2;
  assert.equal(pending(1,0),false);
  state.sessions={};
  state.reviews={1:{due:19,paused:{day:20,index:2}}};
  assert.equal(pending(1,0),false);
  state.reviews[1].paused.day=19;
  assert.equal(pending(1,0),true);
  state.skillMisses[1][1].corrected=true;
  assert.equal(pending(1,1),false);
});

test('an unfinished daily goal, next review and topic practice are offered one at a time',()=>{
  const clicks=[];
  const opts={state:{days:[],passed:{0:true,1:true,2:true,3:true}},today,topics,
    upcoming:[{name:'Binary to hex',due:today+1}],daily:()=>clicks.push('daily'),
    review:()=>clicks.push('review'),practice:i=>clicks.push(i)};
  assert.equal(summary(opts).active,0);
  assert.deepEqual(clicks,[]);
  next(opts).go();
  opts.state.days.push(today);
  assert.match(next({...opts,card:()=>{}}).label,/flashcard/);
  assert.match(next(opts).note,/Tomorrow/);
  opts.upcoming[0].due=today-2;
  assert.match(next(opts).note,/Ready now/);
  next(opts).go();
  opts.upcoming=[];
  next(opts).go();
  assert.deepEqual(clicks,['daily','review',1]);
});

test('one optional suggestion follows both goals and takes precedence over tomorrow',()=>{
  const suggestion={label:'Explain it again',note:'Optional · Network reach',go:()=>true};
  const options={state:{days:[]},today,topics,daily:()=>{},card:()=>{},suggestion,
    upcoming:[{due:today+1,name:'Another skill'}],review:()=>{}};
  assert.equal(next(options).label,'Start daily three');
  options.state.days.push(today);
  assert.equal(next(options).label,'Review one flashcard');
  assert.equal(next({...options,card:null}),suggestion);
});
