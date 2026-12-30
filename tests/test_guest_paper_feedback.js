'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=readFileSync(path.join(__dirname,'../deploy/vercel/paper-pack.js'),'utf8');
const focusSource=readFileSync(path.join(__dirname,'../deploy/vercel/paper-focus.js'),'utf8');
const schemeSource=readFileSync(path.join(__dirname,'../deploy/vercel/paper-scheme.js'),'utf8');
const receiptSource=readFileSync(path.join(__dirname,'../deploy/vercel/week-one-student.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const ids=['9618_s24_13_q1','9618_w22_32_q2'];
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const pack={format:'cs-paper-pack-v1',title:'Week 1',items:ids.map(id=>({id,marks:4,images:[png]}))};
const version=n=>({version:n,submitted:'2026-12-15T10:00:00.000Z',answers:{[ids[0]]:'first',[ids[1]]:'second v'+n}});
const returned=()=>({version:1,stamp:'2026-12-15T12:00:00.123456Z',items:{
  [ids[0]]:{mark:4,comment:''},[ids[1]]:{mark:2,comment:'<img> Check your units.'},
}});

async function mount(data,options={},store=new Map(),adapter,tab){
  const events={};
  const localStorage={get length(){return store.size;},key:i=>[...store.keys()][i],
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const downloads=[];
  const window={ClassCloud:adapter,addEventListener:(k,f)=>events[k]=f,removeEventListener:k=>delete events[k]};
  class Observer{observe(){}disconnect(){}}
  class Element{
    children=[];style={};clientWidth=0;isConnected=true;
    constructor(tag,cls='',text=''){this.tag=tag;this.classes=cls.split(' ');this.textContent=text;}
    set className(value){this.classes=value.split(' ');}
    append(child){this.children.push(child);}
    focus(){} setAttribute(){} scrollIntoView(){} getBoundingClientRect(){return {top:0};}
    click(){if(this.tag==='a')downloads.push({name:this.download,file:this.href});}
    remove(){} before(){}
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
  vm.runInNewContext(schemeSource,{window,document:{createElement:tag=>new Element(tag)}});
  vm.runInNewContext(receiptSource,{window});
  if(tab){
    Object.assign(window,tab);
    vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/paper-parts.js'),'utf8'),{window,TextEncoder});
  }
  vm.runInNewContext(source,{window,localStorage,Blob,atob,btoa,createImageBitmap,
    document:{body:new Element('body')},URL:{createObjectURL:file=>file,revokeObjectURL(){}},setTimeout(){},clearTimeout(){},
    ResizeObserver:Observer,MutationObserver:Observer,devicePixelRatio:1});
  const cloud={load:async()=>structuredClone(data),submit:async row=>{data.versions.push(row);}};
  window.PaperPack.render(host,{add,button,cloud,profile:'CS-AAAAAAAA',storageKey:'test',...options});
  await tick();
  return {get:s=>host.querySelector(s),click:s=>host.querySelector(s).onclick(),events,store,window,localStorage,downloads};
}

for(const base of [0,1])test('Week 1 can compare a reset with the loaded private copy without syncing, version '+base,async()=>{
  const answers={[ids[0]]:'earlier private answer',[ids[1]]:base?'second v1':''};
  const data={pack,versions:base?[version(1)]:[],accountDraft:{base,current:ids[0],answers,stamp:'2026-12-21T12:01:00Z'}};
  const store=new Map(),calls=[];
  const cloud={load:async()=>{calls.push('read');return structuredClone(data);},
    saveDraft(){calls.push('save');},removeDraft(){calls.push('remove');},submit(){calls.push('submit');}};
  let comparison;
  const tab={PaperCompare:{render:(_,params)=>{comparison=params;}}};
  const ui=await mount(data,{cloud},store,null,tab);
  assert.equal(ui.get('.pp-compare-account').hidden,true);
  const area=ui.get('.pp-answer'),baseline=base?'first':'';
  assert.equal(area.value,answers[ids[0]]);
  area.value=baseline;area.oninput();
  const saved=new Map(store);
  assert.equal(ui.get('.pp-transfer').hidden,false);
  assert.equal(ui.get('.pp-compare-account').hidden,false);
  ui.click('.pp-compare-account');
  assert.equal(comparison.reset,true);
  assert.equal(comparison.local.answers[ids[0]],baseline);
  assert.equal(comparison.remote.answers[ids[0]],answers[ids[0]]);
  ui.click('.pp-cancel-compare');
  assert.equal(ui.get('.pp-answer').value,baseline);
  assert.deepEqual(store,saved);
  const reopened=await mount(data,{cloud},store,null,tab);
  if(base)assert.equal(reopened.get('.pp-heading').textContent,'Submitted · Version 1');
  reopened.click('.pp-compare-account');
  assert.deepEqual(store,saved);
  comparison.onApply(comparison.remote);
  assert.equal(reopened.get('.pp-answer').value,answers[ids[0]]);
  assert.equal(reopened.get('.pp-compare-account').hidden,true);
  assert.deepEqual(calls,['read','read']);
  assert.deepEqual(data.versions,base?[version(1)]:[]);
});

test('a timed paper still removes the reset draft from deadline submission',async()=>{
  const stamp='2026-12-21T12:01:00Z',answers={[ids[0]]:'earlier private answer',[ids[1]]:''};
  const calls=[],data={pack,versions:[],accountDraft:{base:0,current:ids[0],answers,stamp}};
  const cloud={load:async()=>structuredClone(data),saveDraft(){calls.push('save');},
    removeDraft:s=>calls.push(s),submit(){calls.push('submit');}};
  const tab={PaperCompare:{render(){}},StudyDesk:{closed:()=>false,notes(){},watch(){},paper(){},cutoff:()=>Date.now()+60000}};
  const ui=await mount(data,{cloud,due:'2099-01-01'},new Map(),null,tab);
  const area=ui.get('.pp-answer');
  area.value='';area.oninput();
  assert.equal(ui.get('.pp-compare-account'),undefined);
  const beforeSync=new Map(ui.store);
  assert.equal(ui.window.PaperPack.prepareLeave(),false);
  await tick();
  assert.deepEqual(calls,[stamp]);
  assert.equal(ui.get('.pp-transfer').hidden,true);
  // If removal never reached the server, reopening must show the queued draft.
  const interrupted=await mount(data,{cloud,due:'2099-01-01'},beforeSync,null,tab);
  assert.equal(interrupted.get('.pp-answer').value,answers[ids[0]]);
});

async function interrupted(checkReceipt,error='timeout'){
  const sent=[],data={pack,versions:[]};
  const cloud={load:async()=>structuredClone(data),checkReceipt,submit:async row=>{
    sent.push(structuredClone(row));
    if(sent.length===1)throw Object.assign(Error('private upstream detail'),typeof error==='string'?{code:error}:error);
    return {received:'2026-12-28T01:00:00.000Z'};
  }};
  const ui=await mount(null,{cloud});
  for(const value of ['first\n    indented','second']){
    const box=ui.get('.pp-answer');
    box.value=value;box.oninput();ui.click('.primary');
  }
  await ui.click('.primary');
  assert.equal(ui.get('.pp-heading').textContent,'Submission not confirmed');
  assert.doesNotMatch(ui.get('.pp-intro').textContent,/private upstream/);
  return {...ui,sent,data,cloud};
}

test('Week 1 verifies the original receipt once and preserves a later edit in a different tab',async()=>{
  const checked=[];
  let finish;
  const {get,click,store,sent,window}=await interrupted(row=>{
    checked.push(structuredClone(row));return new Promise(resolve=>{finish=resolve;});
  });
  const waiting=click('.pp-check-receipt');
  await click('.pp-check-receipt');
  assert.equal(window.PaperPack.prepareLeave(),false);
  assert.deepEqual(checked,sent);
  assert.equal(sent.length,1);
  const [key,text]=[...store][0],other=JSON.parse(text);
  other.draft.answers[ids[0]]='later edit';
  store.set(key,JSON.stringify(other));
  finish({received:'2026-12-28T01:00:00.000Z'});await waiting;
  assert.equal(get('.pp-heading').textContent,'Submitted · Version 1');
  assert.match(get('.pp-sheet').querySelector('.pp-note').textContent,/28 Dec.*09:00:00 Shanghai/);
  assert.equal(get('.pp-history').querySelector('pre').textContent,'first\n    indented');
  assert.equal(store.get(key),JSON.stringify(other));
});

test('a missing receipt restores the original review without resubmitting until explicitly requested',async()=>{
  const results=[{},null];
  const {get,click,store,sent}=await interrupted(async()=>results.shift());
  await click('.pp-check-receipt');
  assert.equal(get('.primary').textContent,'Check receipt');
  await click('.pp-check-receipt');
  assert.equal(get('.pp-heading').textContent,'Review answers');
  assert.match(get('.pp-intro').textContent,/No receipt found/);
  assert.equal(get('.primary').textContent,'Submit version 1');
  assert.equal(sent.length,1);
  assert.equal(store.size,1);
  await click('.primary');
  assert.equal(sent.length,2);
  assert.equal(sent[1].version,1);
  assert.deepEqual(sent[1].answers,sent[0].answers);
  assert.equal(store.size,0);
});

test('a failed status check or failed reopen offers a private answer copy without writing again',async()=>{
  const offline=async()=>{throw Object.assign(Error('private upstream detail'),{code:'network'});};
  const ui=await interrupted(offline);
  const saved=new Map(ui.store);
  await ui.click('.pp-check-receipt');
  assert.equal(ui.get('.primary').textContent,'Check receipt');
  const adapter={paperMaxima:Object.fromEntries(ids.map(id=>[id,4]))};
  const reopening={cloud:{load:offline}};
  const reopened=await mount(null,reopening,ui.store,adapter);
  for(const view of [ui,reopened]){
    view.click('.pp-download-answers');
    const [{name,file}]=view.downloads;
    assert.equal(name,'G11-Week-1-answers.txt');
    const text=await file.text();
    assert.match(text,/No submission receipt/);
    assert.match(text,/Q1 · 9618_s24_13_q1\nfirst\n    indented/);
    assert.match(text,/Q2 · 9618_w22_32_q2\nsecond/);
    assert.doesNotMatch(text,/CS-AAAAAAAA|data:image|private upstream|submitted|profile/);
  }
  const other=await mount(null,{...reopening,profile:'CS-BBBBBBBB'},ui.store,adapter);
  assert.equal(other.get('.pp-download-answers'),undefined);
  assert.equal(ui.sent.length,1);
  assert.deepEqual(ui.store,saved);
});

test('a conflicting receipt leads to comparison and an expired account never resubmits',async()=>{
  const ui=await interrupted(async()=>{throw Object.assign(Error(),{code:'conflict'});});
  await ui.click('.pp-check-receipt');
  assert.equal(ui.get('.primary').textContent,'Reopen paper');
  ui.data.versions=[version(1)];
  ui.click('.primary');await tick();
  assert.equal(ui.get('.pp-heading').textContent,'Choose which answers to keep');
  assert.equal(ui.sent.length,1);
  const expired=await interrupted(async()=>assert.fail('signed out'),'session');
  assert.equal(expired.get('.pp-check-receipt').hidden,true);
  assert.match(expired.get('.pp-intro').textContent,/Sign in again/);
  assert.ok(expired.get('.pp-download-answers'));
});

test('the recovery reference keeps safe status codes and drops account or server text',async()=>{
  const problems=[{code:'network',receiptCode:'network'},{code:'timeout',receiptCode:'https://private.invalid/CS-AAAAAAAA'}];
  const ui=await interrupted(async()=>{throw problems.shift();},{code:'invalid',sendCode:'400',receiptCode:'404'});
  const reference=()=>ui.get('.pp-receipt-status').textContent;
  assert.equal(reference(),'Send 400 · No receipt');
  assert.match(ui.get('.pp-intro').textContent,/validation.*teacher/);
  await ui.click('.pp-check-receipt');
  assert.equal(reference(),'Send 400 · Receipt network');
  assert.match(ui.get('.pp-intro').textContent,/connection failed/);
  await ui.click('.pp-check-receipt');
  assert.equal(reference(),'Send 400 · Receipt timeout');
  assert.match(ui.get('.pp-intro').textContent,/timed out/);
  assert.equal(ui.sent.length,1);
});

test('only cloud images use VP8L and private JSON stays PNG-only even with a signed-in adapter',async()=>{
  const url='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
  const mixed=structuredClone(pack);
  mixed.items[0].images=[url];
  let calls=0;
  const adapter={losslessImage(src){
    assert.equal(src,url);calls++;
    return {width:1,height:1,blob:new Blob([Buffer.from(src.split(',')[1],'base64')],{type:'image/webp'})};
  }};
  const {get,window,store}=await mount({pack:mixed,versions:[]},{},new Map(),adapter);
  const answer=get('.pp-answer');
  answer.value='Keep this draft';answer.oninput();
  assert.throws(()=>window.PaperPack.parsePack(mixed,true));
  assert.equal(calls,1);
  const saved=JSON.stringify([...store]);
  assert.match(saved,/Keep this draft/);
  assert.doesNotMatch(saved,/image\/(png|webp)/);
  const reopened=await mount({pack,versions:[]},{},store);
  assert.equal(reopened.get('.pp-answer').value,'Keep this draft');
});

test('G11 keeps an earlier on-time receipt visible after marking a later revision',async()=>{
  const last={...returned(),version:2};
  const data={pack,versions:[version(1),version(2)],feedback:[last],
    received:{1:'2026-12-30T15:59:59.999Z',2:'2026-12-30T16:00:00.000Z'}};
  const {get}=await mount(data);
  assert.match(get('.pp-deadline-history').textContent,/V1 still counts as on time.*V2/);
  const notes=get('.pp-sheet').querySelectorAll('.pp-note').map(el=>el.textContent);
  assert.ok(notes.some(s=>/31 Dec.*00:00:00 Shanghai · Late/.test(s)));
  delete data.received[1];
  const {get:again}=await mount(data);
  assert.match(again('.pp-deadline-history').textContent,/complete receipt history/);
});

test('a failed draft save can cancel navigation and sign-out until storage recovers',async()=>{
  const {get,window,localStorage,events}=await mount({pack,versions:[],feedback:[]});
  const save=localStorage.setItem;
  localStorage.setItem=()=>{throw Error('quota');};
  const box=get('.pp-answer');
  box.value='unfinished';box.oninput();
  let asked=0;
  window.confirm=()=>{asked++;return false;};
  assert.equal(window.PaperPack.prepareLeave(),false);
  assert.equal(asked,1);
  assert.equal(box.value,'unfinished');
  localStorage.setItem=save;
  assert.equal(window.PaperPack.prepareLeave(),true);
  assert.equal(asked,1);
  window.PaperPack.stop();
  assert.equal(events.beforeunload,undefined);
});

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
  assert.deepEqual(practice.slice(0,3),[ids[1],1,undefined]);
  assert.equal(practice[3].number,2);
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
  assert.equal(get('.pp-sent-changes').textContent,'Changed since version 1 · Q2');
  assert.equal(get('.pp-returned'),undefined);
  click('.pp-history-feedback');
  assert.equal(get('.pp-submitted-answer').textContent,'second v1');
  assert.equal(get('.pp-revise-question'),undefined);
  events.pagehide();
  assert.equal(get('.pp-teacher-note'),undefined);
});

function homeworkTab(){
  const history={state:{homeworkChapter:2,fromMistakes:false},
    replaceState(entry){this.state=structuredClone(entry);}};
  const crypto={subtle:{digest:async(_,bytes)=>require('node:crypto').createHash('sha256').update(bytes).digest()}};
  return {history,crypto,location:{hash:'#homework'}};
}

test('reload remembers the exact first-draft question without changing another saved answer',async()=>{
  const tab=homeworkTab(),data={pack,versions:[]},store=new Map();
  const first=await mount(data,{},store,null,tab);
  const field=first.get('.pp-answer');
  field.value='private Q1';field.oninput();
  const before=new Map(store);
  const second=await mount(data,{initialQuestion:ids[1]},store,null,tab);
  assert.match(second.get('.pp-heading').textContent,/Question 2 of 2/);
  const reload=await mount(data,{},store,null,tab);
  assert.match(reload.get('.pp-heading').textContent,/Question 2 of 2/);
  assert.equal(reload.get('.pp-answer').value,'');
  assert.deepEqual(store,before);
  assert.equal(tab.history.state.homeworkChapter,2);
  assert.doesNotMatch(JSON.stringify(tab.history.state),/private|9618_|CS-|Week 1/);
  const unrelated=await mount(data,{profile:'CS-TESTUSER'},store,null,tab);
  assert.match(unrelated.get('.pp-heading').textContent,/Question 1 of 2/);
});

test('returned revisions survive a reload but opening Versions and submitting both stop editing',async()=>{
  const tab=homeworkTab(),data={pack,versions:[version(1)],feedback:[returned()]},store=new Map();
  const open=options=>mount(data,options,store,null,tab);
  const one=await open({initialQuestion:ids[1]});
  assert.equal(one.get('.pp-question-select').value,'1');
  const feedback=await open();
  assert.equal(feedback.get('.pp-submitted-answer').textContent,'second v1');
  feedback.click('.pp-revise-question');
  const field=feedback.get('.pp-answer');
  field.value='private revision';field.oninput();
  const editing=structuredClone(tab.history.state);
  assert.doesNotMatch(JSON.stringify(editing),/private|9618_|CS-|Check your units/);
  const reload=await open();
  assert.equal(reload.get('.pp-answer').value,'private revision');
  assert.equal(reload.get('.pp-previous-answer').querySelector('pre').textContent,'second v1');
  assert.equal(data.versions.length,1);
  reload.get('.pp-actions').querySelector('button').onclick();
  reload.get('.pp-feedback-nav').querySelector('button').onclick();
  const versions=await open();
  assert.ok(versions.get('.pp-history'));
  assert.equal(versions.get('.pp-answer'),undefined);
  tab.history.state=editing;
  const active=await open();
  active.click('.primary');
  await active.click('.primary');
  assert.equal(data.versions[1].answers[ids[1]],'private revision');
  tab.history.state=editing;
  const submitted=await open();
  assert.match(submitted.get('.pp-heading').textContent,/Submitted · Version 2/);
  assert.equal(submitted.get('.pp-answer'),undefined);
});

test('explicit navigation, changed papers, conflicting drafts and blocked history take precedence',async()=>{
  const tab=homeworkTab(),data={pack,versions:[version(1)],feedback:[returned()]},store=new Map();
  const one=await mount(data,{initialQuestion:ids[1]},store,null,tab);
  one.click('.pp-revise-question');
  const editing=structuredClone(tab.history.state);
  const field=one.get('.pp-answer');
  field.value='device edit';field.oninput();
  const remote={base:1,current:ids[0],answers:{[ids[0]]:'elsewhere',[ids[1]]:'second v1'},stamp:'2026-12-16T00:00:00Z'};
  const conflict=await mount({...data,accountDraft:remote},{},store,null,{...tab,PaperCompare:{render(){}}});
  assert.equal(conflict.get('.pp-heading').textContent,'Compare drafts');
  assert.equal(conflict.get('.pp-answer'),undefined);
  const other=await mount(data,{initialQuestion:ids[0]},store,null,tab);
  assert.equal(other.get('.pp-question-select').value,'0');
  tab.history.state=editing;
  const rearranged=await mount({...data,pack:{...pack,items:[...pack.items].reverse()}},{},store,null,tab);
  assert.ok(rearranged.get('.pp-history'));
  tab.history.state=editing;
  const malformed=await mount(data,{initialQuestion:'9618_w24_13_q5'},store,null,tab);
  assert.ok(malformed.get('.pp-history'));
  tab.history.replaceState=()=>{throw Error('blocked');};
  const blocked=await mount(data,{initialQuestion:ids[1]},store,null,tab);
  blocked.click('.pp-revise-question');
  assert.equal(blocked.get('.pp-answer').value,'device edit');
});

test('revision handoff resumes the next gap privately and finishing a draft does not send it',async()=>{
  const grade=returned(),signals=[];
  grade.items[ids[0]]={mark:1,comment:'Revisit the units.'};
  const data={pack,versions:[version(1)],feedback:[grade]};
  let exercise;
  const options={practise:(id,v,skill,revision)=>{exercise=revision;},progress:value=>signals.push(value)};
  const one=await mount(data,options);
  one.click('.pp-review-feedback');await one.click('.pp-practise');
  assert.equal(exercise.number,1);
  exercise.onEdit();
  const first=one.get('.pp-answer');
  assert.equal(first.value,'first');
  first.value='New answer';first.oninput();
  one.click('.pp-next-fix');
  assert.equal(one.get('.pp-question-select').value,'1');
  exercise.onEdit();
  assert.equal(one.get('.pp-answer'),undefined);
  assert.equal(signals.at(-1).resume,1);
  assert.doesNotMatch(JSON.stringify(signals),/New answer|Revisit|CS-/);
  const stale=await mount(data,{...options,resume:2},one.store);
  assert.match(stale.get('.pp-fix-summary').textContent,/1 of 2/);
  const two=await mount(data,{...options,resume:1},one.store);
  assert.equal(two.get('.pp-question-select').value,'1');
  two.click('.pp-revise-question');
  const second=two.get('.pp-answer');
  second.value='Changed working';second.oninput();
  assert.equal(signals.at(-1).resume,null);
  const saved=JSON.stringify([...one.store]);
  const final=await mount(data,{...options,resume:1},one.store);
  assert.match(final.get('.pp-change-count').textContent,/2 answers changed/);
  assert.equal(JSON.stringify([...one.store]),saved);
  assert.equal(data.versions.length,1);
  assert.equal(data.versions[0].answers[ids[0]],'first');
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
    assert.deepEqual(chosen.slice(0,3),[ids[1],1,skill]);
    assert.equal(chosen[3].number,2);
    assert.equal(get('.pp-submitted-answer').textContent,'second v1');
    assert.equal(store.size,0);
  }
});

async function returnedPart(id,marks,mark,comment,skill){
  const row={mark,comment,...(skill===undefined?{}:{skill})};
  const data={
    pack:{...pack,items:[{id,marks,images:[png]}]},
    versions:[{...version(1),answers:{[id]:'(c) Calculator display for accuracy'}}],
    feedback:[{...returned(),items:{[id]:row}}]
  };
  const calls=[],recall=[];
  const ui=await mount(data,{practise:(...args)=>calls.push(args),recall:(_,meta)=>recall.push(meta)});
  ui.click('.pp-review-feedback');
  return {...ui,calls,recall,row};
}

test('both BCD applications practise the explanation without changing the submission or Daily',async()=>{
  for(const [id,max,score,part] of [['9618_s25_12_q2',7,1,'Q2(c)'],['9618_w23_12_q3',6,0,'Q3(c)']]){
    const comment=part+' '+score+'/2 — Explain why the digits can be displayed separately.';
    const {get,click,store,calls,recall,row}=await returnedPart(id,max,max-2+score,comment);
    assert.match(get('.ps-lost').querySelector('strong').textContent,/· [01]\/2/);
    assert.match(get('.ps-lost').querySelector('p').textContent,/displayed separately/);
    assert.equal(get('.pp-practise'),undefined);
    const check=get('.pp-bcd');
    assert.equal(check.querySelector('summary').textContent,'Practise '+part+' · BCD applications');
    check.open=true;
    const choices=check.querySelectorAll('button'),result=get('.pp-bcd-response');
    assert.equal(result.textContent,'');
    choices[0].onclick();
    assert.match(result.textContent,/exact whole number.*Try again/);
    choices[2].onclick();
    assert.match(result.textContent,/eight bits.*five/);
    choices[1].onclick();
    assert.match(result.textContent,/Correct.*0010.*0101.*name a device/);
    assert.equal(get('.pp-submitted-answer').textContent,'(c) Calculator display for accuracy');
    click('.pp-revise-question');
    assert.equal(get('.pp-answer').value,'(c) Calculator display for accuracy');
    assert.deepEqual(row,{mark:max-2+score,comment});
    assert.deepEqual(calls,[]);assert.deepEqual(recall,[]);assert.equal(store.size,0);
  }
});

test('invalid submarks stay literal and cannot create a badge, target or generic warm-up',async()=>{
  for(const comment of [
    'Q9(a)(ii) 0/1 — Other question.', 'Q2(c) 0/2 — Too many lost.',
    'Q2(c) 0/1 — Wrong maximum.', 'Q2(c) 1/2\n(c) 1/2', 'Q2(c) 1/2\nQ2(b)(iv) 0/1',
    'Q2(c) 1/2\nQ2(b)(i) 2/1', 'Q2(c) 1/2\nQ2(b)(i) 0/1', 'Q2(c) 1/2\nQ2(b)(i) 0/1 extra'
  ]){
    const {get}=await returnedPart('9618_s25_12_q2',7,6,comment);
    assert.equal(get('.pp-teacher-note').querySelector('p').textContent,comment);
    assert.equal(get('.ps-point'),undefined);assert.equal(get('.pp-bcd'),undefined);
    assert.equal(get('.pp-practise'),undefined);
  }
});

test('an unsupported stated deduction keeps its badge and edit action without a mismatched question',async()=>{
  const {get}=await returnedPart('9618_s23_12_q4',6,5,'Q4(d) 0/1');
  assert.equal(get('.ps-lost').querySelector('span').textContent,'1 mark lost');
  assert.ok(get('.pp-revise-question'));
  assert.equal(get('.pp-practise'),undefined);assert.equal(get('.pp-bcd'),undefined);
});

test('an older untagged return uses its exact deduction locally and preserves an existing skill',async()=>{
  for(const assigned of [undefined,0]){
    const id='9618_s24_13_q1';
    const {get,click,store,calls,recall}=await returnedPart(id,9,8,'Q1(c) 0/1 — Review.',assigned);
    assert.equal(get('.pp-practise').textContent,'Practise · '+(assigned===0?'Binary and decimal prefixes':'Overflow'));
    await click('.pp-practise');
    assert.deepEqual(calls[0].slice(0,3),[id,1,assigned??7]);
    assert.equal(recall.length,assigned===undefined?0:1);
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

test('a protected paper link opens only the latest submitted answer and preserves a separate draft',async()=>{
  const data={pack,versions:[version(1),version(2)],feedback:[returned()]};
  const options={initialQuestion:ids[1]};
  const first=await mount(data,options);
  assert.equal(first.get('.pp-submitted-answer').textContent,'second v2');
  assert.equal(first.get('.pp-answer'),undefined);
  assert.equal(first.get('.pp-teacher-note'),undefined);
  assert.equal(first.get('.pp-question-select'),undefined);
  assert.equal(first.store.size,0);
  first.click('.pp-revise-question');
  const area=first.get('.pp-answer');
  assert.equal(area.value,'second v2');
  area.value='a private edit';area.oninput();
  const before=new Map(first.store);
  const again=await mount(data,options,first.store);
  assert.equal(again.get('.pp-submitted-answer').textContent,'second v2');
  assert.equal(again.get('.pp-answer'),undefined);
  assert.ok(again.get('.pp-outstanding'));
  again.click('.pp-revise-question');
  assert.equal(again.get('.pp-answer').value,'a private edit');
  assert.deepEqual(again.store,before);
  assert.equal(data.versions.length,2);
});

test('protected links match the exact returned question, preserve version navigation and ignore aliases',async()=>{
  const data={pack,versions:[version(1)],feedback:[returned()]};
  const ui=await mount(data,{initialQuestion:ids[0]});
  assert.equal(ui.get('.pp-question-select').value,'0');
  assert.equal(ui.get('.pp-submitted-answer').textContent,'first');
  assert.ok(ui.get('.pp-revise-question'));
  ui.get('.pp-feedback-nav').querySelector('button').onclick();
  assert.ok(ui.get('.pp-history'));
  for(const feedback of [[],[returned()]]){
    const other=await mount({...data,feedback},{initialQuestion:'9618_s24_12_q1'});
    assert.ok(other.get('.pp-history'));
    assert.equal(other.get('.pp-feedback-nav'),undefined);
  }
  const pending=await mount({...data,feedback:[],feedbackUnavailable:true},{initialQuestion:ids[1]});
  pending.get('.pp-feedback-nav').querySelector('button').onclick();
  assert.ok(pending.get('.pp-history'));
  const changing={...data,feedback:[],feedbackUnavailable:true};
  const retry=await mount(changing,{initialQuestion:ids[1]});
  changing.feedback=[returned()];changing.feedbackUnavailable=false;
  await retry.get('.pp-retry').querySelector('button').onclick();
  assert.equal(retry.get('.pp-question-select').value,'1');
  assert.ok(retry.get('.pp-teacher-note'));
});

test('direct question links keep conflict resolution and the submission limit intact',async()=>{
  const options={initialQuestion:ids[1]};
  const fresh=await mount({pack,versions:[]},options);
  assert.match(fresh.get('.pp-heading').textContent,/Question 2 of 2/);
  const field=fresh.get('.pp-answer');
  field.value='local work';field.oninput();
  const before=new Map(fresh.store);
  const conflict=await mount({pack,versions:[version(1)]},options,fresh.store);
  assert.equal(conflict.get('.pp-heading').textContent,'Choose which answers to keep');
  assert.deepEqual(conflict.store,before);
  const versions=Array.from({length:10},(_,i)=>version(i+1));
  for(const feedback of [[],[{...returned(),version:10}]]){
    const ui=await mount({pack,versions,feedback},options);
    assert.equal(ui.get('.pp-submitted-answer').textContent,'second v10');
    assert.equal(ui.get('.pp-revise-question'),undefined);
    assert.equal(ui.get('.pp-answer'),undefined);
    assert.equal(ui.store.size,0);
  }
});
