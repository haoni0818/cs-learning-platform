'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/studio-media.js'),'utf8'),{window});
const [bitmap,sound,compression]=window.StudioMedia;

function verify(family,unit,solve){
  assert.equal(family.fields.length,2);
  const [first,second]=family.fields.map(field=>field.values);
  for(const values of [first,second]){
    assert.ok(values.length>=2&&values.length<=32);
    assert.equal(new Set(values).size,values.length);
    assert.ok(values.every(v=>typeof v==='string'&&v.trim()));
  }
  for(const n of [-1,'0',1.2,undefined,NaN]){
    assert.equal(family.make(n,0),null);
    assert.equal(family.make(0,n),null);
  }
  assert.equal(family.make(first.length,0),null);
  assert.equal(family.make(0,second.length),null);
  const prompts=new Set();
  first.forEach((x,a)=>second.forEach((y,b)=>{
    const q=family.make(a,b);
    assert.ok(q.prompt.trim()&&q.hint.trim()&&q.why.trim());
    assert.ok(!prompts.has(q.prompt));
    prompts.add(q.prompt);
    assert.equal(q.unit,unit);
    assert.equal(q.answer,solve(x,y),q.prompt);
    assert.ok(q.traps.length>=3);
    const choices=[q.answer,...q.traps.map(t=>t.value)];
    assert.equal(new Set(choices).size,choices.length,q.prompt);
    assert.ok(choices.every(n=>Number.isInteger(n)&&Math.abs(n)<=9999));
    for(const t of q.traps){
      assert.ok(t.why.trim());
      assert.ok(t.label.split(' ').length>=2&&t.label.split(' ').length<=5);
    }
  }));
}

test('all bitmap choices encode the smallest whole number of bits per pixel',()=>{
  verify(bitmap,'bytes',(dimensions,colours)=>{
    const [w,h]=dimensions.split(' × ').map(Number);
    let bits=1;
    while(2**bits<Number(colours))bits++;
    return Math.ceil(w*h*bits/8);
  });
});

test('all mono clips use two seconds and decimal kilobytes',()=>{
  verify(sound,'kB',(rate,bits)=>{
    const samples=2*parseInt(rate,10)*1000;
    return samples*(Number(bits)/8)/1000;
  });
});

test('compression counts changes across the join and includes the initial run',()=>{
  const joins=new Set();
  verify(compression,'bytes',(left,right)=>{
    joins.add(left.at(-1)===right[0]);
    const row=left+right;
    let bytes=2;
    for(let i=1;i<row.length;i++)if(row[i]!==row[i-1])bytes+=2;
    return bytes;
  });
  assert.equal(joins.size,2);
});
