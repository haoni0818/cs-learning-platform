'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

// A synthetic draft. The Python worker is stubbed to cover interruption and
// download failures without starting a browser or saving any account data.
async function draft(){
  const answers={book:'class Item: pass',log:'class Record: pass',clauses:'(c) open(Blue).',
    rules:'(a) prose with a private phrase',trace:'(a) Trace',program:'END'};
  const submitted=[];
  const api={
    load:async()=>({versions:[],draft:{answers,stamp:'mock'}}),
    save:async()=> 'updated',
    async submit(version,copy){
      submitted.push({...copy});
      return {version,answers:copy,received:'2026-12-21T01:00:00Z'};
    }
  };
  const listen={addEventListener(){},removeEventListener(){}};
  const window={...listen,scrollTo(){},ClassCloud:{code:'synthetic',g12:true,g12Work:()=>api},
    G12Pending:{read(){},clear(){},save(){return true;}},
    PythonPractice:{},CodeCoach:{lineLink(){},bindEditor(){},create:()=>({display(){}})}};
  const context=vm.createContext({window,document:listen,setTimeout:()=>1,clearTimeout(){},AbortController});
  for(const name of ['oop-tasks','g12-week','g12-logic','g12-checks','g12-homework'])
    vm.runInContext(readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),context);
  const app={children:[]};
  const add=(parent,tag,cls='',textContent='')=>{
    const row={...listen,tag,cls,textContent,children:[],isConnected:true,dataset:{},
      classList:{toggle(){},add(){}},setAttribute(){},replaceChildren(){this.children=[];},
      scrollIntoView(){},focus(){}};
    parent.children.push(row);
    return row;
  };
  const button=(host,cls,text,onclick)=>Object.assign(add(host,'button',cls,text),{onclick});
  const all=node=>node.children.flatMap(child=>[child,...all(child)]);
  const find=text=>all(app).find(row=>row.textContent===text);
  const click=text=>find(text).onclick();
  const row=n=>all(app).filter(el=>el.cls.startsWith('library-row'))[n-1];
  const check=async n=>{
    row(n).onclick();
    await click(n<=2?'Check code':'Check answer');
    click('All questions');
  };
  const status=n=>all(row(n)).find(el=>el.cls.startsWith('check-'))?.cls;
  const input=()=>all(app).find(el=>el.tag==='textarea');
  window.G12Homework.mount(app,{add,button});
  await settle();
  return {window,click,check,row,find,status,input,submitted,answers};
}

test('Optional checks distinguish partial support and mismatches, leave submission and history alone',async()=>{
  const f=await draft();
  assert.ok(f.find('Optional checks · 6 not run'));
  await f.check(3);await f.check(4);
  assert.equal(f.status(3),'check-review');
  assert.equal(f.status(4),'check-limited');
  assert.ok(f.find('Optional checks · 1 to review · 4 not run'));
  await f.click('Submit homework');
  assert.deepEqual(f.submitted,[f.answers]);
  assert.equal(f.status(3),undefined);
  f.click('Edit and resubmit');
  assert.equal(f.status(3),undefined);
  await f.check(3);
  f.row(3).onclick();
  f.input().value='Changed';
  f.input().oninput();
  f.click('All questions');
  assert.equal(f.status(3),'check-unchecked');
  assert.equal(f.status(4),undefined);
});

test('Only completed comparisons and Python errors count toward review, including after cancellation',async()=>{
  const f=await draft();
  const py=f.window.PythonPractice;
  for(const [run,status] of [
    [async(_,tests)=>({rows:tests.map(()=>({ok:true}))}),'pass'],
    [async(_,tests)=>({rows:tests.map((_,i)=>({ok:i!==0}))}),'review'],
    [async()=>({message:'SyntaxError: invalid syntax'}),'review'],
    [async()=>({message:'Use built-in Python for this exercise. Imports are unavailable.'}),'limited'],
    [async()=>({rows:[]}),'unavailable'],
    [async()=>{throw Error('Offline');},'unavailable'],
  ]){
    py.run=run;
    await f.check(1);
    assert.equal(f.status(1),'check-'+status);
  }
  py.run=(_,tests,signal)=>new Promise((_,reject)=>
    signal.addEventListener('abort',()=>reject(Error('Stopped'))));
  f.row(1).onclick();
  const running=f.click('Check code');
  f.click('All questions');
  await running;
  assert.equal(f.status(1),'check-stopped');
  assert.ok(f.find('Optional checks · 5 not run'));
  assert.deepEqual(f.submitted,[]);
});
