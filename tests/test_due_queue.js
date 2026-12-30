'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const window = {};
vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/due-queue.js'),'utf8'),{window});
const {CAPS,plan,deferralCopy} = window.DueQueue;
const today = 20000;
const mistakes = (n,due=today,extra={}) =>
  Array.from({length:n},(_,i)=>({kind:'mistake',due,skill:'s'+i,id:i,...extra}));

test('caps are the ticket defaults and today-task can share them',() => {
  assert.deepEqual({...CAPS},{mistake:3,card:10});
});

test('iterators and sets use the same priority, cap and teacher exemption as arrays',()=>{
  const items=mistakes(4);
  items.at(-1).teacher=true;
  for(const extra of [false,true]){
    const options={caps:{mistake:1},extra};
    for(const input of [new Set(items),items.values()])
      assert.deepEqual(plan(input,today,options),plan(items,today,options));
  }
});

test('custom queue kinds have independent counters even for object property names',()=>{
  for(const kind of ['constructor','__proto__','toString']){
    const result=plan(mistakes(3,today,{kind}),today,{caps:{[kind]:1}});
    assert.equal(result.today.length,1);
    assert.deepEqual([...result.deferred.map(row=>row.presentOn)],[today+1,today+2]);
  }
});

test('invalid days cannot stall the deferral loop or overflow the calendar',()=>{
  // Run in a time-limited VM so a regression cannot hang the test process.
  const bounded=day=>vm.runInNewContext('plan(items,day)',{plan,items:mistakes(4),day},{timeout:250});
  for(const day of [NaN,Infinity,2**53,Number.MAX_SAFE_INTEGER,20000.5,'20000',undefined])
    assert.throws(()=>bounded(day),/Invalid due-queue day/);
  assert.throws(()=>plan(mistakes(1,NaN),today),/Invalid due-queue day/);
  assert.equal(bounded(99999999).nextOn,100000000);
  assert.throws(()=>bounded(100000000),/calendar/);
});

test('a 40-item backlog presents 3 today and paces the rest, dropping none',() => {
  const result = plan(mistakes(40,today-7),today);
  assert.equal(result.today.length,3);
  assert.equal(result.deferredCount,37);
  assert.equal(result.nextOn,today+1);
  const ids = [...result.today.map(i=>i.id),...result.deferred.map(d=>d.item.id)];
  assert.deepEqual(ids.sort((a,b)=>a-b),Array.from({length:40},(_,i)=>i));
});

test('same skill never shares a day; teacher items are exempt from the cap',() => {
  const same = plan([0,1,2].map(i=>({kind:'mistake',due:today,skill:'one',id:i})),today);
  assert.deepEqual([same.today.length,...same.deferred.map(d=>d.presentOn)],[1,today+1,today+2]);
  const items = [...mistakes(5),{kind:'mistake',due:today,skill:'hw',id:'hw',teacher:true}];
  const result = plan(items,today);
  assert.ok(result.today.some(i=>i.id==='hw'));
  assert.equal(result.today.length,4);
});

test('extra set presents everything; copy names the pacing',() => {
  assert.equal(plan(mistakes(9),today,{extra:true}).today.length,9);
  assert.equal(deferralCopy(0,null),'');
  assert.match(deferralCopy(12,today+1),/12 more are paced from/);
  assert.match(deferralCopy(1,null),/1 more is paced over the next few days/);
});
