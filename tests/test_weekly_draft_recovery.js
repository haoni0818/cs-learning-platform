'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../deploy/vercel/desk.js'),'utf8');
const prefix='cs-resume:CS-EXAMPLE0:g11:';
const scope=prefix+'2026-w2:1';
function fixture(){
  const rows=new Map();
  const storage={
    get length(){return rows.size;},
    getItem:key=>rows.get(key)??null,
    key:index=>[...rows.keys()][index]??null,
    setItem:(key,value)=>rows.set(key,value),
    removeItem:key=>rows.delete(key)
  };
  let id=0;
  const editor=()=>{
    const window={AnswerEditors:{},crypto:{randomUUID:()=>String(++id).padStart(36,'0')}};
    vm.runInNewContext(source,{window,localStorage:storage});
    return window.StudyDesk;
  };
  return {editor,storage};
}
const answer=(answers,at)=>JSON.stringify({answers,at});
const json=x=>JSON.parse(JSON.stringify(x));

test('two editors own separate recoverable copies, and a prior save can only clear its own snapshot',()=>{
  const f=fixture(),a=f.editor().recovery(scope),b=f.editor().recovery(scope);
  const before=a.save(answer(['A',''],1));
  const second=b.save(answer(['','B'],2));
  a.save(answer(['A revised',''],3));
  a.clear(before);
  assert.deepEqual(json(f.editor().draftCopies(prefix).map(r=>r.data.answers)),[['A revised',''],['','B']]);
  b.clear(second);
  assert.deepEqual(json(f.editor().draftCopies(prefix).map(r=>r.data.answers)),[['A revised','']]);
  assert.equal(f.editor().draftCopies('cs-resume:CS-OTHER000:g11:').length,0);
});

test('retain legacy drafts and adjacent versions across new documents',()=>{
  const f=fixture();
  f.storage.setItem(scope,answer(['Old copy'],1));
  const prior=f.editor().recovery(scope).save(answer(['Offline answer'],2));
  const current=f.editor().recovery(prefix+'2026-w2:2').save(answer(['Revision'],3));
  const reopen=f.editor();
  assert.deepEqual(json(reopen.draftCopies(prefix).map(r=>[r.version,r.data.answers[0]])),
    [[2,'Revision'],[1,'Offline answer'],[1,'Old copy']]);
  reopen.removeDraft(prior);
  reopen.removeDraft(current);
  assert.equal(reopen.draftCopies(prefix)[0].data.answers[0],'Old copy');
});

test('only disjoint edits merge without an explicit decision and clearing is a real edit',()=>{
  const desk=fixture().editor();
  assert.deepEqual(json(desk.mergeDraft(['','prior','old'],['A','','my edit'],['','prior','other edit'])),
    {values:['A','','other edit'],changed:[0,1],conflicts:[2]});
  assert.deepEqual(json(desk.mergeDraft(null,['legacy'],['new account answer'])),
    {values:['new account answer'],changed:[],conflicts:[0]});
});
