'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx=vm.createContext({window:{}});
for(const name of ['weekly','weekly-examples','weekly-practice','weekly-bank','weekly-variants']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),ctx);
}
const {WeeklyPractice:P,Weekly:W,WeeklyVariants:V}=ctx.window;

// Independent solutions from visible text. A wrong intermediate value is a
// failure even if a later step happens to get the final answer right.
const {read}=require('./weekly_solutions');
function solve(id,prompt,solo){
  const extra=read(prompt);
  if(extra)return extra;
  if(id==='kib1'){
    const [,files,size]=prompt.match(/contains (\d+) files.*contains (\d+) bytes/);
    return [files*size,files*(size/1024)];
  }
  if(id==='bits1'||id==='pixels1'){
    const [,w,h,d]=prompt.match(/(\d+) pixels wide and (\d+) pixels high.*uses (\d+) bits/);
    const pixels=(prompt.startsWith('Two ')?2:1)*h*w;
    return id==='bits1'?[pixels,d*pixels,pixels/8*d]:[pixels,d*pixels];
  }
  if(id==='fifo1'){
    const queue=prompt.match(/is (.+) from front/)[1].split(', ');
    let head=0;
    return prompt.split('\n').slice(1).map(op=>{
      if(op.includes('Add'))queue.push(op.at(-1));else head++;
      return queue.slice(head).join(', ');
    });
  }
  if(id==='keep1'||id==='limits1'){
    const [,old,limit]=prompt.match(/page (\d+).*from 0 to (\d+)/);
    const valid=[Number(old)],out=[];
    for(const [,value] of prompt.matchAll(/set_page\((-?\d+)\)/g)){
      const x=Number(value),ok=0<=x&&x<=Number(limit);
      if(ok)valid.push(x);
      out.push(ok?'True':'False',valid.at(-1));
    }
    if(solo)out[out.length-1]=out.slice(-2).join(', ');
    return out;
  }
  const calls=Array.from(prompt.matchAll(/([AB])\.add\((\d+)\)/g));
  const sum=(i,id)=>calls.slice(0,i+1).filter(([,name])=>name===id).reduce((n,[,,x])=>n+Number(x),0);
  return calls.map((_,i)=>id==='objects1'?sum(i,'A')+', '+sum(i,'B'):sum(i,'A'));
}

test('read and solve every step of 3,840 guided and independent practice cases',()=>{
  const ids=Object.values(W.focuses).flatMap(tags=>Object.keys(tags));
  assert.equal(ids.length,16);
  for(const id of ids){
    const guided=new Set(),independent=new Set();
    for(let n=0;n<120;n++)for(const solo of [false,true]){
      const card=P.lesson(id,n,solo);
      (solo?independent:guided).add(card.prompt);
      const expected=solve(id,card.prompt,solo);
      assert.deepEqual(Array.from(card.steps,x=>x.value),expected,card.prompt);
      for(const step of card.steps){
        assert.ok(step.method&&step.hint&&step.zh);
        assert.ok(P.check(step,String(step.value)).ok,step.question);
        assert.ok(!P.check(step,'').ok);
        assert.ok(!P.check(step,'answer = '+step.value).ok);
        if(step.unit)assert.ok(P.check(step,step.value+' '+step.unit).ok);
      }
    }
    assert.ok(guided.size>=5&&independent.size>=5,id);
    for(const prompt of guided)assert.ok(!independent.has(prompt),prompt);
  }
  assert.throws(()=>P.lesson('constructor',1));
});
test('practice checks units, trace order and whole responses without running code',()=>{
  const bytes={...P.lesson('bits1',0).steps.at(-1),value:1024};
  for(const input of ['1,024 bytes','1024','1024.0 BYTES','1，024','１，０２４．０ ＢＹＴＥＳ'])assert.ok(P.check(bytes,input).ok);
  for(const input of ['1,024 bits','1024 BITS','1024 KiB','1024 bytes padding','+1024','1,02,4','8 * 128','1e3','1024.000001','NaN'])
    assert.ok(!P.check(bytes,input).ok,input);
  const pair=P.lesson('objects1',0).steps.at(-1);
  assert.ok(P.check(pair,'('+pair.value+')').ok);
  assert.ok(!P.check(pair,pair.value.split(', ').reverse().join(', ')).ok);
  const page=P.lesson('keep1',1,true).steps.at(-1);
  assert.ok(P.check(page,page.value.toLowerCase()).ok);
  assert.ok(!P.check(page,'False').ok);
});

const source=(variant,stage,n=0)=>{
  const course=W.focusOK('g11',variant)?'g11':'g12';
  return {variant,...V.generate(variant,{course,year:2026,week:2},
    {version:1,received:new Date(1782000000000+n*33017).toISOString()},0,stage)};
};
test('correct answers, conflicting explanations and unclear prose never produce an error label',()=>{
  for(const tags of Object.values(W.focuses))for(const key of Object.keys(tags)){
    for(const stage of ['day2','day7'])for(let n=0;n<128;n++){
      const t=source(key,stage,n);
      for(const a of [t.answer,t.answer+'.',t.answer.toLowerCase(),'','I got '+t.patterns[0].value+' but I changed it.'])
        assert.equal(V.clue(t,a),null);
      for(const p of t.patterns){
        const hits=t.patterns.filter(x=>x.value===p.value);
        const result=V.clue(t,String(p.value));
        if(hits.length>1)assert.equal(result,null);
        else assert.equal(result?.skill,p.skill,t.prompt);
      }
    }
  }
  assert.equal(V.clue({variant:'',answer:''},'3200'),null);
});
test('the teacher sees a plausible question to ask, without inferring the author',()=>{
  const t=source('bits1','day2');
  const size=Number(t.answer.split(' ')[0]),bits=8*size;
  const clue=V.clue(t,bits.toLocaleString('en-US')+' bytes');
  assert.equal(clue.skill,'bits1');assert.match(clue.ask,/byte/);
  for(const a of [bits+' bits','0.1'+bits,bits+' / 8',bits+'?','return '+bits,bits+'.0000000000000000001'])
    assert.equal(V.clue(t,a),null,a);
  const log=source('keep1','day2');
  const page=log.prompt.match(/set_page\((\d+)\)/)[1];
  assert.equal(V.clue(log,'False, '+page).skill,'keep1');
  assert.equal(V.clue(log,'False'),null);
});

test('read and solve the classroom versions and check the fresh task never repeats the worked example',()=>{
  const ids=Object.values(W.focuses).flatMap(tags=>Object.keys(tags));
  for(const id of ids){
    const privatePrompts=new Set();
    for(let n=0;n<120;n++)for(const solo of [false,true])privatePrompts.add(P.lesson(id,n,solo).prompt);
    for(let n=0;n<120;n++)for(const solo of [false,true]){
      const example=ctx.window.WeeklyExamples.lesson(id,n,solo,true);
      assert.deepEqual(Array.from(example.steps,x=>x.value),solve(id,example.prompt,solo),example.prompt);
      assert.ok(!privatePrompts.has(example.prompt),example.prompt);
      assert.notEqual(example.prompt,ctx.window.WeeklyExamples.lesson(id,n+1,true,true).prompt);
      assert.ok(example.steps.every(step=>step.question&&step.method&&step.hint));
    }
  }
});
