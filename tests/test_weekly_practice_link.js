'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

const key='weekly-2026-w3-1';
function fixture(id='constructor',state={},answer='',custom=false,context={},workspace){
  const events=[],nodes=[];
  function createElement(tag){
    const el={tag,children:[],append(n){this.children.push(n);},replaceChildren(){this.children=[];},
      setAttribute(){},focus(){},scrollIntoView(){},setSelectionRange(n){this.selectionStart=n;}};
    nodes.push(el);
    return el;
  }
  const window={CodeCoach:{create:()=>({display(){}}),bindEditor(){}},PythonPractice:{},confirm:()=>true};
  const ctx=vm.createContext({window,document:{createElement},AbortController});
  for(const name of ['weekly','oop-tasks','p4-algorithms','weekly-python','weekly-paper4','weekly-editor']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8'),ctx);
  }
  const W=window.Weekly,P=window.WeeklyPython,task=P.tasks.find(t=>t.id===id);
  const original=window.OOPTasks.find(t=>t.id===id);
  const prompt=task.prompt+(custom?' (modified)':'');
  const link=workspace?.(window,original)||{
    read(t){assert.equal(t,original);return state;},
    resume(t,text,opts){
      assert.equal(t,original);assert.equal(opts.key,key);assert.equal(text,answer);
      return {mode:state.mode||'none',source:state.source,cursor:state.cursor,linked:state.linked};
    },
    observe(t,text,opts){assert.equal(t,original);events.push(['observe',text,opts.key]);},
    edit(t,text,opts){
      assert.equal(t,original);assert.equal(opts.pending,true);assert.equal(opts.expected,state.source);
      state.source=text;state.anchor={key:opts.key,source:text,pending:opts.pending};
      events.push(['edit',text,opts.key,opts.cursor]);
    },
    confirm(t,text,opts){
      assert.equal(t,original);events.push(['confirm',text,opts.key]);state.anchor.pending=false;
    },
    attempt(t){assert.equal(t,original);events.push('attempt');state.attempted=true;},
    record(t,n,source){assert.equal(t,original);events.push([n,source]);state.best=Math.max(n,state.best||0);}
  };
  const host=createElement('section'),input=W.field(host,'Python code','textarea',answer,4000);
  const editor=window.WeeklyEditor.create(()=>true,link);
  const edited=editor.mount(host,input,P.match('g12',prompt),undefined,{key,index:0,pristine:!answer,...context});
  input.oninput=()=>{events.push('input');edited();};
  editor.resume();
  const check=async rows=>{
    window.PythonPractice.run=async()=>({rows});
    await find('Check code').onclick();
  };
  const find=text=>nodes.find(n=>n.textContent===text);
  return {find,input,editor,events,check,task,window};
}

test('a new answer resumes the current draft with its cursor and sends ordinary edits including clear',()=>{
  const state={source:'print(1)',passedSource:'print(2)',mode:'resume',cursor:3,best:5};
  const {find,input,events,editor}=fixture('constructor',state);
  assert.equal(input.value,state.source);
  assert.equal(input.selectionStart,3);
  assert.deepEqual(events,['input',['edit',state.source,key,3],'attempt']);
  assert.ok(!find('Use practice code'));
  assert.ok(find('Resumed your latest Paper 4 draft. Paper 4 practice · Draft not checked · Previous best 5 / 5'));
  input.value='';input.selectionStart=0;input.oninput();editor.resume();
  assert.deepEqual(events.at(-1),['edit','',key,0]);
  assert.equal(input.value,'');
});

test('only a verified first draft can follow later edits, never revisions or local recovery',()=>{
  const state={source:'print(1)',mode:'resume',linked:true};
  const original='print(2)';
  assert.equal(fixture('setter',state,original,false,{firstDraft:true}).input.value,state.source);
  assert.equal(fixture('setter',state,original).input.value,original);
  assert.equal(fixture('setter',state,'',false,{pristine:false}).input.value,'');
  assert.equal(fixture('setter',{...state,linked:false},original,false,{firstDraft:true}).input.value,original);
});

test('draft conflicts require confirmation and can be undone without mirroring over practice',()=>{
  const state={source:'print(1)',mode:'conflict'};
  const {find,input,events,editor,window}=fixture('setter',state,'print(2)');
  assert.ok(find('Compare drafts')&&find('print(2)')&&find('print(1)'));
  input.value='print(3)';input.oninput();
  assert.deepEqual(events,['attempt','input']);
  const use=find('Use practice draft');
  editor.lock(true);use.onclick();editor.lock(false);
  window.confirm=()=>false;use.onclick();
  assert.equal(input.value,'print(3)');
  window.confirm=()=>true;use.onclick();
  assert.equal(input.value,'print(1)');
  assert.deepEqual(events.at(-1).slice(0,3),['edit','print(1)',key]);
  find('Undo replacement').onclick();
  assert.equal(input.value,'print(3)');
  assert.equal(events.at(-1),'input');
});

test('weekly Undo releases the link even when the original acknowledgement arrives later',()=>{
  for(const confirmed of [false,true]){
    let progress,task;
    const cache=new Map(),localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
    const open=answer=>fixture('setter',{},answer,false,{firstDraft:!!answer},(window,original)=>{
      vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/oop.js'),'utf8'),{window,localStorage});
      const p=window.OOPPractice.library('fixture');
      if(!progress){task=original;progress=p;p.edit(task,'print(1)');}
      return p;
    });
    const f=open('print(2)');
    f.find('Use practice draft').onclick();
    if(confirmed)f.editor.confirm(['print(1)']);
    assert.equal(progress.read(task).anchor.pending,!confirmed);
    f.find('Undo replacement').onclick();
    const late=open('print(1)');
    late.input.value='print(3)';late.input.oninput();
    f.editor.confirm(['print(1)']);
    assert.equal(f.input.value,'print(2)');
    assert.equal(progress.read(task).source,'print(1)');
    assert.equal(progress.read(task).anchor,undefined);
    assert.equal(open('').input.value,'');
    assert.equal(progress.resume(task,task.starter,{key,pristine:true}).mode,'conflict');
    assert.equal(progress.resume(task,'',{key:'weekly-2026-w4-1',pristine:true}).mode,'resume');
    f.find('Use practice draft').onclick();
    assert.equal(f.input.value,'print(1)');
    assert.equal(progress.read(task).anchor.key,key);
  }
});

test('rechecks the practice draft before the dialog, on return, on undo and on later edits',()=>{
  for(const stage of ['before','during','undo','edit']){
    const state={source:'print(1)',mode:'conflict'};
    const {find,input,window}=fixture('constructor',state,'print(2)');
    let prompts=0;
    window.confirm=()=>{prompts++;if(stage==='during')state.source='print(3)';return true;};
    if(stage==='before')state.source='print(3)';
    find('Use practice draft').onclick();
    if(stage==='undo'||stage==='edit')state.source='print(3)';
    if(stage!=='edit')find('Undo replacement').onclick();
    assert.equal(input.value,stage==='undo'||stage==='edit'?'print(1)':'print(2)');
    assert.equal(state.source,'print(3)');assert.equal(prompts,stage==='before'?0:1);
    input.value='changed again';input.oninput();assert.equal(state.source,'print(3)');
  }
});

test('reverting or receiving a delayed save cannot clear another weekly editor’s identical pending source',()=>{
  const cache=new Map(),localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  const text='print(1)',next='print(2)';
  let progress,task;
  const a=fixture('constructor',{},text,false,{firstDraft:true},(window,original)=>{
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/oop.js'),'utf8'),{window,localStorage});
    task=original;return progress=window.OOPPractice.library('fixture');
  });
  a.input.value=next;a.input.oninput();
  a.input.value=text;a.input.oninput();
  assert.ok(progress.read(task).anchor.writer);
  progress.edit(task,text,{key,pending:true,writer:'elsewhere'});
  a.editor.confirm([text],true);
  a.editor.confirm([text]);
  assert.equal(progress.read(task).anchor.pending,true);
  a.input.value='print(3)';a.input.oninput();
  assert.equal(progress.read(task).source,text);
  assert.equal(progress.read(task).anchor.writer,'elsewhere');
});

test('only matching private draft receipts clear pending for the correct key, text and index',()=>{
  const state={source:'print(1)',mode:'resume'};
  const {editor,input,events}=fixture('constructor',state,'',false,{index:1});
  assert.ok(state.anchor.pending);
  editor.confirm(['print(1)','other']);assert.ok(state.anchor.pending);
  input.value='print(2)';input.oninput();
  editor.confirm(['text','print(1)']);assert.ok(state.anchor.pending);
  state.anchor.key='weekly-other';editor.confirm(['text','print(2)']);assert.ok(state.anchor.pending);
  state.anchor.key=key;state.anchor.source='older';editor.confirm(['text','print(2)']);assert.ok(state.anchor.pending);
  state.anchor.source='print(2)';state.source='elsewhere';editor.confirm(['text','print(2)']);assert.ok(state.anchor.pending);
  state.source='print(2)';editor.confirm(['text','print(2)']);assert.equal(state.anchor.pending,false);
  assert.deepEqual(events.at(-1),['confirm','print(2)',key]);
});

test('weekly retains clears and starter resets until the learner chooses to recover the practice copy',()=>{
  const task=fixture('setter').task;
  for(const saved of ['',task.starter]){
    const state={source:'print(1)',mode:'conflict'};
    const f=fixture('setter',state,saved,false,{pristine:false,firstDraft:!!saved});
    assert.equal(f.input.value,saved);
    assert.deepEqual(f.events,[]);
    f.find('Keep homework').onclick();
    assert.equal(f.input.value,saved);
    f.find('Use practice draft').onclick();
    assert.equal(f.input.value,state.source);
    f.find('Undo replacement').onclick();
    assert.equal(f.input.value,saved);
    assert.equal(f.events.filter(e=>e[0]==='edit').length,1);
  }
});

test('editing weekly homework cannot overwrite independent notes in a practice starter',()=>{
  const starter=fixture('setter').task.starter;
  const source='# Plan the boundary test first\n'+starter;
  for(const answer of ['',starter,'print(2)']){
    const f=fixture('setter',{source,mode:answer?'conflict':'resume'},answer);
    assert.equal(f.input.value,answer);
    f.input.value='print(3)';f.input.oninput();
    assert.equal(f.events.some(e=>e[0]==='edit'||e[0]==='observe'),false);
  }
});

test('only exact Paper 4 tasks get a link and only valid, non-starter code can be inserted',()=>{
  const entry={source:'print(1)',attempted:true,mode:'resume'};
  assert.equal(fixture('setter',entry,'',true).input.value,'');
  assert.equal(fixture('bookmark',entry,'',true).input.value,'');
  assert.equal(fixture('queue',entry,'',true).input.value,'');
  const original=fixture('setter').task;
  for(const source of ['','# comment',original.starter,'a'.repeat(4001),'a\0b']){
    const {find,input}=fixture('setter',{...entry,source});
    const prefix=source.length>4000?'Your Paper 4 draft exceeds the 4000 character limit. It stays in practice. ':
      source?'Your unfinished Paper 4 draft stays separate. ':'';
    assert.ok(find(prefix+'Paper 4 practice · Attempted'));
    assert.equal(input.value,'');
  }
});

test('all seven additional presets share only their own Paper 4 source, checks and cursor',()=>{
  const expected=['bookmark','counter','queue','stack','walk','binary','recursive'];
  const {window}=fixture();
  assert.deepEqual(Array.from(window.OOPTasks.filter(t=>t.weeklyOnly),t=>t.id),expected);
  for(const id of expected){
    const source='print("'+id+'")';
    const f=fixture(id,{source,attempted:true,mode:'resume',cursor:4});
    const t=f.window.WeeklyEditor.originalTask(f.task);
    assert.equal(t.id,id);
    assert.equal(t.tests,f.task.tests);
    assert.equal(t.starter,f.task.starter);
    assert.equal(f.input.value,source);
    assert.equal(f.input.selectionStart,4);
    assert.equal(f.window.WeeklyPython.match('g11',t.prompt),undefined);
    assert.equal(f.window.WeeklyEditor.originalTask({...f.task}),undefined);
    assert.equal(f.window.WeeklyPython.match('g12',t.prompt+' (different)'),undefined);
    assert.ok(t.prompt.endsWith([t.brief,...t.requirements].join('\n• ')));
    assert.ok(t.hint&&t.skill);
  }
});

test('a bookmark method never replaces the full Week 1 class or a different profile',()=>{
  const cache=new Map(),localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  const open=(id,owner)=>fixture(id,{},'',false,{firstDraft:true},window=>{
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/oop.js'),'utf8'),{window,localStorage});
    return window.OOPPractice.library(owner);
  });
  const a=open('bookmark','one');
  a.input.value='def set_page(self, page):\n    return False';a.input.oninput();
  assert.equal(open('setter','one').input.value,'');
  assert.equal(open('bookmark','two').input.value,'');
  const task=a.window.WeeklyEditor.originalTask(a.task);
  assert.equal(a.window.OOPPractice.library('one').read(task).source,a.input.value);
  assert.match(a.window.WeeklyPython.checks(task,a.input.value)[0],/set_page = set_page/);
});

test('the visible homework result follows exact code through edits, checks, and reopen',async()=>{
  const cache=new Map(),localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  const open=answer=>fixture('constructor',{},answer,false,{firstDraft:true},window=>{
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/oop.js'),'utf8'),{window,localStorage});
    return window.OOPPractice.library('fixture');
  });
  const rows=n=>Array.from({length:5},(_,i)=>({ok:i<n}));
  const f=open('print(1)');
  await f.check(rows(5));
  assert.ok(f.find('Paper 4 practice · This draft · 5 / 5 checks passed'));
  f.input.value='print(2)';f.input.oninput();
  assert.ok(f.find('Paper 4 practice · Draft not checked · Previous best 5 / 5'));
  f.editor.confirm(['print(2)']);
  for(const n of [1,0]){
    await f.check(rows(n));
    const result='Paper 4 practice · This draft · '+n+' / 5 checks passed · Best 5 / 5';
    assert.ok(f.find(result));
    assert.ok(open('print(2)').find(result));
    const other=open('print(3)');
    assert.ok(other.find('Compare drafts'));
    assert.ok(!other.find(result));
    await other.check(rows(2));
    assert.ok(other.find('Your homework and Paper 4 drafts differ. Both are safe. Paper 4 practice · This draft · 2 / 5 checks passed · Best 5 / 5'));
    assert.ok(open('print(2)').find(result));
  }
});

test('existing work and completed local checks update practice without touching homework grades',async()=>{
  const {find,events,check,input,window}=fixture('collision',{source:'print(1)'},'print(3)');
  assert.deepEqual(events,['attempt',['observe','print(3)',key]]);
  assert.ok(!find('Hint in Chinese')&&!find('Trace one case'));
  const rows=Array.from({length:5},(_,i)=>({ok:i<3}));
  await check(rows.slice(1));
  await check([...rows.slice(0,4),{ok:1}]);
  await find('Run code').onclick();
  assert.deepEqual(events,['attempt',['observe','print(3)',key]]);
  await check(rows);
  assert.ok(find('Paper 4 practice · This draft · 3 / 5 checks passed'));
  const passed=rows.map(()=>({ok:true}));
  await check(passed);
  assert.deepEqual(events.slice(-2),[[3,'print(3)'],[5,'print(3)']]);
  let finish;
  window.PythonPractice.run=()=>new Promise(resolve=>{finish=resolve;});
  const pending=find('Check code').onclick();
  input.value='changed';input.oninput();finish({rows:passed});await pending;
  assert.deepEqual(events.at(-1).slice(0,3),['edit','changed',key]);
});
