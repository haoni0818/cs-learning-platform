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
  const examples=cards.filter(c=>c.front.endsWith(' · Worked example'));
  assert.equal(examples.length,50);
  for(const card of examples){
    const shown=pack.exam(card);
    assert.equal(shown.id,card.id);
    assert.equal(shown.topic,card.topic);
    assert.match(shown.source,/Worked example/);
    assert.ok(shown.front.includes('\n')&&shown.back.trim());
    assert.doesNotMatch(shown.front,/ · Worked example$/);
    assert.doesNotMatch(shown.front+shown.back,/undefined|null|\[object Object\]/);
    assert.ok(!source.includes(card.back.split('\n')[0]),card.id);
    assert.ok(!source.includes(shown.back),card.id);
  }
  assert.equal(JSON.stringify(cards),before);
  assert.equal((await pack.validate([])).length,0);
  await assert.rejects(pack.validate([pack.exam(examples[0])]),{code:'invalid'});
});

test('recall prompts stand alone even when the teacher selects only one card',async()=>{
  const checks={
    '13-66':/hashing.*record key.*locate a record/,
    '13-75':/complete records at random positions/,
    '13-80':/two’s complement mantissa/,
    '13-89':/fixed length.*mantissa.*exponent/,
    '14-19':/TCP.*Transport layer/,
    '14-49':/circuit switching and packet switching/,
    '14-50':/fixed circuit.*packet-switched/,
    '14-52':/circuit and packet switching.*reserved bandwidth/,
    '15-14':/empty five-stage.*one cycle.*no stalls.*six/,
    '15-32':/massively parallel computer/,
    '15-67':/sum of products.*Karnaugh map/,
    '16-43':/statement-by-statement interpreter.*compiled/,
    '16-62':/BNF.*<letter>.*<digit>.*<code>/,
    '16-66':/syntax diagram.*letter.*digit section/,
    '16-82':/A \+ B \* C in Reverse Polish Notation/,
    '17-11':/report.*public key.*read the report/,
    '17-23':/digests.*digitally signed message/,
    '17-24':/Alice signs.*Bob’s public key.*decryption.*verification/
  };
  for(const [id,pattern] of Object.entries(checks)){
    const raw=file.cards.find(c=>c.id==='p3-'+id);
    const [single]=await pack.validate([raw]);
    const shown=pack.exam(single);
    assert.match(shown.front,pattern,id);
    assert.equal(shown.id,raw.id);
    assert.equal(shown.topic,raw.topic);
    assert.equal(single.front,raw.front);
  }
  assert.equal((await get('16-62')).back,'<code> ::= <letter><letter><digit>');
  assert.equal((await get('16-82')).back.split('\n')[0],'A B C * +');
  assert.match((await get('15-32')).back,/many processors.*same time/);
});

test('the textbook calculation gives every parameter on the selected recall card',async()=>{
  const [raw]=await pack.validate(file.cards.filter(c=>c.id==='p3-17-56'));
  const {front,back}=pack.exam(raw);
  assert.match(front,/g\^\(x × y\) MOD p/);
  const [g,p,x,y]=Array.from(front.matchAll(/(?:g|p|x|y) = (\d+)/g),m=>Number(m[1]));
  assert.deepEqual([g,p,x,y],[7,11,2,4]);
  assert.equal(back,raw.back);
  assert.equal(g**(x*y)%p,parseInt(back,10));
});

test('range limits, NOR input order and full-adder connections are explicit before the flip',async()=>{
  const range=await get('13-97');
  assert.match(range.front,/as large as 128.*multiplying 64 by 2/);
  assert.match(range.front,/smallest non-zero magnitude is 1\/128.*dividing 1\/128 by 2/);
  assert.doesNotMatch(range.front,/overflow|underflow|precision/);
  assert.match(range.back,/overflow[\s\S]*underflow[\s\S]*precision/);
  const latch=await get('15-58');
  assert.match(latch.front,/NOR.*\(S,R\)\D+10 → 00 → 01 → 00[\s\S]+J=K=1/);
  assert.doesNotMatch(latch.front,/remains|alternates/);
  assert.match(latch.back,/Q=1.*remains 1.*Q=0.*remains 0[\s\S]+alternates/);
  const feedback=await get('15-77');
  assert.match(feedback.front,/R at the upper.*S at the lower/);
  assert.match(feedback.back,/Returning S to 0 retains Q=1[\s\S]+Returning R to 0 retains Q=0/);
  const adder=await get('15-74');
  assert.match(adder.front,/\(P, C1\).*\(Sum, C2\)[\s\S]+\(A,B,Cin\) 110 and 111/);
  assert.doesNotMatch(adder.front,/P=\d|Sum=\d/);
  for(const [i,result] of adder.back.split('\n').entries()){
    const [a,b,cin]=[...['110','111'][i]].map(Number),p=a^b,c1=a&b,c2=p&cin;
    assert.ok(result.includes('P='+p+', C1='+c1+', C2='+c2+', Sum='+(p^cin)+', Carry='+(c1|c2)));
    assert.ok(result.endsWith('binary '+(a+b+cin).toString(2)+'.'));
  }
});

test('OS scenarios and code samples include the assumptions required to answer them',async()=>{
  const scheduling=await get('16-13');
  assert.match(scheduling.front,/long CPU-bound job.*short interactive job/);
  assert.match(scheduling.back,/sooner.*burst ends[\s\S]*restoring contexts/);
  const interrupt=await get('16-26');
  assert.match(interrupt.front,/ends the time slice.*unfinished process A.*B is next/);
  assert.match(interrupt.back,/mark unfinished A ready.*restore B’s state[\s\S]*waiting process ready/);
  const analysis=await get('16-53');
  assert.match(analysis.front,/\+ operator requires numbers.*rectangle/);
  assert.deepEqual(analysis.front.split('\n').slice(-3),['Y ← (2 * X + 4','Y ← "cat" + 4','Area ← Length + Width']);
  assert.match(analysis.back,/closing bracket[\s\S]*incompatible operand types[\s\S]*multiplication/);
});

test('pair counts and basis choices use the original data but keep results off the front',async()=>{
  const pairs=await get('17-08');
  assert.match(pairs.front,/four users.*different shared key for each pair/);
  assert.doesNotMatch(pairs.front,/AB|six keys/);
  assert.deepEqual(pairs.back.match(/[A-D]{2}/g),['AB','AC','AD','BC','BD','CD']);
  const basis=await get('17-49');
  const [bits,sender,receiver]=basis.front.split('\n').slice(1,4).map(row=>row.split(' · ')[1].split(' '));
  assert.equal(bits.length,6);
  assert.equal(sender.length,bits.length);
  assert.equal(receiver.length,bits.length);
  const positions=bits.map((_,i)=>i+1).filter(n=>sender[n-1]===receiver[n-1]);
  assert.deepEqual(positions,[1,3,4,6]);
  assert.doesNotMatch(basis.front,/1011|1, 3, 4, 6/);
  assert.equal(basis.back.split('\n')[0],'Positions · '+positions.join(', '));
  assert.equal(basis.back.split('\n')[1],'Sifted bits · '+positions.map(n=>bits[n-1]).join(''));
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
