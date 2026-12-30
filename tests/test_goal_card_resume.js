'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = file => readFileSync(path.join(__dirname, '../deploy/vercel',file), 'utf8');
const study = source('study.js');
const section = (start,end) => study.slice(study.indexOf(start),study.indexOf(end,study.indexOf(start)));

function fixture() {
  const state={cards:{},sessions:{}};
  const window={ClassCloud:{code:'a'}};
  vm.runInNewContext(source('recall.js'),{window});
  let article,actions,returns=0;
  const noop=()=>{};
  const add=(host,tag,cls)=> {
    const el={dataset:{},classList:{add:noop},isConnected:true,children:[],setAttribute:noop,
      focus:noop,scrollIntoView:noop,querySelector:()=>null,replaceChildren(){this.children=[];}};
    if(cls==='memory')article=el;
    host.children?.push(el);
    return el;
  };
  const env={window,state,slot:'cardGoal',profiles:{id:'a',cloud:true},renderedDay:8,
    day:()=>env.today,today:8,todayCard:()=>({id:0}),profileKey:()=>env.profiles.id,
    concept:()=>({front:'What?',back:'Answer'}),cardTopic:()=>({name:'Topic'}),
    add,sketch:noop,terms:noop,linkNotes:noop,marks:()=>({mount:noop}),sceneProgress:noop,rememberScenes:noop,
    button(host,cls,name,fn){actions.set(name,fn);return add(host,'button',cls);},
    home(){returns++;env.session=null;},advance(){delete state.sessions.cardGoal;env.home();},
    rebuildSession(key,ids,title){state.sessions[key]={ids,day:env.today,pos:0,results:[],cards:true,title};env.start(key);},
    start(key){env.session=state.sessions[key];env.render({append(view){article=view;}},env.session.ids[0]);}
  };
  const api=vm.runInNewContext(section('const goalFaces=', '// Explicit concept')+
    section('function startGoalCard()', 'function backToToday()')+'\n({flashcard,startGoalCard})',env);
  env.render=api.flashcard;
  return {env,state,open(){
    if(!state.sessions.cardGoal)actions=new Map();
    api.startGoalCard();return article;
  },press:name=>actions.get(name)(),returns:()=>returns};
}

test('card zero resumes both faces privately and credits only the explicit rating',()=>{
  const {env,open,press,state}=fixture();
  const first=open(),before=JSON.stringify(state);
  env.home();
  assert.equal(open(),first);
  press('Unsure');env.home();
  assert.equal(open(),first);
  assert.equal(JSON.stringify(state),before);
  press('Again');
  assert.equal(state.goalCards[8],0);
  assert.equal(state.cards[0],false);
  assert.deepEqual([...state.cardConfidence.unsure],[1,0]);
  assert(!state.sessions.cardGoal);
  env.today=env.renderedDay=9;
  assert.notEqual(open(),first);
});

for(const step of ['flip','rate','switch profile'])test('stale goal receives no credit on '+step,()=>{
  const {env,state,open,press,returns}=fixture();
  const original=open();
  if(step!=='flip')press('Sure');
  const before=JSON.stringify(state);
  if(step==='switch profile')env.window.ClassCloud.code=env.profiles.id='b';
  else env.today++;
  press(step==='flip'?'Sure':'Got it');
  assert.equal(returns(),1);
  assert.equal(JSON.stringify(state),before);
  env.renderedDay=env.today;
  assert.notEqual(open(),original);
});
