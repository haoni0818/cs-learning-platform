'use strict';

// Exercise the signed-in adapter with synthetic tab storage and a compare-and-set
// server. No real account, browser key or network access is involved.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const modules = ['week-one','recall','chapter-round','clean-profile','goal-sync','cloud-progress'].map(name =>
  readFileSync(path.join(__dirname, '../deploy/vercel/'+name+'.js'), 'utf8'));
const stalled = () => new Promise(() => {});
const settle = () => new Promise(resolve => setImmediate(resolve));

async function signIn({candidates=[],progress=200,pending=false,course='g11'}={}){
  const storage=new Map(),calls=[],ui={open:true},code='CS-AAAAAAAA';
  if(pending)storage.set('cs-pending:/:'+code,'pending');
  let release;
  const gate=new Promise(done=>{release=done;});
  const window={StudentLogin:{mount(options){ui.login=options.login;},status(){}},addEventListener(){},
    ProfileImport:{async choose(){ui.offered=true;return null;}}};
  const context=vm.createContext({window,URL,AbortController,setTimeout,clearTimeout,
    document:{querySelector:()=>ui,getElementById:()=>ui,addEventListener(){}},
    location:{href:'https://example.invalid/',reload(){ui.reload=true;}},
    sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    async fetch(url,options){
      const reply=(doc,status=200)=>({ok:status===200,status,json:async()=>doc});
      if(url.includes('signInWithPassword'))return reply({localId:'fixture',idToken:'test',refreshToken:'test-refresh'});
      if(url.startsWith('https://securetoken.googleapis.com/'))return reply({
        user_id:'fixture',id_token:'test',refresh_token:'next-refresh',expires_in:'3600'
      });
      assert.equal(options.headers.Authorization,'Bearer test');
      const path=url.split('/documents').at(-1);
      if(path==='/members/fixture?mask.fieldPaths=role&mask.fieldPaths=code&mask.fieldPaths=course&mask.fieldPaths=preview')return reply({fields:{role:{stringValue:'student'},
        course:{stringValue:course},code:{stringValue:code}}});
      calls.push(path);
      if(path==='/studentPreferences/fixture')return reply({});
      if(path==='/progress/fixture?mask.fieldPaths=revision'){
        await gate;
        return reply({fields:{revision:{integerValue:'1'}}},progress);
      }
      assert.equal(path,'/progress/fixture');
      return reply({},403);
    }});
  for(const name of ['cloud','student-password','cloud-progress'])
    vm.runInContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),context);
  const open=()=>window.CloudProgress.open({candidates:()=>candidates});
  await open();
  return {open,ui,calls,release,login:()=>ui.login(code,'fixture')};
}

test('login skips progress until reload without an eligible guest import and still checks access on reload',async()=>{
  for(const options of [{},{pending:true,candidates:[{}]},{course:'g12',candidates:[{state:{homework:{}}}]}]){
    const tab=await signIn(options);
    await tab.login();
    assert.deepEqual(tab.calls,['/studentPreferences/fixture']);
    assert.ok(tab.ui.reload&&!tab.ui.offered);
    await assert.rejects(tab.open(),{status:403});
    assert.equal(tab.calls.at(-1),'/progress/fixture');
  }
});

test('the import check overlaps preferences, reads only revision and fails closed',async()=>{
  const candidates=[{state:{days:[1],tries:{},cards:{}}}];
  for(const progress of [200,403]){
    const tab=await signIn({candidates,progress}),login=tab.login();
    await settle();
    assert.deepEqual(tab.calls,['/progress/fixture?mask.fieldPaths=revision','/studentPreferences/fixture']);
    tab.release();
    if(progress===403)await assert.rejects(login,/Unable to open/);
    else await login;
    assert.equal(!!tab.ui.reload,progress===200);
    assert.ok(!tab.ui.offered);
  }
});

async function open(server, storage=new Map(), code='student', setup={}) {
  const app = {inert:false}, events = {};
  const document = {
    body:{replaceChildren(){app.cleared=true;}},
    querySelector:() => app, addEventListener:(type,fn) => { events[type]=fn; },
  };
  const sessionStorage = {
    getItem:key => storage.get(key) ?? null,
    setItem:(key,value) => storage.set(key,value), removeItem:key => storage.delete(key),
  };
  const api = {
    code, resume:() => code, logout(){ this.code=null; },
    async writeGoals(...values){
      if(!server.head)throw Error('Missing progress');
      (server.reports??=[]).push(values);
      if(server.reportOffline)throw Error('Unavailable');
    },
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
    ...setup.api,
  };
  const window = {ClassCloud:api,StudentLogin:{mount(ctx){ app.controls=ctx; },status(){},retryConnection:setup.retry},
    addEventListener(type,fn){events[type]=fn;}};
  const location = {href:'https://example.invalid/',reload(){ app.reloaded=true; }};
  const context = vm.createContext({window,document,sessionStorage,URL,location,
    setTimeout(){},clearTimeout(){}});
  for (const src of modules) vm.runInContext(src,context);
  const account = await window.CloudProgress.open({candidates:()=>[]});
  return {account,app,api,window,storage,events,visible:events.visibilitychange};
}

test('a checked chapter answer syncs immediately without question text, responses or Daily credit',async()=>{
  const server={},tab=await open(server);
  const first={items:[{skill:1,variant:2,key:'private prompt'},{skill:2,variant:1}],
    results:[false],feedback:true,answer:'private response'};
  const state={chapterChecks:{1:{seq:1,first},2:{seq:1,first:{...first,results:['true']}},
    21:{seq:2,first},name:'private label'}};
  tab.account.save(state);
  await settle(); // no manual flush and no debounce timer in this harness
  assert.ok(server.head);
  assert.doesNotMatch(server.head.payload,/private/);
  const another=await open(server);
  const restored=JSON.parse(another.account.read());
  assert.deepEqual(restored.chapterChecks,{1:{seq:1,first:{
    items:[{skill:1,variant:2},{skill:2,variant:1}],results:[false],feedback:true}}});
  assert.deepEqual(restored.days,[]);
  assert.deepEqual(restored.tries,{});
  assert.equal(server.reports,undefined);
});

test('only explicit consent on an eligible host enables a remembered student login',async()=>{
  for(const [canRemember,remember,expected] of [[true,undefined,false],[true,true,true],[true,'true',false],[false,true,false]]){
    const calls=[];
    const {app}=await open({},new Map(),null,{api:{
      canRemember,async restore(role){assert.equal(role,'student');return '';},
      async studentLogin(code){this.code=code;},persist(flag){calls.push(flag);}
    }});
    assert.equal(app.controls.canRemember,canRemember);
    app.open=true;
    await app.controls.login('fixture','test-password',remember);
    assert.deepEqual(calls,[expected]);
    assert.equal(app.reloaded,true);
  }
});

test('restore and snapshot retry in place without clearing a pending tab or offering a new import',async()=>{
  const payload=JSON.stringify({days:[202]}),key='cs-pending:/:student';
  const initial=JSON.stringify({revision:0,payload});
  const storage=new Map([[key,initial]]),server={};
  let restores=0,reads=0,retries=0;
  const result=await open(server,storage,'student',{api:{
    remembered:true,
    async restore(role){
      assert.equal(role,'student');
      if(++restores===1)throw TypeError('Offline');
      return this.code;
    },
    async snapshot(){
      if(++reads===1)throw Object.assign(Error('Unavailable'),{status:503});
      return null;
    },
    logout(){assert.fail('must not sign out on a connection error');}
  },retry:async signOut=>{
    assert.equal(typeof signOut,'function');
    assert.equal(storage.get(key),initial);
    retries++;
    return true;
  }});
  assert.equal(retries,2);
  assert.equal(result.app.controls.remembered,true);
  assert.equal(result.app.controls.login,undefined);
  await result.account.flush();
  assert.deepEqual(JSON.parse(server.head.payload).days,[202]);
  assert.equal(storage.size,0);
});

test('an external student sign-out clears the view and retains unsynced work only for that account',async()=>{
  const tab=await open({});
  tab.account.save({days:[203]});
  const ended=tab.events['cs-session-ended'];
  ended({detail:{role:'teacher'}});
  assert.equal(tab.app.cleared,undefined);
  tab.api.code=null;
  ended({detail:{role:'student'}});
  assert.ok(tab.app.cleared&&tab.app.reloaded);
  assert.equal(tab.account.save({days:[204]}),false);
  assert.equal((await open({},tab.storage,'another')).account.read(),null);
  const resumed=await open({},tab.storage);
  await resumed.account.flush();
  assert.deepEqual(JSON.parse(resumed.account.read()).days,[203]);
});

test('report only new signed-in goals after confirmed progress, never an imported goal or a raw answer',async()=>{
  const server={},storage=new Map(),today=Math.floor((Date.now()+28800000)/86400000);
  const initial={days:[today],cards:{},passed:{},tries:{},sessions:{}};
  storage.set('cs-pending:/:student',JSON.stringify({revision:0,payload:JSON.stringify(initial)}));
  const {account}=await open(server,storage);
  await account.flush();
  assert.equal(server.reports,undefined);
  const state=JSON.parse(account.read());
  state.cards={0:false};state.cardReviews={0:{day:today,due:today+1,stage:0}};
  state.goalCards={[today]:0};
  account.save(state);
  assert.equal(server.reports,undefined);
  await account.flush();await settle();
  assert.deepEqual(server.reports,[[today,false,true]]);
  state.tries={0:1};
  account.save(state);await account.flush();await settle();
  assert.equal(server.reports.length,1);
  assert.equal(storage.size,0);
});

test('a failed check-in can retry after a tab reload without rewriting the lesson',async()=>{
  const server={reportOffline:true},storage=new Map(),today=Math.floor((Date.now()+28800000)/86400000);
  const {account}=await open(server,storage);
  account.save({days:[today],cards:{},tries:{},sessions:{},passed:{}});
  await account.flush();await settle();
  const copy={...server.head};
  assert.deepEqual(server.reports,[[today,true,false]]);
  assert.equal(storage.size,1);
  assert.deepEqual(JSON.parse([...storage.values()][0]),{day:today,flags:1});
  server.reportOffline=false;
  await open(server,storage);
  await settle();
  assert.deepEqual(server.reports,[[today,true,false],[today,true,false]]);
  assert.deepEqual(server.head,copy);
  assert.equal(storage.size,0);
});

test('a reloaded tab can refresh and leave after another device finished its pending Daily round',async()=>{
  const server={},storage=new Map(),today=Math.floor((Date.now()+28800000)/86400000);
  const attempts=[],setup={api:{async writeSteps(...args){attempts.push(args);throw Error('offline');}}};
  const first=await open(server,storage,'student',setup);
  first.account.save({sessions:{daily:{day:today,ids:[0,1,2],pos:1,results:[true]}}});
  await first.account.flush();await settle();
  assert.deepEqual(attempts,[[today,1,3]]);
  assert.equal(first.window.GoalSync.pending(),true);
  const other=await open(server);
  other.account.save({days:[today]});
  await other.account.flush();await settle();
  const resumed=await open(server,storage,'student',setup);
  assert.equal(resumed.window.GoalSync.pending(),false);
  assert.equal(storage.size,0);
  assert.deepEqual(server.reports,[[today,true,false]]);
  assert.equal(attempts.length,1);
  resumed.events.beforeunload({preventDefault(){assert.fail('should not warn about an obsolete count');}});
  other.account.save({days:[today],tries:{0:2}});
  await other.account.flush();
  resumed.account.onRefresh(()=>true);
  resumed.visible();await settle();
  assert.equal(JSON.parse(resumed.account.read()).tries[0],2);
});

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

test('a damaged earlier send cannot erase a newer draft or replay an empty profile', async () => {
  const key='cs-pending:/:student';
  const {id,items}=(await open({})).window.WeekOne;
  const current=items[0].id;
  const draft={base:0,answers:{[current]:'307'},current,reviewing:false,updated:'2026-12-28T08:00:00.000Z'};
  const payload=JSON.stringify({days:[100,101],homework:{id,versions:[],draft},privateNote:'omit-this'});
  for(const sent of ['{broken',null,42,{},[],'null','[]','true','42','"text"','{}',
      '{"unknown":1}','{"days":"bad"}','{"days":[],"homework":{}}']){
    const server={head:{revision:3,version:0,stamp:'3',payload:'{"days":[100]}'}};
    const storage=new Map([[key,JSON.stringify({revision:3,payload,sent})]]);
    const {account,app}=await open(server,storage);
    assert.equal(app.inert,false);
    assert.equal(JSON.parse(account.read()).homework.draft.answers[current],'307');
    await account.flush();
    assert.equal(server.head.revision,4);
    assert.equal(server.head.version,0);
    assert.deepEqual(JSON.parse(server.head.payload).days,[100,101]);
    assert.equal(JSON.parse(server.head.payload).homework.draft.answers[current],'307');
    assert.doesNotMatch(server.head.payload,/omit-this/);
    assert.equal(storage.has(key),false);
  }
});

test('reload keeps the latest copy until confirmed and replays only a valid earlier send', async () => {
  for(const sent of ['{broken','{"days":[100]}']){
    const key='cs-pending:/:student',payload='{"days":[100,101]}';
    const server={pause:'before'},storage=new Map([[key,JSON.stringify({revision:0,payload,sent})]]);
    const tab=await open(server,storage);
    assert.deepEqual(JSON.parse(tab.account.read()).days,[100,101]);
    assert.ok(storage.has(key));
    delete server.pause;
    const resumed=await open(server,storage);
    await resumed.account.flush();
    assert.equal(server.head.revision,sent==='{broken'?1:2);
    assert.deepEqual(JSON.parse(server.head.payload).days,[100,101]);
    assert.equal(storage.has(key),false);
  }
});

test('without valid acknowledgement evidence, a newer cloud revision protects both copies', async () => {
  const key='cs-pending:/:student',payload='{"days":[100,101]}';
  for(const sent of ['{broken','null','[]','{"days":[98]}']){
    const head={revision:4,version:0,stamp:'4',payload:'{"days":[99]}'};
    const server={head},storage=new Map([[key,JSON.stringify({revision:3,payload,sent})]]);
    const {account,app}=await open(server,storage);
    assert.equal(app.inert,true);
    assert.equal(account.save({days:[102]}),false);
    await assert.rejects(account.flush(),/Cannot sync/);
    assert.deepEqual(JSON.parse(account.read()).days,[100,101]);
    assert.equal(JSON.parse(storage.get(key)).payload,payload);
    assert.equal(server.head,head);
  }
});

test('a malformed latest copy never promotes an older send over the server', async () => {
  for(const payload of ['{broken','[]','null','"text"','{}','false',42,null,
      '{"unknown":1}','{"days":"bad"}','{"days":[],"homework":{}}']){
    const head={revision:3,version:0,stamp:'3',payload:'{"days":[99]}'},server={head};
    const storage=new Map([['cs-pending:/:student',JSON.stringify({revision:3,payload,sent:'{"days":[100]}'})]]);
    const {account}=await open(server,storage);
    await account.flush();
    assert.deepEqual(JSON.parse(account.read()).days,[99]);
    assert.equal(server.head,head);
    assert.equal(storage.size,0);
  }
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

const nextBankRound={day:20816,ids:[1,356,2],pos:1,item:1,results:[true],cards:false,
  variants:{356:1},weeklySkill:356};
test('an older tab cannot adopt a new stamp and write back a filtered Daily or flashcard',async()=>{
  for(const progress of [{sessions:{daily:nextBankRound}},
    {cards:{880:true},goalCards:{20814:880,20815:880},cardReviews:{880:{stage:2,day:20815,due:20818}}},
    {recent:{0:100}},{marks:[{kind:'practice',id:356,index:2}]},
    {chapterChecks:{19:{seq:1,first:{items:[{skill:356,variant:2}],results:[]}}}}]){
    const server={head:{revision:1,version:0,stamp:'1',payload:'{"days":[]}' }},tab=await open(server);
    const before=tab.account.read();
    tab.account.onRefresh(()=>assert.fail('must not render a filtered version'));
    const payload=JSON.stringify({days:[],...progress});
    server.head={revision:4,version:0,stamp:'4',payload};
    tab.visible();await settle();
    assert.equal(tab.app.inert,true);
    assert.equal(tab.account.read(),before);
    assert.equal(tab.account.save({days:[]}),false);
    await assert.rejects(tab.account.flush(),/Cannot sync/);
    assert.equal(server.head.payload,payload);
    await tab.app.controls.retry();
    assert.equal(tab.app.reloaded,true);
    await assert.rejects(open(server),{code:'bank-update'});
    assert.equal(server.head.revision,4);
  }
});

test('a rollback leaves the pending and in-flight snapshots byte-for-byte intact for a current tab',async()=>{
  const key='cs-pending:/:student',old='{"days":[]}',next=JSON.stringify({days:[],sessions:{daily:nextBankRound}});
  for(const [remote,payload,sent] of [[old,next],[old,old,next],[next,old]]){
    const server={head:{revision:3,version:0,stamp:'3',payload:remote}};
    const bytes=JSON.stringify({revision:3,payload,sent}),storage=new Map([[key,bytes]]);
    await assert.rejects(open(server,storage),{code:'bank-update'});
    assert.equal(storage.get(key),bytes);
    assert.equal(server.head.revision,3);
    assert.equal(server.head.payload,remote);
    assert.equal(server.reports,undefined);
  }
});

test('the bank guard distinguishes cards, numeric skills and homework IDs and ignores unrelated data',async()=>{
  const tab=await open({});
  const needs=tab.window.GuestRecall.needsBank;
  const round={...nextBankRound,ids:[0,1,2],variants:{1:0},weeklySkill:1};
  assert.equal(needs({days:[],sessions:{daily:round},cards:{0:false},recent:{1:0},
    tries:{bonus:4,'00356':2},marks:[{kind:'warmup',id:6,index:1}]}),false);
  assert.equal(needs({days:[],sessions:{'cards-1':{...round,cards:true,ids:[10,11,12,13]}}}),false);
  assert.equal(needs({days:[],sessions:{daily:{...round,ids:[0,'week-one',2]}}}),false);
  assert.equal(needs({days:[],sessions:{daily:{...round,variants:{2:100}}}}),true);
  assert.equal(needs({days:[12],logs:{12:[{id:356,index:0,correct:false}]}}),true);
  assert.equal(needs({days:[],skillMisses:{356:[{index:0,corrected:false}]}}),true);
});

const shanghaiDay=()=>Math.floor((Date.now()+28800000)/86400000);
async function bothDevices(seed={}){
  const d=shanghaiDay(),server={};
  const first=await open(server);
  first.account.save({days:[d-1],sessions:{daily:{day:d,ids:[1,2,3],results:[],item:0,pos:0,cards:false}},...seed});
  await first.account.flush();
  async function device(slot,storage=new Map()){
    const reports=[];
    const tab=await open(server,storage,'student',{api:{
      async writeGoals(...args){reports.push(['goal',...args]);},
      async writeSteps(...args){reports.push(['step',...args]);}
    }});
    const state=JSON.parse(tab.account.read());
    tab.account.onOtherGoal(apply=>apply(state,slot));
    tab.account.onRefresh(()=>false);
    return {...tab,state,reports};
  }
  const daily=await device('daily'),card=await device('cardGoal');
  function answer(tab=daily,right=true){
    const run=tab.state.sessions.daily;
    run.results=[right];run.hintUsed=false;
    tab.state.tries[1]=1;
    tab.state.recent[1]=0;
    tab.account.save(tab.state);
  }
  async function rate(tab=card){
    const state=tab.state;
    state.cards[0]=false;
    state.cardReviews[0]={day:d,stage:0,due:d+1};
    state.goalCards={[d]:0};
    state.cardMisses={0:true};
    state.cardConfidence={sure:[1,0]};
    tab.account.save(state);
    await tab.account.flush();await settle();
  }
  return {server,d,daily,card,device,answer,rate};
}

test('a live Daily answer and an independently rated card survive a stale revision in either order',async()=>{
  for(const cardFirst of [false,true]){
    const {server,d,daily,card,answer,rate}=await bothDevices();
    const active=daily.state.sessions.daily;
    if(cardFirst)await rate();
    answer();await daily.account.flush();
    if(!cardFirst)await rate();
    await settle();
    const final=JSON.parse(server.head.payload),last=cardFirst?daily:card;
    assert.equal(daily.state.sessions.daily,active);
    assert.equal(last.state.goalCards[d],0);
    assert.deepEqual([...last.state.sessions.daily.results],[true]);
    assert.deepEqual(final.sessions.daily.results,[true]);
    assert.equal(final.cardMisses[0],true);
    assert.deepEqual(final.cardConfidence,{sure:[1,0]});
    assert.deepEqual(daily.reports,[['step',d,1,3]]);
    assert.deepEqual(card.reports,[['goal',d,false,true]]);
    assert.equal(last.storage.size,0);
    assert.equal(last.app.inert,false);
    assert.equal(server.head.revision,3);
    assert.equal(server.head.version,0);
  }
});

test('a visible lesson keeps its live prompt on a card update without reporting the other device',async()=>{
  const {server,d,daily,answer,rate}=await bothDevices();
  const active=daily.state.sessions.daily;
  await rate();
  daily.visible();await settle();
  assert.equal(daily.app.inert,false);
  assert.equal(daily.state.sessions.daily,active);
  assert.equal(daily.state.goalCards[d],0);
  assert.deepEqual(daily.reports,[]);
  assert.equal(server.head.revision,2);
  answer();await daily.account.flush();
  assert.equal(JSON.parse(server.head.payload).goalCards[d],0);
});

test('seven days of prior study do not turn automatic recap trimming into an edit',async()=>{
  const d=shanghaiDay(),days=Array.from({length:7},(_,i)=>d-7+i);
  const logs=Object.fromEntries(days.map(day=>[day,[1,2,3].map(id=>({id,index:0,correct:true,scheduled:false}))]));
  const {daily,card,server,answer,rate}=await bothDevices({days,logs});
  for(const tab of [daily,card])delete tab.state.logs[d-7];
  answer();await daily.account.flush();
  await rate();
  assert.equal(card.app.inert,false);
  const saved=JSON.parse(server.head.payload);
  assert.deepEqual(saved.days,days);
  assert.equal(Object.keys(saved.logs).length,6);
  assert.deepEqual(saved.logs[d-6],logs[d-6]);
  assert.equal(saved.goalCards[d],0);
  assert.deepEqual(saved.sessions.daily.results,[true]);
});

test('a lost acknowledgement followed by an independent save needs no repeat commit, including on reload',async()=>{
  for(const reload of [false,true]){
    const {server,d,daily,answer,rate,device}=await bothDevices();
    const commit=daily.api.commit;
    let release;
    const gate=new Promise(done=>{release=done;});
    daily.api.commit=async(...args)=>{await commit(...args);await gate;throw Error('No response');};
    answer();await settle();
    assert.equal(server.head.revision,2);
    await rate();
    const tab=reload?await device('daily',daily.storage):daily;
    if(!reload)release();
    await tab.account.flush();await settle();
    assert.equal(server.head.revision,3);
    assert.equal(tab.state.goalCards[d],0);
    assert.equal(tab.storage.size,0);
    assert.equal(tab.app.inert,false);
    assert.deepEqual(tab.reports,[['step',d,1,3]]);
  }
});

test('dismissing a finished card after another device saves a Daily step cannot revive the completed card',async()=>{
  for(const lost of [false,true]){
    const {server,d,daily,card,answer}=await bothDevices();
    const commit=card.api.commit;
    let release;
    const gate=new Promise(done=>{release=done;});
    card.api.commit=async(...args)=>{
      const row=await commit(...args);
      if(row.revision===2){await gate;if(lost)throw Error('No response');}
      return row;
    };
    card.state.cards[0]=true;
    card.state.cardReviews[0]={day:d,stage:1,due:d+1};
    card.state.goalCards={[d]:0};
    card.state.sessions.cardGoal={day:d,ids:[0],pos:1,results:[true],cards:true};
    card.account.save(card.state);
    delete card.state.sessions.cardGoal;
    card.account.save(card.state);
    await settle();
    assert.equal(server.head.revision,2);
    answer();await daily.account.flush();
    assert.equal(server.head.revision,3);
    release();await card.account.flush();await settle();
    const final=JSON.parse(server.head.payload);
    assert.equal(final.sessions.cardGoal,undefined);
    assert.equal(final.goalCards[d],0);
    assert.deepEqual(final.sessions.daily.results,[true]);
    assert.deepEqual(daily.reports,[['step',d,1,3]]);
    assert.deepEqual(card.reports,[['goal',d,false,true]]);
    assert.equal(card.app.inert,false);
    assert.equal(card.storage.size,0);
  }
});

test('an offline Daily survives reload after a card rating and reports its own confirmed step once',async()=>{
  const {server,d,daily,answer,rate,device}=await bothDevices();
  daily.api.commit=stalled;
  answer();
  const key='cs-pending:/:student';
  const copy=JSON.parse(daily.storage.get(key));
  assert.equal(copy.pair.slot,'daily');
  assert.equal(JSON.parse(copy.payload).pair,undefined);
  assert.deepEqual(daily.reports,[]);
  await rate();
  const resumed=await device('daily',daily.storage);
  await resumed.account.flush();await settle();
  assert.equal(resumed.state.goalCards[d],0);
  assert.deepEqual(resumed.state.sessions.daily.results,[true]);
  assert.deepEqual(resumed.reports,[['step',d,1,3]]);
  assert.equal(resumed.storage.size,0);
  assert.equal(server.head.revision,3);
  assert.equal(JSON.parse(server.head.payload).pair,undefined);
});

test('a matching goal, divergent settings, task changes and an unfamiliar bank keep both copies protected',async()=>{
  for(const change of [
    data=>{data.sessions.daily.item=1;},
    data=>{data.chapter=2;},
    data=>{data.sessions.extra={day:shanghaiDay(),ids:[2],results:[],pos:0};},
    data=>{data.passed[3072]=true;},
    data=>{data.privateText='never copy';},
    (data,head)=>{head.version=1;},
  ]){
    const {server,daily,answer,rate}=await bothDevices();
    await rate();
    const data=JSON.parse(server.head.payload);
    change(data,server.head);
    server.head.payload=JSON.stringify(data);
    const previous={...server.head};
    answer();
    await assert.rejects(daily.account.flush());
    assert.deepEqual(server.head,previous);
    assert.equal(daily.app.inert,true);
    assert.ok(daily.storage.has('cs-pending:/:student'));
    assert.deepEqual(daily.reports,[]);
  }
});

test('expired sessions recover pending progress only on the same signed-in account', async () => {
  const server = {};
  const tab = await open(server);
  tab.api.commit = async () => { throw Error('Please sign in again.'); };
  tab.account.save({days:[205]});
  await assert.rejects(tab.account.flush(),/sign in again/);
  assert.equal(tab.app.hidden,true);
  assert.equal(tab.app.reloaded,undefined);
  await tab.app.controls.retry();
  assert.equal(tab.app.reloaded,true);
  assert.equal(tab.api.code,null);
  const other = await open({},tab.storage,'another');
  assert.equal(other.account.read(),null);
  const next = await open(server,tab.storage);
  await next.account.flush();
  assert.deepEqual(JSON.parse(server.head.payload).days,[205]);
  assert.equal(tab.storage.size,0);
});
