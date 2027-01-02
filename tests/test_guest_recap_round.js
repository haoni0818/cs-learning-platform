'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../deploy/vercel/recap-round.js'),'utf8');
const items=[
  {topic:'Array indices',id:'array',index:2,prompt:'Which element is first?',
    code:'DECLARE a : ARRAY[1:3] OF INTEGER',choices:['a[1]','a[0]','a[3]'],answer:0,
    why:'The lower bound is 1.',tip:'Look at the first bound.'},
  {topic:'Loops',id:'loop',index:1,prompt:'Which loop runs twice?',
    choices:['FOR i ← 2 TO 2\nNEXT i','FOR i ← 0 TO 1\nNEXT i','FOR i ← 0 TO 2\nNEXT i'],answer:1,
    why:'Both 0 and 1 are included.',tip:'Include both endpoints.'},
  {topic:'Array indices',id:'array',index:0,prompt:'Which element is last?',
    code:'DECLARE b : ARRAY[0:2] OF INTEGER',choices:['b[0]','b[3]','b[2]'],answer:2,
    why:'The upper bound is 2.',tip:'Find the upper bound.'},
  {topic:'Logic',id:'logic',index:3,prompt:'Which is true?',
    choices:['1 > 2','1 = 2','1 < 2'],answer:2,why:'One is less than two.',tip:'Read the comparison sign.'},
];

function fixture(questions=items,save=()=>true,options={}){
  const all=e=>e.children.flatMap(n=>[n,...all(n)]);
  const calls=[],exits=[],window={};
  function add(host,tag,className='',textContent=''){
    const node={tag,className,textContent,children:[],parent:host,dataset:{},
      get isConnected(){return this===panel||!!this.parent?.isConnected;},
      contains(n){return all(this).includes(n);},
      setAttribute(k,v){this[k]=v;},
      focus(){this.focused=true;},
      remove(){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;},
      replaceChildren(){for(const n of this.children)n.parent=null;this.children=[];},
    };
    host?.children.push(node);return node;
  }
  function button(host,cls,label,fn){
    const node=add(host,'button',cls,label);
    node.onclick=fn;node.type='button';return node;
  }
  const panel=add(null,'section');
  const nodes=cls=>all(panel).filter(n=>n.className.split(' ').includes(cls));
  const one=cls=>nodes(cls)[0];
  const choices=()=>nodes('case-choice-text').map(n=>n.textContent);
  function select(choice){
    const options=all(panel).filter(n=>n.type==='radio');
    const n=choices().indexOf(choice);
    assert(n>=0,'Missing choice '+choice);
    options.forEach((option,i)=>{option.checked=i===n;});
    options[n].onchange();
  }
  function check(choice){
    const form=one('case-form');
    if(choice!==undefined)select(choice);
    const submit=()=>form.onsubmit({preventDefault(){}});
    submit();
    return submit;
  }
  vm.runInNewContext(source,{window});
  const mount=()=>window.RecapRound.mount(panel,{add,button,title:'Programming',items:questions,...options,
    exit:()=>exits.push(true),finish:results=>{calls.push(structuredClone(results));return save(results);}});
  mount();
  return {window,panel,add,button,mount,one,nodes,choices,select,check,calls,exits,next:()=>one('primary').onclick()};
}

test('checks only the selected choice and waits for an explicit next action',()=>{
  const {one,choices,check,select,calls,exits}=fixture();
  assert.equal(one('recap-round-code').textContent,items[0].code);
  assert.equal(one('primary').disabled,true);
  check();
  assert.deepEqual(choices(),items[0].choices);
  select('a[3]');
  assert.equal(one('primary').disabled,false);
  const repeat=check('a[1]');
  assert.equal(one('recap-round-why').textContent,items[0].why);
  assert.equal(one('case-prompt').textContent,items[0].prompt);
  assert.equal(one('primary').textContent,'Next question');
  const next=one('primary');
  repeat();next.onclick();next.onclick();
  assert.equal(one('case-prompt').textContent,items[1].prompt);
  assert.equal(one('recap-round-code'),undefined);
  assert.deepEqual(choices(),items[1].choices);
  one('exit').onclick();one('exit').onclick();
  check(items[1].choices[1]);
  assert.equal(calls.length,0);
  assert.equal(exits.length,1);
});

test('misses return once, after the first pass, with rotated choices, tips and stable result identities',()=>{
  const original=structuredClone(items);
  const {one,choices,check,next,calls,exits}=fixture();
  for(const [i,item] of items.entries()){
    assert.equal(one('case-prompt').textContent,item.prompt);
    assert.equal(one('recap-round-tip'),undefined);
    check(item.choices[[1,1,0,2][i]]);
    assert.equal(calls.length,0);
    assert.equal(one('recap-round-why').textContent,item.why);
    next();
  }
  for(const slot of [0,2]){
    const item=items[slot];
    assert.equal(one('case-prompt').textContent,item.prompt);
    assert.equal(one('recap-round-tip').children[1].textContent,item.tip);
    assert.deepEqual([...choices()].sort(),[...item.choices].sort());
    assert(choices().every((c,i)=>c!==item.choices[i]));
    const repeat=check(item.choices[0]);
    repeat();
    if(slot===0){
      assert.equal(calls.length,0);
      assert.equal(one('feedback').children[0].textContent,'Corrected');
      next();
    }
  }
  assert.deepEqual(calls,[[
    {id:'array',index:2,first:false,correct:true},
    {id:'loop',index:1,first:true,correct:true},
    {id:'array',index:0,first:false,correct:false},
    {id:'logic',index:3,first:true,correct:true},
  ]]);
  assert.deepEqual(one('recap-round-counts').children.map(c=>c.children.map(n=>n.textContent)),
    [['2','First try'],['1','Corrected'],['1','Retry']]);
  assert.equal(one('primary').textContent,'Back to review');
  assert.equal(exits.length,0);
  next();next();
  assert.equal(exits.length,1);
  assert.deepEqual(items,original);
});

test('one question can finish immediately and a failed local save leaves the explanation available',()=>{
  for(const save of [()=>false,()=>{throw Error('storage unavailable');}]){
    const {check,one,calls,next,exits}=fixture([items[3]],save);
    const again=check('1 < 2');
    again();
    assert.deepEqual(calls,[[{id:'logic',index:3,first:true,correct:true}]]);
    assert.match(one('error').textContent,/Could not save/);
    assert.equal(one('recap-round-why').textContent,items[3].why);
    next();
    assert.equal(exits.length,1);
  }
});

test('remounting retires previous controls and a second miss cannot create another retry',()=>{
  const {mount,one,check,calls,next,exits}=fixture([items[1]]);
  check(items[1].choices[0]);
  const old=one('primary'),back=one('exit');
  mount();
  old.onclick();back.onclick();
  assert.equal(exits.length,0);
  assert.equal(one('recap-round-tip'),undefined);
  check(items[1].choices[0]);next();
  check(items[1].choices[2]);
  assert.deepEqual(calls,[[{id:'loop',index:1,first:false,correct:false}]]);
  assert.equal(one('primary').textContent,'Back to review');
});

test('sharing needs a saved round, a share callback and a deliberate click',()=>{
  for(const [saved,enabled] of [[true,true],[false,true],[true,false]]){
    let shared=0,read=0;
    const {one,check,next,exits}=fixture([items[0]],()=>saved,{
      share:enabled?async()=>{shared++;}:undefined,
      outcome:()=>{read++;return 'Recalled twice on different days.';},
      backLabel:'Back to Today',
    });
    assert.equal(one('recap-share-button'),undefined);
    check('a[1]');
    assert.equal(!!one('recap-share-button'),saved&&enabled);
    assert.equal(read,Number(saved));
    if(saved)assert.match(one('recap-round-outcome').textContent,/Recalled twice/);
    assert.equal(one('primary').textContent,'Back to Today');
    const old=one('recap-share-button');
    next();
    old?.onclick();
    assert.equal(exits.length,1);
    assert.equal(shared,0);
  }
});

test('sharing passes a fresh result snapshot, blocks repeat clicks and retries only on request',async()=>{
  const sent=[];
  let finishShare;
  const {check,one,next,calls,exits}=fixture(items.slice(0,3),results=>{
    results[0].id='modified';
    return true;
  },{
    share:async rows=>{
      sent.push(structuredClone(rows));
      rows[0].correct=false;
      if(sent.length===1)throw Error('private transport details');
      await new Promise(resolve=>{finishShare=resolve;});
    },
  });
  for(const choice of ['a[1]',items[1].choices[0],'b[3]',items[1].choices[1]]){
    check(choice);
    assert.equal(one('recap-share-button'),undefined);
    next();
  }
  check('b[3]');
  assert.equal(sent.length,0);
  assert.match(one('recap-round-share').children[0].textContent,/topics.*first try.*corrected.*retry.*No answers or history/);
  const button=one('recap-share-button');
  assert.equal(button.textContent,'Share with teacher');
  await button.onclick();
  assert.equal(button.disabled,false);
  assert.equal(button.textContent,'Try sharing again');
  assert.doesNotMatch(one('recap-share-status').textContent,/private transport/);
  assert.deepEqual(sent,calls);
  const pending=button.onclick();
  assert.equal(button.disabled,true);
  await button.onclick();
  assert.deepEqual(sent,[calls[0],calls[0]]);
  finishShare();
  await pending;
  await button.onclick();
  assert.equal(sent.length,2);
  assert.equal(calls.length,1);
  assert.equal(exits.length,0);
  assert.equal(one('recap-share-button'),undefined);
  assert.match(one('recap-share-status').textContent,/Shared with your teacher/);
  assert.equal(one('primary').textContent,'Back to review');
});

test('leaving while sharing does not wait, redirect or affect a new round',async()=>{
  let done;
  const {mount,one,check,next,exits}=fixture([items[0]],()=>true,{
    share:()=>new Promise(resolve=>{done=resolve;}),
    outcome:()=>{throw Error('unavailable');},
  });
  check('a[1]');
  const pending=one('recap-share-button').onclick();
  next();
  assert.equal(exits.length,1);
  mount();
  done();
  await pending;
  assert.equal(exits.length,1);
  assert.equal(one('recap-share-status'),undefined);
  assert.equal(one('primary').textContent,'Check answer');
});

test('a Mistakes retry opens the exact queue question without crediting or sharing a fresh round',()=>{
  const {panel,one,nodes,check,window,add,button}=fixture();
  for(const name of ['recap-g11','recap-g12','review-sets','review-view']){
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8'),{window});
  }
  const e=window.ReviewSets,ui=window.TopicReview;
  const state={topicRounds:{queue:{day:2,index:1,result:'first',step:1,missed:true,lastMiss:0,pending:[0]}}};
  const cloud={code:'test',shareTopics(){throw Error('No sharing for a replay');}};
  let exits=0,saves=0;
  const open=topic=>{
    panel.replaceChildren();
    ui.mount(panel,{state,add,button,cloud,save(){saves++;return true;},
      topic,fromBook:true,exit(){exits++;}});
  };
  panel.replaceChildren();
  ui.mistakes(panel,e.misses(state),{add,button,open});
  assert.equal(one('topic-misses').open,true);
  assert.match(one('topic-misses').children[0].textContent,/1 to check/);
  nodes('small-btn').find(b=>b.textContent==='Retry').onclick();
  assert.match(one('case-prompt').textContent,/Print jobs/);
  check('R');
  assert.equal(one('recap-round-counts'),undefined);
  assert.equal(one('recap-share-button'),undefined);
  assert.equal(saves,1);
  assert.equal(e.misses(state)[0].correct,true);
  assert.equal(state.topicRounds.queue.step,1);
  assert.equal(one('primary').textContent,'Back to Mistakes');
  one('primary').onclick();
  assert.equal(exits,1);
});

for(const g12 of [false,true])test((g12?'G12 next-day':'G11 same-day')+' unresolved replay is a correction in the recap and teacher report',async()=>{
  const {panel,one,window,add,button,check,next}=fixture();
  window.scrollTo=()=>{};
  for(const name of ['recap-g11','recap-g12','review-sets','review-view','topic-catalog','teacher-metrics']){
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8'),{window});
  }
  const course=g12?'g12':'g11',bank=g12?window.RecapG12:window.RecapG11;
  const topic=bank.find(t=>t.id===(g12?'gates':'queue')),other=bank.find(t=>t!==topic);
  const state={},sent=[],id=topic.id;
  let day=23;
  const cloud={code:'fixture',g12,shareTopics(stamp,rows){sent.push([stamp,structuredClone(rows)]);}};
  function open(...topics){
    panel.replaceChildren();
    window.TopicReview.mount(panel,{state,add,button,cloud,day:()=>day,save:()=>true,exit(){},
      fromToday:true,followUp:topics.map(t=>t.id)});
  }
  function answer(item,correct=true){
    assert.equal(one('case-prompt').textContent,item.prompt);
    check(item.choices[(item.answer+(correct?0:1))%item.choices.length]);
  }
  const counts=()=>one('recap-round-counts').children.map(c=>c.children[0].textContent);
  const row=()=>window.ReviewSets.clean(state)[id];
  open(topic);
  answer(topic.items[0],false);
  assert.match(one('recap-round-answer').textContent,/Correct answer/);
  next();answer(topic.items[0],false);
  assert.deepEqual(counts(),['0','0','1']);
  if(g12)day++;
  else{
    // Reopening on the day of a miss rotates once before returning to Q1.
    open(topic);answer(topic.items[1]);
    assert.deepEqual(counts(),['1','0','0']);
    assert.deepEqual(Array.from(row().pending),[0]);
  }
  open(topic,other);
  answer(topic.items[0]);
  assert.equal(one('feedback').children[0].textContent,'Corrected');
  next();answer(other.items[0]);
  assert.equal(one('feedback').children[0].textContent,'Correct');
  assert.deepEqual(counts(),['1','1','0']);
  assert.equal(row().pending.length,0);
  assert.deepEqual(Array.from(row().wins||[]),g12?[]:[1]);
  assert.equal(row().step,g12?0:1);
  assert.doesNotMatch(JSON.stringify(state),/replay/);
  assert.equal(sent.length,0);
  await one('recap-share-button').onclick();
  assert.deepEqual(sent,[[day,[{id,result:'corrected'},{id:other.id,result:'first'}]]]);
  const topics=Object.fromEntries(sent[0][1].map(({id,result})=>[id,{day,result}]));
  const report=window.TeacherMetrics.summary({course,today:day,goals:[],shares:[{course,topics}]});
  const stats=report.topics.find(t=>t.id===id);
  assert.deepEqual([stats.first,stats.corrected,stats.retry],[0,1,0]);
  assert.equal(report.topics.find(t=>t.id===other.id).first,1);
  // Once resolved, the same index is eligible again on a later rotation.
  day++;
  for(let i=g12?1:2;i<=topic.items.length;i++){
    open(topic);answer(topic.items[i%topic.items.length]);
    assert.deepEqual(counts(),['1','0','0']);
    if(i===2)assert.notEqual(window.ReviewSets.status(row(),day),'Mastered');
  }
  assert.ok(row().wins.includes(0));
});

for(const g12 of [false,true])test((g12?'G12':'G11')+' extra practice targets the miss, keeps the original report and supports exact corrections',()=>{
  const {panel,one,window,add,button,check,next}=fixture();
  window.scrollTo=()=>{};
  for(const name of ['recap-g11','recap-g12','review-sets','review-view']){
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8'),{window});
  }
  const bank=g12?window.RecapG12:window.RecapG11;
  const more=g12?window.RecapExtraG12:window.RecapExtraG11;
  const [a,b]=bank,extra=more[1],engine=window.ReviewSets;
  const state={},cloud={code:'demo',g12,shareTopics(){throw Error('No automatic sharing');}};
  const options={state,add,button,cloud,day:()=>23,save:()=>true,exit(){}};
  panel.replaceChildren();
  window.TopicReview.mount(panel,{...options,fromToday:true,followUp:[a.id,b.id]});
  const answer=(q,correct)=>check(q.choices[(q.answer+(correct?0:1))%3]);
  answer(a.items[0],true);next();
  answer(b.items[0],false);next();
  answer(b.items[0],true);
  assert.ok(one('recap-share-button'));
  const original=JSON.stringify(state.topicRounds[b.id]);
  const extension=one('topic-extra');
  extension.onclick();
  assert.equal(one('case-prompt').textContent,extra.items[0].prompt);
  answer(extra.items[0],false);next();
  answer(extra.items[0],false);
  assert.equal(one('recap-share-button'),undefined);
  assert.equal(one('topic-extra'),undefined);
  assert.equal(JSON.stringify(state.topicRounds[b.id]),original);
  assert.equal(state.topicRounds[extra.id].result,'retry');
  const miss=engine.misses(state).find(x=>x.id===extra.id);
  assert.equal(miss.question.prompt,extra.items[0].prompt);
  panel.replaceChildren();
  window.TopicReview.mount(panel,{...options,fromBook:true,topic:miss});
  assert.equal(one('case-prompt').textContent,extra.items[0].prompt);
  answer(extra.items[0],true);
  assert.equal(state.topicRounds[extra.id].result,'corrected');
  assert.equal(JSON.stringify(state.topicRounds[b.id]),original);
  assert.equal(one('recap-share-button'),undefined);
  assert.equal(one('topic-extra'),undefined);
});
