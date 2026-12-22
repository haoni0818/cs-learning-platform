'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const load = (context,name) => vm.runInContext(
  readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),context);
function client(options={}) {
  const context = vm.createContext({window:{},...options});
  for (const name of ['week-one','marks','reasoning-log','clean-profile']) load(context,name);
  return context;
}
const plain = value => JSON.parse(JSON.stringify(value));

test('a retry can reopen or correct a case without replacing its first result or touching schoolwork',()=>{
  const {ReasoningLog:log} = client().window;
  const state = {days:[101],homework:{versions:[{version:1}]},passed:{0:true},reviews:{0:{stage:2}}};
  const baseline = plain(state);
  assert.ok(log.record(state,'beat',0,101,false,false));
  const before = state.reasoning;
  assert.ok(log.record(state,'beat',0,101,true,false));
  assert.equal(log.rows(state,'beat')[0].score,1);
  assert.deepEqual(plain(before.beat[0]),{day:101,first:0,score:0,missed:true});
  assert.ok(log.record(state,'beat',0,102,true,true));
  assert.deepEqual(plain(log.rows(state,'beat')),[{id:0,day:102,first:0,score:2,missed:true}]);
  assert.ok(log.record(state,'exam',0,102,true,true));
  assert.equal(log.rows(state,'exam')[0].missed,false);
  assert.ok(log.record(state,'exam',0,103,false,true));
  assert.deepEqual(plain(log.rows(state,'exam')),[{id:0,day:103,first:2,score:1,missed:true}]);
  assert.ok(log.record(state,'exam',0,104,true,true));
  assert.deepEqual(plain(log.rows(state,'exam')),[{id:0,day:104,first:2,score:2,missed:true}]);
  const latest = state.reasoning;
  for (const args of [['exam',0,103,true,true],['unknown',0,102,true,true],['beat',18,102,true,true],
    ['beat',0,3000000,true,true],['beat','0',102,true,true],['beat',0,102,1,false]]) {
    assert.equal(log.record(state,...args),false);
    assert.equal(state.reasoning,latest);
  }
  delete state.reasoning;
  assert.deepEqual(state,baseline);
});

test('all 36 cases survive account cleaning and stay distinct from older numeric marks',()=>{
  const {ReasoningLog:log,StudyMarks:marks,CleanProfile:clean} = client().window;
  const state = {marks:[{kind:'card',id:0},{kind:'practice',id:0,index:0}]};
  for (const mode of ['beat','exam']) {
    for(let id=0;id<18;id++){
      assert.ok(log.record(state,mode,id,202,id%2===0,id%3===0));
      assert.ok(marks.toggle(state,{kind:mode,id}));
    }
    assert.equal(marks.toggle(state,{kind:mode,id:18}),false);
  }
  const copy = clean.copy(clean.copy(state));
  assert.deepEqual(plain(copy.reasoning),plain(state.reasoning));
  assert.equal(copy.marks.length,38);
  assert.ok(marks.toggle(copy,{kind:'beat',id:0}));
  assert.ok(marks.has(copy,{kind:'exam',id:0}));
  assert.ok(marks.has(copy,{kind:'card',id:0}));
  assert.ok(marks.has(copy,{kind:'practice',id:0,index:0}));
});

test('only valid case results and bounded first choices can cross the account boundary',()=>{
  const {CleanProfile:clean} = client().window;
  const row = {day:100,first:1,score:2,missed:true};
  const state = {reasoning:{beat:Object.assign(Object.create({3:row}),{
    0:{...row,note:'private'},'01':row,1:{...row,day:-1},2:{...row,score:3},
    4:{...row,first:'1'},5:{...row,missed:'no'},6:Object.create(row),18:row
  }),exam:[row],other:{0:row}},
    reasoningPending:Object.assign(Object.create({e4:0}),{b0:0,e17:3,e18:1,b01:1,
      b1:'1',e2:-1,e5:1.1,b12:4,E1:0,b8:{answer:'private'},name:'private'}),
    marks:[{kind:'exam',id:0,index:'private',note:'private'}]};
  const copy = clean.copy(state);
  assert.deepEqual(plain(copy.reasoning),{beat:{0:row}});
  assert.deepEqual(plain(copy.reasoningPending),{b0:0,e17:3});
  assert.deepEqual(plain(copy.marks),[{kind:'exam',id:0}]);
  copy.reasoning.beat[0].day = 9;
  assert.equal(state.reasoning.beat[0].day,100);
  assert.equal(JSON.stringify(copy).includes('private'),false);
  assert.equal('reasoning' in clean.copy({reasoning:{beat:{}}}),false);
  assert.equal('reasoningPending' in clean.copy({reasoningPending:{}}),false);
});

test('first login can import a guest with only locked choices or completed cases, with no receipt',async()=>{
  for (const pending of [false,true]) {
    const storage = () => {
      const values = new Map();
      return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
    };
    const panel = {open:true,querySelector:()=>({}),setAttribute(){}};
    const context = client({localStorage:storage(),sessionStorage:storage(),URL,
      location:{href:'https://example.invalid/',reload(){}},document:{querySelector:()=>panel,addEventListener(){}},
      crypto:{getRandomValues:b=>b.fill(2)},setTimeout(){},clearTimeout(){}});
    const {window} = context;
    let login,head;
    window.addEventListener = ()=>{};
    window.StudentLogin = {mount:args=>{login=args.login;},status(){}};
    window.ClassCloud = {resume(){return this.code;},async studentLogin(code){this.code=code;},persist(){},
      async snapshot(){return head;},async commit(previous,payload,receipt){
        assert.equal(receipt,undefined);
        return head = {revision:(previous?.revision||0)+1,version:0,payload};
      }};
    window.ProfileImport = {choose:async({candidates})=>{
      assert.equal(head,undefined);
      assert.equal(candidates.length,1);
      assert.equal(candidates[0].cases,Number(!pending));
      assert.equal(candidates[0].unfinished,Number(pending));
      return candidates[0].id;
    }};
    load(context,'profiles');
    load(context,'cloud-progress');
    const {LocalProfiles:local,CloudProgress:cloud,ReasoningLog:log} = window;
    local.open('guest');
    const original = {comment:'private'};
    if (pending) original.reasoningPending = {e17:0};
    else log.record(original,'exam',17,100,true,false);
    local.save(original);
    const guestCopy = local.read();
    await cloud.open(local);
    await login('test','synthetic');
    const account = await cloud.open(local);
    await account.flush();
    const state = JSON.parse(account.read());
    assert.equal(head.payload.includes('private'),false);
    if (pending) assert.deepEqual(state.reasoningPending,{e17:0});
    else assert.equal(log.rows(state,'exam')[0].score,1);
    delete state.reasoningPending;
    log.record(state,'exam',17,101,true,true);
    assert.ok(account.save(state));
    await account.flush();
    const stored = JSON.parse(head.payload);
    assert.equal(stored.reasoningPending,undefined);
    assert.equal(stored.reasoning.exam[17].first,pending?2:1);
    assert.equal(stored.reasoning.exam[17].score,2);
    assert.equal(local.read(),guestCopy);
  }
});
