'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/paper-parts.js'),'utf8'),{window});
const {layout,encode,decode,missing}=window.PaperParts;
const items=[
  ['9618_s24_13_q1',1429,1756,[4,1,1,1,2]],
  ['9618_w22_13_q9',1325,984,[1,1,2]],
  ['9618_w23_12_q3',1325,1593,[1,1,1,1,2]],
  ['9618_s25_12_q2',1429,1738,[2,1,2,2]],
  ['9618_s22_11_q1',1325,1306,[1,1,2,1]],
  ['9618_s23_12_q4',1325,1320,[1,2,2,1]],
  ['9618_s26_13_q6',1429,3138,[4,2,1,1]],
  ['9618_w25_11_q1',1429,3494,[1,1,2,1,2]]
].map(([id,width,height,points])=>({id,width,height,points,marks:points.reduce((a,b)=>a+b)}));

test('only the reviewed paper images, question numbers and marks enable the answer fields',()=>{
  let count=0,marks=0;
  for(const item of items){
    const fields=layout(item);
    assert.deepEqual(Array.from(fields,f=>f[1]),item.points);
    assert.equal(new Set(fields.map(f=>f[0])).size,fields.length);
    assert.ok(fields.every((f,i)=>f[2]>=0&&f[2]<item.height&&(!i||f[2]>fields[i-1][2])));
    for(const key of ['width','height','marks'])assert.equal(layout({...item,[key]:item[key]+1}),null);
    assert.equal(layout({...item,id:'9618_w26_13_q9'}),null);
    count+=fields.length;marks+=item.marks;
  }
  assert.deepEqual([count,marks],[34,52]);
});
test('nested part labels preserve whitespace, empty fields and multi-line working',()=>{
  const q=items[7],parts=layout(q);
  const values=['  0  ','','working\n\n  next line\n','0000',''];
  const text=encode(parts,values);
  assert.equal(text,'(a)(i)   0  \n(a)(iii) working\n\n  next line\n\n(b)(i) 0000');
  assert.deepEqual(Array.from(decode(parts,text)),values);
  assert.deepEqual(Array.from(missing(q,text)),['(a)(ii)','(b)(ii)']);
  for(const raw of ['1. first line\n  2. next','(a)(ii) x\n(a)(i) y','(a)(i) x\n(a)(i) more','(b) legacy']){
    assert.equal(decode(parts,raw),null);
    assert.deepEqual(Array.from(missing(q,raw)),[]);
  }
});
test('blank and table labels flag incomplete parts without reinterpreting older prose',()=>{
  const q=items[0],parts=layout(q);
  const values=['Blank 1: A\nBlank 3: C','B','C','Row 2: 8','D'];
  assert.deepEqual(Array.from(missing(q,encode(parts,values))),['(a)','(d)(i)']);
  values[0]='Blank 1: A\nBlank 2: B\nBlank 3: C\nBlank 4: D';
  values[3]='Row 1: 7\nRow 2: 8\nRow 3: 16';
  const raw=encode(parts,values);
  assert.deepEqual(Array.from(missing(q,raw)),[]);
  assert.deepEqual(Array.from(decode(parts,raw)),values);
  values[0]='1) A 2) B 3) C 4) D';
  assert.deepEqual(Array.from(missing(q,encode(parts,values))),[]);
});
test('multiple matches per row survive in a single answer string and incomplete rows are flagged',()=>{
  const q=items[6],parts=layout(q),values=['L1 -> R1, R6\nL3 -> R1','0','','Box 4 from the top'];
  assert.deepEqual(Array.from(decode(parts,encode(parts,values))),values);
  assert.deepEqual(Array.from(missing(q,encode(parts,values))),['(a)','(c)']);
  values[0]='L1 -> R6\nL2 -> R1, R2\nL3 -> R6\nL4 -> R2';
  assert.deepEqual(Array.from(missing(q,encode(parts,values))),['(c)']);
  for(const text of ['(a) L1 -> R1\nL1 -> R2','(a) L3 -> R6, R6','(a) L4 -> R7',
        '(a) L1 -> R4, R3','(d) 4','(d) Box 5 from the top','(a) L2 -> R3\nL1 -> R4']){
    assert.equal(decode(parts,text),null);
  }
});
