'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/paper-parts.js'),'utf8'),{window});
const {layout,encode,decode,missing}=window.PaperParts;

function positionHarness(){
  const storage=new Map();
  const sessionStorage={
    getItem:key=>storage.get(key)??null,
    setItem:(key,value)=>storage.set(key,value),
    removeItem:key=>storage.delete(key)
  };
  const tab={crypto:require('node:crypto').webcrypto,sessionStorage};
  vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/paper-parts.js'),'utf8'),{window:tab,TextEncoder});
  return {places:tab.PaperParts.places,storage,sessionStorage,tab};
}
test('a verified teacher gap opens the printed subpart without replacing an explicit saved blank',async()=>{
  const {places,storage,tab}=positionHarness();
  const item={id:'9618_s25_12_q2',width:1429,height:1738,marks:7};
  const draft={base:1,updated:'2026-04-01T01:00:00Z'};
  const cursor=places('paper',draft);
  const row={mark:6,comment:'Q2(b)(ii) 2/2\nQ2(c) 1/2 — Explain how this helps the display.'};
  const position=cursor.forQuestion(3,item,row);
  assert.equal(await position.get(),undefined);
  vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/paper-focus.js'),'utf8'),{window:tab});
  if(!tab.PaperFocus.feedback){
    // Older builds have no validated submark parser. Model its contract.
    tab.PaperFocus={feedback:(id,mark,max,comment)=>comment===row.comment?
      {lines:[{key:'bii',score:2,max:2},{key:'c',score:1,max:2}]}:undefined};
  }
  assert.deepEqual([...await position.get()],[3,0]);
  assert.equal(await cursor.forQuestion(3,item,{mark:6,comment:'Q2(c) 0/2'}).get(),undefined);
  assert.equal(await cursor.forQuestion(3,{...item,width:100},row).get(),undefined);
  assert.equal(storage.size,0);
  await position.set(2,1);
  assert.deepEqual([...await places('paper',draft).forQuestion(3,item,row).get()],[2,1]);
  assert.doesNotMatch([...storage.values()].join(''),/display|9618_|Q2/);
});
test('resume a specific blank only on the matching paper, account and saved draft',async()=>{
  const {places,storage}=positionHarness();
  const first={base:0,updated:'2026-04-01T01:00:00Z',answers:{q:'private answer'}};
  const next={...first,updated:'2026-04-01T01:01:00Z'};
  const scope='profile A / paper A';
  const cursor=places(scope,first);
  await cursor.forQuestion(6).set(2,0);
  await Promise.all([cursor.forQuestion(3).set(2,1),cursor.updated(next)]);
  const resumed=places(scope,next);
  assert.deepEqual([...await resumed.forQuestion(6).get()],[2,0]);
  assert.deepEqual([...await resumed.forQuestion(3).get()],[2,1]);
  for(const [user,copy] of [[scope,first],[scope,{...next,base:1}],['profile B / paper A',next],['profile A / paper B',next]]){
    assert.equal(await places(user,copy).forQuestion(6).get(),undefined);
  }
  assert.equal(storage.size,1);
  assert.doesNotMatch(JSON.stringify([...storage]),/profile|paper A|private answer|2026-/);
  await resumed.updated(null);
  assert.equal(storage.size,0);
  assert.equal(await resumed.forQuestion(6).get(),undefined);
});
test('a replacement draft cancels pending navigation and corrupt or blocked tab storage is optional',async()=>{
  const {places,storage,sessionStorage}=positionHarness();
  const d={base:0,updated:'2026-04-01T01:00:00Z'};
  const cursor=places('test',d);
  const writing=cursor.forQuestion(2).set(1,0);
  await cursor.updated({...d,base:1},true);
  await writing;
  assert.equal(storage.size,0);
  assert.equal(await cursor.forQuestion(2).get(),undefined);
  await places('test',d).forQuestion(2).set(1,0);
  const [[key,raw]]=[...storage];
  storage.set(key,JSON.stringify({...JSON.parse(raw),rows:[[2,-1,0],[2,3,8],[2,'2',1]]}));
  assert.equal(await places('test',d).forQuestion(2).get(),undefined);
  sessionStorage.getItem=sessionStorage.setItem=()=>{throw Error('blocked');};
  const field=places('test',d).forQuestion(3);
  await field.set(2,1);
  assert.deepEqual([...await field.get()],[2,1]);
});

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
