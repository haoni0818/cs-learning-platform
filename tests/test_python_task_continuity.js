'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const sheet='g12-week-1';
function setup(){
  const cache=new Map(),window={};
  const localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  for(const name of ['oop-tasks','p4-algorithms','g12-week','oop']){
    vm.runInNewContext(fs.readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),{window,localStorage});
  }
  const [book,log]=window.OOPTasks;
  const store=(id,state={},opts={})=>window.OOPPractice.library(id,{state,...opts});
  return {cache,window,book,log,store};
}

test('existing profile records rejoin exact homework questions, never another student or another task',()=>{
  const {cache,book,log,store}=setup();
  cache.set('one:python:v1:constructor',JSON.stringify({source:'my first draft',best:5}));
  const state={},sent=[];
  const a=store('one',state,{saveProgress:()=>sent.push(JSON.stringify(state))});
  a.migrate();a.migrate();
  assert.deepEqual(sent,['{"pythonProgress":{"constructor":{"best":5}}}']);
  assert.equal(a.resume(book,book.starter,{key:sheet,pristine:true}).source,'my first draft');
  assert.equal(a.resume(log,log.starter,{key:sheet,pristine:true}).mode,'none');
  assert.equal(store('two').read(book).source,book.starter);
  assert.equal(store('two').read(book).best,0);
  assert.equal(a.edit({...book},'different specification'),false);
  assert.equal(a.read(book).source,'my first draft');
});

test('resume a common draft in either direction, retain history and decline concurrent replacements',()=>{
  const {store,book}=setup(),p=store('one');
  p.observe(book,'first',{key:sheet});
  p.record(book,3);
  p.edit(book,'second',{cursor:2});
  p.record(book,5);p.record(book,1);
  const next=p.resume(book,'first',{key:sheet});
  assert.equal(next.mode,'resume');assert.equal(next.cursor,2);assert.equal(next.linked,true);
  assert.equal(p.resume(book,'other browser',{key:sheet}).mode,'conflict');
  assert.equal(p.resume(book,'first',{key:'different'}).mode,'conflict');
  p.observe(book,'other browser',{key:sheet});
  assert.equal(p.read(book).source,'second');
  assert.equal(p.read(book).best,5);
  assert.deepEqual([...p.read(book).history],[3,5,1]);
  p.edit(book,'',{key:sheet});
  p.observe(book,'first',{key:sheet});
  assert.equal(p.read(book).source,'');
  assert.equal(p.resume(book,book.starter,{key:sheet,pristine:true}).mode,'none');
});

test('an older homework response cannot replace a newer edit or cross a session boundary',async()=>{
  const {window,store,book}=setup();
  let complete,active=true;
  window.ClassCloud={g12:true,g12Work:()=>({pythonDrafts:()=>new Promise(resolve=>{complete=resolve;})})};
  const a=store('one',{}, {live:()=>active});
  const loading=a.restore(book);
  a.edit(book,'recent');
  complete({book:'earlier'});
  await loading;
  assert.equal(a.read(book).source,'recent');
  const b=store('other',{}, {live:()=>active}),pending=b.restore(book);
  active=false;complete({book:'private'});await pending;
  assert.equal(store('other').read(book).hasSource,false);
  assert.equal(a.edit(book,'late'),false);
});
