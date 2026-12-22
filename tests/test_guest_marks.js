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
  for (const name of ['week-one','transfer','recall','marks','clean-profile']) run(name,{window});
  return window;
}
const plain = value => JSON.parse(JSON.stringify(value));

test('marks keep distinct skills, variants, cards and homework in most recent order', () => {
  const {StudyMarks:marks,WeekOne,CleanProfile} = client();
  const state = {days:[42],passed:{2:true}}, before = plain(state);
  const field = WeekOne.items[0].id;
  const rows = [
    {kind:'card',id:2},{kind:'practice',id:2,index:0},{kind:'practice',id:2,index:1},
    {kind:'homework',id:field},{kind:'follow',id:field,index:0},
  ];
  assert.equal('marks' in CleanProfile.copy(state),false);
  for (const ref of rows) assert.equal(marks.toggle(state,{...ref,answer:'private'}),true);
  const saved = state.marks;
  const recent = [...rows].reverse();
  assert.deepEqual(plain(marks.list(state)),recent);
  assert.equal(marks.toggle(state,rows[1]),true);
  assert.equal(marks.has(state,rows[1]),false);
  assert.equal(marks.has(state,rows[2]),true);
  assert.deepEqual(plain(saved),recent);
  marks.toggle(state,rows[1]);
  assert.deepEqual(plain(marks.list(state)[0]),rows[1]);
  for (const ref of rows) marks.toggle(state,ref);
  assert.deepEqual(state,before);
});

test('all public items survive a clean round trip without duplicates, arbitrary text or invalid IDs', () => {
  const {StudyMarks:marks,WeekOne,GuestTransfer,CleanProfile} = client();
  const refs = [];
  [4,4,3,5,4,4].forEach((count,topic)=>{
    for (let i=0;i<count;i++) refs.push({kind:'card',id:10*topic+i});
  });
  for (let id=0;id<24;id++) {
    for (let index=0;index<([0,16].includes(id)?9:16);index++) refs.push({kind:'practice',id,index});
  }
  for (const {id} of WeekOne.items) {
    refs.push({kind:'homework',id});
    GuestTransfer.items[id].forEach((_,index)=>refs.push({kind:'follow',id,index}));
  }
  assert.equal(refs.length,450);
  const invalid = [null,[],{kind:'homework',id:'private'},{kind:'follow',id:'constructor',index:0},
    {kind:'follow',id:WeekOne.items[0].id,index:6},{kind:'card',id:23},{kind:'card',id:'1'},
    {kind:'practice',id:24,index:0},{kind:'practice',id:16,index:9},{kind:'practice',id:0,index:9},
    {kind:'practice',id:1,index:-1},{kind:'practice',id:1,index:0.5},{kind:'private',id:2}];
  const state = {marks:[...invalid,...refs.map(ref=>({...ref,answer:'private'})),...refs]};
  for (const ref of invalid) assert.equal(marks.toggle(state,ref),false);
  const clean = CleanProfile.copy(CleanProfile.copy(state));
  assert.deepEqual(plain(clean.marks),refs);
  assert.equal(JSON.stringify(clean).includes('private'),false);
  assert.ok(JSON.stringify(clean).length < 20000);
  clean.marks[0].id = 1;
  assert.deepEqual(plain(marks.list(state)),refs);
});

test('a guest with only a mark can choose to import it and then unmark on the account', async () => {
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
  const ref = {kind:'practice',id:0,index:8};
  guest.save({marks:[ref],comment:'private'});
  const original = guest.read();
  window.ProfileImport = {choose:async ({candidates})=>{
    assert.equal(candidates.length,1);
    assert.equal(candidates[0].marks,1);
    assert.equal(head,undefined);
    return candidates[0].id;
  }};
  await cloud.open(guest);
  await login('example','synthetic');
  const account = await cloud.open(guest);
  await account.flush();
  assert.deepEqual(JSON.parse(head.payload).marks,[ref]);
  assert.equal(head.payload.includes('private'),false);
  const state = JSON.parse(account.read());
  window.StudyMarks.toggle(state,ref);
  account.save(state);
  await account.flush();
  assert.equal('marks' in JSON.parse(head.payload),false);
  assert.equal(guest.read(),original);
});
