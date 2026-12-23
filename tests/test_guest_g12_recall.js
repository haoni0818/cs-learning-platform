'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const window={};
for(const name of ['oop-tasks','g12-week','g12-trace','g12-logic','g12-recall-oop','g12-recall-logic',
  'g12-recall-assembly','g12-recall','week-one','transfer','recall','follow-up','clean-profile']){
  vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),{window});
}
const {choose,target,clean,pending,record}=window.G12Recall;
const json=value=>JSON.parse(JSON.stringify(value));

test('Each question has four short examples, with explicit check reports guiding the first one',()=>{
  const bank={...window.G12RecallOOP,...window.G12RecallLogic,...window.G12RecallAssembly};
  const seen=new Set();
  for(const q of window.G12Week.items){
    assert.equal(bank[q.id].length,4);
    assert.equal(target(q.id),undefined);
    for(const item of bank[q.id]){
      assert.ok(item.title&&item.prompt&&item.hint&&item.explain&&item.answer.length<=160);
      assert.equal(item.check(item.answer).ok,true);
      assert.equal(item.check('').ok,false);
      assert.equal(seen.has(item.title),false);
      seen.add(item.title);
    }
  }
  const failedAt=i=>({rows:Array.from({length:5},(_,j)=>({ok:j!==i}))});
  assert.equal(target('book',failedAt(3)),2);
  assert.equal(target('log',failedAt(2)),1);
  assert.equal(target('clauses',window.G12Logic.check('clauses','(c) open(Blue).')),3);
  const problem=window.G12Logic.check('rules','(a) offer(M, B) IF wants(M, X) AND about(B, Y) AND free(B).');
  assert.equal(problem.concept,'join');
  assert.equal(target('rules',problem),0);
  assert.equal(target('rules',{concept:'goal'}),2);
  assert.equal(target('trace',{concept:'sentinel'}),1);
  assert.equal(target('trace',{concept:'sum'}),2);
  assert.equal(target('program',{example:{actualStock:0,expectedStock:0,actualResult:1,expectedResult:0}}),3);
});

test('New example after a miss, exact retry on demand and priority for unsolved items tomorrow',()=>{
  const state={};
  const save=()=>true;
  assert.equal(choose(4,[],77,3),3);
  assert.ok(record(state,'rules',3,77,'tried',save));
  const rows=state.g12Recall.rules;
  assert.equal(choose(4,rows,77,3),0);
  assert.equal(choose(4,rows,78),3);
  assert.ok(record(state,'log',1,78,'solution',save));
  assert.deepEqual(json(pending(state)).map(x=>x.id),['rules','log']);
  assert.ok(record(state,'rules',3,77,'first',save));
  assert.equal(state.g12Recall.rules[0].result,'assisted');
  assert.deepEqual(json(pending(state)).map(x=>x.id),['log']);
  for(const n of [0,1,2])record(state,'rules',n,78,'first',save);
  assert.equal(choose(4,state.g12Recall.rules,78),3);
  assert.equal(choose(4,state.g12Recall.rules,78,undefined,3),0);
  assert.equal(state.g12Recall.rules.length,4);
  assert.equal(state.days,undefined);
  assert.equal(state.sessions,undefined);
});

test('Guests and learners can practise. Never copy an answer, grade or comment',()=>{
  const valid={day:77,index:1,result:'first'};
  const input={g12Recall:{
    book:[{...valid,answer:'private'},null,{day:77,index:12,result:'tried'}],
    extra:[valid],rules:[{...valid,result:'4 / 5'}],trace:[{...valid,day:-1}],
    program:[{...valid,result:'tried'},{...valid,notes:'private'}],
  }};
  const expected={book:[valid],program:[valid]};
  assert.deepEqual(json(clean(input.g12Recall)),expected);
  window.ClassCloud={g12:false};
  assert.deepEqual(json(window.CleanProfile.copy(input).g12Recall),expected);
  window.ClassCloud={g12:true};
  const safe=window.CleanProfile.copy(input);
  assert.deepEqual(json(safe.g12Recall),expected);
  assert.equal(JSON.stringify(safe).includes('private'),false);
});

test('Storage failure and a clock rollback preserve the previous record',()=>{
  const state={};
  assert.equal(record(state,'log',0,10,'first',()=>false),false);
  assert.equal(state.g12Recall,undefined);
  record(state,'trace',1,91,'tried',()=>true);
  const saved=state.g12Recall;
  assert.equal(record(state,'trace',1,90,'first',()=>true),false);
  assert.equal(record(state,'trace',1,91,'first',()=>{throw Error();}),false);
  assert.equal(state.g12Recall,saved);
});

test('Today selects only older unfinished examples, resolving their public titles from the bank',()=>{
  const {ready,retry}=window.G12Recall;
  const state={},save=()=>true;
  record(state,'trace',2,70,'assisted',save);
  record(state,'rules',1,73,'solution',save);
  record(state,'book',0,74,'tried',save);
  record(state,'log',3,75,'tried',save);
  state.g12Recall.rules[0].name='private';
  assert.equal(ready(state,73),null);
  assert.equal(ready(state,NaN),null);
  const item=ready(state,75);
  assert.deepEqual(json(item),{id:'rules',index:1,day:73,name:'Write a race rule'});
  assert.equal(retry(null,{...item,day:71},{state,today:()=>75}),false);
  record(state,'rules',1,75,'first',save);
  assert.equal(retry(null,item,{state,today:()=>75}),false);
  assert.equal(ready(state,75).name,'Set the starting gear');
  record(state,'book',0,75,'first',save);
  assert.equal(ready(state,75),null);
  assert.equal(ready(state,76).name,'Count free seats');
});

test('Today opens one exact example, returns to its launcher, and skips a refresh on forced teardown',()=>{
  const app={...window,ClassCloud:{code:'mock'}};
  const nodes=[];
  const add=(_,tag,cls,textContent)=>{
    const node={tag,cls,textContent,dataset:{},setAttribute(){},replaceChildren(){},focus(){},
      scrollIntoView(){},showModal(){this.open=true;},close(){this.open=false;this.onclose();},remove(){}};
    nodes.push(node);
    return node;
  };
  const button=(host,cls,text,onclick)=>Object.assign(add(host,'button',cls,text),{onclick});
  const document={body:{},querySelector:()=>null};
  vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/g12-recall.js','utf8'),
    {window:app,document,MutationObserver:class{observe(){} disconnect(){}}});
  const {ready,retry,stop}=app.G12Recall;
  let refreshes=0,focused=0;
  const state={},save=()=>true,launch={isConnected:true,closest:()=>null,focus(){focused++;}};
  record(state,'trace',2,7,'tried',save);
  const item=ready(state,8);
  const open=()=>retry(launch,item,{state,save,today:()=>8,add,button,refresh:()=>refreshes++});
  assert.equal(open(),true);
  stop();
  assert.equal(refreshes,0);
  assert.equal(open(),true);
  nodes.findLast(n=>n.tag==='dialog').close();
  assert.equal(refreshes,1);
  assert.equal(open(),true);
  assert.equal(nodes.findLast(n=>n.tag==='h2').textContent,item.name);
  nodes.findLast(n=>n.tag==='input').value=app.G12RecallAssembly.trace[2].answer;
  nodes.findLast(n=>n.tag==='form').onsubmit({preventDefault(){}});
  const done=nodes.findLast(n=>n.tag==='button');
  assert.equal(done.textContent,'Done');
  done.onclick();
  assert.equal(focused,2);
  assert.equal(refreshes,2);
  assert.equal(ready(state,8),null);
  assert.deepEqual(json(state),{g12Recall:{trace:[{index:2,day:8,result:'first'}]}});
});
