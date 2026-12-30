'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const files=Object.fromEntries(['oop-tasks','g12-week','g12-pending','g12-homework'].map(name=>
  [name,readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8')]));
const local='class Book:\n    title = "Practice"';
const answer='class Book:\n    title = "Homework"';
const checks=n=>({rows:Array.from({length:5},(_,i)=>({ok:i<n}))});

async function page({existing,practice={},setter={},check=()=>checks(5),submitted=false,pending=null,beforeSave,workspace,store}={}){
  const events={addEventListener(){},removeEventListener(){}};
  const app={children:[]},attempts=[],records=[],writes=[],edits=[],observed=[],confirmed=[];
  const add=(parent,tag,cls='',textContent='')=>{
    const el={...events,tag,textContent,isConnected:true,children:[],
      classList:{add(){},toggle(){}},focus(){},setAttribute(){},scrollIntoView(){},
      setSelectionRange(i){this.selectionStart=i;},replaceChildren(){this.children=[];},dispatchEvent(){this.oninput();}};
    parent.children.push(el);return el;
  };
  const button=(host,cls,name,onclick)=>Object.assign(add(host,'button',cls,name),{onclick});
  const all=host=>host.children.flatMap(el=>[el,...all(el)]);
  const get=name=>all(app).find(el=>!el.hidden&&(el.textContent===name||
    el.tag==='button'&&el.children.some(c=>c.textContent===name)));
  const input=()=>all(app).find(el=>el.tag==='textarea');
  let autosave;
  const api={
    async load(){
      const answers=Object.fromEntries(window.G12Week.items.map(q=>[q.id,q.starter||'']));
      const filled={...answers,book:existing};
      return {versions:submitted?[{version:1,received:'2026-12-29T11:00:00Z',answers:filled}]:[],
        draft:existing!==undefined&&!submitted?{stamp:'old',answers:filled}:null};
    },
    async save(n,answers){writes.push(answers);await beforeSave?.(writes.length);return 'saved';},
    async submit(){assert.fail('A practice action must not submit homework');}
  };
  const window={...events,ClassCloud:{code:'fixture',g12:true,g12Work:()=>api},scrollTo(){},confirm:()=>typeof practice.confirm==='function'?practice.confirm():!!practice.confirm,
    G12Pending:{read(){return pending;},clear(){pending=null;},save(){return true;},
      compare(){return {changed:pending.edits.book===existing?[]:[window.G12Week.items[0]],stale:pending.stale!==false};}},
    CodeCoach:{create:()=>({display(){}}),bindEditor(){}},PythonPractice:{run:check}};
  const context=vm.createContext({window,document:events,Event,AbortController,
    setTimeout:fn=>{autosave=fn;return 1;},clearTimeout(){}});
  if(store){
    Object.assign(context,{URL,location:{href:'https://school.invalid/class/'},sessionStorage:{
      getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}});
  }
  for(const [name,source] of Object.entries(files))if(store||name!=='g12-pending')vm.runInContext(source,context);
  const pythonProgress=workspace?.(window,api,writes)||{
    read:t=>t.id==='constructor'?practice:setter,
    attempt:t=>attempts.push(t.id),
    observe(t,text,{key}){observed.push([t.id,key,text]);},
    edit(t,text,{key,cursor,pending,expected}){
      const current=this.read(t);
      if(expected!==undefined&&current.source!==expected&&current.source!==text)return false;
      current.source=text;edits.push([t.id,key,text,cursor,pending]);return true;
    },
    confirm(t,text,{key}){confirmed.push([t.id,key,text]);},
    resume(t,text,{pristine}){
      const {source,linked}=this.read(t);
      const mode=!source?'none':source===text?'same':pristine||linked?'resume':'conflict';
      return {mode,source,linked,cursor:4};
    },
    record:(t,n,text)=>{records.push([t.id,n,text]);practice.best=Math.max(n,practice.best||0);}
  };
  window.G12Homework.mount(app,{add,button,pythonProgress});
  await new Promise(resolve=>setImmediate(resolve));
  return {get,input,writes,attempts,records,edits,observed,confirmed,logout:()=>{window.ClassCloud.code=null;},
    compare:()=>all(app).find(el=>el.tag==='details'&&el.children.some(c=>c.textContent==='View practice draft')),save:()=>autosave?.(),
    open:()=>get('1. '+window.G12Week.items[0].title).onclick()};
}

test('Opening an untouched Week 1 question resumes the most recent partial draft and cursor, never submits',async()=>{
  const f=await page({practice:{best:5,passedSource:local,source:'class B'}});
  assert.ok(f.get('Paper 4 · Previous best 5/5'));assert.ok(f.get('Optional checks · 1 not run'));
  assert.deepEqual(f.writes,[]);
  f.open();assert.equal(f.input().value,'class B');
  assert.deepEqual(f.edits,[['constructor','g12-week-1','class B',4,true]]);
  await f.save();assert.equal(f.writes.length,1);assert.equal(f.writes[0].book,'class B');
  f.input().value='';f.input().oninput();
  assert.equal(f.edits.at(-1)[2],'');
  const empty=await page({existing:'',practice:{source:local}});
  empty.open();assert.equal(empty.input().value,'');assert.deepEqual(empty.writes,[]);
});

function paper4(){
  const cache=new Map(),localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  const shared={workspace(window){
    vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/oop.js','utf8'),{window,localStorage});
    shared.task=window.OOPTasks[0];
    return shared.progress=window.OOPPractice.library('fixture');
  }};
  return shared;
}

test('a delayed receipt or a reloaded backup cannot confirm a second tab’s identical code',async()=>{
  const shared=paper4(),{workspace}=shared,first=new Map(),second=new Map();
  let release;
  const a=await page({existing:answer,workspace,store:first,beforeSave:()=>new Promise(ok=>release=ok)});
  const b=await page({existing:answer,workspace,store:second});
  const {progress,task}=shared;
  const read=()=>progress.read(task);
  a.open();b.open();
  a.input().value=local;a.input().oninput();
  const late=a.save(),oldCopy=new Map(first);
  b.input().value=local;b.input().oninput();
  const pending=read().anchor;
  assert.ok(pending.pending&&pending.writer);
  assert.equal(JSON.parse([...second.values()][0]).writer,pending.writer);
  assert.notEqual(JSON.parse([...first.values()][0]).writer,pending.writer);
  assert.equal(Object.hasOwn(a.writes[0],'writer'),false);
  release();await late;
  assert.equal(first.size,0);
  assert.deepEqual(read().anchor,pending);
  const stale=await page({existing:local,workspace,store:oldCopy});
  assert.equal(oldCopy.size,0);assert.equal(stale.writes.length,0);
  assert.deepEqual(read().anchor,pending);
  await page({existing:'class Book:\n    title="Another device"',workspace});
  assert.equal(read().source,local);
  const acknowledged=await page({existing:local,workspace,store:second});
  assert.equal(second.size,0);assert.equal(acknowledged.writes.length,0);
  assert.equal(read().anchor.pending,false);
  assert.equal(read().anchor.writer,undefined);
});

test('restoring a tab transfers only its own pending Paper 4 link to the new editor',async()=>{
  const shared=paper4(),{workspace}=shared,first=new Map(),second=new Map();
  const a=await page({existing:answer,workspace,store:first});
  const b=await page({existing:answer,workspace,store:second});
  const {progress,task}=shared;
  a.open();b.open();
  for(const f of [a,b]){f.input().value=local;f.input().oninput();}
  const pending=progress.read(task).anchor;
  for(const store of [first,second]){
    const restored=await page({existing:answer,workspace,store});
    restored.get('Restore answer').onclick();
    await new Promise(ok=>setImmediate(ok));
    assert.equal(restored.writes[0].book,local);
    assert.equal(store.size,0);
    if(store===first)assert.deepEqual(progress.read(task).anchor,pending);
    else assert.equal(progress.read(task).anchor.pending,false);
  }
});

test('a different weekly sheet cannot refill a reset Week 1 answer on reopen',async()=>{
  for(const reset of ['starter','clear']){
    const shared=paper4(),{workspace}=shared;
    const first=await page({existing:answer,workspace});
    const {progress,task}=shared;
    const original=reset==='starter'?task.starter:'';
    first.open();first.input().value=original;first.input().oninput();await first.save();
    assert.equal(first.writes.at(-1).book,original);
    assert.equal(progress.read(task).anchor.key,'g12-week-1');
    // A second private draft of the exact task now owns the practice link.
    const weekly={key:'weekly-2026-w3-1',writer:'weekly-editor'};
    assert.ok(progress.edit(task,local,{...weekly,pending:true}));
    progress.confirm(task,local,weekly);
    assert.equal(progress.read(task).anchor.pending,false);
    const next=await page({existing:original,workspace,practice:{confirm:true}});
    await next.save();next.open();await next.save();
    assert.deepEqual(next.writes,[]);
    assert.equal(next.input().value,original);
    assert.equal(progress.read(task).anchor.key,weekly.key);
    next.compare().open=true;next.get('Use practice draft').onclick();await next.save();
    assert.equal(next.writes.at(-1).book,local);
    assert.equal(progress.read(task).anchor.key,'g12-week-1');
    assert.equal(progress.read(task).anchor.pending,false);
    // Subsequent edits to the now-linked code resume normally.
    assert.ok(progress.edit(task,'class B'));
    const linked=await page({existing:local,workspace});await linked.save();
    assert.equal(linked.writes.at(-1).book,'class B');
  }
});

test('private notes and annotated starters survive opening and editing Week 1',async()=>{
  for(const annotated of [false,true]){
    const shared=paper4();
    let notes;
    const f=await page({workspace(window){
      const progress=shared.workspace(window);
      notes='# Plan the tests first\n'+(annotated?shared.task.starter:'');
      assert.ok(progress.edit(shared.task,notes));
      return progress;
    }});
    await f.save();f.open();await f.save();
    assert.deepEqual(f.writes,[]);
    assert.equal(f.input().value,shared.task.starter);
    assert.ok(f.get('Open Paper 4 practice'));
    assert.ok(!f.get('Use practice draft'));
    f.input().value=answer;f.input().oninput();await f.save();
    assert.equal(f.writes.at(-1).book,answer);
    assert.equal(shared.progress.read(shared.task).source,notes);
  }
});

test('A remote homework answer is protected and only matching check results update practice',async()=>{
  let result=checks(3);
  const f=await page({existing:answer,practice:{source:local},check:()=>result});
  assert.deepEqual(f.attempts,['constructor']);
  f.open();assert.equal(f.input().value,answer);
  assert.ok(f.get('View practice draft'));assert.deepEqual(f.observed,[['constructor','g12-week-1',answer]]);
  await f.get('Check code').onclick();assert.ok(f.get('Paper 4 · Previous best 3/5'));
  result={rows:[{ok:true}]};await f.get('Check code').onclick();
  result={rows:Array(5)};await f.get('Check code').onclick();
  result=checks(5);await f.get('Check code').onclick();
  assert.deepEqual(f.records,[['constructor',3,answer],['constructor',5,answer]]);
  assert.deepEqual(f.writes,[]);
});

test('No stale or aborted result can mark a task passed',async()=>{
  let resolve;
  const f=await page({practice:{source:local},check:()=>new Promise(done=>resolve=done)});
  f.open();
  const input=f.input();input.value=answer;input.oninput();
  assert.equal(input.value,answer);
  const run=f.get('Check code').onclick();
  input.value+=' ';input.oninput();resolve(checks(5));await run;
  const again=f.get('Check code').onclick();
  f.get('Stop').onclick();resolve(checks(5));await again;
  assert.deepEqual(f.records,[]);
});

test('Two different copies stay separate unless the student compares, confirms and chooses to replace',async()=>{
  const practice={source:local},f=await page({existing:answer,practice});
  f.open();const input=f.input(),use=f.get('Use practice draft');
  input.value=answer+'!';input.oninput();
  assert.deepEqual(f.edits,[]);use.onclick();assert.equal(input.value,answer+'!');
  f.compare().open=true;use.onclick();assert.equal(input.value,answer+'!');
  practice.confirm=true;use.onclick();assert.equal(input.value,local);
  assert.equal(f.edits.length,1);
  f.get('Undo replacement').onclick();
  assert.equal(input.value,answer+'!');assert.equal(f.edits.length,1);
  await f.save();assert.equal(f.writes[0].book,answer+'!');
});

test('Undo keeps independent practice code when reopened before, during or after the replacement save',async()=>{
  for(const timing of ['before','during','after']){
    let progress,task,release;
    const f=await page({existing:answer,practice:{confirm:true},
      beforeSave:n=>timing==='during'&&n===1?new Promise(done=>release=done):undefined,
      workspace(window,api,writes){
        const cache=new Map(),localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
        vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/oop.js','utf8'),{window,localStorage});
        api.pythonDrafts=async()=>({book:writes.at(-1)?.book||answer});
        task=window.OOPTasks[0];
        progress=window.OOPPractice.library('fixture');
        progress.edit(task,local,{cursor:3});progress.record(task,2,local);
        return progress;
      }});
    f.open();f.compare().open=true;
    f.get('Use practice draft').onclick();
    const saving=timing==='before'?null:f.save();
    if(timing==='after')await saving;
    assert.equal(progress.read(task).anchor.pending,timing!=='after');
    f.get('Undo replacement').onclick();
    if(release){release();await saving;}else await f.save();
    assert.equal(f.writes.at(-1).book,answer);
    await progress.restore(task);
    const row=progress.read(task);
    assert.equal(row.source,local);assert.equal(row.anchor,undefined);
    assert.equal(row.checked,2);assert.equal(row.cursor,3);
  }
});

test('Undo survives another tab reading the copied text and a later return to an untouched-looking answer',async()=>{
  const bank={window:{}};
  vm.runInNewContext(files['oop-tasks'],bank);
  for(const original of [answer,bank.window.OOPTasks[0].starter,'']){
    const cache=new Map(),localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
    let account=original,progress,task;
    const open=()=>page({existing:account,practice:{confirm:true},workspace(window,api){
      vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/oop.js','utf8'),{window,localStorage});
      api.pythonDrafts=async()=>({book:account});
      const p=window.OOPPractice.library('fixture');
      if(!progress){
        progress=p;task=window.OOPTasks[0];
        if(original!==answer)p.edit(task,original,{key:window.G12Week.id});
        p.edit(task,local);p.record(task,2,local);
      }
      return p;
    }});
    const a=await open();a.open();a.compare().open=true;
    a.get('Use practice draft').onclick();await a.save();
    account=a.writes.at(-1).book;assert.equal(account,local);
    a.get('Undo replacement').onclick();
    const b=await open();b.open(); // The Undo save timer in A has not fired.
    assert.equal(b.input().value,local);
    await a.save();account=a.writes.at(-1).book;
    assert.equal(account,original);
    await progress.restore(task);
    assert.equal(progress.read(task).source,local);
    assert.equal(progress.read(task).checked,2);
    b.input().value='print(99)';b.input().oninput();
    assert.equal(progress.read(task).source,local);
    const c=await open();await c.save();
    assert.equal(c.writes.length,0);
    c.open();assert.equal(c.input().value,original);
    c.compare().open=true;c.get('Use practice draft').onclick();await c.save();
    assert.equal(progress.read(task).anchor.pending,false);
  }
});

test('Only an exact linked version can resume over a saved answer. Oversized code is not truncated',async()=>{
  const linked=await page({existing:answer,practice:{source:local,linked:true}});
  linked.open();assert.equal(linked.input().value,local);
  const large=await page({practice:{source:'x'.repeat(6001)}});
  large.open();assert.ok(large.get('Open Paper 4 practice'));assert.deepEqual(large.edits,[]);
  const same=await page({existing:answer,practice:{source:answer}});
  same.open();assert.equal(same.input().selectionStart,4);assert.deepEqual(same.edits,[]);
  const sent=await page({existing:answer,submitted:true,practice:{source:local,linked:true}});
  assert.deepEqual(sent.observed,[['constructor','g12-week-1',answer]]);
  sent.open();assert.equal(sent.input(),undefined);assert.deepEqual(sent.writes,[]);
});

test('A concurrent tab edit survives typing, confirming a replacement and undoing it',async()=>{
  const practice={source:answer},f=await page({existing:answer,practice});
  f.open();practice.source=local;f.input().value='new';f.input().oninput();
  assert.equal(practice.source,local);assert.deepEqual(f.edits,[]);
  await f.save();assert.equal(f.writes[0].book,'new');
  const g=await page({existing:answer,practice});g.open();g.compare().open=true;
  practice.confirm=()=>{practice.source='new';return true;};
  g.get('Use practice draft').onclick();
  assert.equal(g.input().value,answer);assert.deepEqual(g.edits,[]);
  practice.source=local;practice.confirm=true;g.get('Use practice draft').onclick();
  practice.source='new';g.get('Undo replacement').onclick();
  await g.save();assert.equal(g.writes.length,1);assert.equal(g.writes[0].book,answer);
  assert.equal(practice.source,'new');
});

test('Week 1 overview resumes both exact task drafts in one write with current test results',async()=>{
  const second='class ReadingLog:\n    page = 4';
  const f=await page({practice:{source:local,best:5,checked:5},setter:{source:second,best:5,checked:2}});
  assert.ok(f.get('2 / 6 answered'));
  assert.ok(f.get('Resumed Q1 and Q2 from Paper 4. Your draft has not been submitted.'));
  assert.ok(f.get('Paper 4 · 5/5 checks passed'));
  assert.ok(f.get('Paper 4 · 2/5 checks passed'));
  assert.ok(f.get('Optional checks · 1 to review'));
  assert.equal(f.edits.length,2);
  assert.ok(f.edits.every(row=>row.at(-1)===true));
  assert.deepEqual(f.confirmed,[]);
  await f.save();f.open();await f.save();
  assert.equal(f.writes.length,1);
  assert.deepEqual(f.confirmed,[['constructor','g12-week-1',local],['setter','g12-week-1',second]]);
  assert.equal(f.writes[0].book,local);assert.equal(f.writes[0].log,second);
  assert.equal(f.edits.length,2);
});

test('An unrelated practice check cannot validate the homework draft or override pending recovery',async()=>{
  const practice={source:local,best:5,checked:5};
  const f=await page({existing:answer,practice});
  assert.ok(f.get('Paper 4 · Previous best 5/5'));
  assert.ok(f.get('Optional checks · 1 not run'));
  await f.save();assert.deepEqual(f.writes,[]);
  const pending=await page({practice,pending:{edits:{book:answer}}});
  assert.ok(pending.get('Compare your answers'));assert.deepEqual(pending.edits,[]);
  await pending.save();assert.deepEqual(pending.writes,[]);
});

test('Only the latest exact answer gets a confirmation after a successful live save',async()=>{
  let release;
  const f=await page({beforeSave:n=>n===1?new Promise(done=>release=done):undefined});
  f.open();
  const input=f.input();input.value=local;input.oninput();
  const saved=f.save();
  input.value=answer;input.oninput();
  assert.ok(f.edits.every(row=>row.at(-1)===true));
  assert.deepEqual(f.confirmed,[]);
  release();await saved;
  assert.deepEqual(f.writes.map(x=>x.book),[local,answer]);
  assert.deepEqual(f.confirmed,[['constructor','g12-week-1',answer]]);
  const offline=await page({practice:{source:local},beforeSave:()=>{throw Error('offline');}});
  await offline.save();assert.deepEqual(offline.confirmed,[]);
  const gone=await page({practice:{source:local},beforeSave:()=>gone.logout()});
  await gone.save();assert.deepEqual(gone.confirmed,[]);
});

test('Restored answers stay pending until saved and do not overwrite a different practice copy',async()=>{
  const pending={edits:{book:answer},stale:false,last:'book'};
  const f=await page({pending});
  f.get('Restore answer').onclick();
  assert.deepEqual(f.edits,[['constructor','g12-week-1',answer,undefined,true]]);
  assert.deepEqual(f.confirmed,[]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(f.confirmed,[['constructor','g12-week-1',answer]]);
  const separate=await page({practice:{source:local},pending});
  separate.get('Restore answer').onclick();
  assert.deepEqual(separate.edits,[]);
  const acknowledged=await page({pending,existing:answer});
  assert.deepEqual(acknowledged.confirmed,[['constructor','g12-week-1',answer]]);
  assert.deepEqual(acknowledged.writes,[]);
});
