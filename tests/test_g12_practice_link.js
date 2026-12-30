'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const files=['oop-tasks','g12-week','g12-homework'].map(name=>
  readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'));
const local='class Book:\n    title = "Practice"';
const answer='class Book:\n    title = "Homework"';
const checks=n=>({rows:Array.from({length:5},(_,i)=>({ok:i<n}))});

async function page({existing,practice={},check=()=>checks(5),submitted=false}={}){
  const events={addEventListener(){},removeEventListener(){}};
  const app={children:[]},attempts=[],records=[],writes=[],edits=[],observed=[];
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
    async save(n,answers){writes.push(answers);return 'saved';},
    async submit(){assert.fail('A practice action must not submit homework');}
  };
  const window={...events,ClassCloud:{code:'fixture',g12:true,g12Work:()=>api},scrollTo(){},confirm:()=>!!practice.confirm,
    G12Pending:{read(){},clear(){},save(){return true;}},
    CodeCoach:{create:()=>({display(){}}),bindEditor(){}},PythonPractice:{run:check}};
  const context=vm.createContext({window,document:events,Event,AbortController,
    setTimeout:fn=>{autosave=fn;return 1;},clearTimeout(){}});
  files.forEach(source=>vm.runInContext(source,context));
  const pythonProgress={
    read:t=>t.id==='constructor'?practice:{},
    attempt:t=>attempts.push(t.id),
    observe(t,text,{key}){observed.push([t.id,key,text]);},
    edit(t,text,{key,cursor}){edits.push([t.id,key,text,cursor]);},
    resume(t,text,{pristine}){
      const source=practice.source;
      const mode=!source?'none':source===text?'same':pristine||practice.linked?'resume':'conflict';
      return {mode,source,linked:practice.linked,cursor:4};
    },
    record:(t,n,text)=>{records.push([t.id,n,text]);practice.best=Math.max(n,practice.best||0);}
  };
  window.G12Homework.mount(app,{add,button,pythonProgress});
  await new Promise(resolve=>setImmediate(resolve));
  return {get,input,writes,attempts,records,edits,observed,compare:()=>all(app).find(el=>el.tag==='details'&&el.children.some(c=>c.textContent==='View practice draft')),save:()=>autosave?.(),
    open:()=>get('1. '+window.G12Week.items[0].title).onclick()};
}

test('Opening an untouched Week 1 question resumes the most recent partial draft and cursor, never submits',async()=>{
  const f=await page({practice:{best:5,passedSource:local,source:'class B'}});
  assert.ok(f.get('Paper 4 practice · Passed'));assert.deepEqual(f.writes,[]);
  f.open();assert.equal(f.input().value,'class B');
  assert.deepEqual(f.edits,[['constructor','g12-week-1','class B',4]]);
  await f.save();assert.equal(f.writes.length,1);assert.equal(f.writes[0].book,'class B');
  f.input().value='';f.input().oninput();
  assert.equal(f.edits.at(-1)[2],'');
  const empty=await page({existing:'',practice:{source:local}});
  empty.open();assert.equal(empty.input().value,'');assert.deepEqual(empty.writes,[]);
});

test('A remote homework answer is protected and only matching check results update practice',async()=>{
  let result=checks(3);
  const f=await page({existing:answer,practice:{source:local},check:()=>result});
  assert.deepEqual(f.attempts,['constructor']);
  f.open();assert.equal(f.input().value,answer);
  assert.ok(f.get('View practice draft'));assert.deepEqual(f.observed,[['constructor','g12-week-1',answer]]);
  await f.get('Check code').onclick();assert.ok(f.get('Paper 4 practice · Best 3/5'));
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
