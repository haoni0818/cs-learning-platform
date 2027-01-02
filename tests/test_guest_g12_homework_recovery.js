'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const modules=['oop-tasks','g12-week','homework-parts','g12-pending','week-one-student','g12-homework'].map(name=>
  readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'));
const settle=()=>new Promise(resolve=>setImmediate(resolve));

const syntheticCode=letter=>'CS-'+letter.repeat(8);
async function fixture(store=new Map(),server={versions:[]},code=syntheticCode('A'),path='/class/',focus){
  const events={};
  const listen={addEventListener:(name,fn)=>events[name]=fn,
    removeEventListener:(name,fn)=>{if(events[name]===fn)delete events[name];}};
  const sessionStorage={getItem:k=>store.get(k)||null,removeItem:k=>store.delete(k),
    setItem:(k,v)=>{if(server.full)throw Error();store.set(k,v);}};
  const add=(parent,tag,cls='',textContent='')=>{
    const element={tag,cls,textContent,children:[],isConnected:true,...listen,
      replaceChildren(){this.children=[];},setAttribute(){},focus(){},classList:{add(){},toggle(){}}};
    parent.children.push(element);return element;
  };
  const button=(host,cls,name,onclick)=>Object.assign(add(host,'button',cls,name),{onclick});
  const client={
    load:async()=>server,
    async submit(version,answers,stamp){
      assert.equal(stamp,server.draft.stamp);
      return {version,answers,received:'2026-12-23T00:00:00Z'};
    },
    async save(version,answers,stamp){
      if(server.offline)throw Error('Offline');
      if(server.expired)throw Error('Please sign in again.');
      if((server.draft?.stamp||null)!==stamp)throw Object.assign(Error(),{code:'conflict'});
      const saved='saved'+(server.writes=(server.writes||0)+1);
      server.draft={answers:{...answers},version,stamp:saved};
      if(server.delay)await server.delay;
      return saved;
    },
  };
  const window={...listen,ClassCloud:{g12:true,code,g12Work:()=>client,
    logout(){this.code=null;}},G12Checks:{mount(){}},confirm:()=>!server.cancel,scrollTo(){}};
  window.crypto={subtle:{async digest(name,bytes){return createHash(name).update(bytes).digest();}}};
  const context=vm.createContext({window,sessionStorage,URL,TextEncoder,document:listen,
    location:{href:'https://school.invalid'+path,reload(){server.reload=true;}},
    setTimeout:fn=>{server.timer=fn;return 1;},clearTimeout:()=>{delete server.timer;}});
  for(const src of modules)vm.runInContext(src,context);
  const api=window.G12Homework,app={children:[]};
  const all=host=>host.children.flatMap(el=>[el,...all(el)]);
  const get=name=>all(app).find(el=>el.textContent===name||
    (el.tag==='button'&&el.children.some(child=>child.textContent===name)));
  const find=tag=>all(app).filter(el=>el.tag===tag);
  const edit=text=>{const [input]=find('textarea');input.value=text;input.oninput();};
  api.mount(app,{add,button,focus});
  await settle();
  return {store,server,window,api,get,find,edit,events,code};
}

test('Continue finds a missing subpart before a later blank and still allows explicit partial submission',async()=>{
  const answers={book:'class Book: pass',log:'class Log: pass',clauses:'(a) A fact.',rules:'',trace:'',program:''};
  const server={versions:[],draft:{answers,version:1,stamp:'draft'}};
  const tab=await fixture(new Map(),server);
  assert.ok(tab.get('Check missing parts · Q3 (b), (c)'));
  assert.equal(tab.get('Submit homework'),undefined);
  tab.get('Continue · Q3').onclick();
  assert.equal(tab.find('textarea')[0].value,answers.clauses);
  Object.assign(answers,{rules:'A rule',trace:'A trace',program:'END'});
  const ready=await fixture(new Map(),server);
  assert.equal(ready.get('Continue · Q3').cls,'primary');
  assert.equal(server.versions.length,0);
  await ready.get('Submit homework').onclick();
  assert.equal(server.versions[0].answers.clauses,'(a) A fact.');
  assert.equal(ready.get('Continue · Q3'),undefined);
});

test('saving a ready Python answer retains the most recent unfinished written question',async()=>{
  const tab=await fixture();
  tab.window.CodeCoach={create:()=>({}),bindEditor(){}};
  for(const [i,text] of [[2,'(a) First'],[3,'(a) Last'],[0,'class Book: pass']]){
    tab.get((i+1)+'. '+tab.window.G12Week.items[i].title).onclick();
    tab.edit(text);
    tab.get('All questions').onclick();
    if(i===0)assert.ok(tab.get('Continue · Q4'));
    await settle();
  }
  const reopened=await fixture(tab.store,tab.server);
  assert.ok(reopened.get('Continue · Q4'));
  assert.equal(tab.server.draft.answers.book,'class Book: pass');
});

test('Only the same tab, site, account, version and saved draft can resume the last unfinished edit',async()=>{
  const tab=await fixture(),{store,server,code,window}=tab;
  for(const i of [2,3]){
    tab.get((i+1)+'. '+window.G12Week.items[i].title).onclick();
    tab.edit('(a) Partial work '+i);
    tab.get('All questions').onclick();
    await settle();
    assert.ok(tab.get('Continue · Q'+(i+1)));
  }
  assert.equal(tab.api.hasPending(code),false);
  assert.equal(store.size,1);
  const metadata=JSON.stringify([...store]);
  for(const secret of [code,'Partial work',window.G12Week.items[3].title])assert.ok(!metadata.includes(secret));
  const same=await fixture(store,server);
  same.get('Continue · Q4').onclick();
  assert.equal(same.find('textarea')[0].value,'(a) Partial work 3');
  const submitted={version:1,answers:server.draft.answers,received:'2026-12-23T00:00:00Z'};
  for(const other of [
    await fixture(new Map(),server),
    await fixture(store,server,syntheticCode('B')),
    await fixture(store,server,code,'/another/'),
    await fixture(store,{versions:[],draft:{...server.draft,stamp:'newer'}}),
    await fixture(store,{versions:[submitted],draft:{...server.draft,version:2}})
  ])assert.ok(other.get('Continue · Q3'));
  assert.equal(server.writes,2);
  assert.deepEqual(server.versions,[]);
  tab.api.clearPending(code);
  assert.equal(store.size,0);
});

test('A returned question still opens directly even when another answer is incomplete',async()=>{
  const answers={book:'A',log:'B',clauses:'(a) A',rules:'R',trace:'T',program:'END'};
  const feedback={marks:{book:5,log:5,clauses:5,rules:4,trace:5,program:5},comment:'Check the rule.'};
  const server={versions:[{version:1,answers,feedback,received:'2026-12-23T00:00:00Z'}]};
  const tab=await fixture(new Map(),server,undefined,undefined,{version:1,id:'rules',book:true});
  assert.equal(tab.find('h1')[0].textContent,tab.window.G12Week.items[3].title);
  assert.equal(server.writes,undefined);
});

test('G12 history uses the same Shanghai deadline as the teacher and does not treat a saved draft as delivered',async()=>{
  const {window}=await fixture();
  const answers=Object.fromEntries(window.G12Week.items.map(q=>[q.id,'One']));
  const versions=['2026-12-30T15:59:59.999Z','2026-12-30T16:00:00.000Z'].map((received,i)=>
    ({version:i+1,answers,received}));
  const server={versions,draft:{answers,version:3,stamp:'other'}};
  const app=await fixture(new Map(),server);
  assert.ok(app.get('V1 still counts as on time. V2 is a later revision.'));
  assert.ok(app.get('Your edits will become V3 only after you submit again.'));
  assert.match(app.find('summary').at(-1).textContent,/23:59:59 Shanghai · On time/);
  assert.match(app.find('summary').at(-2).textContent,/00:00:00 Shanghai · Late/);
  assert.equal(server.writes,undefined);
  const ctx={window:{}};
  vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/week-one-receipts.js','utf8'),ctx);
  for(const course of ['g11','g12']){
    const summary=ctx.window.WeekOneReceipts.summary(course,[{code:'fixture',versions}]);
    assert.match(summary.onTime[0],/V1 .*Later revision V2/);
    assert.match(window.WeekOneStudent.notice(course,versions),/V1 still counts as on time.*V2/);
    assert.equal(window.WeekOneStudent.notice(course,[]),'');
  }
});

test('interruption before autosave stores only touched answers, isolated by account and site',async()=>{
  const first=await fixture();
  first.get('3. '+first.window.G12Week.items[2].title).onclick();
  first.edit('An unsent clause.');
  const {server,store,code}=first;
  assert.equal(server.writes,undefined);
  assert.deepEqual(JSON.parse([...store.values()][0]),{version:1,stamp:null,
    last:'clauses',edits:{clauses:'An unsent clause.'}});
  const other=await fixture(store,server,'CS-BBBBBBBB');
  assert.equal(other.api.hasPending(code),false);
  assert.equal(other.get('Recover your draft'),undefined);
  const separate=await fixture(store,server,code,'/another/');
  assert.equal(separate.api.hasPending(code),false);
  const resumed=await fixture(store,server);
  assert.ok(resumed.get('Recover your draft'));
  assert.equal(server.writes,undefined);
  resumed.get('Restore answer').onclick();
  await settle();
  assert.equal(resumed.find('textarea')[0].value,'An unsent clause.');
  assert.equal(server.writes,1);
  assert.equal(store.size,0);
  assert.deepEqual(server.versions,[]);
});

test('a second edit during a save stays protected until the matching response',async()=>{
  const {server,window,edit,get,store}=await fixture();
  get('3. '+window.G12Week.items[2].title).onclick();
  let first,second;
  server.delay=new Promise(resolve=>first=resolve);
  edit('One');server.timer();
  edit('Two');
  assert.equal(JSON.parse([...store.values()][0]).edits.clauses,'Two');
  server.delay=new Promise(resolve=>second=resolve);
  first();await settle();
  const next=JSON.parse([...store.values()][0]);
  assert.equal(next.stamp,'saved1');
  assert.equal(next.edits.clauses,'Two');
  second();await settle();
  assert.equal(store.size,0);
  assert.equal(server.draft.answers.clauses,'Two');
});

test('a concurrent save requires comparison and explicit selection, preserving other edits',async()=>{
  const {server,window,edit,get,find,store}=await fixture();
  get('3. '+window.G12Week.items[2].title).onclick();
  edit('My clause');
  const answers=Object.fromEntries(window.G12Week.items.map(q=>[q.id,'Remote '+q.id]));
  server.draft={answers,version:1,stamp:'other'};
  await server.timer();
  await get('Compare answers').onclick();
  const save=get('Save selected edits');
  assert.equal(save.disabled,true);
  assert.ok(get('Remote clauses'));
  assert.ok(get('My clause'));
  const [choice]=find('input');
  choice.checked=true;choice.onchange();
  server.cancel=true;save.onclick();
  assert.equal(server.writes,undefined);
  server.cancel=false;save.onclick();await settle();
  assert.deepEqual(server.draft.answers,{...answers,clauses:'My clause'});
  assert.equal(server.writes,1);
  assert.equal(store.size,0);
});

test('a lost receipt or draft response never turns an acknowledged answer into a new edit',async()=>{
  const {server,window,edit,get,store}=await fixture();
  get('3. '+window.G12Week.items[2].title).onclick();
  edit('One');
  const saved=new Map(store);
  const answers=Object.fromEntries(window.G12Week.items.map(q=>[q.id,'One']));
  server.draft={version:1,stamp:'s1',answers};
  await fixture(store,server);
  assert.equal(store.size,0);
  delete server.draft;
  server.versions=[{answers,version:1,received:'2026-12-23T00:00:00Z'}];
  const reopened=await fixture(saved,server);
  assert.equal(saved.size,0);
  assert.equal(server.writes,undefined);
  assert.equal(reopened.get('Compare your answers'),undefined);
});

test('offline edits can be kept in this tab or explicitly discarded, including sign-out',async()=>{
  const {store,server,api,get,window,edit,events,code}=await fixture();
  server.offline=true;server.cancel=true;
  get('3. '+window.G12Week.items[2].title).onclick();
  edit('Waiting');
  assert.equal(await api.prepareLeave(),false);
  assert.equal(await api.prepareLeave(true),true);
  assert.equal(api.hasPending(code),true);
  server.cancel=false;
  assert.equal(await api.prepareLeave(),true);
  api.stop();
  let warned=false;
  events.beforeunload({preventDefault(){warned=true;}});
  assert.ok(warned);
  const tab=await fixture(store,server);
  server.cancel=true;tab.get('Discard tab edits').onclick();assert.equal(store.size,1);
  server.cancel=false;tab.get('Discard tab edits').onclick();assert.equal(store.size,0);
  tab.get('3. '+window.G12Week.items[2].title).onclick();
  tab.edit('Another edit');assert.equal(store.size,1);
  tab.api.clearPending(code);
  assert.equal(store.size,0);
});

test('reauthentication retains the same account copy and quota failure warns before leaving',async()=>{
  const {store,server,window,edit,get}=await fixture();
  server.expired=true;
  get('3. '+window.G12Week.items[2].title).onclick();
  edit('First');await server.timer();
  get('Sign in again').onclick();
  assert.equal(store.size,1);
  assert.equal(server.reload,true);
  const tab=await fixture(store,server);
  assert.ok(tab.get('Recover your draft'));
  tab.get('Discard tab edits').onclick();
  tab.get('3. '+window.G12Week.items[2].title).onclick();
  server.full=true;server.cancel=true;
  tab.edit('Only in memory');
  assert.equal(store.size,0);
  assert.equal(await tab.api.prepareLeave(),false);
});
