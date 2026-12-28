'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const modules=['oop-tasks','g12-week','g12-pending','week-one-student','g12-homework'].map(name=>
  readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'));
const settle=()=>new Promise(resolve=>setImmediate(resolve));

async function fixture(store=new Map(),server={versions:[]},code='CS-AAAAAAAA',path='/class/'){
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
  const context=vm.createContext({window,sessionStorage,URL,document:listen,
    location:{href:'https://school.invalid'+path,reload(){server.reload=true;}},
    setTimeout:fn=>{server.timer=fn;return 1;},clearTimeout:()=>{delete server.timer;}});
  for(const src of modules)vm.runInContext(src,context);
  const api=window.G12Homework,app={children:[]};
  const all=host=>host.children.flatMap(el=>[el,...all(el)]);
  const get=name=>all(app).find(el=>el.textContent===name||
    (el.tag==='button'&&el.children.some(child=>child.textContent===name)));
  const find=tag=>all(app).filter(el=>el.tag===tag);
  const edit=text=>{const [input]=find('textarea');input.value=text;input.oninput();};
  api.mount(app,{add,button});
  await settle();
  return {store,server,window,api,get,find,edit,events,code};
}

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
