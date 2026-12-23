'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/repair-bits.js'),'utf8'),{window});
const items=window.RepairBits;

test('the twelve number and character skills have short, distinct two-choice repairs',()=>{
  assert.ok(Object.isFrozen(items));
  assert.equal(items.length,12);
  assert.equal(new Set(items.map(q=>q.prompt)).size,12);
  for(const q of items){
    assert.ok(Object.isFrozen(q)&&Object.isFrozen(q.options));
    assert.ok(q.prompt.trim()&&q.prompt.length<=120);
    assert.ok(q.why.trim()&&q.why.length<=140);
    assert.equal(q.options.length,2);
    assert.notEqual(q.options[0],q.options[1]);
    assert.ok(q.options.every(text=>text.trim()&&text.length<=16));
    assert.ok(q.key===0||q.key===1);
  }
});

test('keys follow the public skill order and the values in the new examples',()=>{
  const bits=(n,width)=>n.toString(2).padStart(width,'0');
  const expected=[
    [[1000,'1 kB'],[1024,'1 KiB']].find(([n])=>n>=1010)[1],
    bits(9,8),0b00111010.toString(16).toUpperCase(),
    [2,4].map(n=>bits(n,4)).join(' '),
    bits(~6&15,4),bits(-3&15,4),String(0b1001-16).replace('-','−'),5+4>7?'Yes':'No',
    bits('B'.charCodeAt(0),7),String.fromCharCode(111),
    Buffer.byteLength('B£B','utf8')+' bytes',Math.ceil(3*7/8)+' bytes'
  ];
  assert.deepEqual(Array.from(items,q=>q.options[q.key]),expected);
});
