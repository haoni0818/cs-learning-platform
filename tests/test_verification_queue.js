'use strict';
// Teacher verification queue grouping: quiet by default, no ranking,
// unknown states/views dropped, student filter respected.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/insights.js'),'utf8'),{window});
const {verificationGroups}=window.Insights;
const members=[{view:'a',name:'Ada'},{view:'b',name:'Bo'},{view:'c',name:'Cy'}];
const row=(view,state,label='Arrays · Trace',due_on='2027-01-04')=>
  ({view,state,label,due_on,last_on:null,stage:0});

test('failed and overdue group as attention, the rest stay separate',()=>{
  const groups=verificationGroups([
    row('a','failed'),row('b','overdue'),row('b','due'),row('c','scheduled'),row('c','passed')
  ],members);
  assert.deepEqual(Array.from(groups,g=>g).map(g=>[g.key,g.count]),
    [['attention',2],['due',1],['scheduled',1],['passed',1]]);
  assert.deepEqual(Array.from(groups[0].students).map(s=>s.name),['Ada','Bo']);
});

test('students sort by name, never by how many checks they have',()=>{
  const groups=verificationGroups([
    row('c','failed'),row('c','failed','Loops'),row('c','failed','Sorts'),row('a','overdue')
  ],members);
  assert.deepEqual(Array.from(groups[0].students).map(s=>[s.name,s.items.length]),
    [['Ada',1],['Cy',3]]);
});

test('unknown states, unknown views and malformed rows are dropped',()=>{
  const groups=verificationGroups([
    row('a','mystery'),row('zzz','failed'),null,{},row('a','due')
  ],members);
  assert.deepEqual(Array.from(groups,g=>g).map(g=>g.count),[0,1,0,0]);
});

test('student filter and empty inputs',()=>{
  const rows=[row('a','failed'),row('b','failed')];
  assert.equal(verificationGroups(rows,members,'b')[0].students[0].name,'Bo');
  assert.deepEqual(Array.from(verificationGroups(null,null)).map(g=>g.count),[0,0,0,0]);
  assert.deepEqual(Array.from(verificationGroups(rows,[])).map(g=>g.count),[0,0,0,0]);
});

test('items sort by due date then label',()=>{
  const groups=verificationGroups([
    row('a','due','Zeta','2027-01-11'),row('a','due','Alpha','2027-01-04'),
    row('a','due','Beta','2027-01-04')
  ],members);
  assert.deepEqual(Array.from(groups[1].students[0].items).map(i=>i.label),['Alpha','Beta','Zeta']);
});
