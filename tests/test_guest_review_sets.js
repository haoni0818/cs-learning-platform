'use strict';
const {readFileSync}=require('node:fs'),crypto=require('node:crypto');
const path=require('node:path'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const load=(ctx,name)=>vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),ctx);
const plain=o=>JSON.parse(JSON.stringify(o));
function sets(){
  const ctx={window:{}};
  for(const n of ['week-one','transfer','recall','recap-g11','recap-g12','review-sets','clean-profile'])load(ctx,n);
  return {...ctx.window,engine:ctx.window.ReviewSets};
}
function session(course='g11',uid='synthetic-user'){
  const key='cs-session:__PUBLIC_PROJECT__:/';
  const bag=new Map([[key,JSON.stringify({role:'student',token:'fixture',until:Date.now()+60000,code:'CS-'+'C'.repeat(8),uid,course})]]);
  const sessionStorage={getItem:k=>bag.get(k),setItem:(k,v)=>bag.set(k,v),removeItem:k=>bag.delete(k)};
  const ctx={window:{},URL,location:new URL('https://fixture.invalid/#review'),crypto:crypto.webcrypto,TextEncoder,sessionStorage,clearTimeout};
  load(ctx,'cloud');
  const api=ctx.window.ClassCloud;
  api.resume();
  return {bag,api};
}
const code=(course,picks,uid='synthetic-user')=>{
  const check=crypto.createHash('sha256').update(['review-v1',course,uid,'1234ABCD',picks].join('|')).digest('hex').slice(0,12).toUpperCase();
  return 'R1-1234ABCD-'+picks+'-'+check;
};
test('Review suggestions require the intended account and class and never need a network request',async()=>{
  const {bag,api}=session(),other=session('g11','second-user').api;
  assert.equal(await api.reviewCode(),null);
  const value=code('g11','D3A2C1');
  await assert.rejects(other.reviewCode(value));
  await assert.rejects(api.reviewCode(code('g12','D3A2C1')));
  const expected=[{topic:3,start:2},{topic:0,start:1},{topic:2,start:0}];
  assert.deepEqual(plain(await api.reviewCode(' '+value.toLowerCase()+' ')),expected);
  for(const k of ['A5','A1A2','A0','A1B1C1D1','A1I1',''])await assert.rejects(api.reviewCode(code('g11',k)));
  assert.deepEqual(plain(await api.reviewCode()),expected);
  assert.equal(await api.reviewCode(null),null);
  assert.equal(await api.reviewCode(),null);
  await api.reviewCode(value);
  api.logout();
  assert.equal(bag.size,0);
  await assert.rejects(api.reviewCode(value));
  assert.deepEqual(plain(await session('g12').api.reviewCode(code('g12','H5'))),[{topic:7,start:4}]);
});
test('Practice rotates variants and tracks independent recall on distinct days only',()=>{
  const {engine:e,RecapG11}=sets(),s={days:[20],homework:{versions:[]}};
  const pick=[{...RecapG11[0],start:2}];
  const one=(day,first,correct)=>{
    const items=e.questions(pick,e.clean(s));
    const {id,index}=items[0];
    assert(e.record(s,items,[{id,index,first,correct}],day,()=>true));
    return s.topicRounds[id];
  };
  assert.equal(one(21,false,false).index,2);
  assert.equal(e.misses(s)[0].correct,false);
  assert.equal(e.select(RecapG11,e.clean(s),22)[0].id,'array');
  assert.equal(one(21,false,true).index,3);
  // Correcting Q4 must leave Q3 open until Q3 itself is answered.
  assert.equal(e.misses(s)[0].index,2);
  assert.equal(e.misses(s)[0].correct,false);
  assert(e.retry(s,'array',2,true,()=>true));
  assert.equal(e.misses(s)[0].correct,true);
  assert.equal(one(22,true,true).index,0);
  assert.equal(e.misses(s)[0].question.prompt,RecapG11[0].items[3].prompt);
  assert.equal(one(22,true,true).step,1);
  assert.equal(e.status(e.clean(s).array,23),'Ready');
  assert.equal(one(23,true,true).step,2);
  assert.equal(one(24,false,true).step,0);
  assert.equal(e.misses(s)[0].question.prompt,RecapG11[0].items[3].prompt);
  assert.equal(one(25,false,false).index,0);
  assert.equal(e.misses(s)[0].question.prompt,RecapG11[0].items[0].prompt);
  assert.deepEqual(s.days,[20]);
  assert.deepEqual(s.homework,{versions:[]});
});
test('Wrong item, duplicate and storage failures leave prior results intact',()=>{
  const {engine:e,RecapG12}=sets(),s={};
  const items=e.questions(RecapG12.slice(0,1),{});
  const valid={id:'gates',index:0,first:true,correct:true};
  for(const overrides of [{id:'array'},{index:2},{correct:false},{first:null}]){
    assert(!e.record(s,items,[{...valid,...overrides}],1,()=>true));
  }
  assert(!e.record(s,[...items,...items],[valid,valid],1,()=>true));
  assert(!e.record(s,items,[valid],1,()=>false));
  assert(!e.record(s,items,[valid],1,()=>{throw Error();}));
  assert.deepEqual(s,{});
});
test('The profile includes only the public topic reference and the new outcome',()=>{
  const {CleanProfile}=sets();
  const row={day:12,index:2,missed:true,result:'corrected',step:0};
  const clean=CleanProfile.copy({days:[],tries:{},sessions:{},cards:{},passed:{},
    reviewCode:'PRIVATE',topicRounds:{queue:{...row,feedback:'PRIVATE'},unmapped:row,
      stack:{...row,index:80},trace:{...row,result:'retry',missed:false},paging:{...row,day:-1}}});
  assert.deepEqual(plain(clean.topicRounds),{queue:row});
  assert(!JSON.stringify(clean).includes('PRIVATE'));
});

test('FIFO stays open after a correct wraparound answer, including on a second device',()=>{
  const {engine:e,RecapG11,CleanProfile}=sets();
  const queue=RecapG11.find(t=>t.id==='queue');
  const s={};
  function answer(day,first,correct){
    const questions=e.questions([queue],e.clean(s));
    const [{id,index}]=questions;
    assert(e.record(s,questions,[{id,index,first,correct}],day,()=>true));
    return questions[0];
  }
  assert.match(answer(1,false,false).prompt,/Print jobs/);
  assert.match(answer(2,true,true).prompt,/circular queue/);
  const other=CleanProfile.copy(s);
  const [miss]=e.misses(other);
  assert.equal(miss.correct,false);
  assert.equal(miss.index,0);
  assert.equal(e.status(e.clean(other).queue,2),'See Mistakes');
  assert.equal(miss.question.prompt,queue.items[0].prompt);
  const prior=plain(other);
  assert.equal(e.retry(other,'queue',1,true,()=>true),false);
  assert.equal(e.retry(other,'queue',0,true,()=>false),false);
  assert.deepEqual(plain(other),prior);
  assert(e.retry(other,'queue',0,false,()=>true));
  assert.equal(e.misses(other)[0].correct,false);
  assert(e.retry(other,'queue',0,true,()=>true));
  assert.equal(e.misses(CleanProfile.copy(other))[0].correct,true);
  assert.equal(other.topicRounds.queue.step,1);
  assert.equal(e.status(e.clean(other).queue,2),'Check tomorrow');
  assert.equal(other.topicRounds.queue.day,2);
  assert.equal(e.questions([queue],e.clean(other))[0].index,2);
});

test('several misses within a topic are resolved independently in either course',()=>{
  const {engine:e,RecapG11,RecapG12}=sets();
  for(const t of [...RecapG11,...RecapG12]){
    const s={},id=t.id;
    for(let i=0;i<t.items.length;i++){
      const qs=e.questions([t],e.clean(s));
      assert(e.record(s,qs,[{id,index:i,first:false,correct:false}],11,()=>true));
    }
    const open=()=>plain(e.misses(s).filter(m=>!m.correct).map(m=>m.index)).sort();
    assert.deepEqual(open(),Array.from(t.items,(_,i)=>i));
    assert(e.retry(s,id,1,true,()=>true));
    assert.deepEqual(open(),Array.from(t.items,(_,i)=>i).filter(i=>i!==1));
    assert.equal(s.topicRounds[id].step,0);
    const qs=e.questions([t],e.clean(s));
    assert(e.record(s,qs,[{id,index:0,first:false,correct:true}],11,()=>true));
    assert.deepEqual(open(),Array.from(t.items,(_,i)=>i).slice(2));
  }
});

test('older topic summaries invite a recheck only when the original result is uncertain',()=>{
  const {engine:e,CleanProfile}=sets();
  const row={day:50,index:1,missed:true,result:'first',step:1,lastMiss:0};
  const s={topicRounds:{queue:row,stack:{...row,lastMiss:1},array:{...row,pending:[]},
    linked:{...row,pending:[2,2,'private',999]},records:{...row,result:'retry',step:0,lastMiss:1}}};
  const copy=CleanProfile.copy(s);
  const pending=Object.fromEntries(e.misses(copy).filter(m=>!m.correct).map(m=>[m.id,m.index]));
  assert.deepEqual(pending,{linked:2,queue:0,records:1});
  assert(!JSON.stringify(copy).includes('private'));
  assert.deepEqual(plain(CleanProfile.copy(copy)),plain(copy));
  assert(e.retry(copy,'records',1,true,()=>true));
  assert.equal(copy.topicRounds.records.result,'corrected');
  assert.equal(copy.topicRounds.records.step,0);
  assert.equal(e.retry(copy,'records',1,true,()=>true),false);
});

test('extra variants rotate independently and survive a profile round trip without altering the teacher-code sequence',()=>{
  const {engine:e,CleanProfile,RecapG11,RecapG12}=sets();
  for(const t of [...RecapG11,...RecapG12]){
    const state={topicRounds:{[t.id]:{index:3,day:2,result:'first',step:1,missed:false}}};
    const base=plain(state.topicRounds);
    const pick=e.followUp([{id:t.id,index:3,first:true}]);
    assert.equal(pick.length,1);
    const id=t.id+'-extra';
    const qs=e.questions(pick,e.clean(state)),index=qs[0].index;
    assert.equal(qs[0].id,id);
    assert(e.record(state,qs,[{id,index,correct:false,first:false}],3,()=>true));
    const fresh=CleanProfile.copy(state);
    assert.deepEqual(plain(fresh.topicRounds[t.id]),base[t.id]);
    assert.equal(e.misses(fresh)[0].question.prompt,qs[0].prompt);
    assert.equal(e.questions([t],e.clean(fresh))[0].index,4%t.items.length);
    assert.notEqual(e.questions(pick,e.clean(fresh))[0].index,index);
    assert(e.retry(fresh,id,index,true,()=>true));
    assert.equal(e.misses(fresh)[0].correct,true);
  }
});
