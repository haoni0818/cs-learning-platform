'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const context = vm.createContext({window:{}});
for (const name of ['beat-cases','exam-cases','reasoning-log','case-practice']) {
  vm.runInContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),context);
}
const {CasePractice:cases,ReasoningLog} = context.window;
const ok = ()=>true;

test('each share link resumes the same activity and case, even on a first choice of zero',()=>{
  for(const [mode,root] of [['beat','#beat-the-ai'],['exam','#examiner']]){
    const state = {};
    assert.equal(cases.parse(root).mode,mode);
    assert.equal(cases.parse(root).id,undefined);
    for(let i=0;i<18;i++){
      const hash=cases.hash(mode,i),item=cases.get(mode,i);
      assert.equal(hash,root+'/'+(i+1));
      assert.equal(cases.parse(hash).mode,mode);
      assert.equal(cases.parse(hash).id,i);
      if(mode==='exam')assert.equal(cases.criteria[i].length,item.points.length);
      const answer=cases.answer(mode,item);
      assert.equal(cases.update(state,mode,i,answer,item.key,1,ok),false);
      assert.equal(cases.update(state,mode,i,answer,undefined,1,ok),true);
      assert.equal(cases.next(state,mode,1),i);
      assert.equal(cases.update(state,mode,i,0,undefined,1,ok),false);
      assert.equal(cases.update(state,mode,i,answer===0?1:0,item.key,1,ok),false);
      assert.equal(cases.update(state,mode,i,answer,item.key,1,ok),true);
      assert.equal(state.reasoningPending,undefined);
    }
    assert.equal(cases.next(state,mode,2),null);
    assert.equal(ReasoningLog.rows(state,mode).length,18);
    assert.equal(cases.misses(state).length,0);
    for(const suffix of ['/0','/01','/19','/1/2','/2\n'])assert.equal(cases.parse(root+suffix),null);
  }
});

test('saving is reversible and unfinished cases come before spaced retries and new cases',()=>{
  const state={days:[13],homework:{version:2},passed:{0:true}};
  const before=JSON.stringify(state);
  const choose=(id,a,b,day=14,save=ok)=>cases.update(state,'beat',id,a,b,day,save);
  assert.equal(choose(0,0,undefined,14,()=>false),false);
  assert.equal(JSON.stringify(state),before);
  assert(choose(0,0));
  const pending=JSON.stringify(state);
  assert.equal(choose(0,0,1,14,()=>{throw Error('quota');}),false);
  assert.equal(JSON.stringify(state),pending);
  assert(choose(0,0,1));
  assert.notEqual(cases.next(state,'beat',14),0);
  assert.equal(cases.next(state,'beat',15),0);
  assert(choose(2,0));
  assert.equal(cases.next(state,'beat',15),2);
  assert(choose(2,0,0,15));
  assert(choose(0,2,undefined,15));
  assert(choose(0,2,1,15));
  const corrected=cases.misses(state).find(r=>r.id===0);
  assert(corrected.corrected);
  assert.equal(corrected.first,1);
  assert.equal(corrected.score,2);
  const {reasoning,...unchanged}=state;
  assert.equal(JSON.stringify(unchanged),before);
});
