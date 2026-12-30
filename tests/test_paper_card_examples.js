'use strict';

// Exercise the display against the exact pinned contribution, in memory.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const python=process.env.PYTHON||process.env.RUNTIME_PYTHON||(process.platform==='win32'?'python':'python3');
const [source,file]=JSON.parse(execFileSync(python,['-B','-X','utf8','-c',
  'import json; from scripts.paper_card_pack import client, read_cards, COMMIT; '+
  'print(json.dumps([client(),dict(commit=COMMIT,cards=read_cards())]))'
],{cwd:path.join(__dirname,'..'),encoding:'utf8',maxBuffer:2048*1024}));
const window={};
vm.runInNewContext(source,{window,crypto:crypto.webcrypto,TextEncoder,btoa});
const pack=window.PaperCardPack;
const loaded=pack.load(JSON.stringify(file));
const get=async id=>pack.exam((await loaded).cards.find(c=>c.id==='p3-'+id));

test('worked examples only derive from verified originals, preserving IDs and publication data',async()=>{
  const {cards}=await loaded;
  const before=JSON.stringify(cards);
  const examples=cards.filter(c=>c.front.endsWith(' · Worked example')&&pack.exam(c)!==c);
  assert.equal(examples.length,21);
  for(const card of examples){
    const shown=pack.exam(card);
    assert.equal(shown.id,card.id);
    assert.equal(shown.topic,card.topic);
    assert.match(shown.source,/Worked example/);
    assert.ok(shown.front.includes('\n')&&shown.back.trim());
    assert.doesNotMatch(shown.front+shown.back,/undefined|null|\[object Object\]/);
    assert.ok(!source.includes(card.back.split('\n')[0]),card.id);
    assert.ok(!source.includes(shown.back),card.id);
  }
  assert.equal(JSON.stringify(cards),before);
  assert.equal((await pack.validate([])).length,0);
  await assert.rejects(pack.validate([pack.exam(examples[0])]),{code:'invalid'});
});

test('signed floating-point values, normalisation and all full-adder rows are consistent',async()=>{
  const fp=await get('13-83');
  const signed=s=>parseInt(s,2)-(s[0]==='1'?2**s.length:0);
  const values=Array.from(fp.front.matchAll(/([01]{6}) ([01]{4})/g),m=>signed(m[1])*2**(signed(m[2])-5));
  assert.deepEqual(values,[5,-5,5]);
  assert.match(fp.back,/Normalised value · 010100 0011$/);
  const adder=await get('15-50');
  assert.doesNotMatch(adder.front,/000→/);
  for(let i=0;i<8;i++){
    const bits=i.toString(2).padStart(3,'0'),n=[...bits].reduce((a,b)=>a+Number(b),0);
    assert.equal(adder.back.split('\n')[i],bits+'→'+Math.floor(n/2)+','+n%2);
  }
});

test('scheduling, address and page data are visible before the flip, outcomes after it',async()=>{
  const jobs=await get('16-17');
  assert.match(jobs.front,/A needs 6 units, B needs 2, C needs 1/);
  assert.match(jobs.front,/listed order/);
  assert.doesNotMatch(jobs.front,/mean=/);
  const wait=([first,second])=>first+first+second;
  assert.ok(jobs.back.includes('mean='+wait([6,2,1])+'/3'));
  assert.ok(jobs.back.includes('mean='+wait([1,2,6])+'/3'));
  const rr=await get('16-22');
  assert.match(rr.front,/C arrives at t=3 needing 1[\s\S]+A\(5\), B\(3\), C\(1\); quantum=2/);
  assert.match(rr.back,/C 3–4 \(finishes\), B 4–6, A 6–12/);
  assert.match(rr.back,/C 4–5; A 5–7; B 7–8; A 8–9/);
  const paging=await get('16-30');
  assert.match(paging.front,/256 bytes.+773.+frame 9/);
  assert.ok(paging.back.includes('= '+(9*256+773%256)));
  const faults=await get('16-35');
  assert.match(faults.front,/1, 2, 3, 1, 4, 2/);
  assert.match(faults.back,/FIFO.*Total faults=4[\s\S]+LRU.*Total faults=5/);
  const segment=await get('16-40');
  assert.match(segment.front,/base 4000 and length 300[\s\S]+\(2,125\) and \(2,300\)/);
  assert.doesNotMatch(segment.front,/4125|0\.\.299/);
  assert.match(segment.back,/4125.*\(2,300\) is outside/);
});

test('RPN snapshots show every token, including operand order for subtraction and division',async()=>{
  const q=await get('16-76');
  const tokens=q.front.split('\n')[0].slice('Evaluate '.length).split(' ');
  const rows=q.back.split('\n').slice(2);
  assert.equal(rows.length,tokens.length);
  const stack=[];
  tokens.forEach((token,i)=>{
    if(/^\d+$/.test(token))stack.push(Number(token));
    else{
      const b=stack.pop(),a=stack.pop();
      stack.push(({'+':a+b,'-':a-b,'*':a*b,'/':a/b})[token]);
    }
    const fields=rows[i].split('|').map(s=>s.trim());
    assert.equal(fields[1],token);
    assert.equal(fields[3],stack.join(', '));
  });
  assert.deepEqual(stack,[90]);
});
