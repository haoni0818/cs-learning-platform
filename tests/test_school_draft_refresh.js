'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const source=readFileSync(join(__dirname,'../web/app.js'),'utf8');
const begin=source.indexOf('let activityTimer;'),end=source.indexOf('if(!data.role)return;',begin);
assert.ok(begin>=0&&end>begin);
const workspace=source.slice(begin,end)+'}\n({bindDraft,render,flushDrafts})';
const conflict='Draft changed in another tab; refresh before overwriting';

// Exercise the production editor and refresh code with a delayed server response.
// The returned view has no role so no new workspace needs to be drawn.
function fixture(save,view=async()=>({})){
  const notices=[],prompts=[],requests=[];
  const page={cleared:0,accept:false,notices,prompts,requests};
  const window={addEventListener(){},confirm(message){prompts.push(message);return page.accept;}};
  const api=async(url,data)=>{
    requests.push(url);
    if(url==='/api/view')return view();
    assert.equal(url,'/api/drafts/save');
    return save(data);
  };
  const app=vm.runInNewContext(workspace,{api,window,planGen:0,planAuto:false,
    clearTimeout(){},setTimeout(){},clearInterval(){},notice:m=>notices.push(m),
    resetVoice(){},resetWorkspace(){},tutorInstances:new Map(),document:{body:{dataset:{}}},
    content:{replaceChildren(){page.cleared++;}}});
  page.editor=id=>{
    const node=new EventTarget(),draft={value:''},status={};
    const help=Object.assign(new EventTarget(),{value:'unknown'});
    const c=app.bindDraft({id},{payload:()=>null,node,draft},help,null,null,status);
    const input=value=>{draft.value=value;node.dispatchEvent(new Event('input'));};
    return {input,c,draft,status};
  };
  return Object.assign(page,app);
}

test('a separate save failure prevents refresh even when another question has a revision conflict',async()=>{
  for(const order of [[1,2],[2,1]]){
    const p=fixture(async q=>{throw Error(q.question_id===1?conflict:'Connection interrupted');});
    const editors=order.map(i=>p.editor(i));
    editors.forEach((e,i)=>e.input('answer '+i));
    p.accept=true;
    await assert.rejects(p.render(),/Connection interrupted/);
    assert.equal(p.requests.includes('/api/view'),false);
    assert.equal(p.prompts.length,0);
    assert.equal(p.cleared,0);
    assert.ok(editors.every(e=>e.c.dirty()));
  }
});

test('only an explicit choice after a successful view load discards a conflicting local answer',async()=>{
  let offline=true;
  const p=fixture(async()=>{throw Error(conflict);},async()=>{if(offline)throw Error('offline');return {};});
  const e=p.editor(1);
  e.input('local');
  await assert.rejects(p.render(),/offline/);
  assert.equal(p.prompts.length,0);
  assert.equal(p.notices.length,0);
  assert.ok(e.c.dirty());
  offline=false;
  await p.render();
  assert.equal(p.prompts.length,1);
  assert.equal(p.cleared,0);
  assert.equal(e.draft.value,'local');
  assert.ok(e.c.dirty());
  p.accept=true;
  await p.render();
  assert.equal(p.cleared,1);
  assert.equal(e.c.dirty(),false);
});

test('typing during a pending save or view keeps the editor live and prevents a false saved status',async()=>{
  for(const phase of ['save','view']){
    let signal,finish;
    const started=new Promise(r=>signal=r),waiting=new Promise(r=>finish=r);
    const saves=[];
    const wait=async()=>{signal();await waiting;};
    const p=fixture(async q=>{
      saves.push(q.payload.answer);
      if(phase==='save')await wait();
      return {revision:saves.length};
    },async()=>{if(phase==='view')await wait();return {};});
    const e=p.editor(1);
    e.input('first');
    const refreshing=p.render();
    await started;
    e.input('newer');
    finish();
    await refreshing;
    assert.equal(p.cleared,0);
    assert.equal(e.status.textContent,'Unsaved changes');
    assert.ok(e.c.dirty());
    await e.c.flush();
    assert.deepEqual(saves,['first','newer']);
    assert.equal(e.status.textContent,'Saved on server');
    assert.equal(e.c.revision,2);
    await p.render();
    assert.equal(p.cleared,1);
  }
});

test('an older refresh cannot discard edits or prompt after a newer refresh starts',async()=>{
  let started,finish;
  const first=new Promise(r=>started=r),waiting=new Promise(r=>finish=r);
  let calls=0;
  const p=fixture(async()=>{throw Error(conflict);},async()=>{
    if(!calls++){started();await waiting;}
    return {};
  });
  const e=p.editor(1);
  e.input('local');
  const previous=p.render();
  await first;
  await p.render();
  finish();
  await previous;
  assert.equal(p.cleared,0);
  assert.equal(p.prompts.length,1);
  assert.ok(e.c.dirty());
});
