'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function client(options={},extras=[]) {
  const ctx = vm.createContext({window:{},...options});
  for (const name of ['week-one','marks','lab-log','clean-profile','first-steps',...extras]) {
    vm.runInContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),ctx);
  }
  return ctx.window;
}
const plain = value => JSON.parse(JSON.stringify(value));
const ok = () => true;

test('all labs resume across clean profiles, only checks affect mistakes and retries preserve the first outcome',()=>{
  const {LabLog:log,CleanProfile:clean,FirstSteps,WeekOne:week} = client();
  const answers = Object.fromEntries(week.items.map(q=>[q.id,q.answer]));
  const homework = {id:week.id,draft:null,versions:[{version:1,submitted:'2026-12-22T08:30:00.000Z',answers}]};
  let state = clean.copy({days:[100],homework,cards:{2:true},passed:{4:true}});
  const before = plain(state);
  for (let id=0; id<4; id++) {
    for (const correct of [id%2===0,false,true]) {
      assert.ok(log.update(state,id,'predict',id%3,101,ok));
      state = clean.copy(state);
      assert.equal(log.read(state,id).prediction,id%3);
      assert.equal(log.read(state,id).compared,false);
      if (log.read(state,id).correct===undefined) assert.equal(log.read(state,id).missed,false);
      assert.ok(log.update(state,id,'compare',true,101,ok));
      state = clean.copy(state);
      assert.equal(log.read(state,id).compared,true);
      assert.ok(log.update(state,id,'finish',correct,101,ok));
      state = clean.copy(state);
      const r = log.read(state,id);
      assert.equal(r.correct,correct);
      assert.equal(r.prediction,undefined);
      assert.equal(r.compared,false);
    }
    assert.deepEqual(plain(state.labs[id]),{day:101,first:id%2===0,correct:true,missed:true});
  }
  assert.equal(FirstSteps.phase(clean.copy({labs:state.labs}),'#today'),null);
  delete state.labs;
  assert.deepEqual(plain(state),before);
});

test('out-of-order transitions cannot earn credit and failed saves restore the prior snapshot',()=>{
  const {LabLog:log} = client();
  const state = {};
  for (const [id,action,value] of [[4,'predict',1],['1','predict',1],[1,'predict',3],[1,'finish',true],
    [1,'compare',true],[1,'unknown',0]]) assert.equal(log.update(state,id,action,value,110,ok),false);
  for (const [action,value] of [['predict',0],['compare',true],['finish',false]]) {
    const prior = state.labs;
    for (const fail of [()=>false,()=>{throw Error('quota');}]) {
      assert.equal(log.update(state,1,action,value,110,fail),false);
      assert.equal(state.labs,prior);
    }
    assert.ok(log.update(state,1,action,value,110,ok));
    if (action==='predict') {
      assert.equal(log.update(state,1,'predict',1,110,ok),false);
      assert.equal(log.update(state,1,'compare',true,109,ok),false);
      assert.equal(log.update(state,1,'finish',true,110,ok),false);
    }
  }
  assert.equal(log.update(state,1,'finish',true,111,ok),false);
  assert.equal(log.read(state,1).correct,false);
});

test('only canonical lab references, bounded choices and check results cross the profile boundary',()=>{
  const {StudyMarks:marks,CleanProfile:clean} = client();
  const row = {day:100,prediction:0,compared:true};
  const state = {labs:Object.assign(Object.create({3:row}),{
    0:{...row,note:'private'},1:{...row,day:3000000},2:{...row,prediction:'1'},4:row,'01':row,
  }),marks:[{kind:'lab',id:0,answer:'private'},{kind:'exam',id:0},{kind:'lab',id:'0'}]};
  assert.equal(marks.toggle(state,{kind:'lab',id:4}),false);
  const copy = clean.copy(state);
  assert.deepEqual(plain(copy.labs),{0:row});
  assert.deepEqual(plain(copy.marks),[{kind:'lab',id:0},{kind:'exam',id:0}]);
  assert.equal(JSON.stringify(copy).includes('private'),false);
  assert.ok(marks.toggle(copy,{kind:'lab',id:0}));
  assert.ok(marks.has(copy,{kind:'exam',id:0}));
  assert.equal(clean.copy({labs:[row]}).labs,undefined);
});

test('first login can copy a lab-only profile and finish on the account without a homework receipt',async()=>{
  function storage() {
    const data = new Map();
    return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  }
  let login,head;
  const panel = {open:true,querySelector:()=>({}),setAttribute(){}};
  const window = {
    addEventListener(){},
    StudentLogin:{mount:args=>{login=args.login;},status(){}},
    ClassCloud:{resume(){return this.code;},async studentLogin(code){this.code=code;},persist(){},
      async snapshot(){return head;},async commit(prior,payload,receipt) {
        assert.equal(receipt,undefined);
        return head = {revision:(prior?.revision||0)+1,version:0,payload};
      }},
    ProfileImport:{choose:async({candidates})=>{
      assert.equal(head,undefined);
      assert.equal(candidates.length,1);
      assert.equal(candidates[0].labs,1);
      return candidates[0].id;
    }}
  };
  const {LabLog:log,LocalProfiles:guest,CloudProgress:cloud,StudyMarks:marks} = client({
    window,localStorage:storage(),sessionStorage:storage(),URL,location:{href:'https://example.invalid/',reload(){}},
    document:{querySelector:()=>panel,addEventListener(){}},crypto:{getRandomValues:b=>b.fill(2)},
    setTimeout(){},clearTimeout(){}
  },['profiles','cloud-progress']);
  guest.open('guest');
  const local = {comment:'private'};
  assert.ok(log.update(local,3,'predict',0,100,()=>guest.save(local)));
  const original = guest.read();
  await cloud.open(guest);
  await login('test','synthetic');
  const account = await cloud.open(guest);
  await account.flush();
  const state = JSON.parse(account.read());
  assert.equal(log.read(state,3).prediction,0);
  assert.ok(marks.toggle(state,{kind:'lab',id:3}));
  assert.ok(log.update(state,3,'compare',true,101,()=>account.save(state)));
  assert.ok(log.update(state,3,'finish',false,101,()=>account.save(state)));
  await account.flush();
  assert.equal(head.payload.includes('private'),false);
  const stored = JSON.parse(head.payload);
  assert.deepEqual(stored.labs,{3:{day:101,first:false,correct:false,missed:true}});
  assert.deepEqual(stored.marks,[{kind:'lab',id:3}]);
  assert.equal(guest.read(),original);
});
