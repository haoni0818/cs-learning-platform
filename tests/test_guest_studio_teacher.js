'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const code=['bits','media','remix','codes','teacher'].map(name=>
  readFileSync(path.join(__dirname,'../deploy/vercel/studio-'+name+'.js'),'utf8')).join('\n');

function setup(rows){
  const elements={};
  function node(tag){
    return {tag,textContent:'',children:[],isConnected:true,focus(){},setAttribute(){},
      append(child){this.children.push(child);},
      replaceChildren(...children){this.children=children;},
      all(){return [this,...this.children.flatMap(c=>c.all())];},
      querySelectorAll(selector){return this.all().filter(n=>n.tag===selector);}};
  }
  const el=id=>elements[id]??=node('div');
  const doc={getElementById:el,createElement:node,createDocumentFragment:()=>node('fragment')};
  const cloud={reviewQueue:async()=>rows,decide:async(row,state)=>{row.state=state;}};
  const window={ClassCloud:cloud};
  vm.runInNewContext(code,{window,document:doc,Reader:{time:t=>t}});
  const api=window.StudioTeacher;
  api.init([{skills:[{name:'Storage units',items:[{
    prompt:'How many more bytes are in 4 KiB than in 4 kB?',answer:'96',unit:'bytes',
    hint:'Compare sizes.',explanation:'Multiply the difference by four.'}]}]}]);
  const list=()=>el('review-items').all();
  const click=async caption=>{
    list().find(n=>n.tag==='button'&&n.textContent===caption).onclick();
    await new Promise(resolve=>setImmediate(resolve));
  };
  return {api,el,cloud,list,click};
}

test('oldest pending questions first, no submitter fields and no approval for invalid recipes',async()=>{
  const submission={state:'pending',owner:'omit-this',ratings:[4,5]};
  const rows=[
    {...submission,id:1,recipe:'1/0/1/11/3359',received:'2026-12-24T01:00:00Z'},
    {...submission,id:2,recipe:'2/0/0/0',received:'2026-12-23T01:00:00Z',wording:'Give the extra bytes in 4 KiB over 4 kB.'},
    {...submission,id:3,recipe:'2/99/0/0',received:'2026-12-25T01:00:00Z'}
  ];
  const {api,el,list,click}=setup(rows);
  await api.refresh();
  const text=list().map(n=>n.textContent).join('\n');
  assert.equal(el('review-total').textContent,'3 pending');
  assert.ok(text.indexOf('Rewrite')<text.indexOf('New ·'));
  assert.match(text,/How many more bytes/);
  assert.match(text,/Give the extra bytes/);
  assert.match(text,/96 bytes/);
  assert.match(text,/4\.5 \/ 5 · 2 ratings/);
  assert.doesNotMatch(text,/omit-this/);
  assert.equal(list().filter(n=>n.tag==='li').length,3);
  assert.equal(list().filter(n=>n.className==='qr-approved').length,2);
  for(const [caption,row,state] of [['Approve for class',1,'approved'],['Withdraw from class',1,'withdrawn'],['Decline',0,'declined']]){
    await click(caption);
    assert.equal(rows[row].state,state);
  }
  assert.equal(el('review-total').textContent,'1 pending');
});

test('a failed decision stays unconfirmed and a late response cannot undo sign-out',async()=>{
  const {api,el,list,cloud,click}=setup([{id:1,recipe:'1/0/1/11/3359',state:'pending'}]);
  await api.refresh();
  cloud.decide=async()=>{throw Error('internal detail');};
  await click('Approve for class');
  assert.match(el('review-status').textContent,/unconfirmed/);
  assert.ok(list().filter(n=>n.tag==='button').every(n=>n.disabled));
  let resolve;
  cloud.reviewQueue=()=>new Promise(done=>{resolve=done;});
  const pending=api.refresh();
  api.reset();
  resolve([]);
  await pending;
  assert.equal(el('review-status').textContent,'');
  assert.equal(el('review-total').textContent,'');
  assert.equal(el('review-items').children.length,0);
});
