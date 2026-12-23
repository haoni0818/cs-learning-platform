'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx=vm.createContext({window:{}});
for(const name of ['weekly','weekly-bank','weekly-variants']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),ctx);
}
const {Weekly:W,WeeklyVariants:V}=ctx.window;
const sheet={course:'g11',year:2026,week:2,maxima:[2,4],questions:[V.examples.units,V.examples.image]};
const receipt={version:1,received:'2026-12-22T11:23:45.015Z',answers:['7 KiB','1600 bytes'],checks:{}};
const copy=x=>JSON.parse(JSON.stringify(x));
const prompts=['A | note A\nB | note B\nC | note C','D\nE\nF'];

// Read only the visible question. Reconstruct each answer independently of
// the generator's parameters and teacher notes. No student code is executed.
const {checks}=require('./weekly_solutions');
function solve(text){
  const extra=checks(text);
  if(extra!==null)return extra;
  if(text.includes('total size in KiB')){
    const bytes=Number(text.match(/(\d+) bytes/)[1]);
    assert.equal(bytes%1024,0);
    return bytes/1024*(text.includes('three files')?3:1)+' KiB';
  }
  if(text.includes('pixels wide')){
    const [,w,h,d,units]=text.match(/(\d+) pixels wide and (\d+) pixels high\. The colour depth is (\d+) bits per pixel\..* in (bits|bytes)\./);
    const rows=Number(h)*(text.includes('two icons')?2:1);
    const rowBits=w*d;
    assert.equal(rowBits%8,0);
    return rows*(units==='bytes'?rowBits/8:rowBits)+' '+units;
  }
  if(text.includes('The queue is')){
    const listed=text.match(/The queue is ([A-Z, ]+) from front/)[1].split(', ');
    const operations=text.split('\n').slice(1,-1);
    const arrivals=listed.concat(operations.filter(x=>x.startsWith('Add ')).map(x=>x.slice(4)));
    const removed=operations.filter(x=>x==='Remove one item').length;
    assert.equal(new Set(arrivals).size,arrivals.length);
    assert.ok(removed===2||removed===3);
    return 'Removed '+arrivals.slice(0,removed).join(', ')+'. Final queue '+arrivals.slice(removed).join(', ')+'.';
  }
  if(text.includes('reading log')){
    const [,size,old,limit]=text.match(/has (\d+) pages\. Its bookmark is at page (\d+).*from 0 to (\d+) inclusive/);
    assert.equal(size,limit);
    const moves=[...text.matchAll(/set_page\((-?\d+)\)/g)].map(x=>Number(x[1]));
    const allowed=x=>x>=0&&x<=Number(size);
    assert.ok(moves.some(x=>!allowed(x)));
    return moves.map((x,i)=>{
      const last=[Number(old),...moves.slice(0,i+1)].filter(allowed).at(-1);
      return String(allowed(x)?'True':'False')+', '+last;
    }).join(' → ');
  }
  assert.match(text,/Counter/);
  const ops=[...text.matchAll(/([AB])\.add\((\d+)\)/g)];
  const sum=(name,i)=>ops.slice(0,i+1).reduce((n,[,obj,amount])=>n+(obj===name?Number(amount):0),0);
  return ops.map((_,i)=>text.includes('(A, B)')?'('+sum('A',i)+', '+sum('B',i)+')':sum('A',i)).join(' → ');
}

test('check 4,096 prompts by reading the visible problem and independently computing the answer',()=>{
  const ids=Object.values(W.focuses).flatMap(c=>Object.keys(c));
  assert.equal(ids.length,16);
  for(const [course,labels] of Object.entries(W.focuses))for(const id of Object.keys(labels)){
    const s={...sheet,course},early=new Set(),late=new Set();
    for(let i=0;i<128;i++){
      const v={...receipt,received:new Date(Date.parse(receipt.received)+i*38717).toISOString()};
      for(const [stage,seen] of [['day2',early],['day7',late]]){
        const card=V.generate(id,s,v,1,stage);
        assert.equal(solve(card.prompt),card.answer,card.prompt);
        assert.ok(card.why);
        const altered={...v,answers:['private','input'],help:['generated','hint'],code:'redacted',feedback:{marks:[0,1]}};
        assert.deepEqual(V.generate(id,s,altered,1,stage),card);
        seen.add(card.prompt);
      }
    }
    assert.ok(early.size>=8&&late.size>=8,'Not enough variation for '+id);
    for(const text of early)assert.equal(late.has(text),false);
  }
});
test('only exact examples with unambiguous final values produce a possible reason',()=>{
  function result(q,text,s=sheet){
    return V.suggest(s,{...receipt,answers:[text,text]},q);
  }
  for(const [q,text,id] of [[0,'7.168 KiB','kib1'],[1,'12,800 bytes','bits1'],[1,'3,200','pixels1'],[1,'400 bytes','pixels1']]){
    const hint=result(q,text);assert.equal(hint.focus,id);assert.ok(hint.reason);
    assert.equal(result(q,text,{...sheet,course:'g12'}).focus,'');
  }
  for(const text of ['12800 bits / 8 = 1600 bytes','1600','12,800 bits','3.2 KiB','12800?','x = 3200','3,200,000'])
    assert.equal(result(1,text).reason,'');
  const unknown={...sheet,questions:['Storage',V.examples.image.replace('80','160')]};
  assert.deepEqual(copy(result(1,'12800',unknown)),{focus:'',reason:''});
  assert.deepEqual(Object.keys(V.options(unknown,0)),Object.keys(W.focuses.g11));
  assert.deepEqual(Object.keys(V.options(sheet,1)),['bits1','pixels1']);
  const code={...sheet,course:'g12',questions:[V.examples.log,V.examples.counters]};
  assert.equal(result(0,'raise Exception()',code).reason,'');
  assert.equal(result(1,'3200',code).focus,'objects1');
});
test('selection respects teacher marks, the chosen question and the available prompts',()=>{
  const v={...receipt,answers:['1001','12800 bytes']};
  assert.equal(V.choose(sheet,v,prompts),1);
  assert.equal(V.choose(sheet,{...v,help:['generated','none']},prompts),1);
  assert.equal(V.choose(sheet,{...v,feedback:{marks:[1,3]}},prompts),0);
  assert.equal(V.choose(sheet,{...v,feedback:{marks:[1,1]}},prompts),1);
  assert.equal(V.choose(sheet,{...v,checks:{now:{question:0}}},prompts),0);
  assert.equal(V.choose(sheet,v,['A\nB\nC','']),0);
});
test('recorded follow-ups survive refocusing and the original written prompts stay available',()=>{
  const v={...receipt,checks:{now:{outcome:'support',question:0}}};
  const item=stage=>V.prompt(sheet,v,0,stage,prompts);
  assert.deepEqual(copy(item('day2')),{answer:'',variant:'',prompt:'B',why:'note B'});
  v.checks.now.focus='kib1';
  const original=item('day2');
  assert.equal(original.variant,'kib1');
  v.checks.day2={question:0,outcome:'support',variant:'kib1',focus:'bits1'};
  v.checks.now.focus='fifo1';
  assert.deepEqual(item('day2'),original);
  assert.equal(item('day7').variant,'bits1');
  v.checks.day2.outcome='shown';
  assert.equal(item('day7').variant,'kib1');
  v.checks.day2.outcome='unchecked';
  assert.equal(item('day7').variant,'fifo1');
  v.checks.day7={question:0,outcome:'shown'};
  assert.equal(item('day7').prompt,'C');
});
test('the same version, question, focus and actual elapsed interval are required to claim progress',()=>{
  const now={outcome:'support',question:1,focus:'bits1',received:receipt.received};
  for(const [stage,days] of [['day2',2],['day7',7]]){
    const due=Date.parse(now.received)+days*86400000;
    const later={outcome:'shown',question:1,variant:'bits1',received:new Date(due).toISOString()};
    const check=changes=>V.comparable({checks:{now,[stage]:{...later,...changes}}},stage);
    assert.ok(check({}));assert.ok(check({outcome:'support'}));
    for(const change of [{variant:''},{variant:'pixels1'},{question:0},{outcome:'unchecked'},
      {first:new Date(due-1).toISOString()},{received:new Date(due-1).toISOString()}])assert.equal(check(change),false);
    assert.equal(V.comparable({checks:{[stage]:later}},stage),false);
  }
});
test('invalid metadata cannot be used as a recipe or written as a new observation',()=>{
  const c={stage:'now',question:1,outcome:'support'};
  for(const props of [{variant:'bits1'},{focus:'limits1'},{focus:'constructor'},{focus:0},{focus:'bits1',stage:'day7'},
    {variant:'add1',stage:'day2'},{focus:'kib1',outcome:'shown'},{focus:'kib1',outcome:'unchecked'}])
    assert.equal(W.check(sheet,{...c,...props}),false);
  assert.ok(W.check(sheet,{...c,stage:'day2',focus:'pixels1',variant:'bits1'}));
  assert.ok(W.check(sheet,c));
  for(const [id,stage] of [['add1','day7'],['kib1','now'],['pixels1','day3'],['__proto__','day2']])
    assert.throws(()=>V.generate(id,sheet,receipt,1,stage));
});
