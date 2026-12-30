'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

function screen(recent,history=[]){
  const window={},seen=[],opened=[];
  for(const file of ['oop-tasks','p4-algorithms','oop']){
    vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel',file+'.js'),'utf8'),{window,AbortController});
  }
  const tasks=window.OOPTasks;
  const target=tasks.find(t=>t.id===recent);
  const pythonProgress={
    read:t=>({source:t.starter,history:t===target?history:[],best:t===target?Math.max(0,...history):0})
  };
  if(recent)pythonProgress.last=()=>target||{id:recent,title:'Unknown task'};
  function add(parent,tag,cls,text=''){
    const node={tag,cls,text,parent,attrs:{},setAttribute(k,v){this.attrs[k]=v;}};
    seen.push(node);return node;
  }
  const button=(parent,cls,text,click)=>Object.assign(add(parent,'button',cls,text),{click});
  const opts={add,button,pythonProgress,open:id=>opened.push(id)};
  window.OOPPractice.tile({},opts);
  const list=()=>{seen.length=0;window.OOPPractice.render({},undefined,opts);};
  return {tasks,seen,opened,list,byText:s=>seen.find(n=>n.text===s)};
}

test('the Python tile opens only the latest unfinished task or the complete list on request',()=>{
  const ui=screen('recursefind',[4,0]);
  assert.ok(ui.byText('Trace a recursive search'));
  assert.ok(ui.byText('Last check · 0 of 5 passed'));
  assert.equal(ui.byText('Continue').attrs['aria-label'],'Continue Trace a recursive search');
  assert.equal(ui.seen.filter(n=>n.tag==='button').length,2);
  assert.deepEqual(ui.opened,[]);
  ui.byText('Continue').click();
  ui.byText('All tasks').click();
  assert.deepEqual(ui.opened,['recursefind',undefined]);
});

test('the group retains one row per task, with a single current step and no invented check score',()=>{
  const ui=screen('setter');
  assert.ok(ui.byText('Draft saved on this device'));
  ui.list();
  const rows=ui.seen.filter(n=>n.cls==='oop-row');
  assert.equal(rows.length,ui.tasks.length);
  const current=rows.filter(row=>row.attrs['aria-current']==='step');
  assert.equal(current.length,1);
  assert.equal(ui.byText('Object-oriented programming').parent,current[0].parent);
  assert.equal(ui.byText('Continue').parent,current[0]);
  current[0].click();
  assert.deepEqual(ui.opened,['setter']);
});

test('new profiles and stale task references keep the normal task chooser',()=>{
  for(const recent of [undefined,'missing']){
    const ui=screen(recent);
    assert.equal(ui.byText('Continue'),undefined);
    ui.byText('Choose a task').click();
    ui.list();
    assert.ok(!ui.seen.some(row=>row.attrs['aria-current']));
    assert.deepEqual(ui.opened,[undefined]);
  }
});
