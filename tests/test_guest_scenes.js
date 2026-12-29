'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const window = {}, document = {};
for (const name of ['recall','week-one','transfer','goal-week','topic-plan','clean-profile','scenes']) {
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),{window,document});
}
const {GuestCards,TopicPlan,CleanProfile,StudyScenes,WeekOne} = window;
const plain = value => JSON.parse(JSON.stringify(value));
const copy = state => plain(CleanProfile.copy(state));
const view = (state,today) => plain(StudyScenes.progress(state,today));
const topics = Array.from({length:6},(_,i)=>({
  name:'Topic '+i,skills:Array.from({length:4},()=>({items:[{},{}]})),
}));

function rate(state,day,known) {
  assert.ok(GuestCards.record(state,2,day,known));
  state.goalCards = GuestCards.calendar(state,day);
}

test('a question set or a rated card earns one day, with cumulative milestones at three and seven', () => {
  const state = {days:[20,20,21]};
  rate(state,20,true);
  assert.equal(view(state,21).current,2);
  assert.equal(view(state,21).record,null);
  rate(state,22,false);
  assert.deepEqual(view(state,22).fresh,['grove']);
  assert.equal(view(state,23).current,3); // today is still available
  state.days.push(23);
  rate(state,24,true);
  state.days.push(25);
  const before = JSON.stringify(state);
  assert.deepEqual(view(state,25).earned,['meadow','grove']);
  assert.equal(JSON.stringify(state),before);
  rate(state,26,false);
  assert.equal(view(state,26).current,7);
  assert.deepEqual(view(copy(state),26).earned,['meadow','grove','starlight']);
  state.days.push(28);
  assert.equal(view(state,28).current,8); // cumulative: a gap never resets
});

test('future and malformed dates, an unrated card and a pending review cannot fill a gap', () => {
  const state = {days:[39,41,41,42,43,44,-1,39.9,'40'],cards:{0:true},goalCards:{40:0},
    sessions:{cardGoal:{day:40,ids:[0],results:[],pos:0}},reviews:{1:{day:39,due:40}}};
  assert.ok(GuestCards.record(state,3,43,false));
  for (const profile of [state,copy(state)]) {
    // Three distinct valid days (39, 41, 42) unlock grove cumulatively;
    // future/malformed entries add nothing.
    assert.equal(view(profile,42).current,3);
    assert.deepEqual(view(profile,42).earned,['meadow','grove']);
  }
});

test('a chosen scene survives the 90-day calendar window without carrying a streak forward', () => {
  const state = {};
  for (let d=10;d<=16;d++) rate(state,d,false);
  state.scenes = {...view(state,16).record,choice:'starlight',seen:['grove','starlight']};
  const restored = copy(state);
  rate(restored,120,true);
  const later = copy(restored);
  assert.deepEqual(later.goalCards,{120:2});
  assert.deepEqual(view(later,120),{
    choice:'starlight',current:1,earned:['meadow','grove','starlight'],fresh:[],record:state.scenes,
  });
  assert.deepEqual(copy(later),later);
});

test('Paper boat requires four credited skills in the same topic', () => {
  const state = {
    cards:{0:true,1:true,2:true,3:true},passed:{0:'true',1:true,2:true,3:true,4:true},
    sessions:{extra:{ids:[0,1,2],results:[true,true,true],optional:true,pos:3,day:40}},
    skillMisses:{0:[{index:0,corrected:true,via:4}]},tries:{0:6},
    scenes:{run:0,choice:'coast',seen:['coast']},
  };
  assert.deepEqual(view(state,40).earned,['meadow']);
  assert.equal(copy(state).scenes,undefined);
  delete state.scenes;
  state.passed[0] = true;
  assert.deepEqual(view(copy(state),40).fresh,['coast']);
  state.scenes = {...view(state,40).record,choice:'coast',seen:['coast']};
  assert.equal(view(copy(state),41).choice,'coast');
});

test('only available scene names and the two run thresholds survive account import', () => {
  const secret = 'local-only label';
  const state = {scenes:{run:3,choice:secret,seen:[secret,'coast','grove','grove','starlight',{secret}],url:secret},
    profile:secret,ratings:[{comment:secret}]};
  const clean = copy(state);
  assert.deepEqual(clean.scenes,{run:3,choice:'meadow',seen:['grove']});
  assert.equal(JSON.stringify(clean).includes(secret),false);
  assert.deepEqual(copy(clean),clean);
  for (const run of [4,-1,'7',true,{secret}]) {
    assert.equal(copy({scenes:{...state.scenes,run}}).scenes,undefined);
  }
});

test('focus keeps the original question on reload and rejects other activity types', () => {
  const focus = {day:40,ids:[20,22],pos:0,results:[true],item:1,title:'private label',comment:'private label'};
  const field = WeekOne.items[0].id;
  const answers = Object.fromEntries(WeekOne.items.map(item=>[item.id,item.answer]));
  answers[field] = '3000';
  const homework = {id:WeekOne.id,versions:[{version:1,submitted:'2026-12-22T06:00:00.000Z',answers}]};
  const state = {sessions:{focus},passed:{20:true},homework};
  const saved = copy(state);
  assert.equal(saved.sessions.focus.title,'Data compression');
  assert.equal(saved.sessions.focus.item,1);
  assert.equal(JSON.stringify(saved).includes('private label'),false);
  assert.equal(TopicPlan.pending(saved,topics,41).key,'focus');
  assert.deepEqual(copy(saved),saved);
  for (const patch of [{ids:[field]},{ids:[20,19]},{ids:[20,20]},{ids:[24]}, {cards:true},
    {scheduled:[20]}, {title:'Review'}, {optional:true}, {item:99}]) {
    const invalid = {...state,sessions:{focus:{...focus,...patch}}};
    assert.equal(TopicPlan.pending(invalid,topics,41),null);
    assert.equal(copy(invalid).sessions.focus,undefined);
    assert.deepEqual(copy(invalid).homework,saved.homework);
  }
});

// Exercise the actual scene selector with the same small DOM surface as the rating tests.
class Node {
  children = [];
  dataset = {};
  constructor(tag) { this.tag=tag; }
  append(child) { this.children.push(child); child.parent=this; }
  all() { return [this,...this.children.flatMap(c=>c.all())]; }
  querySelector(tag) { return this.all().find(n=>n.tag===tag); }
  setAttribute(key,value) { this[key]=value; }
  showModal() { this.open=true; }
  close() { this.open=false; this.onclose(); }
  remove() { this.parent.children=this.parent.children.filter(n=>n!==this); }
}

test('a locked scene never saves, failed switches preserve the current scene, and Continue resumes', () => {
  document.body = new Node('body');
  document.createElementNS = (_,tag)=>new Node(tag);
  const add = (host,tag,cls,text)=>{
    const n = new Node(tag);
    n.className=cls;
    n.textContent=text;
    host.append(n);
    return n;
  };
  const button = (host,cls,text,fn)=>Object.assign(add(host,'button',cls,text),{onclick:fn});
  const calls = [];
  const state = {days:[10,11,12],sessions:{focus:{day:12,ids:[0],pos:0,results:[]}}};
  StudyScenes.open({
    view:view(state,12),plan:TopicPlan.pending(state,topics,12),add,button,art(){},
    save:id=>calls.push(id)>1,start:()=>calls.push('resume'),
  });
  const nodes = document.body.all();
  const tile = id => nodes.find(n=>n.dataset.scene===id);
  assert.equal(tile('starlight').disabled,true);
  tile('starlight').onclick();
  assert.deepEqual(calls,[]);
  tile('grove').onclick();
  assert.equal(tile('meadow')['aria-pressed'],'true');
  tile('grove').onclick();
  assert.equal(tile('grove')['aria-pressed'],'true');
  assert.equal(tile('meadow')['aria-pressed'],'false');
  nodes.find(n=>n.textContent==='Continue').onclick();
  assert.deepEqual(calls,['grove','grove','resume']);
  assert.equal(document.body.children.length,0);
});
