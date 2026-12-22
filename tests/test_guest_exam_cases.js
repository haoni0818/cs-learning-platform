'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const browser = {};
vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/exam-cases.js'),'utf8'),{window:browser});
const cases = Array.from(browser.ExamCases);
const best = entry => entry.options[entry.key];
const credit = entry => entry.points.filter(p=>p.line!==null);

test('the 18 stable cases span six topics and support every score for each rubric size',()=>{
  assert.equal(cases.length,18);
  assert.equal(new Set(cases.map(c=>c.prompt)).size,18);
  for(let topic=0;topic<6;topic++)assert.equal(cases.filter(c=>c.topic===topic).length,3);
  assert.deepEqual([0,1,2].map(k=>cases.filter(c=>c.key===k).length),[6,6,6]);
  for(const entry of cases){
    assert.ok([2,3].includes(entry.lines.length));
    assert.ok([2,3].includes(entry.points.length));
    assert.equal(entry.options.length,3);
    assert.equal(new Set(entry.options).size,3);
    for(const text of [entry.prompt,entry.skill,entry.ask,entry.why,...entry.lines,...entry.options,
      ...entry.points.flatMap(p=>[p.why,p.label])]){
      assert.ok(typeof text==='string' && text.trim() && text.length<=145,text);
    }
    const refs=credit(entry).map(p=>p.line);
    assert.equal(new Set(refs).size,refs.length,'A sentence must not be rewarded twice');
    for(const ref of refs)assert.ok(Number.isInteger(ref)&&entry.lines[ref]);
  }
  for(const max of [2,3]){
    const scores=cases.filter(c=>c.points.length===max).map(c=>credit(c).length);
    for(const score of [0,1,max-1,max])assert.ok(scores.includes(score),score+'/'+max);
  }
});

test('earned lines include line zero and survive a later mistake or a gap in the answer',()=>{
  const refs = cases.map(c=>Array.from(credit(c),p=>p.line));
  assert.deepEqual(refs,[
    [0],[0,1],[],[0,1],[0,2],[0],[0,1],[0,1],[],
    [0,1,2],[1],[0,1],[0,1,2],[],[0,1],[],[0,1],[0,1]
  ]);
  assert.match(cases[0].prompt,/sampling rate/);
  assert.match(best(cases[0]),/quicker changes/);
  assert.match(best(cases[4]),/radius/);
});

test('worked repairs agree with independently calculated answers',()=>{
  const [bcd]=cases[1].lines[1].match(/[01]{4} [01]{4}/);
  assert.equal(bcd.split(' ').map(s=>parseInt(s,2)).join(''),'25');
  assert.equal(parseInt(bcd.replace(' ',''),2),37);
  assert.equal(parseInt(best(cases[3]).replace(' ',''),2),'C'.charCodeAt(0));
  const runs=best(cases[5]).matchAll(/\((\d+), ([AB])\)/g);
  assert.equal(Array.from(runs,([,n,s])=>s.repeat(Number(n))).join(''),'AABAA');
  assert.equal(parseInt(best(cases[7]).match(/[01]{4}/)[0],2),15^3);
  assert.ok(cases[8].why.includes((2**16).toLocaleString('en-GB')));
  assert.match(best(cases[11]),/8 codes/);
  const word=cases[12].prompt.match(/[01]{4}/)[0];
  assert.equal(parseInt(word,2)-16,Number(cases[12].lines[2].match(/−\d+/)[0].replace('−','-')));
  assert.ok(best(cases[15]).includes(String(2**10-1000)));
  assert.ok(best(cases[16]).includes((8*16/8)+' bytes'));
});
