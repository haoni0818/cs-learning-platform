'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const code=readFileSync(__dirname+'/../deploy/vercel/study.js','utf8');
function block(start,end){
  const a=code.indexOf(start),b=code.indexOf(end,a);
  assert(a>=0&&b>a);
  return code.slice(a,b);
}
const routines=block('  function heldPrompt(','  function openSaved(')+
  block('  function pendingReview(','  function startDueCheck(')+
  (code.includes('  function pinDailyItem(')?block('  function pinDailyItem(','  function rebuildSession('):'')+
  block('  function rebuildSession(','  async function startDaily(');
const draft=block('    const keepDraft=','    form.onsubmit=e=>');
const today=20815,skill={items:[{}, {}, {}, {}]},due={status:'due'};
const review=(ids,props={})=>({day:today,title:'Mistake review',pos:0,ids,scheduled:ids,
  results:[],cards:false,optional:false,...props});
function fixture(sessions){
  const state={sessions,reviews:{1:{sourceItem:1,due:today}}};
  const context={state,skillFor:()=>skill,day:()=>today,start:name=>name,show(){},save(){},
    followSkills:new Set(['paper']),recall:{sameOperation:(id,original,index)=>original%2===index%2}};
  return vm.runInNewContext(routines+'\n({state,pendingSaved:ref=>heldPrompt(state.sessions,ref,day(),skillFor,true)?.key,takeSingleReview,rebuildSession,resumeReviewRow})',context);
}
function identity(slot,session){
  const {pos,item:index,ids}=session,id=ids[pos];
  const meta=vm.runInNewContext(draft+'\nclearDraft',{slot,session,pos,id,index,scheduled:session.scheduled.includes(id),
    window:{PromptDraft:{bind:(_,ref)=>ref}},peer:false,follow:false,makeup:null,form:{},submit:{},item:skill.items[index],
    day:()=>today,profileKey:()=>'synthetic'});
  return JSON.parse(JSON.stringify(meta));
}
test('Resume after a flashcard uses the same tab draft only for this application question and round',()=>{
  const round=review([1],{title:'Apply it',scheduled:[],item:2});
  const ref=identity('apply',round);
  assert.equal(ref?.slot,'apply');
  assert.deepEqual(identity('apply',structuredClone(round)),ref);
  assert.notDeepEqual(identity('apply',{...round,item:1}),ref);
  assert.notDeepEqual(identity('apply',{...round,day:today-1}),ref);
  assert.notDeepEqual(identity('daily',round),ref);
});
test('Review from a row resumes the current batch item and preserves a different retry and Daily',()=>{
  const scheduled=review([2,1,3],{pos:1,results:[true],item:3,hintUsed:true});
  const sessions={scheduled,daily:review([1,2,3],{item:1}),single:review([2],{optional:true,scheduled:[],title:'Retry',item:3})};
  const before=JSON.stringify(sessions),f=fixture(sessions);
  assert.equal(f.rebuildSession('single',[1],'Mistake review',[1]),'scheduled');
  assert.equal(f.pendingSaved({id:1,index:3}),'scheduled');
  assert.equal(f.pendingSaved({id:1,index:1}),'daily');
  assert.equal(JSON.stringify(sessions),before);
  f.rebuildSession('single',[1],'Retry',[],false,true,{1:1});
  assert.equal(sessions.single.title,'Retry');
  assert.equal(sessions.single.variants[1],1);
  assert.equal(sessions.scheduled,scheduled);
});
test('switching Mistakes rows keeps the exact draft when returning from a row or a batch',()=>{
  for(const via of ['single','scheduled']){
    const single=review([1],{item:3,hintUsed:true}),sessions={single};
    const before=identity('single',single),f=fixture(sessions);
    f.rebuildSession('single',[2],'Mistake review',[2]);
    assert.equal(sessions.single.ids[0],2);
    const paused=f.state.reviews[1].paused;
    assert.equal(paused.index,3);
    assert.equal(paused.hintUsed,true);
    const run=via==='single'?review([1]):review([2,1],{pos:1,results:[false]});
    assert.equal(f.resumeReviewRow(run,1,due,skill),true);
    assert.equal(run.hintUsed,true);
    assert.deepEqual(identity(via,run),before);
    assert.equal(f.state.reviews[1].paused,undefined);
  }
});
test('a paused row cannot replace an assigned prompt, jump days or change the operation',()=>{
  const f=fixture({});
  for(const [pin,props,current] of [
    [{day:today-1}],[{index:2}],[{index:99}],[{},{item:1}],[{},{variants:{1:1}}],
    [{},{},{status:'waiting'}],[{},{optional:true}],[{},{results:[false]}]
  ]){
    const run=review([1],props),before=structuredClone(run);
    f.state.reviews[1].paused={day:today,index:3,...pin};
    assert.equal(f.resumeReviewRow(run,1,current||due,skill),false);
    assert.deepEqual(run,before);
  }
});
test('a batch picks up the shown single review only when reached, keeping the original tab draft key',()=>{
  const single=review([1],{item:3,hintUsed:true}),scheduled=review([2,1,3]);
  const sessions={single,scheduled},f=fixture(sessions),key=identity('single',single);
  assert.equal(f.takeSingleReview(scheduled,2,due,skill),false);
  assert.equal(sessions.single,single);
  scheduled.pos=1;scheduled.results=[false];
  assert.equal(f.takeSingleReview(scheduled,1,due,skill),true);
  assert.equal(sessions.single,undefined);
  assert.equal(scheduled.item,3);
  assert.equal(scheduled.hintUsed,true);
  assert.deepEqual(scheduled.results,[false]);
  assert.deepEqual(identity('scheduled',structuredClone(scheduled)),key);
  assert.equal(f.pendingSaved({id:1,index:3}),'scheduled');
  assert.notDeepEqual(identity('daily',scheduled),key);
  assert.notDeepEqual(identity('single',review([1],{title:'Retry',scheduled:[],optional:true,item:3})),key);
});
test('never adopt another variant, an expired or completed review, a retry, or a changed homework check',()=>{
  for(const [single,batch,current] of [
    [{item:2}],[{day:today-1}],[{results:[true]}],[{optional:true,scheduled:[]}],
    [{},{item:1}],[{},{variants:{1:1}}],[{},{},{status:'waiting'}]
  ]){
    const sessions={single:review([1],{item:3,...single}),scheduled:review([1,2],batch)};
    const before=JSON.stringify(sessions);
    assert.equal(fixture(sessions).takeSingleReview(sessions.scheduled,1,current||due,skill),false);
    assert.equal(JSON.stringify(sessions),before);
  }
  const sessions={single:review(['paper'],{item:1}),scheduled:review(['paper',1])};
  const f=fixture(sessions);
  assert.equal(f.takeSingleReview(sessions.scheduled,'paper',{...due,index:2},skill),false);
  assert.equal(f.takeSingleReview(sessions.scheduled,'paper',{...due,index:1},skill),true);
});
