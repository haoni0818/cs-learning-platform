'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
for(const name of ['bits','media','codes','remix','log','class']){
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/studio-'+name+'.js'),'utf8'),{window});
}
const {StudioClass:group,StudioCodes:codes,StudioLog:log}=window;
const original={prompt:'How many more bytes are in 10 KiB than in 10 kB?',hint:'Compare both sizes.',
  answer:'240',unit:'bytes',format:'denary',explanation:'Subtract 10000 from 10240.'};
codes.useBank([{skills:[{items:[original]}]}]);
const post=(letter,recipe,wording='')=>({id:letter.repeat(32),recipe,wording,published:'2026-01-01'});
const edit=post('a','2/0/0/0','How many extra bytes do 10 KiB hold compared with 10 kB?');
const other=post('b','2/0/0/0');
const made=post('c',codes.code(0,0,0,[33,34]));

test('start with an unseen class rewrite and skip the student’s own work',()=>{
  const state={};
  const choices=()=>group.priority(state,[made,other,edit],[other],[0]).map(x=>x.post).join(',');
  assert.equal(choices(),[edit.id,made.id].join(','));
  const row=group.resolve(edit);
  assert.equal(row.item.answer,original.answer);
  assert.equal(row.item.prompt,edit.wording);
  assert.notEqual(group.resolve(other).item.prompt,edit.wording);
  assert.ok(log.update(state,'play',row.id,true,123,()=>true));
  assert.equal(choices(),made.id);
  assert.ok(!JSON.stringify(state).includes(edit.wording));
});

test('malformed references cannot replace a graded question',()=>{
  assert.equal(group.resolve({...made,wording:edit.wording}),null);
  assert.equal(group.resolve({...edit,id:'missing'}),null);
  assert.equal(group.resolve({...edit,recipe:edit.recipe+'@'+other.id}),null);
  assert.equal(group.resolve({...edit,wording:'a'.repeat(361)}),null);
});

test('test students keep private designs and can rehearse ratings without contacting the teacher',async()=>{
  const state={},row=group.resolve(edit),nodes=[],writes=[];
  function add(parent,tag,cls,textContent){
    const node={tag,textContent,setAttribute(){},isConnected:true};
    nodes.push(node);
    return node;
  }
  let rate;
  const cloud={previewStudent:true,vote:async()=>writes.push('vote'),myProposals:async()=>writes.push('queue')};
  const api={cloud,add,state,save:()=>true,day:()=>123};
  await group.request({},row,api);
  assert.match(nodes[0].textContent,/Test accounts/);
  assert.ok(log.update(state,'play',row.id,true,123,api.save));
  window.RoundRating={stars:(host,title,onRate)=>{
    rate=onRate;return {buttons:[],select(){}};
  }};
  try{
    group.clarity({},row,api);
    assert.match(nodes.at(-1).textContent,/test profile/);
    await rate(4);
    assert.equal(log.list(state).plays[0].stars,4);
    assert.match(nodes.at(-1).textContent,/Saved only/);
    assert.deepEqual(writes,[]);
  }finally{delete window.RoundRating;}
});
