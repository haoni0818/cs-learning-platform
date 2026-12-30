'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const window={GuestNetworks:{topics:Array(18),variantCount:()=>3}};
for(const module of ['recall','chapter-review']){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel',module+'.js'),'utf8'),{window});
}
const {pick,confirm}=window.ChapterReview;
const item=prompt=>({prompt,get answer(){throw Error('answer must stay private');}});
const bank=(...prompts)=>[{skills:[{items:prompts.map(item)}]}];
const missed=(index=0,quickDay=100)=>({index,via:4,corrected:false,quickCheck:true,quickDay});
const stateOf=(...rows)=>({skillMisses:{0:rows}});

test('similar practice excludes equivalent wording and duplicate prompts without altering the schedule',()=>{
  const topics=bank('Convert A','  CONVERT   Ａ ','Second','First alternative');
  const questions=(...prompts)=>({items:prompts.map(item)});
  topics[0].skills.push(questions('Second','FIRST ALTERNATIVE','Try another'),
    questions('Same','  same '));
  const rows=topics[0].skills.map(({items},id)=>({id,index:0,item:items[0]}));
  const state={recent:{0:0,1:0},tries:{0:1},...stateOf(missed())};
  const before=JSON.stringify(state);
  assert.deepEqual({...window.ChapterReview.similar(state,topics,rows,101)},{0:3,1:2});
  assert.equal(JSON.stringify(state),before);
});

test('a same-day correction still needs a different prompt next Monday',()=>{
  const miss={...missed(),corrected:true},state=stateOf(miss),topics=bank('Data A',' ＤＡＴＡ\n A','new');
  const before=JSON.stringify(state);
  assert.equal(pick(state,0,101,topics),null);
  assert.equal(confirm(state,0,2,101,true,false,topics),false);
  assert.deepEqual({...pick(state,0,102,topics)},{id:0,index:2,due:102});
  assert.equal(confirm(state,0,1,102,true,false,topics),false);
  assert.equal(JSON.stringify(state),before);
  assert.equal(confirm(state,0,2,102,true,false,topics),true);
  assert.deepEqual(state,stateOf({...missed(),corrected:true,quickPassed:102}));
  assert.equal(confirm(state,0,2,103,true,false,topics),false);
  assert.equal(pick(state,0,109,topics),null);
});

test('only a fresh unaided answer after the latest miss qualifies, including scheduled variants',()=>{
  const topics=bank('a','b','c','d','e'),old={...missed(4,90),quickPassed:95};
  const state=stateOf(missed(),missed(1,102),old);
  state.reviews={0:{day:102,sourceItem:0,lastItem:1,stage:1,due:109,independent:1}};
  const before=JSON.stringify(state);
  assert.equal(pick(state,0,108,topics),null);
  const selected=pick(state,0,109,topics);
  assert.equal(selected.due,109);
  const scheduled=selected.index===2?3:2;
  for(const [right,used] of [[1,false],[true,true],[false,false],[true,undefined],[true,0]]){
    assert.equal(confirm(state,0,scheduled,109,right,used,topics),false);
  }
  assert.equal(JSON.stringify(state),before);
  state.recent={0:selected.index};
  assert.equal(confirm(state,0,selected.index,109,true,false,topics),false);
  assert.equal(confirm(state,0,scheduled,109,true,false,topics),true);
  const expected=JSON.parse(before);
  expected.recent=state.recent;
  expected.skillMisses[0][0].quickPassed=109;
  expected.skillMisses[0][1].quickPassed=109;
  assert.deepEqual(state,expected);
});

test('reject previously seen prompts, even if another skill uses a different spelling or index',()=>{
  const topics=bank('miss','retry','other skill','passed','recent','old error','logged','used','fresh');
  topics[0].skills.push({items:[item('  Other  SKILL ')]});
  const state=stateOf(missed(),{index:5,via:1,corrected:true});
  state.chapterChecks={1:{
    first:{items:[{skill:0,variant:0},{skill:1,variant:0}],results:[false,true]},
    retry:{items:[{skill:0,variant:1}],results:[true]}
  }};
  state.skillWins={0:[3]};state.recent={0:4};state.logs={101:[{id:0,index:6}]};
  state.reviews={0:{day:101,sourceItem:0,lastItem:5,stage:1,due:102,used:[7]}};
  assert.equal(pick(state,0,102,topics).index,8);
  state.reviewHints={0:{day:102,index:8}};
  assert.equal(pick(state,0,102,topics),null);
  for(let i=0;i<9;i++)assert.equal(confirm(state,0,i,102,true,false,topics),false);
});

test('G12 three-variant rotation must not count a successful immediate retry',()=>{
  const topics=[];topics[15]=bank('retry','fresh','miss')[0];
  const state={skillMisses:{60:[missed(2)]},recent:{60:2},chapterChecks:{19:{
    first:{items:[{skill:60,variant:2}],results:[false]},
    retry:{items:[{skill:60,variant:0}],results:[true]}
  }}};
  assert.equal(pick(state,60,102,topics).index,1);
  state.skillWins={60:[1]};
  assert.equal(pick(state,60,102,topics),null);
});

test('an open retry is visible before answering, a planned question after feedback is not',()=>{
  const topics=bank('miss','retry'),state=stateOf(missed());
  const retry={items:[{skill:1,variant:0},{skill:0,variant:1}],results:[true],feedback:true};
  state.chapterChecks={1:{retry}};
  assert.equal(pick(state,0,102,topics).index,1);
  retry.feedback=false;
  assert.equal(pick(state,0,102,topics),null);
  assert.equal(confirm(state,0,1,102,true,false,topics),false);
});

test('defer through school holidays and reject undated, malformed or stale evidence',()=>{
  const topics=bank('a','b'),state=stateOf(missed(0,20849));
  assert.equal(pick(state,0,20856,topics),null);
  assert.equal(confirm(state,0,1,20856,true,false,topics),false);
  assert.equal(pick(state,0,20863,topics).due,20850);
  for(const patch of [{quickDay:undefined},{quickDay:'100'},{quickDay:110},{quickDay:-1},
    {quickCheck:false},{via:1},{corrected:null},{index:3},{quickPassed:null}]){
    const broken=stateOf({...missed(),...patch});
    assert.equal(pick(broken,0,102,topics),null);
    assert.equal(confirm(broken,0,1,102,true,false,topics),false);
  }
  assert.equal(pick(null,0,102,topics),null);
  assert.equal(pick(stateOf(missed()),'0',102,topics),null);
  assert.equal(pick(stateOf(missed()),0,102,bank('a',' ')),null);
  assert.equal(confirm(stateOf(missed()),0,'1',102,true,false,topics),false);
});
