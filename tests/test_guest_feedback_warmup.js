'use strict';

// Exercise the same checked-answer comparison and focus order as the browser
// without a student account, saved homework or a network connection.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const window={RepairBits:[],RepairMedia:[],WeekOne:{items:[{topic:'Storage'}]}};
const coaching={matches:{0:{7:{'00000111':'extra_bit'}}},guides:{extra_bit:{tip:'Check the twos column.'}}};
for(const file of ['repair','recall','networks','warmup-view']){
  const source=fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8');
  vm.runInNewContext(source.replace('/*CHAPTER_ONE_COACHING*/null',JSON.stringify(coaching)),{window});
}
const binary={format:'binary',prompt:'Write 5 as a byte.',answer:'00000101',hint:'Use 8 digits.',
  explanation:'4 + 1 gives 5.'};
const other={...binary,prompt:'Write 6 as a byte.',answer:'00000110'};
const pair=[binary,{...binary},other];
function mount({q=0,items=pair,variant=0,preview=false,revise=true,skill=true,indices,state={},persist=()=>true}={}){
  const nodes=[],calls=[];
  let focused;
  function add(parent,tag,cls='',textContent=''){
    const n={tag,cls:cls.split(' '),textContent,isConnected:true,children:[],
      classList:{add:name=>n.cls.push(name)},
      querySelector(selector){
        for(const child of this.children){
          if(selector===child.tag||child.checked&&['input:checked','input[name="network"]:checked'].includes(selector))return child;
          const match=child.querySelector(selector);
          if(match)return match;
        }
        return null;
      },
      append(text){this.textContent+=text;},setAttribute(){},focus(){focused=this;},
      remove(){this.isConnected=false;},scrollIntoView(){},replaceChildren(){}};
    parent?.children.push(n);
    nodes.push(n);return n;
  }
  const button=(p,cls,label,click)=>Object.assign(add(p,'button',cls,label),{onclick:click});
  const get=s=>nodes.find(n=>s.startsWith('.')?n.cls.includes(s.slice(1)):n.tag===s);
  const check=(item,raw)=>(item.format==='choice'?raw:window.RepairCoach.normalise(item,raw))===item.answer;
  if(!skill)window.Warmup={items:[items]};
  window.WarmupView.render(add(null,preview?'section':'dialog'),{q,variant,state,marks:{mount:()=>calls.push('mark')},add,button,
    terms:(n,text)=>{n.textContent=text;},check,preview,skill:skill?{items,name:'Example',indices}:null,
    revision:revise?{number:4,onEdit:()=>calls.push('edit')}:null,
    save:()=>{calls.push('save');return persist();},close:()=>calls.push('close'),back:'Back',
    change:i=>calls.push(i)});
  const submit=value=>{
    if(items[variant].format==='choice'){
      if(value!==undefined){
        nodes.find(n=>n.name==='network'&&n.value===String(value)).checked=true;
        get('form').onchange();
      }
    }else get('input').value=value;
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
  assert.equal(focused(),get('.feedback'));
  assert.equal(get('.fb-answer').textContent,binary.answer);
  assert.equal(get('.warmup-edit').textContent,'Edit Q4');
  assert.ok(get('.warmup-edit').cls.includes('primary'));
  assert.deepEqual(calls,[]);
  assert.deepEqual(state,{});
  get('.warmup-edit').onclick();
  assert.deepEqual(calls,['edit']);
});
test('a mistake compares the actual digits and a hint keeps a fresh question first',()=>{
  for(const hint of [false,true]){
    const {get,submit,focused,calls,state,nodes}=mount();
    if(hint)get('summary').onclick();
    submit(hint?'00000101':'0b0000 0111');
    assert.deepEqual(nodes.filter(n=>n.tag==='mark').map(n=>n.textContent),hint?[]:['0','1']);
    if(!hint)assert.deepEqual(get('.repair-compare').children.map(n=>n.children[0].textContent),['Correct answer','Your answer']);
    assert.ok(nodes.some(n=>n.textContent===binary.explanation));
    assert.equal(focused(),get('.feedback'));
    assert.ok(get('.warmup-more').cls.includes('primary'));
    assert.ok(get('.warmup-edit').cls.includes('exit'));
    get('.warmup-more').onclick();
    assert.deepEqual(calls,[2]);
    assert.deepEqual(state,{});
  }
});
test('a single available prompt never offers itself as another example',()=>{
  const {get,submit,focused}=mount({items:pair.slice(0,2)});
  submit('11111111');
  assert.equal(get('.warmup-more'),undefined);
  assert.equal(focused(),get('.feedback'));
  assert.ok(get('.warmup-edit').cls.includes('primary'));
});
test('a public example cannot open a paper and existing warm-up misses retain their behavior',()=>{
  const link=mount({preview:true});
  link.submit('00000101');
  assert.equal(link.get('.warmup-edit'),undefined);
  assert.equal(link.focused(),link.get('.feedback'));
  link.nodes.find(n=>n.textContent==='Try another example').onclick();
  assert.deepEqual(link.calls,[1]);
  const standard=mount({revise:false,skill:false});
  standard.submit('11111111');
  assert.equal(standard.focused(),standard.get('.feedback'));
  assert.equal(standard.state.warmupMisses[0],false);
  standard.nodes.find(n=>n.textContent==='Done').onclick();
  assert.deepEqual(standard.calls,['mark','save','close']);
});
const choice={format:'choice',prompt:'Which keyword defines a class in Python?',options:['def','class','if'],
  answer:'class',hint:'Think of a blueprint.',explanation:'A class defines a new type.',
  tips:['def starts a function.',null,'if starts a condition.'],
  check:{prompt:'Which begins a function?',options:['if','def'],key:1,why:'def introduces a function.'}};
const noProfile=new Proxy({},{get(){assert.fail('read a profile');},set(){assert.fail('wrote a profile');}});
test('projected choices stay unmarked until checked, explain the selected miss and cycle without a profile',()=>{
  const items=[choice,choice,choice,choice];
  const {get,submit,calls,nodes,focused}=mount({q:94,items,variant:3,preview:true,indices:[1,2,3,4],state:noProfile});
  assert.ok(get('.program-question'));
  assert.deepEqual(nodes.filter(n=>n.name==='network').map(n=>n.value),['0','1','2']);
  assert.deepEqual(nodes.filter(n=>n.cls.includes('network-text')).map(n=>n.textContent),choice.options);
  assert.equal(get('.eyebrow').textContent,'Choose one answer · Ex. 4 of 4');
  assert.equal(get('.primary').disabled,true);
  submit();
  assert.equal(get('.error').textContent,'Choose one answer.');
  assert.equal(focused(),get('input'));
  assert.equal(get('.network-feedback'),undefined);
  assert.ok(!nodes.some(n=>n.textContent===choice.explanation||choice.tips.includes(n.textContent)));
  submit(2);
  assert.equal(focused(),get('.network-feedback'));
  assert.equal(get('.network-miss').textContent,'if');
  assert.equal(get('.network-tip').textContent,choice.tips[2]);
  assert.equal(get('.network-answer').textContent,choice.answer);
  assert.equal(get('.network-why').textContent,choice.explanation);
  assert.ok(nodes.indexOf(get('.network-answer'))<nodes.indexOf(get('.network-miss')));
  assert.ok(nodes.indexOf(get('.network-why'))<nodes.indexOf(get('.network-miss')));
  get('.repair-option').onclick();
  assert.ok(nodes.some(n=>n.textContent===choice.check.why));
  assert.deepEqual(calls,[]);
  nodes.find(n=>n.textContent==='Try another example').onclick();
  assert.deepEqual(calls,[0]);
});
test('a correct projected choice stays legible on the board after the options disappear',()=>{
  const {get,submit,calls}=mount({q:24,items:[choice],preview:true,state:noProfile});
  assert.equal(get('.program-question'),undefined);
  get('summary').onclick();
  submit(1);
  assert.equal(get('form').isConnected,false);
  assert.equal(get('.network-key').textContent,'Correct with a hint');
  assert.equal(get('.network-answer').textContent,'class');
  assert.equal(get('.network-why').textContent,choice.explanation);
  assert.equal(get('.repair-step'),undefined);
  assert.equal(get('.warmup-edit'),undefined);
  assert.deepEqual(calls,[]);
});
test('filtered feedback stores the bank reference and coaching code without an answer or schedule',()=>{
  const indices=[3,7,8];
  const {state,submit,calls,get}=mount({indices,variant:1});
  submit('0b0000 0111');
  assert.deepEqual(calls,['save']);
  assert.deepEqual(JSON.parse(JSON.stringify(state)),{
    skillMisses:{0:[{index:7,via:4,corrected:false,repair:'extra_bit'}]}
  });
  assert.equal(get('.repair-tip').textContent,coaching.guides.extra_bit.tip);
  assert.equal(get('.review-note').textContent,'Saved to Mistakes');
  const retry=mount({items:[binary],indices:[7],state,revise:false});
  retry.submit('00000101');
  assert.deepEqual(retry.calls,['save']);
  assert.equal(state.skillMisses[0][0].corrected,true);
  assert.equal(retry.get('.review-note').textContent,'Corrected in Mistakes');
  assert.equal(state.reviews,undefined);
});
test('new successes and public previews never change the mistake book',()=>{
  for(const preview of [false,true]){
    const run=mount({indices:[7],preview});
    run.submit(preview?'00000111':'00000101');
    assert.deepEqual(run.calls,[]);
    assert.deepEqual(run.state,{});
    assert.equal(run.get('.review-note'),undefined);
    assert.equal(run.get('.repair-tip'),undefined);
  }
});
test('a failed write rolls back both new misses and changes to existing entries',()=>{
  const previous={0:[{index:7,via:1,corrected:false}]};
  const state={skillMisses:previous};
  const failed=mount({state,indices:[7],persist:()=>{throw Error('Storage unavailable');}});
  failed.submit('00000101');
  assert.equal(state.skillMisses,previous);
  assert.deepEqual(previous[0],[{index:7,via:1,corrected:false}]);
  assert.match(failed.get('.review-note').textContent,/could not be saved/);
  const empty=mount({indices:[7],persist:()=>false});
  empty.submit('00000111');
  assert.deepEqual(empty.state,{});
  assert.match(empty.get('.review-note').textContent,/could not be saved/);
});
