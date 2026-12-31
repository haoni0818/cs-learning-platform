'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const sheet='g12-week-1';
function setup(env={}){
  const cache=new Map(),window={};
  const localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  for(const name of ['oop-tasks','p4-algorithms','g12-week','oop']){
    vm.runInNewContext(fs.readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),{window,localStorage,...env});
  }
  const [book,log]=window.OOPTasks;
  const store=(id,state={},opts={})=>window.OOPPractice.library(id,{state,...opts});
  return {cache,window,book,log,store};
}

test('checking an untouched starter offline retains scores without blocking homework on reconnect',async()=>{
  const {book,store,window}=setup(),p=store('one'),source='print(2)';
  window.ClassCloud={g12:true,g12Work:()=>({pythonDrafts:async()=>({book:source})})};
  p.record(book,0,book.starter);
  assert.equal(p.read(book).hasSource,false);
  assert.equal(p.read(book).checked,0);
  await p.restore(book);
  assert.equal(p.read(book).source,source);
  assert.deepEqual([...p.read(book).history],[0]);
  assert.equal(p.read(book).checked,undefined);
  p.edit(book,book.starter);
  p.record(book,0,book.starter);
  await p.restore(book);
  assert.equal(p.read(book).source,book.starter);
  assert.equal(p.read(book).hasSource,true);
  const other=store('two');
  other.record(book,0,book.starter);
  assert.ok(other.receipt(book,source,{key:sheet,open:true}));
  assert.equal(other.read(book).source,source);
  assert.deepEqual([...other.read(book).history],[0]);
});

function editor(){
  const nodes=[],runs=[];
  let late,resolve,reject;
  const node=()=>({isConnected:true,style:{},setAttribute(){},append(){},replaceChildren(){},
    scrollIntoView(){},dispatchEvent(){this.oninput();}});
  const {window,book,store}=setup({
    document:{createElement:node,createDocumentFragment:node},
    AbortController,Event,ResizeObserver:class{observe(){}},
    setTimeout:fn=>{late=fn;},clearTimeout:()=>{late=null;}
  });
  window.ClassCloud={g12:true,g12Work:()=>({pythonDrafts:()=>new Promise((yes,no)=>{resolve=yes;reject=no;})})};
  window.CodeCoach={bindEditor(){},create:()=>({display(){}})};
  window.PythonPractice={run:async source=>runs.push(source)};
  const add=(parent,tag,cls,text='')=>{
    const el={...node(),tag,cls,textContent:text};nodes.push(el);return el;
  };
  const button=(parent,cls,text,click)=>Object.assign(add(parent,'button',cls,text),{click});
  const p=store('one');
  window.OOPPractice.render({},book.id,{add,button,pythonProgress:p});
  const find=cls=>nodes.find(n=>n.cls===cls);
  const finish=async failed=>{
    if(failed)reject(Error('offline'));else resolve({book:'print(7)'});
    await new Promise(done=>setImmediate(done));
  };
  return {book,p,runs,finish,timeout:()=>late(),input:find('oop-input'),run:find('oop-run'),check:find('primary'),
    progress:find('oop-note')};
}

test('an edit immediately removes a previous pass from the active draft label',async()=>{
  const ui=editor();
  await ui.finish();
  ui.p.record(ui.book,5,ui.input.value);
  ui.input.oninput();
  assert.equal(ui.progress.textContent,'This draft · 5 / 5 checks passed');
  ui.input.value='print(3)';ui.input.oninput();
  assert.equal(ui.progress.textContent,'Draft not checked · Best 5 / 5');
});

test('an immediate check waits for the linked answer and never marks the starter',async()=>{
  const ui=editor();
  assert.ok(ui.run.disabled&&ui.check.disabled);
  await ui.check.click();
  assert.deepEqual(ui.runs,[]);
  await ui.finish();
  assert.equal(ui.input.value,'print(7)');
  assert.equal(ui.p.read(ui.book).source,ui.input.value);
  assert.equal(ui.check.disabled,false);
  await ui.check.click();
  assert.deepEqual(ui.runs,['print(7)']);
});

test('typing, a failed read and a slow connection all release the editor without a late replacement',async()=>{
  for(const mode of ['typing','failure','slow','wait']){
    const ui=editor();
    if(mode==='typing'){ui.input.value='print(3)';ui.input.oninput();}
    else if(mode==='failure')await ui.finish(true);
    else ui.timeout();
    assert.equal(ui.run.disabled,false);
    if(mode==='wait')await ui.finish();
    const expected=mode==='typing'?'print(3)':mode==='wait'?'print(7)':ui.book.starter;
    await ui.run.click();
    if(mode==='typing'||mode==='slow')await ui.finish();
    assert.deepEqual(ui.runs,[expected]);
    assert.equal(ui.input.value,expected);
    assert.equal(ui.p.read(ui.book).source,expected);
  }
});

test('a saved clear or reset is never a fresh start, even if the entry point calls it pristine',()=>{
  const {store,book}=setup();
  for(const key of [sheet,'weekly-2026-w3-1']){
    for(const answer of ['',book.starter]){
      const p=store(key+'-'+answer.length);
      const code='class Book:\n    title = "Old"';
      p.edit(book,code);
      assert.equal(p.resume(book,answer,{key,pristine:true}).mode,'resume');
      assert.equal(p.resume(book,answer,{key,pristine:false}).mode,'conflict');
      // The other device has replaced a previously shared answer with an
      // empty field or the exact starter. Do not replay our stale copy.
      p.observe(book,code,{key});
      for(const pristine of [true,false]){
        const saved=p.resume(book,answer,{key,pristine});
        assert.equal(saved.mode,'conflict');
        assert.equal(saved.source,code);
      }
      // A reset performed locally is another explicit choice. A later
      // practice edit must still be offered for comparison, never replayed.
      p.edit(book,answer,{key});
      p.edit(book,'print(2)');
      assert.equal(p.resume(book,answer,{key,pristine:true}).mode,'conflict');
      assert.equal(p.read(book).source,'print(2)');
      assert.equal(p.resume(book,answer,{key:'other',pristine:true}).mode,'resume');
    }
  }
});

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

test('continue uses the most recent unfinished task, and results belong to the checked text',()=>{
  const {store,book,log}=setup(),a=store('one');
  assert.equal(a.last(),undefined);
  a.edit(book,'first');
  a.record(book,5,'first');
  a.edit(book,'first',{key:sheet,cursor:3});
  assert.equal(a.read(book).checked,5);
  assert.equal(a.last(),undefined);
  a.edit(log,'test');
  a.record(log,0,'test');
  assert.equal(a.read(log).checked,0);
  assert.equal(a.last(),log);
  a.edit(log,'');
  a.edit(book,'second');
  a.record(book,5,'first');
  assert.equal(a.read(book).best,5);
  assert.equal(a.read(book).checked,undefined);
  assert.equal(store('one').last(),book);
  assert.equal(store('another').last(),undefined);
  a.edit(book,book.starter);
  assert.equal(a.last(),undefined);
});

test('a new account draft after a pass is resumable even without a local edit timestamp',async()=>{
  const {cache,window,store,book}=setup(),p=store('one');
  let bookCode='print(1)';
  window.ClassCloud={g12:true,g12Work:()=>({pythonDrafts:async()=>({book:bookCode})})};
  await p.restore(book);
  p.record(book,5,bookCode);
  assert.equal(p.last(),undefined);
  bookCode='print(2)';
  await p.restore(book);
  assert.equal(p.read(book).source,bookCode);
  assert.equal(p.read(book).checked,undefined);
  assert.equal(p.read(book).best,5);
  assert.equal(p.read(book).edited,0);
  assert.equal(store('one').last(),book);
  p.record(book,5,bookCode);
  assert.equal(p.last(),undefined);
  cache.set('legacy:python:v1:constructor',JSON.stringify({source:bookCode,best:5}));
  assert.equal(store('legacy').last(),undefined);
});

test('another tab cannot advance an unconfirmed answer with an earlier account copy',async()=>{
  const {store,window,book}=setup(),home=store('one'),practice=store('one');
  window.ClassCloud={g12:true,g12Work:()=>({pythonDrafts:async()=>({book:'old'})})};
  home.edit(book,'first',{key:sheet,pending:true});
  home.edit(book,'second',{key:sheet,pending:true});
  home.confirm(book,'first',{key:sheet});
  home.confirm(book,'second',{key:'other'});
  await practice.restore(book);
  practice.observe(book,'old',{key:sheet});
  assert.equal(practice.read(book).source,'second');
  assert.equal(practice.edit(book,'stale edit',{expected:'first'}),false);
  assert.equal(practice.resume(book,book.starter,{key:sheet,pristine:true}).mode,'conflict');
  home.confirm(book,'second',{key:sheet});
  assert.equal(practice.read(book).anchor.pending,false);
  practice.observe(book,'newer',{key:sheet});
  assert.equal(practice.read(book).source,'newer');
});

test('a late Week 1 response cannot relink an undone copy or displace another sheet',async()=>{
  const {store,window,book}=setup(),a=store('learner'),b=store('learner');
  let resolve;
  window.ClassCloud={g12:true,g12Work:()=>({pythonDrafts:()=>new Promise(done=>resolve=done)})};
  a.edit(book,'copy',{key:sheet});
  const pending=b.restore(book);
  assert.ok(a.detach(book,'copy',{key:sheet}));
  resolve({book:'copy'});await pending;
  assert.equal(a.read(book).anchor,undefined);
  const other='weekly-2026-w3-1';
  b.edit(book,'new',{key:other});
  assert.equal(a.detach(book,'copy',{key:sheet}),false);
  assert.equal(a.detach(book,'new',{key:sheet}),false);
  const previous=b.read(book).anchor;
  assert.equal(previous.key,other);
  assert.equal(a.edit(book,'new',{key:sheet,pending:true}),false);
  assert.ok(a.edit(book,'new',{key:sheet,pending:true,relink:true}));
  assert.ok(a.detach(book,'new',{key:sheet,previous}));
  assert.equal(b.read(book).anchor.key,other);
});

test('an old homework read is retried once if the same task changed in a different tab',async()=>{
  const {store,book,log}=setup(),a=store('one'),b=store('one');
  let calls=0;
  const result=await b.freshWork(async()=>{
    if(++calls===1){
      a.edit(book,'saved',{key:sheet,pending:true});
      a.confirm(book,'saved',{key:sheet});
      return 'stale';
    }
    a.edit(log,'unrelated');
    return 'saved';
  },[book.id],()=>true);
  assert.equal(result,'saved');
  assert.equal(calls,2);
  await assert.rejects(b.freshWork(async()=>{
    a.edit(book,String(++calls));
  },[book.id],()=>true),/another tab/);
  assert.equal(calls,4);
});
