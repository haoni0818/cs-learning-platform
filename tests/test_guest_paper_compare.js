'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../deploy/vercel/paper-compare.js'),'utf8');
function compare(left,right,baseline={},reset=false){
  const nodes=[];
  const document={createElement(tag){
    const node={tag,isConnected:true,append(){},setAttribute(){}};
    nodes.push(node);
    return node;
  }};
  const window={};
  vm.runInNewContext(source,{window,document});
  const pack={items:Object.keys(left).map(id=>({id}))};
  const local={current:'b',answers:Object.freeze(left)};
  const remote={current:'a',answers:Object.freeze(right),stamp:'2026-12-23T15:05:06.333333Z'};
  const results=[];
  window.PaperCompare.render(document.createElement('div'),{
    pack,local,remote,baseline,reset,onApply:row=>results.push(structuredClone(row)),
  });
  const all=tag=>nodes.filter(n=>n.tag===tag);
  const pick=(q,source)=>{
    const radio=all('input').find(node=>node.name.endsWith('-'+q)&&node.value===source);
    radio.checked=true;radio.onchange();
  };
  return {results,all,pick,apply:all('button')[0]};
}

test('a reset on this device cannot silently accept a changed account copy',()=>{
  const baseline={a:'submitted',b:''};
  const {results,all,pick,apply}=compare(baseline,{a:'new answer',b:'new work'},baseline,true);
  assert.equal(all('input').some(n=>n.checked),false);
  assert.equal(apply.disabled,true);
  pick(1,'local');
  assert.equal(apply.disabled,true);
  pick(2,'remote');
  apply.onclick();
  assert.deepEqual(results,[{current:'b',answers:{a:'submitted',b:'new work'}}]);
});

test('combines first-draft edits on different questions, skips matches and allows an override',()=>{
  const left={a:'device',b:'',c:'same'},right={a:'',b:'account',c:'same'};
  const {results,all,pick,apply}=compare(left,right);
  assert.deepEqual(all('legend').map(n=>n.textContent),['Question 1','Question 2']);
  assert.deepEqual(all('input').filter(n=>n.checked).map(n=>n.value),['local','remote']);
  assert.equal(all('details')[0].open,true);
  assert.equal(results.length,0);
  assert.equal(apply.disabled,false);
  apply.onclick();
  assert.deepEqual(results[0],{current:'b',answers:{a:'device',b:'account',c:'same'}});
  pick(1,'remote');apply.onclick();
  assert.deepEqual(results[1].answers,right);
});

test('a cleared answer is an edit and both overlapping changes require a choice',()=>{
  const left={a:'mine',b:'',c:'same',d:'previous'},right={a:'<b>other</b>',b:'new',c:'same',d:''};
  const {results,all,pick,apply}=compare(left,right,{a:'old',b:'old',c:'same',d:'previous'});
  assert.equal(apply.disabled,true);
  assert.equal(all('span').filter(n=>n.textContent==='Answer cleared').length,2);
  assert.equal(all('span').some(n=>n.textContent==='<b>other</b>'),true);
  assert.equal(all('details')[0].open,true);
  pick(1,'remote');apply.onclick();
  assert.equal(results.length,0);
  pick(2,'local');
  assert.equal(apply.disabled,false);
  pick(4,'local');apply.onclick();
  assert.deepEqual(results[0],{current:'b',answers:{a:right.a,b:'',c:'same',d:'previous'}});
});
