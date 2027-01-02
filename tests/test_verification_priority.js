'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx=vm.createContext({window:{}});
for(const name of ['weekly','oop-tasks','weekly-python','weekly-bank','weekly-variants','weekly-process','verification-priority']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),ctx);
}
const {WeeklyProcess:P,WeeklyPython:Python,VerificationPriority:{assess}}=ctx.window;
const sheet={course:'g12',questions:[Python.tasks[0].prompt,'Written prompt'],maxima:[5,2]};
const at=n=>new Date(Date.UTC(2026,11,1+n)).toISOString();
const check=(stage,outcome,extra={})=>({stage,question:0,outcome,received:at({now:0,day2:2,day7:7}[stage]),...extra});
const support=check('now','support',{focus:'keep1'});
const follow=(outcome,extra)=>check('day2',outcome,{variant:'keep1',...extra});
const receipt=(now,fields={})=>({version:1,received:at(0),checks:now?{now}:{},tasks:{},...fields});
const empty=P.collector(1).snapshot()[0];
const row=changes=>P.encode({...P.decode(empty),...changes});
const pass={runs:1,checks:1,first:'11111',last:'11111'};
const first={type:'first',stage:'now'},due={type:'due',stage:'day2'};
const assess12=(v,next)=>assess('g12',sheet,v,next);

test('A mark, code result, self-rating or missing evidence alone does not make a case',()=>{
  assert.equal(assess12(null),null);
  for(const code of [empty,'broken',row({...pass,ready:1}),row({ready:2,time:240,hard:1,hint:1,trace:4})]){
    const fields={feedback:{marks:[5,2]},process:[code,empty]};
    assert.equal(assess12(receipt(null,fields),first),null);
    assert.equal(assess12(receipt(check('now','shown'),fields),due),null);
  }
  assert.equal(assess12(receipt({...support,question:2})),null);
  assert.equal(assess('g11',sheet,receipt(support),due),null);
});

test('Explicit help applies only to that submission or outstanding follow-up',()=>{
  const process=[empty,row({ready:3})];
  const entry=assess12(receipt(null,{process}),first);
  assert.equal(entry.priority,1);assert.equal(entry.question,1);
  assert.equal(assess12(receipt(check('now','unchecked'),{process}),first),null);
  const v=receipt(support,{process,tasks:{day2:{version:1,question:0,state:'answered',reply:{stuck:true}}}});
  v.checks.day2=follow('unchecked');
  const next={type:'help',stage:'day2'};
  assert.equal(assess12(v,next).priority,1);assert.equal(assess12(v,next).question,0);
  assert.equal(assess12(v,{type:'waiting',stage:'day2'}),null);
  v.checks.day2=follow('shown');assert.equal(assess12(v,next),null);
  const newer=receipt(null,{version:2,tasks:v.tasks});
  assert.equal(assess12(newer,next),null);
  assert.equal(assess12(newer,first),null);
});

test('Compare only the same answer and final checks, never a previous pass after edits',()=>{
  const assessCode=change=>assess12(receipt(support,{process:[row(change),empty]}),due);
  assert.equal(assessCode(pass).priority,2);
  assert.equal(assessCode({...pass,last:'-'}).priority,3);
  assert.equal(assessCode({...pass,runs:2,checks:2,last:'11011'}).priority,3);
  assert.equal(assess12(receipt({...support,question:1},{process:[row(pass),empty],feedback:{marks:[5,1]}})).priority,3);
  const written=assess12(receipt({...support,question:1},{feedback:{marks:[2,2]}}));
  assert.equal(written.priority,2);assert.equal(written.question,1);
  const g11={course:'g11',questions:['Written prompt'],maxima:[4]};
  assert.equal(assess('g11',g11,receipt(check('now','support'),{feedback:{marks:[4]}}),due).priority,2);
});

test('A comparable recovery clears the gap. Early, unrelated or unreviewed replies cannot clear it',()=>{
  const v=receipt(support,{feedback:{marks:[5,2]}});
  for(const c of [follow('shown',{first:at(1)}),follow('shown',{variant:'limits1'}),
    follow('shown',{question:1}),follow('unchecked')]){
    v.checks.day2=c;
    assert.equal(assess12(v,due).priority,2);
  }
  v.checks.day2=follow('shown');assert.equal(assess12(v),null);
  v.checks.day7=check('day7','support',{variant:'limits1'});
  assert.equal(assess12(v).priority,3);
  v.checks.day7=check('day7','support',{variant:'keep1'});
  assert.equal(assess12(v).priority,2);
});

test('A Day 7 demonstration can resolve a Day 2 gap after initial success',()=>{
  const v=receipt(check('now','shown'));
  v.checks.day2=check('day2','support');
  assert.equal(assess12(v).priority,3);
  v.checks.day7=check('day7','shown',{first:at(6)});
  assert.equal(assess12(v).priority,3);
  v.checks.day7=check('day7','shown');
  assert.equal(assess12(v),null);
});

test('a later success explains why the same question is still on the check list',()=>{
  const v=receipt(support,{feedback:{marks:[5,2]}}),next={type:'due',stage:'day7'};
  for(const [extra,label] of [[{first:at(1)},/succeeded early/],[{variant:'limits1'},/different task/]]){
    v.checks.day2=follow('shown',extra);
    const r=assess12(v,next);
    assert.equal(r.priority,2);assert.equal(r.question,0);
    assert.match(r.reason,label);
    assert.doesNotMatch(r.reason,/need for practice/);
  }
  v.checks.day2=follow('unchecked');assert.match(assess12(v,next).reason,/Full marks/);
  v.checks.day2=follow('shown');assert.equal(assess12(v,next),null);
});

test('No text, identity or disclosure is needed or returned. The same observations keep the same priority',()=>{
  const v=receipt(support,{process:[row(pass),empty]});
  const expected=assess12(v,due);
  assert.deepEqual(Object.keys(expected).sort(),['priority','question','reason']);
  v.process=[row({...pass,time:240,hint:1,hard:3,trace:4,review:2,ready:2}),empty];
  for(const key of ['code','answers','help','author','paste']){
    Object.defineProperty(v,key,{get:()=>assert.fail('Do not consult '+key)});
  }
  assert.deepEqual(assess12(Object.freeze(v),due),expected);
});
