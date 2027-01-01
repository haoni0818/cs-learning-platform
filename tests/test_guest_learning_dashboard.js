'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const now=Date.parse('2026-12-31T16:01:00Z'),today=Math.floor((now+28800000)/86400000);
const code='CS-AAAAAAAA',owner='account:'+code;
function fixture(){
  const window={ClassCloud:{code}};
  class Clock extends Date{static now(){return now;}}
  for(const file of ['week-insight','learning-dashboard']){
    vm.runInNewContext(fs.readFileSync(__dirname+'/../deploy/vercel/'+file+'.js','utf8'),{window,Date:Clock});
  }
  return {api:window.LearningDashboard,cloud:window.ClassCloud};
}
test('focus uses Shanghai deadline, counts once after restore and isolates owners',()=>{
  const {api,cloud}=fixture(),state={};
  let saves=0;
  api.complete(owner,now-120000,25);
  api.connect(code,()=>state,()=>++saves);
  api.complete(owner,now,45);
  api.complete(owner,now,5);
  api.complete('school',now,15);
  api.complete(owner,now-31*86400000,15);
  api.restore(owner,[{day:'2027-01-01',minutes:45}]);
  assert.equal(saves,2);
  assert.deepEqual([...state.focusDays[today-1]],[0,1,0]);
  assert.deepEqual([...state.focusDays[today]],[0,0,1]);
  assert.equal(api.focusWeek(owner).at(-1).minutes,45);
  cloud.code='CS-BBBBBBBB';
  api.complete(owner,now,15);
  assert.equal(api.focusWeek(owner),undefined);
  assert.equal(saves,2);
});
test('account-scoped timer history imports once without using the browser-wide v1 log',()=>{
  const {api}=fixture(),state={};
  api.connect(code,()=>state,()=>true);
  const entries=[{day:'2026-12-31',minutes:25},{day:'2026-12-31',minutes:15}];
  api.restore(owner,entries);api.restore(owner,entries);
  assert.equal(api.focusWeek(owner).at(-2).minutes,40);
});
test('calendar boundaries exclude older logs and missing answers never reduce accuracy',()=>{
  const {api}=fixture();
  const topics=[{skills:[{name:'Images',items:[{}]}]}];
  const log=correct=>[{id:0,index:0,total:1,correct,hintUsed:false}];
  const state={days:[today,today-2,today-29,today-30],
    logs:{[today]:log(true),[today-29]:log(false),[today-30]:log(false)},
    focusDays:{[today]:[0,2,0],[today-29]:[1,0,1],[today-30]:[1,0,0]}};
  const options={state,today,topics,cardDays:[today,today-1]};
  const a=api.summary(options,7),b=api.summary(options,30);
  assert.deepEqual([a.active,a.daily,a.cards,a.attempts,a.correct,a.solo,a.missing,a.minutes],[3,2,2,1,1,1,1,50]);
  assert.deepEqual([b.attempts,b.correct,b.blocks,b.minutes],[2,1,4,110]);
  api.retain(state,today,topics);
  state.logs={};
  assert.equal(state.dailyCounts[today-30],undefined);
  const after=api.summary(options,30);
  assert.deepEqual([after.attempts,after.correct,after.solo,after.missing],[2,1,1,1]);
});
