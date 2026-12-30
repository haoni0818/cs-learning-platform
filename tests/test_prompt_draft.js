'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const script=fs.readFileSync(path.join(__dirname,'../deploy/vercel/prompt-draft.js'),'utf8');
const defaults={profile:'account-example-A',day:105,slot:'daily',id:3,index:2,pos:1,run:'round-1',
  item:{format:'binary',prompt:'Write this number in eight bits'}};
function tab(storage=new Map(),blocked=false){
  const pending=[];
  const window={crypto:{subtle:{digest(...args){
    const job=webcrypto.subtle.digest(...args);pending.push(job);return job;
  }}},get sessionStorage(){
    if(blocked)throw Error('Storage disabled');
    return {getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),
      removeItem:key=>storage.delete(key)};
  }};
  vm.runInNewContext(script,{window,TextEncoder});
  const flush=async()=>{await Promise.all(pending);await new Promise(r=>setImmediate(r));};
  function mount(opts={},inside=false){
    const item=opts.item||defaults.item;
    const input=()=>Object.assign(new EventTarget(),{value:'',maxLength:32,checked:false});
    const radios=(item.options||[]).map(input),answer=radios.length?null:input();
    const work=input(),note={},submit={disabled:!!radios.length};
    const area={matches:s=>s==='.exam-working',querySelector:s=>s==='textarea'?work:note};
    const form={isConnected:true,previousElementSibling:inside?null:area,
      querySelector:s=>s==='.exam-working'?inside?area:null:answer,
      querySelectorAll:()=>radios};
    const clear=window.PromptDraft.bind(form,{...defaults,...opts,submit});
    return {clear,answer,work,radios,submit,form};
  }
  return {storage,flush,mount,clear:window.PromptDraft.clear};
}
function type(field,text){
  field.value=text;field.dispatchEvent(new Event('input'));
}

test('reload restores exact binary input and both working layouts without leaking the prompt or profile',async()=>{
  for(const inside of [true,false]){
    const a=tab(),first=a.mount({},inside);
    type(first.answer,'0010 0');type(first.work,'<b>scratch</b>\n0 + 1');
    await a.flush();
    const stored=JSON.stringify([...a.storage]);
    assert.doesNotMatch(stored,/account-example|Write this number|round-1/);
    const b=tab(a.storage),second=b.mount({},inside);
    await b.flush();
    assert.equal(second.answer.value,'0010 0');
    assert.equal(second.work.value,'<b>scratch</b>\n0 + 1');
    second.clear();type(second.work,'late edit');
    assert.equal(a.storage.size,0);
  }
});

test('no draft crosses a profile, question, session, chapter sequence, position or day boundary',async()=>{
  const a=tab();
  type(a.mount().answer,'101');await a.flush();
  for(const patch of [{profile:'guest-example-A'},{profile:'account-example-B'},{slot:'quick'},{id:4},
    {index:1},{pos:0},{run:'round-2'},{item:{...defaults.item,prompt:'A different prompt'}},{day:106}]){
    const b=tab(new Map(a.storage)),page=b.mount(patch);
    await b.flush();assert.equal(page.answer.value,'');
  }
});

test('MCQ restores the selected index and enables Check without firing input, grading or submission',async()=>{
  const opts={slot:'quick',item:{format:'choice',prompt:'What does this program print?',options:['a','b','c']}};
  const a=tab(),first=a.mount(opts);
  first.radios[0].checked=true;first.radios[0].dispatchEvent(new Event('change'));await a.flush();
  const b=tab(a.storage),second=b.mount(opts);
  let events=0;for(const r of second.radios)r.addEventListener('input',()=>events++);
  await b.flush();
  assert.deepEqual(second.radios.map(r=>r.checked),[true,false,false]);
  assert.equal(second.submit.disabled,false);assert.equal(events,0);
  const moved=b.mount({slot:'quick',item:{...opts.item,options:['b','a','c']}});
  await b.flush();assert.equal(moved.submit.disabled,true);
});

test('a late read cannot replace typing, revive a cleared answer or write after sign-out',async()=>{
  const a=tab();type(a.mount().answer,'old');await a.flush();
  const b=tab(a.storage),next=b.mount();
  type(next.answer,'new');await b.flush();assert.equal(next.answer.value,'new');
  type(next.answer,'');assert.equal(a.storage.size,0);
  const last=b.mount({index:0});type(last.answer,'pending');b.clear();type(last.answer,'stale');
  await b.flush();assert.equal(a.storage.size,0);
});

test('blocked storage keeps only the current page in memory',async()=>{
  const a=tab(new Map(),true),first=a.mount();
  type(first.work,'unfinished');await a.flush();
  assert.equal(a.mount().work.value,'unfinished');
  a.clear();assert.equal(a.mount().work.value,'');
  await a.flush();assert.equal(a.storage.size,0);
});
