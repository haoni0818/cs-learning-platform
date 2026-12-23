'use strict';

// Exercise the same checked-answer comparison and focus order as the browser
// without a student account, saved homework or a network connection.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const window={RepairBits:[],RepairMedia:[],WeekOne:{items:[{topic:'Storage'}]}};
for(const file of ['repair','warmup-view']){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8'),{window});
}
const binary={format:'binary',prompt:'Write 5 as a byte.',answer:'00000101',hint:'Use 8 digits.',
  explanation:'4 + 1 gives 5.'};
const other={...binary,prompt:'Write 6 as a byte.',answer:'00000110'};
const pair=[binary,{...binary},other];
function mount({items=pair,variant=0,preview=false,revise=true,skill=true}={}){
  const nodes=[],calls=[],state={};
  let focused;
  function add(parent,tag,cls='',textContent=''){
    const n={tag,cls:cls.split(' '),textContent,isConnected:true,
      append(text){this.textContent+=text;},setAttribute(){},focus(){focused=this;},
      remove(){this.isConnected=false;},scrollIntoView(){},replaceChildren(){}};
    nodes.push(n);return n;
  }
  const button=(p,cls,label,click)=>Object.assign(add(p,'button',cls,label),{onclick:click});
  const get=s=>nodes.find(n=>s.startsWith('.')?n.cls.includes(s.slice(1)):n.tag===s);
  const check=(item,raw)=>window.RepairCoach.normalise(item,raw)===item.answer;
  if(!skill)window.Warmup={items:[items]};
  window.WarmupView.render(add(null,'dialog'),{q:0,variant,state,marks:{mount(){}},add,button,
    terms:(n,text)=>{n.textContent=text;},check,preview,skill:skill?{items,name:'Example'}:null,
    revision:revise?{number:4,onEdit:()=>calls.push('edit')}:null,
    save:()=>{calls.push('save');return true;},close:()=>calls.push('close'),back:'Back',
    change:i=>calls.push(i)});
  const submit=value=>{
    get('input').value=value;
    get('form').onsubmit({preventDefault(){}});
  };
  return {get,nodes,calls,state,submit,focused:()=>focused};
}
test('a correct independent check leads to the original question only on request',()=>{
  const {get,submit,focused,calls,state}=mount();
  submit('101');
  assert.equal(focused(),get('input'));
  assert.equal(get('.warmup-edit'),undefined);
  submit('0b0000 0101');
  assert.equal(focused(),get('.warmup-edit'));
  assert.equal(focused().textContent,'Edit Q4');
  assert.ok(focused().cls.includes('primary'));
  assert.deepEqual(calls,[]);
  assert.deepEqual(state,{});
  focused().onclick();
  assert.deepEqual(calls,['edit']);
});
test('a mistake compares the actual digits and a hint keeps a fresh question first',()=>{
  for(const hint of [false,true]){
    const {get,submit,focused,calls,state,nodes}=mount();
    if(hint)get('summary').onclick();
    submit(hint?'00000101':'0b0000 0111');
    assert.deepEqual(nodes.filter(n=>n.tag==='mark').map(n=>n.textContent),hint?[]:['1','0']);
    assert.ok(nodes.some(n=>n.textContent===binary.explanation));
    assert.equal(focused(),get('.warmup-more'));
    assert.ok(focused().cls.includes('primary'));
    assert.ok(get('.warmup-edit').cls.includes('exit'));
    focused().onclick();
    assert.deepEqual(calls,[2]);
    assert.deepEqual(state,{});
  }
});
test('a single available prompt never offers itself as another example',()=>{
  const {get,submit,focused}=mount({items:pair.slice(0,2)});
  submit('11111111');
  assert.equal(get('.warmup-more'),undefined);
  assert.equal(focused(),get('.warmup-edit'));
});
test('a public example cannot open a paper and existing warm-up misses retain their behavior',()=>{
  const link=mount({preview:true});
  link.submit('00000101');
  assert.equal(link.get('.warmup-edit'),undefined);
  link.focused().onclick();
  assert.deepEqual(link.calls,[1]);
  const standard=mount({revise:false,skill:false});
  standard.submit('11111111');
  assert.equal(standard.focused().textContent,'Done');
  assert.equal(standard.state.warmupMisses[0],false);
  standard.focused().onclick();
  assert.deepEqual(standard.calls,['save','close']);
});
