'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const run = (name,context) => vm.runInNewContext(
  readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),context);
function client() {
  const window = {};
  for (const name of ['week-one','transfer','recall','warmup','marks','clean-profile']) run(name,{window});
  return window;
}
const plain = value => JSON.parse(JSON.stringify(value));

test('marks keep distinct skills, variants, cards and homework in most recent order', () => {
  const {StudyMarks:marks,WeekOne,CleanProfile} = client();
  const state = {days:[42],passed:{2:true}}, before = plain(state);
  const field = WeekOne.items[0].id;
  const rows = [
    {kind:'card',id:2},{kind:'practice',id:2,index:0},{kind:'practice',id:2,index:1},
    {kind:'homework',id:field},{kind:'follow',id:field,index:0},{kind:'warmup',id:2,index:0},
  ];
  assert.equal('marks' in CleanProfile.copy(state),false);
  for (const ref of rows) assert.equal(marks.toggle(state,{...ref,answer:'private'}),true);
  const saved = state.marks;
  const recent = [...rows].reverse();
  assert.deepEqual(plain(marks.list(state)),recent);
  assert.equal(marks.toggle(state,rows[1]),true);
  assert.equal(marks.has(state,rows[1]),false);
  assert.equal(marks.has(state,rows[2]),true);
  assert.equal(marks.has(state,rows.at(-1)),true);
  assert.deepEqual(plain(saved),recent);
  marks.toggle(state,rows[1]);
  assert.deepEqual(plain(marks.list(state)[0]),rows[1]);
  for (const ref of rows) marks.toggle(state,ref);
  assert.deepEqual(state,before);
});

test('all public items survive a clean round trip without duplicates, arbitrary text or invalid IDs', () => {
  const {StudyMarks:marks,WeekOne,GuestTransfer,Warmup,CleanProfile,GuestRecall} = client();
  const refs = [];
  [4,4,3,5,4,4].forEach((count,topic)=>{
    for (let i=0;i<count;i++) refs.push({kind:'card',id:10*topic+i});
  });
  for (let id=0;id<24;id++) {
    for (let index=0;index<GuestRecall.size(id);index++) refs.push({kind:'practice',id,index});
  }
  for (const {id} of WeekOne.items) {
    refs.push({kind:'homework',id});
    GuestTransfer.items[id].forEach((_,index)=>refs.push({kind:'follow',id,index}));
  }
  Warmup.items.forEach((group,id)=>group.forEach((_,index)=>refs.push({kind:'warmup',id,index})));
  assert.equal(refs.length,562);
  const invalid = [null,[],{kind:'homework',id:'private'},{kind:'follow',id:'constructor',index:0},
    {kind:'follow',id:WeekOne.items[0].id,index:6},{kind:'card',id:23},{kind:'card',id:'1'},
    {kind:'practice',id:24,index:0},{kind:'practice',id:16,index:9},{kind:'practice',id:0,index:17},
    {kind:'practice',id:14,index:32},
    {kind:'warmup',id:8,index:0},{kind:'warmup',id:0,index:4},{kind:'warmup',id:2,index:'2'},
    {kind:'warmup',id:'0',index:1},{kind:'warmup',id:-1,index:0},{kind:'warmup',id:2,index:0.5},
    {kind:'practice',id:1,index:-1},{kind:'practice',id:1,index:0.5},{kind:'private',id:2}];
  const state = {marks:[...invalid,...refs.map(ref=>({...ref,answer:'private'})),...refs]};
  for (const ref of invalid) assert.equal(marks.toggle(state,ref),false);
  const clean = CleanProfile.copy(CleanProfile.copy(state));
  assert.deepEqual(plain(clean.marks),refs);
  assert.equal(JSON.stringify(clean).includes('private'),false);
  const legacy=refs.filter(r=>r.kind!=='practice'||r.index<(r.id===0||r.id===16?9:16));
  assert.equal(legacy.length,482);
  assert.ok(JSON.stringify(CleanProfile.copy({marks:legacy})).length<20000);
  assert.ok(JSON.stringify(clean).length<20000+40*(refs.length-legacy.length));
  clean.marks[0].id = 1;
  assert.deepEqual(plain(marks.list(state)),refs);
});

test('warm-up retries keep only exact keys and boolean values, separate from homework history', () => {
  const {WeekOne:week,CleanProfile:clean} = client();
  const answers = Object.fromEntries(week.items.map(q=>[q.id,q.answer]));
  const homework = {id:week.id,draft:null,versions:[{version:1,submitted:'2026-12-22T08:30:00.000Z',answers}]};
  const all = Object.fromEntries(Array.from({length:32},(_,i)=>[i,i%2===0]));
  const copy = clean.copy(clean.copy({homework,warmupMisses:all}));
  assert.deepEqual(plain(copy.homework),homework);
  assert.deepEqual(plain(copy.warmupMisses),all);
  copy.warmupMisses[31] = true;
  assert.equal(all[31],false);
  const messy = Object.assign(Object.create({6:true}),{
    '00':true,'01':true,'1.0':true,'2e0':true,' 3':false,'4 ':false,'+5':true,'-1':true,
    '32':true,'9':1,'10':'false','11':{answer:'private'},'12':null,'15':[],comment:'private',
    '0':false,'31':true
  });
  assert.deepEqual(plain(clean.copy({warmupMisses:messy}).warmupMisses),{0:false,31:true});
  for (const invalid of [null,{},[true,false],true,{'-0':true},{2:'true'}]) {
    assert.equal('warmupMisses' in clean.copy({warmupMisses:invalid}),false);
  }
});

async function importGuest(seed) {
  const window = client(), local = new Map(), tab = new Map();
  const storage = map => ({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
  const panel = {open:true,querySelector:()=>({}),setAttribute(){}};
  const context = {window,document:{querySelector:()=>panel,addEventListener(){}},
    localStorage:storage(local),sessionStorage:storage(tab),URL,location:{href:'https://example.invalid/',reload(){}},
    crypto:{getRandomValues:bytes=>bytes.fill(1)},setTimeout(){},clearTimeout(){}};
  let login, head;
  window.addEventListener = () => {};
  window.StudentLogin = {mount:ctx=>{login=ctx.login;},status(){}};
  window.ClassCloud = {
    resume(){return this.code;},async studentLogin(code){this.code=code;},persist(){},
    async snapshot(){return head;},
    async commit(prior,payload,receipt){
      assert.equal(receipt,undefined);
      return head = {revision:(prior?.revision||0)+1,version:0,payload};
    }
  };
  run('profiles',context);
  run('cloud-progress',context);
  const {LocalProfiles:guest,CloudProgress:cloud} = window;
  guest.open('guest');
  guest.save({...seed,comment:'private'});
  const original = guest.read();
  window.ProfileImport = {choose:async ({candidates})=>{
    assert.equal(candidates.length,1);
    assert.equal(candidates[0].marks,seed.marks?.length||0);
    assert.equal(candidates[0].warmups,Object.keys(seed.warmupMisses||{}).length);
    assert.equal(head,undefined);
    return candidates[0].id;
  }};
  await cloud.open(guest);
  await login('example','synthetic');
  const account = await cloud.open(guest);
  await account.flush();
  assert.equal(head.payload.includes('private'),false);
  return {window,account,original,guest,snapshot:()=>JSON.parse(head.payload)};
}

test('a guest with only a mark can choose to import it and then unmark on the account', async () => {
  const ref = {kind:'practice',id:0,index:8};
  const {window,account,original,guest,snapshot} = await importGuest({marks:[ref]});
  assert.deepEqual(snapshot().marks,[ref]);
  const state = JSON.parse(account.read());
  window.StudyMarks.toggle(state,ref);
  account.save(state);
  await account.flush();
  assert.equal('marks' in snapshot(),false);
  assert.equal(guest.read(),original);
});

test('a guest with only warm-up mistakes can import, correct and bookmark without a homework receipt', async () => {
  const {window,account,original,guest,snapshot} = await importGuest({warmupMisses:{0:false,5:true}});
  assert.deepEqual(snapshot().warmupMisses,{0:false,5:true});
  const state = JSON.parse(account.read());
  const ref = {kind:'warmup',id:0,index:0};
  state.warmupMisses[0] = true;
  assert.ok(window.StudyMarks.toggle(state,ref));
  assert.ok(account.save(state));
  await account.flush();
  assert.deepEqual(snapshot().warmupMisses,{0:true,5:true});
  assert.deepEqual(snapshot().marks,[ref]);
  assert.equal('homework' in snapshot(),false);
  assert.equal(guest.read(),original);
});

test('the save toast is a fixed overlay and a repeat toggle replaces it', () => {
  const css = readFileSync(path.join(__dirname,'../deploy/vercel/saved-shelf.css'),'utf8');
  const rule = css.match(/\.save-toast\{([^}]*)\}/)[1];
  // In flow it squeezed the question-kicker topic label into mid-word breaks.
  assert.match(rule,/position:fixed/);
  assert.match(rule,/pointer-events:none/);
  assert.match(rule,/max-width:calc\(100vw - 32px\)/);

  const created = [];
  class El {
    constructor(tag){this.tagName=tag;this.children=[];this.className='';this.textContent='';
      this.isConnected=true;this.parent=null;this.attrs={};}
    append(el){el.parent=this;this.children.push(el);return el;}
    setAttribute(name,value){this.attrs[name]=value;}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);
      this.parent=null;this.isConnected=false;}
  }
  const document = {
    createElement:tag=>{const el=new El(tag);created.push(el);return el;},
    createElementNS:(ns,tag)=>{const el=new El(tag);created.push(el);return el;},
    querySelectorAll:selector=>created.filter(el=>el.parent&&
      el.className.split(' ').includes(selector.slice(1))),
  };
  const window = {};
  const context = {window,document,setTimeout:()=>0};
  for (const name of ['week-one','transfer','recall','warmup','marks','saved-shelf']) run(name,context);
  const host = new El('div');
  const button = window.SavedShelf.controls({},()=>true,()=>{}).mount(host,{kind:'card',id:2});
  button.onclick();
  button.onclick();
  const toasts = host.children.filter(el=>el.className==='save-toast');
  assert.equal(toasts.length,1);
  assert.equal(toasts[0].textContent,'Removed from Saved');
  assert.equal(toasts[0].attrs.role,'status');
});
