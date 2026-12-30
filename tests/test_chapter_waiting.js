'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const source=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
const id=3;
const miss=(index,quickDay=100)=>({index,via:4,quickCheck:true,quickDay,corrected:false});
const waiting=sourceItem=>({sourceItem,lastItem:sourceItem,day:102,due:109,stage:0});
const stateOf=(...rows)=>({skillMisses:{[id]:rows}});
function load(mixed=true){
  const window={};
  vm.runInNewContext(source('recall'),{window});
  // Four operations with four distinct prompts each. Keep the real
  // calendar and make the ordinary pick favour operation 0.
  window.GuestRecall={...window.GuestRecall,pick:()=>4,cleanReview:undefined,
    sameOperation:mixed?(_,a,b)=>a%4===b%4:undefined};
  vm.runInNewContext(source('chapter-review'),{window});
  const items=Array.from({length:16},(_,i)=>({prompt:'Prompt '+i}));
  const topics=[{skills:[{items:[{prompt:'  PROMPT   ４ '}]},{},{},{name:'Mixed',items}]}];
  return {topics,...window.ChapterReview};
}

test('waiting schedules reserve their own operations, even in the last extra row',()=>{
  const {topics,dailyPick,duePractice,pick,confirm}=load();
  const state=stateOf(miss(0,90),miss(1,91),miss(2,94),miss(3,96));
  state.reviews={[id]:{...waiting(0),others:[waiting(1),waiting(2)]}};
  const before=JSON.stringify(state);
  const active=dailyPick(state,id,103,topics);
  assert.equal(active.index%4,3);
  assert.equal(active.due,102);
  assert.equal(duePractice(state,0,topics,103).index,active.index);
  assert.equal(pick(state,id,103,topics).index,active.index);
  assert.equal(confirm(state,id,6,103,true,false,topics),false);
  assert.equal(JSON.stringify(state),before);
  assert.equal(confirm(state,id,active.index,103,true,false,topics),true);
  assert.deepEqual(state.skillMisses[id].map(m=>m.quickPassed),[undefined,undefined,undefined,103]);
  assert.equal(dailyPick(state,id,103,topics),null);
  assert.equal(duePractice(state,0,topics,103,true),undefined);
  // When the formal check is due it can itself provide fresh evidence.
  assert.equal(dailyPick(state,id,109,topics),null);
  assert.equal(duePractice(state,0,topics,109),undefined);
  assert.equal(confirm(state,id,6,109,true,false,topics),true);
});

test('formal work due now or earlier takes priority anywhere in the schedule',()=>{
  const {topics,dailyPick,duePractice}=load();
  const state=stateOf(miss(3,94));
  for(const due of [95,102]){
    const formal={...waiting(1),due,day:due-1};
    for(const head of [formal,{...waiting(0),others:[waiting(2),formal]}]){
      state.reviews={[id]:head};
      assert.equal(dailyPick(state,id,102,topics),null);
      assert.equal(duePractice(state,0,topics,102,true),undefined);
    }
  }
  state.reviews={[id]:waiting(0)};
  assert.equal(load(false).dailyPick(state,id,103,topics),null);
  state.reviews[id]={due:109};
  assert.equal(dailyPick(state,id,103,topics),null);
});

test('a completed extra schedule is no longer reserved but its seen prompts stay excluded',()=>{
  const {topics,dailyPick,duePractice,confirm}=load();
  const state=stateOf(miss(2));
  const kept={...waiting(2),stage:3,due:null,lastItem:6,used:[10,6]};
  state.reviews={[id]:{...waiting(0),others:[waiting(1),kept]}};
  assert.equal(dailyPick(state,id,103,topics).index,14);
  assert.equal(duePractice(state,0,topics,103).index,14);
  assert.equal(confirm(state,id,10,103,true,false,topics),false);
  assert.equal(confirm(state,id,14,103,true,false,topics),true);
});

test('due date wins first, then the original miss day, even with newest-first storage',()=>{
  const {topics,dailyPick,duePractice,confirm}=load();
  const state=stateOf(miss(4,101),miss(1,99),miss(0,96),miss(2,94));
  for(const [operation,due] of [[2,95],[0,102],[1,102]]){
    const active=dailyPick(state,id,102,topics);
    assert.equal(active.index%4,operation);
    assert.equal(active.due,due);
    assert.equal(duePractice(state,0,topics,102).index,active.index);
    assert.equal(confirm(state,id,active.index,102,true,false,topics),true);
  }
  assert.equal(dailyPick(state,id,102,topics),null);
  const later=stateOf(miss(4,102),miss(1,101),miss(0,94));
  assert.equal(dailyPick(later,id,102,topics).index%4,1);
  assert.equal(confirm(later,id,8,102,true,false,topics),false);
});

test('Daily leaves unfinished work in place and the owner can still confirm its own prompt',()=>{
  const {topics,dailyPick,pick,confirm}=load();
  for(const slot of ['skills-0','focus','extra','single','scheduled','daily']){
    const state=stateOf(miss(0));
    const chosen=dailyPick(state,id,102,topics);
    const run={day:102,ids:[id],results:[],pos:0,item:chosen.index,variants:{[id]:chosen.index}};
    state.sessions={[slot]:run};
    const before=JSON.stringify(state);
    assert.equal(dailyPick(state,id,102,topics),null);
    assert.equal(pick(state,id,102,topics).index,chosen.index);
    assert.equal(JSON.stringify(state),before);
    assert.equal(confirm(state,id,chosen.index,102,true,false,topics),true);
  }
  const state=stateOf(miss(0));
  state.sessions={extra:{day:100,ids:[0,id],results:[true],pos:0}};
  assert.equal(dailyPick(state,id,102,topics),null);
  state.sessions.extra.results.push(true);
  state.sessions.cards={cards:true,ids:[id],results:[]};
  state.sessions.daily={day:101,ids:[id],results:[]};
  assert.equal(dailyPick(state,id,102,topics).index,4);
  state.chapterChecks={1:{retry:{items:[{skill:id,variant:8}],results:[]}}};
  assert.equal(dailyPick(state,id,102,topics),null);
});

test('also skip identical wording pinned to a different skill, including future positions',()=>{
  const {topics,dailyPick,duePractice}=load();
  for(const held of [
    {sessions:{extra:{ids:[0],item:0,results:[]}}},
    {sessions:{extra:{ids:[1,0],variants:{0:0},results:[]}}},
    {sessions:{daily:{day:102,ids:[1,0],quick:{id:0,index:0},results:[]}}},
    {chapterChecks:{1:{first:{items:[{skill:1,variant:0},{skill:0,variant:0}],results:[]}}}}
  ]){
    const state={...stateOf(miss(0)),...held};
    assert.ok([8,12].includes(dailyPick(state,id,102,topics).index));
    assert.ok([8,12].includes(duePractice(state,0,topics,102).index));
    state.checkSeen={[id]:[8,12]};
    assert.equal(dailyPick(state,id,102,topics),null);
    assert.ok([8,12].includes(duePractice(state,0,topics,102,true).index));
  }
});
