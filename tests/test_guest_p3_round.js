'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto');

const source=name=>readFileSync(join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8');
const keys=['f15-79_1','f15-68_1','f15-65_1','f15-66_1','f15-64_1','d15-78_1','d15-58_1','f16-73_1'];
const items=keys.map(key=>({key,src:key.slice(1,6),unit:key.startsWith('f16')?'16.2':'15.2',q:'Test question',a:'Test answer'}));
const pins=Object.fromEntries(items.map(c=>[c.key,createHash('sha256').update(JSON.stringify(c)).digest('base64')]));
function setup(){
  const window={};
  const context=vm.createContext({window,crypto:webcrypto,TextEncoder,atob,btoa});
  vm.runInContext(source('p3-pack').replace('/*P3_INDEX*/{}',JSON.stringify(pins)),context);
  for(const name of ['p3-practice','p3-pairs','p3-round','p3-teacher'])vm.runInContext(source(name),context);
  return window;
}
const plain=x=>JSON.parse(JSON.stringify(x));

test('rounds only accept exact pinned items and snapshots cannot be changed during verification',async()=>{
  const {P3Pack:p}=setup();
  const candidate=structuredClone(items[0]);
  const checking=p.verify([candidate]);
  candidate.a='late edit';
  assert.deepEqual(plain(await checking),[items[0]]);
  for(const proposal of [[candidate],[items[0],items[0]],[{...items[1],note:'private'}],[{...items[1],key:'x'}],{},[null]])
    await assert.rejects(p.verify(proposal));
  assert.deepEqual(plain(await p.verify([])),[]);
  const file=rows=>({size:100,text:async()=>JSON.stringify({revision:p.revision,items:rows})});
  await assert.rejects(p.read(file(items.slice(1))));
  assert.equal((await p.read(file(items))).length,items.length);
});

test('focused round uses related cards, allows sparse selections, and never fills gaps from another unit',()=>{
  const {P3Round:r}=setup(),target='d15-78_1';
  const pick=pool=>plain(r.plan(pool,{},20000,target)).map(c=>c.key);
  // This exercise needs group terms. It does not require wraparound.
  const edge={...items[1],src:'15-71',key:'f15-71_1',link:'15-78'};
  const focus=[...keys.slice(0,4),target];
  assert.deepEqual(pick([edge,...items].reverse()),focus);
  assert.deepEqual(pick([edge,...items]),focus);
  assert.deepEqual(pick([edge,items[5]]),[edge.key,target]);
  assert.deepEqual(pick(items.slice(5)),[target]);
  assert.deepEqual(pick(items.slice(0,5)),[]);
  assert.deepEqual(plain(r.plan(items,{},20000,'','16')),[items.at(-1)]);
  assert.deepEqual(plain(r.plan(items,{},20000,'','',true)),[]);
});

test('review schedule will not advance twice or postpone a due date during early practice',()=>{
  const {P3Round:r}=setup();
  const state={paperCards:{'p3-15-79':{day:19999,due:20000,stage:1}}};
  const old=structuredClone(state),key=keys[0];
  for(const [day,stage,due] of [[20000,1,20001],[20000,1,20001],[20001,2,20004],[20003,2,20004],[20004,3,20011]]){
    assert.ok(r.record(state,()=>true,key,day,'known'));
    assert.equal(state.paperRound[key].stage,stage);
    assert.equal(state.paperRound[key].due,due);
  }
  assert.equal(r.record(state,()=>true,key,19999,'known'),false);
  r.record(state,()=>true,key,20005,'again');
  assert.deepEqual(plain(r.plan(items,state.paperRound,20005,'','',true)),[items[0]]);
  assert.equal(state.paperRound[key].due,20006);
  assert.deepEqual(state.paperCards,old.paperCards);
});

test('wrong or assisted work never becomes an initial correct result across multiple sessions',()=>{
  const {P3Round:r}=setup();
  for(const initial of ['shown','miss']){
    const key='d15-78_1',state={};
    r.record(state,()=>true,key,20000,initial);
    r.record(state,()=>true,key,20000,'shown');
    state.paperRound=r.clean(plain(state.paperRound));
    r.record(state,()=>true,key,20002,'first');
    assert.equal(state.paperRound[key].initial,initial);
    assert.equal(state.paperRound[key].last,'corrected');
    assert.equal(state.paperRound[key].assisted,true);
  }
});

test('rating rolls back cleanly on blocked saves and oversized profiles',()=>{
  const w=setup(),r=w.P3Round,state={};
  assert.equal(r.record(state,()=>false,keys[1],100,'again'),false);
  assert.deepEqual(state,{});
  r.record(state,()=>true,keys[1],100,'again');
  const prior=state.paperRound;
  assert.equal(r.record(state,()=>{throw Error()},keys[1],101,'known'),false);
  assert.equal(state.paperRound,prior);
  w.ClassCloud={g12:true};w.CleanProfile={copy:()=>({value:'x'.repeat(300000)})};
  let wrote=false;
  assert.equal(r.record(state,()=>{wrote=true;return true},keys[0],101,'known'),false);
  assert.equal(wrote,false);
  assert.equal(state.paperRound,prior);
});

test('unknown IDs, invalid ratings, text and invalid dates are excluded from synced outcomes',()=>{
  const {P3Round:r}=setup();
  const row={day:100,stage:1,due:101,initial:'known',last:'known'};
  assert.deepEqual(plain(r.clean({
    [keys[0]]:{...row,typed:'private'},[keys[1]]:{...row,due:109},
    [keys[2]]:{...row,last:'shown'},[keys[3]]:{...row,stage:-1},[keys[5]]:row,
    [keys[6]]:{...row,last:'again',initial:'first'},untrusted:row
  })),{[keys[0]]:row});
});

test('offline codes encode only stable positions and reject a different revision or truncated code',()=>{
  const {P3Teacher:t}=setup();
  const selected=new Set([keys[7],keys[0],keys[4]]);
  const code=t.selectionCode(selected);
  assert.deepEqual([...t.selectionKeys(code)].sort(),[...selected].sort());
  assert.throws(()=>t.selectionKeys(code.replace('P3R1','P3R2')));
  assert.throws(()=>t.selectionKeys(code.slice(0,-1)));
});

test('automatic rounds avoid premature cards and repeats of independently solved fixed problems',()=>{
  const {P3Round:r}=setup(),state={};
  const task=items[5],card=items[0],available=items[6];
  r.record(state,()=>true,task.key,20,'first',true);
  r.record(state,()=>true,card.key,20,'known');
  const next=(day,target='')=>plain(r.plan([task,card],r.clean(state.paperRound),day,target));
  assert.deepEqual(next(20),[]);
  assert.deepEqual(next(21),[card]);
  assert.deepEqual(next(21,task.key),[card,task]);
  assert.deepEqual(plain(r.plan([task,card,available],state.paperRound,20)),[available]);
  r.record(state,()=>true,task.key,21,'miss');
  assert.deepEqual(next(22),[card,task]);
  r.record(state,()=>true,task.key,22,'corrected',false);
  assert(next(70).some(t=>t.key===task.key));
  r.record(state,()=>true,task.key,70,'corrected',true);
  assert.deepEqual(next(100),[card]);
  assert.equal(state.paperRound[task.key].initial,'first');
});

test('self-checks and reveals do not prove a fixed question was solved',()=>{
  const {P3Round:r}=setup();
  for(const mark of ['shown','again','self','miss']){
    const task=items[5],s={};
    r.record(s,()=>true,task.key,20,mark,true);
    assert.deepEqual(plain(r.plan([task],s.paperRound,20)),[]);
    assert.deepEqual(plain(r.plan([task],s.paperRound,30)),[task]);
  }
});
