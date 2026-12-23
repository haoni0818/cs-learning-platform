'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=readFileSync(path.join(__dirname,'../deploy/vercel/paper-pack.js'),'utf8');
const focusSource=readFileSync(path.join(__dirname,'../deploy/vercel/paper-focus.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const ids=['9618_s24_13_q1','9618_w22_32_q2'];
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const pack={format:'cs-paper-pack-v1',title:'Week 1',items:ids.map(id=>({id,marks:4,images:[png]}))};
const version=n=>({version:n,submitted:'2026-12-15T10:00:00.000Z',answers:{[ids[0]]:'first',[ids[1]]:'second v'+n}});
const returned=()=>({version:1,stamp:'2026-12-15T12:00:00.123456Z',items:{
  [ids[0]]:{mark:4,comment:''},[ids[1]]:{mark:2,comment:'<img> Check your units.'},
}});

async function mount(data,options={}){
  const store=new Map(),events={};
  const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const window={addEventListener:(k,f)=>events[k]=f,removeEventListener:k=>delete events[k]};
  class Observer{observe(){}disconnect(){}}
  class Element{
    children=[];style={};clientWidth=0;isConnected=true;
    constructor(tag,cls='',text=''){this.tag=tag;this.classes=cls.split(' ');this.textContent=text;}
    focus(){} setAttribute(){} scrollIntoView(){} getBoundingClientRect(){return {top:0};}
    replaceChildren(){this.children=[];}
    querySelectorAll(s){
      return this.children.flatMap(n=>[...(s===n.tag||n.classes.includes(s.slice(1))&&s.startsWith('.')?[n]:[]),...n.querySelectorAll(s)]);
    }
    querySelector(s){return this.querySelectorAll(s)[0];}
  }
  const add=(host,...args)=>{const el=new Element(...args);host.children.push(el);return el;};
  const button=(host,cls,text,f)=>{const e=add(host,'button',cls,text);e.onclick=f;return e;};
  const host=new Element('main');
  const createImageBitmap=async()=>({width:1,height:1,close(){}});
  vm.runInNewContext(focusSource,{window});
  vm.runInNewContext(source,{window,localStorage,Blob,atob,btoa,createImageBitmap,
    ResizeObserver:Observer,MutationObserver:Observer,devicePixelRatio:1});
  const cloud={load:async()=>structuredClone(data),submit:async row=>{data.versions.push(row);}};
  window.PaperPack.render(host,{add,button,cloud,profile:'CS-AAAAAAAA',storageKey:'test',...options});
  await tick();
  return {get:s=>host.querySelector(s),click:s=>host.querySelector(s).onclick(),events,store};
}

test('returned work opens at the first missed mark and a revision keeps the original feedback private and versioned',async()=>{
  const data={pack,versions:[version(1)],feedback:[returned()]};
  let practice;
  const {get,click,store,events}=await mount(data,{practise:async(...args)=>{practice=args;}});
  assert.equal(get('.pp-score').textContent,'6 / 8 marks');
  click('.pp-review-feedback');
  assert.equal(get('.pp-question-select').value,'1');
  assert.equal(get('.pp-submitted-answer').textContent,'second v1');
  assert.equal(get('.pp-teacher-note').querySelector('p').textContent,'<img> Check your units.');
  await click('.pp-practise');
  assert.deepEqual(practice,[ids[1],1]);
  click('.pp-revise-question');
  const answer=get('.pp-answer');
  assert.equal(answer.value,'second v1');
  answer.value='revised';answer.oninput();
  assert.equal(get('.pp-previous-answer').querySelector('pre').textContent,'second v1');
  assert.doesNotMatch(JSON.stringify([...store]),/Check your units/);
  click('.primary');
  assert.equal(get('.pp-change-count').textContent,'1 answer changed · 1 unchanged from version 1');
  assert.equal(get('.pp-changed').querySelector('strong').textContent,'Q2');
  assert.equal(get('.pp-unchanged').querySelector('strong').textContent,'Q1');
  await click('.primary');
  assert.equal(data.versions[1].answers[ids[0]],'first');
  assert.equal(data.versions[1].answers[ids[1]],'revised');
  assert.deepEqual(Object.keys(data.versions[1]).sort(),['answers','submitted','version']);
  assert.match(get('.pp-heading').textContent,/Version 2/);
  assert.equal(get('.pp-returned'),undefined);
  click('.pp-history-feedback');
  assert.equal(get('.pp-submitted-answer').textContent,'second v1');
  assert.equal(get('.pp-revise-question'),undefined);
  events.pagehide();
  assert.equal(get('.pp-teacher-note'),undefined);
});

test('score comparisons skip pending versions and recall stays with the latest assigned question',async()=>{
  const old=returned(),last=returned();
  last.version=3;
  old.items[ids[1]].skill=0;
  last.items[ids[1]]={mark:3,comment:'Check the final unit.',skill:0};
  const data={pack,versions:[version(1),version(2),version(3)],feedback:[last,old]};
  const calls=[];
  const options={recall:(panel,meta)=>calls.push({...meta})};
  const {get,click,store}=await mount(data,options);
  assert.equal(get('.pp-mark-change').textContent,'+1 mark since version 1');
  click('.pp-review-feedback');
  assert.equal(get('.pp-improved').textContent,'+1 mark since version 1');
  const previous=get('.pp-previous-answer');
  assert.equal(previous.querySelector('pre').textContent,'second v1');
  assert.equal(previous.querySelector('p').textContent,'<img> Check your units.');
  assert.deepEqual(calls,[{version:3,id:ids[1],stamp:new Date(last.stamp).toISOString(),skill:0}]);
  const historical=await mount(data,{...options,focus:{version:1,id:ids[1]}});
  assert.equal(historical.get('.pp-mark-change'),undefined);
  assert.equal(calls.length,1);
  assert.equal(store.size,0);
});

test('unchanged revisions cannot be submitted and a score change never invents a reward',async()=>{
  const previous=returned(),row=returned();
  row.version=2;row.items[ids[1]].mark=0;
  const {click,get}=await mount({pack,versions:[version(1),version(2)],feedback:[previous,row]});
  assert.equal(get('.pp-mark-change').textContent,'2 marks below version 1');
  assert.equal(get('.pp-improved'),undefined);
  click('.pp-review-feedback');click('.pp-revise-question');click('.primary');
  assert.match(get('.pp-change-count').textContent,/0 answers changed/);
  assert.equal(get('.primary').disabled,true);
});

test('a teacher pick launches its exact skill, including zero, without changing the receipt',async()=>{
  for(const [skill,name] of [[0,'Storage units'],[23,'Space saved']]){
    const row=returned(),data={pack,versions:[version(1)],feedback:[row]};
    row.items[ids[1]].skill=skill;
    let chosen;
    const {get,click,store}=await mount(data,{practise:(...args)=>{chosen=args;}});
    click('.pp-review-feedback');
    assert.equal(get('.pp-practise').textContent,'Practise · '+name);
    await click('.pp-practise');
    assert.deepEqual(chosen,[ids[1],1,skill]);
    assert.equal(get('.pp-submitted-answer').textContent,'second v1');
    assert.equal(store.size,0);
  }
});

test('focus selects the exact version and full marks offer no related practice',async()=>{
  const data={pack,versions:[version(1),version(2)],feedback:[returned()]};
  const {get}=await mount(data,{focus:{version:1,id:ids[0]},practise:async()=>{}});
  assert.match(get('.pp-heading').textContent,/Version 1/);
  assert.equal(get('.pp-question-select').value,'0');
  assert.equal(get('.pp-practise'),undefined);
  assert.equal(get('.pp-partial'),undefined);
  const missing=await mount(data,{focus:{version:2,id:ids[0]}});
  assert.equal(missing.get('.pp-feedback'),undefined);
});

test('invalid or unavailable feedback never blocks submissions, and a manual retry reads fresh marks',async()=>{
  for(const invalidate of [
    f=>f.items[ids[0]].mark=5,f=>f.items[ids[1]].mark=null,f=>delete f.items[ids[0]],
    f=>f.items[ids[0]].comment='x'.repeat(401),f=>f.version=2,f=>f.stamp='invalid',
    f=>f.items[ids[0]].skill=0,f=>f.items[ids[1]].skill='0',f=>f.items[ids[1]].skill=null,
    f=>f.items[ids[1]].skill=-1,f=>f.items[ids[1]].skill=24,f=>f.items[ids[1]].skill=3.5,
    f=>f.items[ids[1]].unexpected=0,
  ]){
    const row=returned();invalidate(row);
    const {get}=await mount({pack,versions:[version(1)],feedback:[row]});
    assert.equal(get('.pp-returned'),undefined);
    assert.equal(get('.primary').textContent,'Revise answers');
  }
  const data={pack,versions:[version(1)],feedback:[],feedbackUnavailable:true};
  const {get,click}=await mount(data);
  data.feedback=[returned()];data.feedbackUnavailable=false;
  await get('.pp-retry').querySelector('button').onclick();
  click('.pp-review-feedback');
  assert.equal(get('.pp-practise'),undefined);
  assert.ok(get('.pp-partial'));
});
