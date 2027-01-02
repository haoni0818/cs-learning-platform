'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={},document={};
for(const name of ['bits','media','codes','remix','log','class']){
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/studio-'+name+'.js'),'utf8'),{window,document});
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

test('recommend a new example of the missed operation ahead of a more recent reverse conversion',()=>{
  const items=[];
  for(const i of [16,17,20])items[i]={...original,prompt:i<20?'Decode BCD '+i:'Encode BCD '+i};
  const bank=[{skills:[{items:[original]},null,null,{items}]}];
  const prior=window.StudioRemix;
  // The extended bank and the operation matcher are optional on older sites.
  window.StudioRemix={make:(topics,skill,index,style)=>skill===3?items[index]:prior.make(topics,skill,index,style)};
  window.GuestRecall={sameOperation:(skill,a,b)=>skill!==3||(a<20)===(b<20)};
  codes.useBank(bank);
  try{
    const fresh=post('f','2/3/17/0');
    const reverse={...post('b','2/3/20/0'),published:'2026-01-03'};
    const repeat={...post('c','2/3/16/1'),published:'2026-01-04'};
    const right={...edit,published:'2026-01-05'};
    const round=[{skill:3,index:16,correct:false},{skill:0,index:1,correct:true}];
    const best=posts=>group.priority({},posts,[],round)[0].post;
    assert.equal(best([repeat,reverse,right,fresh]),fresh.id);
    assert.equal(best([repeat,reverse,right]),right.id);
    assert.equal(best([repeat]),repeat.id);
    delete window.GuestRecall;
    assert.equal(best([repeat,reverse,right,fresh]),reverse.id);
  }finally{
    window.StudioRemix=prior;
    delete window.GuestRecall;
    codes.useBank([{skills:[{items:[original]}]}]);
  }
});

test('duplicate approvals stay in the library with independent votes but prompt only once',()=>{
  const state={};
  const duplicate=post('d','2/0/0/1',edit.wording.replace('extra bytes','extra   bytes'));
  const rows=[duplicate,edit,other];
  assert.equal(group.priority(state,rows,[]).length,3);
  assert.equal(group.priority(state,rows,[],[]).length,2);
  const id=group.resolve(edit).id;
  assert.ok(log.update(state,'play',id,true,123,()=>true));
  assert.ok(log.update(state,'rate',id,4,123,()=>true));
  assert.equal(group.priority(state,rows,[]).length,2);
  assert.equal(group.priority(state,rows,[],[]).map(r=>r.post).join(),other.id);
  assert.deepEqual(log.list(state).plays.map(r=>r.id+' '+r.stars).join(),id+' 4');
  assert.ok(!JSON.stringify(state).includes(edit.wording));
});

test('a class recommendation cannot survive an account change during loading or before opening',async()=>{
  const opened=[];
  document.createElement=()=>({children:[],dataset:{},isConnected:true,
    append(...nodes){this.children.push(...nodes);},remove(){this.isConnected=false;}});
  const host=document.createElement();
  const cloud=window.ClassCloud={code:'one',classQuestions:async()=>[edit],myProposals:async()=>[]};
  const show=()=>group.suggest(host,{},target=>opened.push(target));
  try{
    const pending=show();
    cloud.code='two';
    await pending;
    assert.equal(host.children[0].isConnected,false);
    await show();
    cloud.g12=true;
    host.children[1].children[0].onclick();
    assert.deepEqual(opened,[]);
    cloud.g12=false;
    await show();
    host.children[2].children[0].onclick();
    assert.deepEqual(opened,['#studio/try/'+group.resolve(edit).id]);
  }finally{delete window.ClassCloud;}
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
