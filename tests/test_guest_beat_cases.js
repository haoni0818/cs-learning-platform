'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const window = {};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/beat-cases.js'),'utf8'),{window});
const cases = window.BeatCases;

test('each Chapter 1 topic has two faults and one sound argument, with no fixed answer position',()=>{
  assert.equal(cases.length,18);
  assert.equal(new Set(cases.map(item=>item.prompt)).size,18);
  assert.ok(Object.isFrozen(cases));
  for(let topic=0;topic<6;topic++){
    const group = cases.filter(item=>item.topic===topic);
    assert.equal(group.length,3);
    assert.equal(group.filter(item=>item.error===null).length,1);
  }
  for(const n of [0,1,2]){
    assert.equal(cases.filter(c=>c.error===n).length,4);
    assert.equal(cases.filter(c=>c.key===n).length,6);
  }
  for(const item of cases){
    for(const seq of [item.steps,item.options]){
      assert.equal(seq.length,3);
      assert.equal(new Set(seq).size,3);
      assert.ok(Object.isFrozen(seq));
    }
    assert.ok(Object.isFrozen(item));
    for(const s of [item.skill,item.prompt,item.ask,item.why,...item.steps,...item.options]){
      assert.equal(typeof s,'string');
      assert.ok(s.trim() && s.length<=175 && !/[\r\n]/.test(s),s);
    }
  }
});

// The published order is also the lookup key for mistakes and bookmarks.
// Derive each expected option separately from the written solutions.
function check(id,fault,part){
  const row=cases[id];
  assert.equal(row.error,fault,row.skill);
  const matches=row.options.filter(s=>s.includes(part));
  assert.equal(matches.length,1,row.skill);
  assert.equal(row.options[row.key],matches[0],row.skill);
}

test('binary, BCD and signed cases check the stored bits and the method',()=>{
  const byte=n=>n.toString(2).padStart(8,'0');
  check(0,2,byte(256-13));
  assert.ok(cases[0].steps[1].includes(byte(255-13)));
  assert.ok(cases[0].steps[2].includes(byte(255-13)));
  const hex=parseInt('00001110',2).toString(16).padStart(2,'0').toUpperCase();
  assert.ok(cases[1].steps[2].includes(hex));
  check(1,null,'left four bits');
  const sum=7+1;
  assert.ok(sum>2**3-1);
  check(7,1,'represents −'+(16-sum));
  const digits=['0101','1001'].map(s=>parseInt(s,2)).join('');
  check(9,0,'giving '+digits+'.');
  check(16,2,(2*(1024-1000))+' bytes');
  const inverse=cases[17].steps[2].match(/[01]{8}/)[0];
  assert.equal(parseInt(inverse,2)^255,5);
  check(17,null,'back gives +5');
});

test('units and counting are consistent across sound, encoding, images and compression',()=>{
  check(2,1,'Use '+Math.ceil(Math.log2(5))+' bits');
  const input='ABABAB';
  const runs=[...input].filter((char,i)=>char!==input[i-1]).length;
  assert.ok(cases[3].steps[1].includes((runs*2)+' bytes'));
  check(3,null,'count byte');
  check(4,0,(2*8000*2).toLocaleString('en-GB')+' bytes');
  check(5,1,'give '+('C'.charCodeAt(0)));
  assert.ok(cases[6].steps[2].includes((6+3*(3+3))+' bytes'));
  check(6,null,'Add '+(3+3)+' bytes');
  check(8,0,Buffer.byteLength('A€','utf8')+' bytes');
  check(10,2,'= '+100*(80-20)/80+'%');
  check(11,null,'two possible endings');
  assert.equal(2**5/2**4,2);
  check(12,2,'= '+(8*3*2/8+10)+' bytes');
  check(13,0,(5+3)+' bytes for one entry');
  check(14,1,'twice the space');
  const data=10*7;
  check(15,null,(Math.ceil(data/8)*8-data)+' padding bits');
});
