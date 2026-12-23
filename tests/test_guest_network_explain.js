'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const window={GuestNetworks:{topics:Array.from({length:9},(_,i)=>({
  name:'Topic '+i,skills:Array.from({length:3},(_,s)=>({name:'Skill '+(24+4*i+s)}))
}))}};
for(const name of ['explain-networks-a','explain-networks-b','explain-networks-c','network-explain',
                    'week-one','transfer','recall','follow-up','clean-profile']){
  vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),{window});
}
const {choose,record,clean,pending,ready,retry}=window.NetworkExplain;
const json=a=>JSON.parse(JSON.stringify(a));

test('All 27 skills have two original short prompts with two separate points each',()=>{
  const bank={...window.NetworkExplainA,...window.NetworkExplainB,...window.NetworkExplainC};
  const all=new Set();
  assert.deepEqual(Object.keys(bank).map(Number),[...window.GuestRecall.networks.skills]);
  for(const items of Object.values(bank)){
    assert.equal(items.length,2);
    for(const {prompt,points} of items){
      assert.equal(all.has(prompt),false);
      assert(prompt.length>=40&&prompt.length<=190);
      all.add(prompt);
      assert.equal(new Set(points).size,2);
      assert(points.every(p=>p.trim().length>10&&p.length<=110));
    }
  }
});

test('A partial self-check offers a different example. Only the original can close its retry',()=>{
  const state={days:[1],passed:{},sessions:{},reviews:{}};
  const first=choose(state,6,1);
  assert.deepEqual(json(first),{id:24,index:0});
  assert.equal(record(state,first,1,1,()=>true),true);
  const next=choose(state,6,1,first);
  assert.deepEqual(json(next),{id:24,index:1});
  record(state,next,1,2,()=>true);
  assert.deepEqual(json(pending(state)),[json(first)]);
  assert.equal(choose(state,6,1).id,25);
  assert.deepEqual(json(choose(state,6,2)),json(first));
  record(state,first,2,2,()=>true);
  assert.equal(pending(state).length,0);
  assert.deepEqual(state.days,[1]);
  assert.deepEqual(state.reviews,{});
  assert.deepEqual(state.passed,{});
});

test('Today offers the oldest unfinished explanation from a previous day, never stale answers',()=>{
  const state={networkChecks:{48:{day:9,score:2},49:{day:10,score:1},56:{day:12,score:0},
    117:{day:8,score:-1,words:'private'}}};
  const env={state,today:()=>12};
  const launch={get isConnected(){assert.fail('A stale retry reached the dialog');}};
  assert.equal(ready(state,8),null);
  assert.equal(ready(state,NaN),null);
  const first=ready(state,12);
  assert.deepEqual(json(first),{id:58,index:1,day:8,name:'Skill 58'});
  assert.equal(retry(launch,{...first,index:0},env),false);
  assert.equal(record(state,first,12,1,()=>true),true);
  assert.equal(retry(launch,first,env),false);
  const second=ready(state,12);
  assert.deepEqual(json(second),{id:24,index:1,day:10,name:'Skill 24'});
  record(state,second,12,2,()=>true);
  assert.equal(ready(state,12),null);
  assert.equal(pending(state).length,2);
  assert.equal(ready(state,13).day,12);
});

test('A round ends after six distinct examples even if every example was revealed',()=>{
  for(let topic=6;topic<=14;topic++){
    const state={},seen=new Set();
    let item;
    for(let i=0;i<6;i++){
      item=choose(state,topic,5,item,seen);
      assert.equal(Math.floor(item.id/4),topic);
      seen.add(2*item.id+item.index);
      record(state,item,5,-1,()=>true);
    }
    assert.equal(seen.size,6);
    assert.equal(pending(state).length,6);
    assert.equal(choose(state,topic,5,item,seen),undefined);
  }
});

test('A failed write rolls back. Only valid days and self-checks cross the profile boundary',()=>{
  const state={networkChecks:{48:{day:2,score:1,words:'private'},49:{day:3,score:3},50:{day:-1,score:0},
    54:{day:2,score:1},120:{day:2,score:2},116:{day:1,score:-1}}};
  const item={id:24,index:0};
  const before=json(state);
  for(const save of [()=>false,()=>{throw Error('quota');}]){
    assert.equal(record(state,item,2,2,save),false);
    assert.deepEqual(state,before);
  }
  assert.equal(record(state,item,1,2,()=>true),false);
  assert.equal(record(state,{id:27,index:0},2,2,()=>true),false);
  assert.deepEqual(json(clean(state.networkChecks)),{48:{day:2,score:1},116:{day:1,score:-1}});
  const synced=window.CleanProfile.copy(state);
  assert.deepEqual(json(synced.networkChecks),json(clean(state.networkChecks)));
  assert(!JSON.stringify(synced).includes('private'));
});
