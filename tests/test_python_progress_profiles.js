'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const run = (name,context) => vm.runInNewContext(
  readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),context);
const plain = v => JSON.parse(JSON.stringify(v));
const storage = () => {
  const values = new Map();
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
};
function client(){
  const window = {addEventListener(){}};
  const panel = {open:true,querySelector:()=>({}),setAttribute(){}};
  const context = {window,localStorage:storage(),sessionStorage:storage(),
    document:{querySelector:()=>panel,addEventListener(){}},crypto:{getRandomValues:b=>b.fill(1)},
    URL,location:{href:'https://fixture.invalid/',reload(){}},setTimeout(){},clearTimeout(){}};
  for(const name of ['week-one','transfer','recall','clean-profile','profiles','oop-tasks','p4-algorithms']){
    run(name,context);
  }
  return context;
}

test('all twelve Python tasks preserve zero and full scores without adding Daily progress',()=>{
  const {window:{CleanProfile:clean,OOPTasks:tasks}} = client();
  assert.equal(tasks.length,12);
  const expected = Object.fromEntries(tasks.map(t=>[t.id,{best:t.id==='setter'?0:t.tests.length}]));
  const input = {pythonProgress:plain(expected)};
  input.pythonProgress.constructor.source='private';
  input.pythonProgress.setter.name='private';
  input.pythonProgress.setter.timestamp=123;
  const saved = clean.copy(input);
  assert.deepEqual(plain(saved),{...plain(clean.copy({})),pythonProgress:expected});
  input.pythonProgress.constructor.best=0;
  assert.equal(saved.pythonProgress.constructor.best,5);
  assert.deepEqual(plain(clean.copy(plain(saved))),plain(saved));
});

test('unknown keys, inherited data, non-records and out-of-range scores cannot become attempts',()=>{
  const {window:{CleanProfile:clean}} = client();
  const missing = pythonProgress=>assert.equal(Object.hasOwn(clean.copy({pythonProgress}),'pythonProgress'),false);
  for(const value of [null,{},[],23,'private',Object.create({constructor:{best:1}}),
    Object.assign(new Date(),{setter:{best:5}}),{unknown:{best:3},toString:{best:1}},
    JSON.parse('{"__proto__":{"best":5}}')])missing(value);
  for(const row of [null,[],Object.assign([],{best:3}),Object.create({best:3}),
    Object.assign(new Date(),{best:2}),{get best(){throw Error('accessor');}}])missing({constructor:row});
  for(const best of [-1,6,0.5,true,'5',null,NaN,Infinity])missing({setter:{best}});
  const scores=Object.assign(Object.create(null),{setter:{best:0},constructor:{best:9}});
  assert.deepEqual(plain(clean.copy({pythonProgress:scores})).pythonProgress,{setter:{best:0}});
});

test('Python-only guests choose a profile before import and cloud writes never include code',async()=>{
  const context=client(),{window,localStorage,sessionStorage}=context;
  const guest=window.LocalProfiles;
  const first='CS-00000001',second='CS-00000002';
  localStorage.setItem('guest:directory',JSON.stringify({current:first,ids:[first,second]}));
  localStorage.setItem('guest:'+second,JSON.stringify({pythonProgress:{setter:{best:0,source:'private'}}}));
  guest.open('guest');
  assert.equal(guest.read(),null);
  assert.ok(guest.save({pythonProgress:{constructor:{best:5,source:'private'}}}));
  const original=guest.read();
  assert.deepEqual(JSON.parse(original),{pythonProgress:{constructor:{best:5}}});
  assert.equal(localStorage.getItem('guest'),original);
  assert.deepEqual(plain(guest.candidates().map(c=>c.state.pythonProgress)),[{constructor:{best:5}},{setter:{best:0}}]);
  let login,head;
  window.StudentLogin={mount:ctx=>{login=ctx.login;},status(){}};
  window.ClassCloud={
    resume(){return this.code;},async studentLogin(code){this.code=code;},persist(){},
    async snapshot(){return head;},
    async commit(prior,payload,receipt){
      assert.equal(receipt,undefined);
      assert.equal(payload.includes('private'),false);
      return head={revision:(prior?.revision||0)+1,version:0,payload};
    }
  };
  window.ProfileImport={choose:async({candidates})=>{
    assert.equal(head,undefined);
    assert.equal(candidates.length,2);
    assert.equal(JSON.stringify(candidates).includes('pythonProgress'),false);
    return second;
  }};
  run('cloud-progress',context);
  await window.CloudProgress.open(guest);
  await login('fixture','synthetic');
  const account=await window.CloudProgress.open(guest);
  await account.flush();
  const state=JSON.parse(account.read());
  assert.deepEqual(state.pythonProgress,{setter:{best:0}});
  state.pythonProgress.setter={best:4,source:'private'};
  assert.ok(account.save(state));
  assert.equal(sessionStorage.getItem('cs-pending:/:fixture')?.includes('private')??false,false);
  await account.flush();
  assert.deepEqual(JSON.parse(head.payload).pythonProgress,{setter:{best:4}});
  assert.equal(guest.read(),original);
  run('cloud-progress',context);
  const restored=await window.CloudProgress.open(guest);
  assert.deepEqual(JSON.parse(restored.read()).pythonProgress,{setter:{best:4}});
});

test('a pending Python result is scoped to the signed-in profile',async()=>{
  const context=client(),{window,sessionStorage}=context;
  const previous=JSON.stringify({revision:0,payload:JSON.stringify({pythonProgress:{setter:{best:5}}})});
  sessionStorage.setItem('cs-pending:/:previous',previous);
  window.StudentLogin={mount(){},status(){}};
  window.ClassCloud={code:'current',resume(){return this.code;},async snapshot(){return null;}};
  run('cloud-progress',context);
  const current=await window.CloudProgress.open(window.LocalProfiles);
  assert.equal(current.read(),null);
  assert.equal(sessionStorage.getItem('cs-pending:/:previous'),previous);
});
