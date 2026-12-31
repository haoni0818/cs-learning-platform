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
    home(){returns++;env.session=null;},
    advance(){env.session.pos++;if(env.session.pos===env.session.ids.length)delete state.sessions[env.slot];env.home();},
    rebuildSession(key,ids,title){state.sessions[key]={ids,day:env.today,pos:0,results:[],cards:true,title};env.start(key);},
    start(key){env.slot=key;env.session=state.sessions[key];env.render({append(view){article=view;}},env.session.ids[env.session.pos]);}
  };
  const api=vm.runInNewContext(section('const goalFaces=', '// Explicit concept')+
    section('function startGoalCard()', 'function backToToday()')+'\n({flashcard,startGoalCard})',env);
  env.render=api.flashcard;
  return {env,state,open(){
    if(!state.sessions.cardGoal)actions=new Map();
    api.startGoalCard();return article;
  },deck(key='cards-0'){
    if(!state.sessions[key]){
      actions=new Map();
      state.sessions[key]={day:env.today,cards:true,pos:1,ids:[1,0,2],results:[true]};
    }
    env.start(key);return article;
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

for(const key of ['cards-0','cardReview']){
  test(key+' keeps an interrupted front and back in this document without an extra rating',()=>{
    const {env,state,deck,press}=fixture();
    const first=deck(key),before=JSON.stringify(state);
    env.home();
    assert.equal(deck(key),first);
    press('Unsure');env.home();
    assert.equal(deck(key),first);
    assert.equal(JSON.stringify(state),before);
    press('Got it');
    assert.deepEqual(state.sessions[key].results,[true,true]);
    assert.deepEqual([...state.cardConfidence.unsure],[1,1]);
    assert.notEqual(deck(key),first);
  });

  for(const step of ['flip','rate','switch profile','replace round'])test(key+' refuses stale controls on '+step,()=>{
    const {env,state,deck,press,returns}=fixture();
    deck(key);
    if(step!=='flip')press('Sure');
    if(step==='switch profile')env.window.ClassCloud.code=env.profiles.id='b';
    else if(step==='replace round')state.sessions[key]={...state.sessions[key]};
    else env.today++;
    const before=JSON.stringify(state);
    press(step==='flip'?'Sure':'Got it');
    assert.equal(returns(),1);
    assert.equal(JSON.stringify(state),before);
  });
}

test('a deck spanning midnight reopens at the same card with a fresh face',()=>{
  const {env,state,deck,press}=fixture();
  const first=deck();press('Unsure');env.home();
  env.today=env.renderedDay=9;
  assert.notEqual(deck(),first);
  assert.equal(state.sessions['cards-0'].pos,1);
  assert.equal(state.goalCards,undefined);
  press('Sure');press('Got it');
  assert.equal(state.goalCards[9],0);
  assert.deepEqual([...state.cardConfidence.sure],[1,1]);
});

test('a rating elsewhere invalidates the previously revealed face',()=>{
  const {env,state,deck,press}=fixture();
  const first=deck();press('Guess');env.home();
  assert.ok(env.window.GuestCards.record(state,0,env.today,false));
  assert.notEqual(deck(),first);
  assert.equal(state.cardConfidence,undefined);
});
