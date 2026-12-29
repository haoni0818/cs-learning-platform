'use strict';
// P0-5 rule table: every priority row, conflicts, cap and empty states.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/today-task.js'),'utf8'),{window});
const {plan,DUE_CAP}=window.TodayTask;
const c=(kind,title=kind)=>({kind,title,id:title});

test('each rule row wins when it is the only candidate',()=>{
  for(const kind of ['homework','followup','verification','daily','cards','explore']){
    const r=plan({candidates:[c(kind)]});
    assert.equal(r.primary.kind,kind);
    assert.ok(r.primary.reason&&r.primary.verify&&r.primary.cta);
    assert.equal(r.state,'active');
  }
});
test('conflict: homework beats followup beats verification beats daily beats cards',()=>{
  const r=plan({candidates:[c('cards'),c('daily'),c('verification'),c('followup'),c('homework')]});
  assert.equal(r.primary.kind,'homework');
  assert.deepEqual(r.secondary.map(x=>x.kind),['followup','verification','daily','cards']);
});
test('same kind keeps caller order (nearest deadline first)',()=>{
  const r=plan({candidates:[c('homework','Friday'),c('homework','Monday')]});
  assert.equal(r.primary.title,'Friday');
});
test('verification cap defers the rest and says so',()=>{
  const many=Array.from({length:DUE_CAP+2},(_,i)=>c('verification','v'+i));
  const r=plan({candidates:many});
  assert.equal(r.deferred,2);
  assert.equal(1+r.secondary.length,DUE_CAP);
});
test('duplicates collapse',()=>{
  const r=plan({candidates:[c('daily'),c('daily')]});
  assert.equal(r.secondary.length,0);
});
test('states: done / new / empty / returning',()=>{
  assert.equal(plan({candidates:[],context:{allDone:true}}).state,'done');
  assert.equal(plan({candidates:[],context:{isNew:true}}).state,'new');
  assert.equal(plan({candidates:[]}).state,'empty');
  assert.equal(plan({candidates:[c('daily')],context:{returning:true}}).state,'returning');
});
test('caller copy overrides defaults; invalid kinds are ignored',()=>{
  const r=plan({candidates:[{kind:'daily',title:'Daily three',reason:'Due Friday',etaMinutes:4},
    {kind:'nope',title:'x'}]});
  assert.equal(r.primary.reason,'Due Friday');
  assert.equal(r.primary.etaMinutes,4);
  assert.equal(r.secondary.length,0);
});
