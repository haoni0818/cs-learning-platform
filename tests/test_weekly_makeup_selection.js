'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const today=20817,account='test';
const topic=()=>({cards:Array(4).fill({}),skills:Array.from({length:3},()=>({items:Array(4).fill({})}))});
const early=JSON.stringify(Array.from({length:18},topic));
const points=readFileSync(__dirname+'/../bank_data/exam_points_v1.json','utf8');
const window={ClassCloud:{code:account}};
const source=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
for(const file of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
  'exam-points','networks','recall','card-plan','goal-week']){
  vm.runInNewContext(source(file).replace('/*NETWORK_TOPICS*/[]',early).replace('/*EXAM_BANK*/null',()=>points),{window});
}
const {GuestNetworks:net,GuestRecall:recall}=window;
const topics=Array.from({length:6},topic).concat(net.topics);
const fresh=chapter=>({chapter,days:[today],tries:{},logs:{},goalCards:{},skillMisses:{}});
function master(state,ids){
  for(const id of ids){
    for(let i=0;i<3;i++)recall.assess(state,id,i,true,false);
    state.tries[id]=3;
    assert.ok(recall.mastered(state,id));
  }
}
function client(storage=new Map()){
  class Clock extends Date{static now(){return today*86400000;}}
  const local={...window};
  vm.runInNewContext(source('weekly-goal'),{window:local,Date:Clock,location:{pathname:'/class/'},sessionStorage:{
    getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
  }});
  return local.WeeklyGoal;
}
const {plan}=client();

test('an AS make-up can replace a mastered skill without borrowing from the other day or Daily',()=>{
  const state=fresh(6);
  master(state,[145]);
  state.skillMisses[145]=[{corrected:false}];
  state.logs[today]=[144,284,285].map(id=>({id,index:0}));
  state.goalCards[today]=360;
  const first=plan(state,topics,today,today-1);
  assert.equal(first.ids.length,3);
  assert.ok(!first.ids.includes(145));
  master(state,first.ids);
  for(const id of first.ids)state.skillMisses[id]=[{corrected:false}];
  const before=JSON.stringify(state),second=plan(state,topics,today,today-2);
  assert.equal(new Set([...first.ids,...second.ids,144,284,285]).size,9);
  assert.equal(new Set([first.card,second.card,360]).size,3);
  assert.equal(JSON.stringify(state),before);
});

test('G12 prefers gaps to a mastered strand and can still top up a nearly or fully mastered round',()=>{
  const state=fresh(3),programming=id=>net.isProgramming(Math.floor(id/4));
  const pick=()=>[...plan(state,topics,today,today-1).ids];
  master(state,net.skills.filter(id=>net.inChapter(state,Math.floor(id/4))&&programming(id)));
  const open=pick();
  assert.equal(open.length,3);
  assert.ok(open.every(id=>!programming(id)&&!recall.mastered(state,id)));
  const last=open.slice(0,2);
  master(state,net.skills.filter(id=>net.inChapter(state,Math.floor(id/4))&&!last.includes(id)));
  const partial=pick();
  assert.ok(last.every(id=>partial.includes(id)));
  assert.ok(partial.some(programming));
  master(state,last);
  const before=JSON.stringify(state),full=pick();
  assert.equal(new Set(full).size,3);
  assert.equal(new Set(full.map(programming)).size,2);
  assert.equal(JSON.stringify(state),before);
});

test('an original AS triple and a replacement both resume after later attempts and wins',async()=>{
  for(const replace of [false,true]){
    const state=fresh(6),storage=new Map(),ui=client(storage);
    if(replace)master(state,[145]);
    const round={...ui.plan(state,topics,today,today-1),target:today-1,today,account,chapter:6};
    if(replace)assert.ok(round.ids.includes(153));
    else assert.deepEqual([...round.ids],[145,146,148]);
    assert.ok(window.GuestCards.record(state,round.card,today,false));
    ui.pause({catchUp:round,pos:0,results:[]},state);
    master(state,round.ids);
    assert.ok(plan(state,topics,today,today-1).ids.every(id=>!round.ids.includes(id)));
    const again=client(storage),actions=[];
    const node=()=>({classList:{add(){},toggle(){}},setAttribute(){},replaceChildren(){}});
    const week={...node(),isConnected:true,querySelector:s=>s==='.goal-dates'?node():null};
    window.ClassCloud.attendance=async()=>({today,monday:today-2,days:[{day:today,kind:'normal'}]});
    let resumed;
    again.mount(week,{today,state,topics,available:true,lineIcon(){},home(){},add:node,
      button:(p,cls,title,click)=>actions.push({title,click}),begin:r=>{resumed=r;}});
    await again.refresh();
    await actions.find(a=>a.title.startsWith('Resume ')).click();
    assert.deepEqual([...resumed.ids],[...round.ids]);
    assert.deepEqual({...resumed.variants},{...round.variants});
  }
});
