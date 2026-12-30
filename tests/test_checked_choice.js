'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../deploy/vercel/prompt-draft.js'),'utf8');
const item={format:'choice',prompt:'Which direction?',options:['North','South','West'],answer:'South'};
const main={profile:'local-learner-a',slot:'daily',run:'round-one',id:0,index:2,item};
const mistake={...main,slot:'mistake',run:undefined};
function tab(storage=new Map(),{blocked=false,digest,crypto=true}={}){
  const window={crypto:digest?{subtle:{digest}}:crypto?webcrypto:null,get sessionStorage(){
    if(blocked)throw Error('Storage blocked');
    return {getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),
      removeItem:key=>storage.delete(key)};
  }};
  vm.runInNewContext(source,{window,TextEncoder});
  const api=window.PromptDraft;
  async function read(meta=main,right=false){
    const calls=[];
    await api.readChoice(meta,right,value=>calls.push(value));
    assert.ok(calls.length<=1);
    return calls[0];
  }
  return {storage,read,record:api.recordChoice,clear:api.clear};
}

test('a checked choice survives a tab refresh only as a fingerprint and option index',async()=>{
  const a=tab();
  await a.record(main,'North',false);
  const [entry]=a.storage.values(),rows=JSON.parse(entry);
  assert.equal(rows.length,2);
  assert.equal(new Set(rows.map(row=>row[0])).size,2);
  for(const row of rows){
    assert.equal(row.length,2);
    assert.match(row[0],/^[a-f0-9]{64}$/);
    assert.equal(row[1],0);
  }
  assert.doesNotMatch(JSON.stringify([...a.storage]),/local-learner|round-one|direction|North|South|West|daily|mistake/);
  const b=tab(a.storage);
  assert.equal(await b.read(),'North');
  assert.equal(await b.read(main,true),undefined);
  assert.equal(await b.read(mistake),'North');
  assert.equal(await tab().read(),undefined);
  await b.record(main,'South',true);
  assert.equal(await b.read(main,true),'South');
  assert.equal(await b.read(main,false),undefined);
  assert.equal(await tab(a.storage).read(mistake),'North');
  const quick={...main,slot:'quick',run:'another round'};
  await b.record(quick,'West',false);
  assert.equal(await b.read(mistake),'West');
  assert.equal(await b.read(quick),'West');
  assert.equal(await b.read(main,true),'South');
});

test('a run, profile, skill, variant, question or answer key mismatch cannot display a choice',async()=>{
  const ui=tab();
  await ui.record(main,'North',false);
  for(const patch of [{profile:'other'},{slot:'practice'},{run:'different'},{id:9},{index:1},
    {item:{...item,prompt:'New wording'}},{item:{...item,options:['West','South','North']}},
    {item:{...item,answer:'West'}}]){
    assert.equal(await ui.read({...main,...patch}),undefined);
    if(!patch.slot&&!patch.run)assert.equal(await ui.read({...mistake,...patch}),undefined);
  }
  assert.equal(await ui.read(mistake,true),undefined);
  assert.equal(await ui.read(main,0),undefined);
  const before=new Map(ui.storage);
  for(const patch of [{id:'0'},{index:-1},{slot:''},{run:' '},{profile:null},{slot:'mistake'},
    {item:{...item,format:'binary'}},{item:{...item,options:['West','West','South']}},
    {item:{...item,answer:'East'}}])await ui.record({...main,...patch},'West',false);
  await ui.record(main,'East',false);
  await ui.record(main,'South',false);
  await ui.record(main,'West',true);
  await ui.record(main,'West',0);
  assert.deepEqual(ui.storage,before);
});

test('a late digest cannot overwrite a newer check, or write or show anything after clear',async()=>{
  const pending=[];
  const ui=tab(new Map(),{digest:(...args)=>new Promise(resolve=>pending.push(()=>resolve(webcrypto.subtle.digest(...args))))});
  const old=ui.record(main,'North',false),next=ui.record(main,'West',false),read=ui.read();
  for(const finish of pending.splice(0).reverse())finish();
  await Promise.all([old,next]);
  assert.equal(await read,'West');
  assert.equal(await tab(ui.storage).read(mistake),'West');
  const stale=ui.record(main,'South',true),late=ui.read();
  const earlier=pending.splice(0);
  ui.clear();
  assert.equal(ui.storage.size,0);
  const fresh=ui.record(main,'North',false);
  for(const finish of pending.splice(0))finish();
  await fresh;
  for(const finish of earlier)finish();
  await stale;
  assert.equal(await late,undefined);
  assert.equal(await tab(ui.storage).read(),'North');
});

test('bounded choices work in memory without storage and never fall back to raw keys',async()=>{
  const ui=tab(new Map(),{blocked:true});
  await ui.record(main,'West',false);
  assert.equal(await ui.read(),'West');
  assert.equal(await ui.read(mistake),'West');
  assert.equal(ui.storage.size,0);
  ui.clear();
  assert.equal(await ui.read(),undefined);
  const offline=tab(new Map(),{crypto:false});
  await offline.record(main,'North',false);
  assert.equal(offline.storage.size,0);
  const many=tab();
  for(let n=0;n<132;n++)await many.record({...main,run:'run'+n},'South',true);
  assert.equal(JSON.parse([...many.storage.values()][0]).length,128);
  assert.equal(await many.read({...main,run:'run0'},true),undefined);
  assert.equal(await many.read({...main,run:'run39'},true),'South');
  const [key]=many.storage.keys(),rows=JSON.parse(many.storage.get(key));
  for(const replacement of ['corrupt',JSON.stringify([[rows.at(-1)[0],47]]),JSON.stringify([[rows.at(-1)[0],'West']])]){
    many.storage.set(key,replacement);
    assert.equal(await tab(many.storage).read({...main,run:'run39'}),undefined);
  }
});
