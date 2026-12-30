'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');

// Preserve the deployment's earlier topic positions. Load the published
// AS questions and validators, including the actual appended ADT variants.
const early=JSON.stringify(Array.from({length:18},()=>({
  cards:Array(4).fill({}),skills:Array.from({length:3},()=>({items:Array(4).fill({})}))
})));
const window={};
for(const name of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
  'networks','recall','week-one','transfer','paper-focus','marks','clean-profile','challenge']){
  const src=readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8');
  vm.runInNewContext(src.replace('/*NETWORK_TOPICS*/[]',early),{window});
}
const {GuestNetworks:net,StudyMarks:marks,CleanProfile:clean,PaperFocus:focus,PeerQuestion:peer}=window;
const topics=Array(6).fill(null).concat(net.topics);
const row=(id,index)=>({id,index,correct:true,hintUsed:false});
const recall=window.GuestRecall;

test('each of the 24 misses has three distinct scheduled checks on the same structure',()=>{
  for(const id of [232,233,234])for(let source=0;source<8;source++){
    let state={};
    const items=topics[58].skills[id%4].items;
    const structure=i=>/stack|push/i.test(items[i].prompt)?'stack':'queue';
    const seen=new Set([source]);
    assert.ok(recall.record(state,id,source,100,false,false,false));
    for(let pass=1;pass<=3;pass++){
      state=clean.copy(state);
      const due=state.reviews[id].due;
      const i=recall.pick(state,id,due,items.length);
      assert.equal(structure(i),structure(source));
      assert.equal(net.traceKind(id,i),structure(source));
      assert.ok(!seen.has(i));
      seen.add(i);
      recall.assess(state,id,i,true,false);
      assert.ok(recall.record(state,id,i,due,true,true,false));
      assert.equal(state.reviews[id].independent,pass);
    }
    assert.equal(state.reviews[id].due,null);
    assert.ok(recall.mastered(state,id,source));
    assert.ok(!recall.mastered(state,id,items.findIndex((_,i)=>!seen.has(i))));
  }
});

test('legacy reservations, hints and misses do not credit a different operation',()=>{
  const state={};
  recall.record(state,232,1,100,false,false,false);
  const old=state.reviews[232];
  old.used=[0,2];
  old.lastItem=2;
  const before=JSON.stringify(state);
  assert.equal(recall.record(state,232,0,old.due,true,true,false),false);
  assert.equal(JSON.stringify(state),before);
  assert.equal(recall.rotation(232,old).length,0);
  const seen=[];
  for(const [right,hint] of [[true,true],[false,false],[true,false]]){
    const due=state.reviews[232].due;
    const i=recall.pick(state,232,due,8);
    assert.ok([3,4,5].includes(i)&&!seen.includes(i));
    seen.push(i);
    assert.ok(recall.record(state,232,i,due,right,true,hint));
  }
  assert.equal(state.reviews[232].independent,1);
  assert.equal(recall.pick(state,232,state.reviews[232].due,8),seen[0]);
});

test('saved ADT questions keep the exact reference through a profile round trip and challenge links',()=>{
  const state={};
  for(const id of [232,233,234]){
    assert.equal(net.variantCount(id),8);
    for(let index=0;index<8;index++){
      const ref={kind:'practice',id,index};
      assert.ok(marks.toggle(state,{...ref,answer:'private'}));
      const restored=clean.copy(clean.copy(state));
      assert.ok(marks.has(restored,ref));
      assert.deepEqual({...restored.marks[0]},ref);
      const link=peer.url(peer.get(topics,id,index,0));
      const target=peer.parse(topics,new URL(link).hash);
      assert.equal(target.item,topics[58].skills[id%4].items[index]);
    }
  }
});

test('an appended ADT question keeps the whole Daily round usable for an unrelated homework check',()=>{
  for(const id of [232,233,234])for(let index=4;index<8;index++){
    const rows=[row(0,1),row(id,index),row(228,2)];
    const state=clean.copy({days:[100],logs:{100:rows}});
    assert.ok(focus.complete(state.logs[100]));
    assert.equal(focus.recall(state,0,99,100)?.status,'independent');
  }
});

test('unregistered positions and overflows remain invalid even next to an expanded skill',()=>{
  for(const [id,index] of [[228,4],[232,8],[233,-1],[234,4.5],[234,'5'],[235,0],[236,4]]){
    assert.equal(marks.toggle({},{kind:'practice',id,index}),false);
    assert.equal(focus.complete([row(0,1),row(id,index),row(1,2)]),false);
    assert.equal(peer.get(topics,id,index,0),null);
  }
});
