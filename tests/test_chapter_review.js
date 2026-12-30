'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const window={GuestNetworks:{topics:Array(18),variantCount:()=>3}};
for(const module of ['recall','chapter-review']){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel',module+'.js'),'utf8'),{window});
}
const {pick,confirm,duePractice,practiceIndex}=window.ChapterReview;
const item=prompt=>({prompt,get answer(){throw Error('answer must stay private');}});
const bank=(...prompts)=>[{skills:[{items:prompts.map(item)}]}];
const missed=(index=0,quickDay=100)=>({index,via:4,corrected:false,quickCheck:true,quickDay});
const stateOf=(...rows)=>({skillMisses:{0:rows}});

test('a pinned homework example can exclude chapter questions without changing the round',()=>{
  const state={chapterChecks:{1:{day:100,
    first:{items:[{skill:6,variant:6},{skill:0,variant:2}],results:[false,true]},
    retry:{items:[{skill:6,variant:12}],results:[]}}}};
  const held=day=>window.GuestRecall.chapterHolds(state,6,day);
  assert.deepEqual([...held(100)],[6,12]);
  held(100).clear();
  assert.deepEqual([...held(101)],[12]);
  assert.deepEqual([...held(100)],[6,12]);
});

// Emulate a bank with mixed operations. The ordinary rotation deliberately
// prefers an unrelated task, even when a compatible one is available.
function mixed(...more){
  const prompts=['Read A','Write A','Other A','Read B','Write B','Other B',...more];
  const topics=bank(...prompts);
  const sameOperation=(id,a,b)=>id===0&&prompts[a].split(' ')[0]===prompts[b].split(' ')[0];
  const scope={GuestNetworks:{notesChapter:()=>1},GuestRecall:{...window.GuestRecall,
    sameOperation,pick:()=>2,
    mastered:(state,id,source)=>state.mastery!=null&&sameOperation(id,source,state.mastery)}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/chapter-review.js'),'utf8'),{window:scope});
  return {topics,...scope.ChapterReview};
}

test('mixed skills have independent delayed checks, even when two operations become due together',()=>{
  const {topics,pick,confirm}=mixed();
  const read=missed(0),write=missed(1,102),state=stateOf(write,read);
  assert.deepEqual({...pick(state,0,102,topics)},{id:0,index:3,due:102});
  assert.equal(confirm(state,0,4,102,true,false,topics),false);
  assert.equal(confirm(state,0,2,102,true,false,topics),false);
  assert.equal(confirm(state,0,3,102,true,false,topics),true);
  assert.equal(read.quickPassed,102);
  assert.equal(write.quickPassed,undefined);
  assert.equal(pick(state,0,108,topics),null);
  assert.deepEqual({...pick(state,0,109,topics)},{id:0,index:4,due:109});
  const both=stateOf(missed(0),missed(1));
  assert.equal(confirm(both,0,4,102,true,false,topics),true);
  assert.deepEqual(both,stateOf(missed(0),{...missed(1),quickPassed:102}));
  assert.equal(pick(both,0,102,topics).index,3);
});

test('old wins do not override a newer miss, but a matching successful retry ends the immediate practice',()=>{
  const {topics,practice,similar}=mixed('Read C'),state=stateOf(missed(0));
  const run=(variant,result)=>({items:[{skill:0,variant}],results:[result]});
  state.chapterChecks={1:{first:run(0,false),retry:run(1,true)}};
  state.recent={0:1};state.skillWins={0:[1]};state.mastery=1;
  const rows=[{id:0,index:0,item:topics[0].skills[0].items[0]}];
  assert.equal(practice(state,0,topics,100).index,3);
  assert.deepEqual({...similar(state,topics,rows,100)},{0:3});
  state.mastery=3;
  assert.equal(practice(state,0,topics,100).index,3);
  delete state.mastery;
  state.chapterChecks[1].retry=run(3,true);
  assert.equal(practice(state,0,topics,100),undefined);
  assert.equal(state.skillMisses[0][0].quickPassed,undefined);
});

test('Practice checks a corrected gap after Daily is done, preserving historic wins and the original answer',()=>{
  const topics=bank('miss','prior A','prior B','prior C','fresh');
  topics[0].skills[0].name='Read';
  const miss={...missed(),corrected:true};
  const state={...stateOf(miss),skillWins:{0:[1,2,3]},days:[102],
    sessions:{daily:{day:102,ids:[0],results:[true],pos:0,item:2}},
    chapterChecks:{1:{first:{items:[{skill:1,variant:0}],results:[true]}}}};
  const prior=JSON.stringify(state);
  assert.equal(duePractice(state,0,topics,101),undefined);
  assert.deepEqual({...duePractice(state,0,topics,102)},{id:0,index:4,due:102,name:'Read'});
  assert.equal(confirm(state,0,4,102,true,true,topics),false);
  assert.equal(confirm(state,0,4,102,true,undefined,topics),false);
  assert.equal(confirm(state,0,4,102,false,false,topics),false);
  assert.equal(JSON.stringify(state),prior);
  assert.equal(confirm(state,0,4,102,true,false,topics),true);
  const expected=JSON.parse(prior);
  expected.skillMisses[0][0].quickPassed=102;
  assert.deepEqual(state,expected);
  assert.equal(duePractice(state,0,topics,102),undefined);
  assert.equal(window.GuestRecall.currentMastery(state,0),true);
});

test('a new topic skips unfinished work and active reviews, then chooses the oldest eligible check',()=>{
  const topics=bank('miss','fresh');
  topics[0].skills.push({name:'Second',items:[item('second miss'),item('second fresh')]});
  const state={skillMisses:{0:[missed()],1:[missed(0,94)]}};
  assert.equal(duePractice(state,0,topics,102).id,1);
  for(const sessions of [
    {daily:{day:102,ids:[2,1],results:[true],pos:0,quick:{id:1,index:1}}},
    {single:{day:102,ids:[1],results:[],item:1}},
    {scheduled:{day:102,ids:[1],results:[],scheduled:[1]}},
    {extra:{day:101,ids:[1],results:[],item:1}}
  ]){
    const prior=JSON.stringify(sessions);
    assert.equal(duePractice({...state,sessions},0,topics,102).id,0);
    assert.equal(JSON.stringify(sessions),prior);
  }
  for(const due of [102,109])assert.equal(duePractice({...state,reviews:{1:{due}}},0,topics,102).id,0);
  const check={items:[{skill:1,variant:1}],results:[]};
  assert.equal(duePractice({...state,chapterChecks:{1:{retry:check}}},0,topics,102).id,0);
  for(const slot of ['skills-0','focus']){
    const sessions={[slot]:{day:100,ids:[0],results:[],item:1}};
    assert.equal(duePractice({...state,sessions},0,topics,102),undefined);
  }
  const sessions={daily:{day:101,ids:[1],results:[]},cards:{day:102,cards:true,ids:[1],results:[]}};
  assert.equal(duePractice({...state,sessions},0,topics,102).id,1);
  assert.equal(duePractice(state,0,topics,20856),undefined);
  assert.equal(duePractice(state,1,topics,102),undefined);
});

test('immediate practice leaves the final distinct prompt for the next school week',()=>{
  const {topics,practice,practiceIndex,similar,duePractice}=mixed('Read C','Read D');
  topics[0].skills[0].items[7]=item('  READ   Ｃ ');
  const state=stateOf(missed());
  state.chapterChecks={1:{first:{items:[{skill:0,variant:0}],results:[false]}}};
  state.skillWins={0:[3]};
  const before=JSON.stringify(state);
  assert.equal(practice(state,0,topics,101).index,3);
  assert.equal(practiceIndex(state,0,101,topics,6),3);
  assert.equal(practiceIndex(state,0,101,topics,7),3);
  assert.equal(practiceIndex(state,0,101,topics,1),1);
  const rows=[{id:0,index:0,item:topics[0].skills[0].items[0]}];
  assert.deepEqual({...similar(state,topics,rows,101)},{0:3});
  assert.equal(JSON.stringify(state),before);
  state.recent={0:3};
  const due=duePractice(state,0,topics,102);
  assert.ok([6,7].includes(due.index));
  assert.equal(due.due,102);
  assert.equal(duePractice({...state,reviewHints:{0:{day:102,index:6}}},0,topics,102),undefined);
});

test('early practice on a correction stays on the same operation and leaves a spare',()=>{
  const {topics,practice,pick}=mixed('Read C');
  const state=stateOf({...missed(0),corrected:true});
  state.chapterChecks={1:{first:{items:[{skill:0,variant:0}],results:[false]}}};
  state.checkSeen={0:[0,3]};
  assert.equal(practice(state,0,topics,101).index,3);
  assert.equal(pick(state,0,102,topics).index,6);
});

test('with two variants ordinary practice can revisit the original but cannot consume the check',()=>{
  const {topics,practice,practiceIndex,similar,duePractice}=mixed();
  const state=stateOf(missed());
  state.chapterChecks={1:{first:{items:[{skill:0,variant:0}],results:[false]}}};
  assert.equal(practice(state,0,topics,100),undefined);
  assert.equal(practiceIndex(state,0,100,topics,3),0);
  assert.deepEqual({...similar(state,topics,[{id:0,index:0,item:topics[0].skills[0].items[0]}],100)},{});
  assert.equal(duePractice(state,0,topics,102).index,3);
});

test('an unpinned topic item leaves a live Daily prompt untouched without changing unrelated picks',()=>{
  const topics=bank('miss','held','another'),state=stateOf(missed());
  state.sessions={daily:{day:102,ids:[1,0],results:[],quick:{id:0,index:1}}};
  assert.equal(practiceIndex(state,0,102,topics,1),2);
  assert.equal(practiceIndex(state,0,102,topics,2),2);
  assert.equal(practiceIndex({},0,102,topics,1),1);
  assert.equal(practiceIndex(stateOf({...missed(),quickPassed:102}),0,102,topics,1),1);
  assert.equal(practiceIndex(state,0,103,topics,1),1);
});

test('a wrong original retry starts another week even before the first delayed check',()=>{
  const {remember,book,pendingCheck}=window.GuestRecall;
  const topics=bank('original','alternative','another');
  for(const firstPass of [undefined,102]){
    const state=stateOf({...missed(),quickPassed:firstPass});
    remember(state,0,0,false,4,undefined,103);
    assert.equal(state.skillMisses[0][0].quickDay,103);
    assert.equal(pendingCheck(state,0),true);
    assert.equal(pick(state,0,103,topics),null);
    assert.equal(confirm(state,0,1,103,true,false,topics),false);
    assert.equal(book(state,103)[0].status,'extra');
    remember(state,0,0,true,4,undefined,104);
    assert.equal(pendingCheck(state,0),true);
    assert.equal(pick(state,0,108,topics),null);
    assert.equal(pick(state,0,109,topics).due,109);
    assert.equal(confirm(state,0,2,109,true,false,topics),true);
    assert.equal(pendingCheck(state,0),false);
    assert.equal(book(state,109)[0].delay,6);
  }
});

test('an exhausted operation never falls back to a different one or hides an eligible miss',()=>{
  const {topics,pick,confirm,practice,similar}=mixed(),state=stateOf(missed(0));
  topics[0].skills[0].items[3]=item(' READ  A ');
  state.chapterChecks={1:{first:{items:[{skill:0,variant:0}],results:[false]}}};
  const rows=[{id:0,index:0,item:topics[0].skills[0].items[0]}];
  assert.equal(pick(state,0,102,topics),null);
  assert.equal(confirm(state,0,2,102,true,false,topics),false);
  assert.equal(practice(state,0,topics,102),undefined);
  assert.deepEqual({...similar(state,topics,rows,102)},{});
  state.skillMisses[0].push(missed(1,102));
  assert.equal(pick(state,0,109,topics).index,4);
});

test('similar practice excludes equivalent wording and duplicate prompts without altering the schedule',()=>{
  const topics=bank('Convert A','  CONVERT   Ａ ','Second','First alternative','Reserve');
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
