'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/studio-bits.js'),'utf8'),{window});
const tools=window.StudioBits;

test('all digit, signed byte and character pairs have one independently verified answer',()=>{
  assert.equal(tools.length,3);
  const reference=[
    (left,right)=>parseInt(left+right,16),
    (left,right)=>Buffer.from([parseInt(left+right,2)]).readInt8(0),
    (letter,kind)=>(kind==='Lowercase'?letter.toLowerCase():letter).charCodeAt(0)
  ];
  const prompts=new Set();
  for(const [index,tool] of tools.entries()){
    const [first,second]=tool.fields;
    for(const [a,left] of first.values.entries()){
      for(const [b,right] of second.values.entries()){
        const item=tool.make(a,b);
        assert.equal(item.answer,reference[index](left,right),item.prompt);
        assert.ok(!prompts.has(item.prompt),item.prompt);
        prompts.add(item.prompt);
        assert.ok(item.traps.length>=3);
        const options=[item.answer,...item.traps.map(t=>t.value)];
        assert.ok(options.every(n=>Number.isInteger(n)&&Math.abs(n)<=9999&&!Object.is(n,-0)));
        assert.equal(new Set(options).size,options.length,item.prompt);
        for(const t of item.traps){
          const count=t.label.split(' ').length;
          assert.ok(count>=2&&count<=5&&t.why.trim());
        }
        assert.ok(item.hint.trim()&&item.why.trim());
      }
    }
  }
  assert.equal(prompts.size,15*16+8*16+25*2);
});

test('only two exact, in-range field indices can select a question',()=>{
  for(const tool of tools){
    for(const [i,field] of tool.fields.entries()){
      assert.ok(field.name.trim()&&field.values.length>=2&&field.values.length<=32);
      assert.ok(field.values.every(v=>typeof v==='string'&&v.trim()));
      for(const bad of [-1,field.values.length,'0',0.5,undefined,null]){
        assert.equal(i===0?tool.make(bad,0):tool.make(0,bad),null);
      }
    }
  }
});
