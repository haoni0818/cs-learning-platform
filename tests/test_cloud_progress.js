'use strict';

// Exercise the signed-in adapter with synthetic tab storage and a compare-and-set
// server. No real account, browser key or network access is involved.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const modules = ['week-one','recall','clean-profile','cloud-progress'].map(name =>
  readFileSync(path.join(__dirname, '../deploy/vercel/'+name+'.js'), 'utf8'));
const stalled = () => new Promise(() => {});
const settle = () => new Promise(resolve => setImmediate(resolve));

async function open(server, storage=new Map(), code='student') {
  const app = {inert:false}, events = {};
  const document = {
    querySelector:() => app, addEventListener:(type,fn) => { events[type]=fn; },
  };
  const sessionStorage = {
    getItem:key => storage.get(key) ?? null,
    setItem:(key,value) => storage.set(key,value), removeItem:key => storage.delete(key),
  };
  const api = {
    code, resume:() => code, logout(){ this.code=null; },
    snapshot:async () => server.head ? {...server.head} : null,
    async commit(previous,payload,receipt) {
      if (server.pause==='before') return stalled();
      if (previous?.stamp!==server.head?.stamp) throw Error('Changed');
      const revision = (previous?.revision||0)+1, version = (previous?.version||0)+Number(!!receipt);
      if (receipt) assert.equal(receipt.version,version);
      server.head = {payload,revision,version,stamp:String(revision)};
      if (server.pause==='after') return stalled();
      return {...server.head};
    },
  };
  const window = {ClassCloud:api,StudentLogin:{mount(ctx){ app.controls=ctx; },status(){}},addEventListener(){}};
  const location = {href:'https://example.invalid/',reload(){ app.reloaded=true; }};
  const context = vm.createContext({window,document,sessionStorage,URL,location,
    setTimeout(){},clearTimeout(){}});
  for (const src of modules) vm.runInContext(src,context);
  const account = await window.CloudProgress.open({});
  return {account,app,api,window,storage,visible:events.visibilitychange};
}

test('explicit sign-out confirms pending G12 answers and cleans only the active account', async () => {
  const tab=await open({},new Map(),'student-a');
  const events=[];
  tab.window.G12Homework={active:true,
    prepareLeave:async signOut=>{assert.equal(signOut,true);return true;},
    hasPending:code=>code==='student-a',stop:()=>events.push('stop'),
    clearPending:code=>events.push(code)};
  tab.window.confirm=()=>false;
  await tab.app.controls.logout();
  assert.equal(tab.api.code,'student-a');
  assert.deepEqual(events,[]);
  tab.window.confirm=()=>true;
  await tab.app.controls.logout();
  assert.deepEqual(events,['stop','student-a']);
  assert.equal(tab.api.code,null);
  assert.equal(tab.app.reloaded,true);
});

test('a card rated while the daily check-in reply was in flight survives reload', async () => {
  const server = {pause:'after'};
  const tab = await open(server);
  const state = {days:[100]};
  tab.account.save(state);
  void tab.account.flush();
  assert.equal(server.head.revision,1);
  tab.window.GuestCards.record(state,0,100,false);
  tab.account.save(state);
  delete server.pause;
  const next = await open(server,tab.storage);
  await next.account.flush();
  const copy = JSON.parse(server.head.payload);
  assert.deepEqual(copy.days,[100]);
  assert.equal(copy.cards[0],false);
  assert.equal(server.head.revision,2);
  assert.equal(tab.storage.size,0);
  assert.equal(next.app.inert,false);
});

test('reload after the first imported homework receipt resumes at the second version', async () => {
  const server = {pause:'after'};
  const tab = await open(server);
  const {items,id} = tab.window.WeekOne;
  const answers = Object.fromEntries(items.map(q => [q.id,q.answer]));
  const versions = [1,2].map(version => ({
    version,submitted:new Date(version*1000).toISOString(),answers,
  }));
  tab.account.save({homework:{id,versions}});
  void tab.account.flush();
  assert.equal(server.head.version,1);
  delete server.pause;
  const next = await open(server,tab.storage);
  await next.account.flush();
  assert.equal(next.account.received(),2);
  assert.equal(server.head.revision,2);
  assert.deepEqual(JSON.parse(server.head.payload).homework.versions,versions);
});

test('a different payload at the expected revision cannot be mistaken for our write', async () => {
  const server = {pause:'before'};
  const tab = await open(server);
  tab.account.save({days:[100]});
  void tab.account.flush();
  tab.account.save({days:[100,101]});
  delete server.pause;
  const other = await open(server);
  other.account.save({days:[99]});
  await other.account.flush();
  const next = await open(server,tab.storage);
  assert.equal(next.app.inert,true);
  assert.equal(next.account.save({days:[]}),false);
  assert.deepEqual(JSON.parse(server.head.payload).days,[99]);
  assert.deepEqual(JSON.parse(next.account.read()).days,[100,101]);
});

test('returning to an idle tab adopts the new revision, while an open lesson is protected', async () => {
  const server = {};
  const a = await open(server), b = await open(server), lesson = await open(server);
  let shown;
  b.account.onRefresh(() => { shown=JSON.parse(b.account.read()).days;return true; });
  lesson.account.onRefresh(() => false);
  a.account.save({days:[200]});
  await a.account.flush();
  b.visible();lesson.visible();
  await settle();
  assert.deepEqual(shown,[200]);
  assert.equal(lesson.account.read(),null);
  assert.equal(lesson.app.inert,true);
  b.account.save({days:[200,201]});
  await b.account.flush();
  assert.equal(server.head.revision,2);
});

test('a foreground read cannot erase a new local edit made during its request', async () => {
  const server = {};
  const tab = await open(server);
  let respond;
  tab.api.snapshot = () => new Promise(resolve => { respond=resolve; });
  tab.account.onRefresh(() => true);
  tab.visible();
  tab.account.save({days:[203]});
  respond({payload:'{"days":[204]}',revision:1,version:0,stamp:'1'});
  await settle();
  assert.deepEqual(JSON.parse(tab.account.read()).days,[203]);
  assert.equal(tab.storage.size,1);
});

test('expired sessions recover pending progress only on the same signed-in account', async () => {
  const server = {};
  const tab = await open(server);
  tab.api.commit = async () => { throw Error('Please sign in again.'); };
  tab.account.save({days:[205]});
  await assert.rejects(tab.account.flush(),/sign in again/);
  assert.equal(tab.app.hidden,true);
  assert.equal(tab.app.reloaded,undefined);
  tab.app.controls.retry();
  assert.equal(tab.app.reloaded,true);
  assert.equal(tab.api.code,null);
  const other = await open({},tab.storage,'another');
  assert.equal(other.account.read(),null);
  const next = await open(server,tab.storage);
  await next.account.flush();
  assert.deepEqual(JSON.parse(server.head.payload).days,[205]);
  assert.equal(tab.storage.size,0);
});
