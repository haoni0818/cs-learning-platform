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
  const ctx={window:{},URL,location:new URL('https://fixture.invalid/#review'),crypto:crypto.webcrypto,TextEncoder,sessionStorage};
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
