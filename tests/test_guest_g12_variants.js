'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {test}=require('node:test');
const vm=require('node:vm');

const root=join(__dirname,'..');
const source=name=>readFileSync(join(root,'deploy/vercel',name+'.js'),'utf8');
const bank=execFileSync(process.platform==='win32'?'python':'python3',[
  '-B','-c','import json; from scripts.guest_advanced import public_topics; print(json.dumps(public_topics()))'
],{cwd:root,encoding:'utf8',maxBuffer:2*1024*1024});
const window={};
vm.runInNewContext(source('networks').replace('/*NETWORK_TOPICS*/[]',()=>bank),{window});
for(const file of ['week-one','transfer','recall','paper-focus','challenge','clean-profile'])
  vm.runInNewContext(source(file),{window});
const {GuestNetworks:net,GuestRecall:recall,PeerQuestion:peer,PaperFocus:focus,CleanProfile:profile}=window;
const topics=Array(6).concat(net.topics);
const networkIds=[32,33,34,36,37,38,40,41,42,44,45,46,48,49,50,56,57,58];
const ids=[...networkIds,60,61,62,64,65,66,68,69,70,72,73,74,76,77,78,80,81,82,84,85,86,88,89,90,92,93,94];

test('the published and parallel prompts keep distinct links with two usable hints',()=>{
  for(const id of ids){
    assert.equal(net.variantCount(id),20);
    const labels=[0,1,2,3].map(i=>net.choiceLabel(id,i));
    assert.equal(new Set(labels).size,4);
    assert.ok(labels.every(s=>s&&s.trim()===s&&s.length<=36));
    for(let index=0;index<20;index++){
      assert.equal(net.choiceOperation(id,index),index%4);
      assert.equal(net.choiceLabel(id,index),labels[index%4]);
      assert.equal(net.programmingOperation(id,index),id>=84?index%4:undefined);
      const question=peer.get(topics,id,index,0);
      assert.ok(question.item.options.every(o=>o.toLowerCase()!==labels[index%4].toLowerCase()));
      const alternatives=[0,4,8,12,16].map(n=>n+index%4).filter(n=>n!==index);
      assert.deepEqual([...peer.options(topics,id,index)],alternatives);
      for(const style of [0,1]){
        const hash='#challenge/2/'+id+'/'+index+'/'+style;
        const link=peer.parse(topics,hash);
        assert.equal(link.item,question.item);
        if(style&&id<60&&index>=4)assert.equal(link.hint,link.item.challengeHint);
        assert.equal(peer.url(link).split('#')[1],hash.slice(1));
        if(style)assert.notEqual(link.hint,question.hint);
      }
    }
    assert.equal(peer.parse(topics,'#challenge/2/'+id+'/20/1'),null);
  }
  for(const [id,index] of [[54,0],[63,0],[69,-1],[82,20],[90,'3'],[96,0]]){
    assert.equal(net.choiceOperation(id,index),undefined);
    assert.equal(net.choiceLabel(id,index),undefined);
  }
  for(const [id,index] of [[60,1],[82,2],[87,1],[91,3],[95,0],[84,'0'],[84,-1],[84,20],[84,0.5]])
    assert.equal(net.programmingOperation(id,index),undefined);
});

test('a printer clash cannot clear a missed subnet boundary, including after restore',()=>{
  const state={};
  assert.ok(recall.record(state,50,1,100,false));
  const day=state.reviews[50].due;
  const clean=profile.copy(state);
  assert.equal(recall.record(clean,50,3,day,true,true,false),false);
  assert.equal(clean.reviews[50].stage,0);
  const next=recall.pick(clean,50,day,20);
  assert.ok([5,9,13,17].includes(next));
  assert.ok(recall.record(clean,50,next,day,true,true,false));
  assert.equal(clean.reviews[50].stage,1);
  for(const id of networkIds){
    const draft={day,ids:[id],results:[],pos:0,variants:{[id]:19},item:19,hintUsed:true};
    const slot='skills-'+Math.floor(id/4);
    const restored=profile.copy({sessions:{[slot]:draft}});
    assert.equal(restored.sessions[slot].item,19);
    assert.equal(restored.sessions[slot].hintUsed,true);
  }
});

test('each miss can receive three different independent checks of the exact operation',()=>{
  for(const id of ids)for(let index=0;index<20;index++){
    const state={};
    assert.ok(recall.record(state,id,index,100,false));
    const seen=new Set([index]);
    for(let stage=0;stage<3;stage++){
      const due=state.reviews[id].due;
      const next=recall.pick(state,id,due,20);
      assert.equal(next%4,index%4);
      assert.ok(!seen.has(next));
      assert.equal(recall.record(state,id,(next+1)%20,due,true,true,false),false);
      assert.ok(recall.record(state,id,next,due,true,true,false));
      seen.add(next);
    }
    assert.equal(state.reviews[id].due,null);
    assert.equal(state.reviews[id].independent,3);
  }
});

test('a mixed Daily log, pinned questions and the current question survive profile cleaning',()=>{
  const ids=[60,74,94],variants={60:19,74:18,94:13};
  const rows=ids.map(id=>({id,index:variants[id],correct:false,scheduled:false}));
  const daily={day:101,ids,pos:1,results:[false],item:18,variants};
  const state={days:[100],logs:{100:rows},recent:variants,sessions:{daily},chapter:3};
  assert.ok(focus.complete(rows));
  assert.ok(!focus.complete([...rows.slice(0,2),{...rows[2],index:20}]));
  const clean=JSON.parse(JSON.stringify(profile.copy(state)));
  assert.deepEqual(clean.recent,variants);
  assert.ok(focus.complete(clean.logs[100]));
  assert.equal(clean.sessions.daily.item,18);
  assert.deepEqual(clean.sessions.daily.variants,variants);
});
