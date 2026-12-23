'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ok = ()=>true;
const plain = value=>JSON.parse(JSON.stringify(value));
function client(context={},extras=[]) {
  const ctx=vm.createContext({window:{},...context});
  for (const name of ['week-one','marks','saved-shelf','studio-bits','studio-media','studio-codes',
    'studio-log','clean-profile','first-steps',...extras]) {
    vm.runInContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),ctx);
  }
  return ctx.window;
}

// Use the real decoder and a synthetic set of different distractor pairs.
const {StudioCodes}=client();
const ids = Array.from({length:80},(_,i)=>StudioCodes.code(0,0,0,[33+i,200]));

test('saving a creation does not award credit, retries preserve the first result and failed writes roll back',()=>{
  const {StudioLog:log,WeekOne:week,CleanProfile:clean,FirstSteps} = client();
  const answers=Object.fromEntries(week.items.map(q=>[q.id,q.answer]));
  const homework={id:week.id,draft:null,versions:[{version:1,submitted:'2026-12-22T08:30:00.000Z',answers}]};
  const state=clean.copy({homework,days:[100],passed:{2:true},cards:{4:false}});
  const baseline=plain(state);
  const id=ids[1];
  for (const [action,correct] of [['keep'],['play',false],['play',true],['remove']]) {
    const before=state.studio;
    for (const fail of [()=>false,()=>{throw Error('quota');}]) {
      assert.equal(log.update(state,action,id,correct,101,fail),false);
      assert.equal(state.studio,before);
    }
    assert.ok(log.update(state,action,id,correct,101,ok));
    if (action==='keep') {
      assert.ok(log.update(state,action,id,correct,101,()=>assert.fail('duplicate write')));
      assert.deepEqual(plain(log.list(state)),{mine:[id],plays:[]});
      assert.equal(FirstSteps.phase(clean.copy({studio:state.studio}),'#today'),null);
    }
  }
  assert.equal(log.update(state,'play',id,false,100,ok),false);
  assert.equal(log.update(state,'play',id,1,101,ok),false);
  assert.equal(log.update(state,'keep',id+'/extra',undefined,101,ok),false);
  assert.deepEqual(plain(clean.copy(state).studio),{
    mine:[],plays:[{id,day:101,first:false,correct:true,missed:true}]
  });
  delete state.studio;
  assert.deepEqual(plain(state),baseline);
});

test('a clarity rating stays with one completed question through edits, failed saves and retries',()=>{
  const {StudioLog:log,CleanProfile:clean}=client(), state={};
  const [id,other]=ids;
  assert.ok(log.update(state,'keep',id,null,10,ok));
  assert.equal(log.update(state,'rate',id,3,10,ok),false);
  assert.ok(log.update(state,'play',id,false,10,ok));
  assert.ok(log.update(state,'play',other,true,11,ok));
  assert.ok(log.update(state,'rate',id,1,12,ok));
  const original=state.studio;
  assert.equal(log.update(state,'rate',id,4,9,ok),false);
  for(const invalid of [0,6,1.5,'4',false,null,undefined]){
    assert.equal(log.update(state,'rate',id,invalid,12,ok),false);
    const row={...original.plays[1],stars:invalid};
    const restored=clean.copy({studio:{plays:[row]}}).studio.plays[0];
    assert.equal(restored.stars,undefined);
    assert.equal(restored.missed,true);
  }
  for (const fail of [()=>false,()=>{throw Error('quota');}]) {
    assert.equal(log.update(state,'rate',id,5,12,fail),false);
    assert.equal(state.studio,original);
    assert.equal(state.studio.plays[1].stars,1);
  }
  assert.ok(log.update(state,'rate',id,5,12,ok));
  assert.deepEqual(plain(clean.copy(state).studio.plays),[
    {id:other,day:11,first:true,correct:true,missed:false},
    {id,day:10,first:false,correct:false,missed:true,stars:5}
  ]);
  assert.ok(log.update(state,'play',id,true,13,ok));
  assert.deepEqual(plain(log.list(state).plays[0]),{id,day:13,first:false,correct:true,missed:true,stars:5});
});

test('authored items are never overwritten and recent unanswered mistakes outlast older successes',()=>{
  const {StudioLog:log}=client(), state={};
  for(const id of ids.slice(0,24))assert.ok(log.update(state,'keep',id,null,100,ok));
  assert.equal(log.update(state,'keep',ids[24],null,100,ok),false);
  assert.deepEqual(plain(log.list(state).mine),ids.slice(0,24).reverse());
  assert.ok(log.update(state,'remove',ids[1],null,100,ok));
  assert.ok(log.update(state,'keep',ids[24],null,100,ok));
  for (const id of ids.slice(0,65))assert.ok(log.update(state,'play',id,id===ids[14],100,ok));
  const attempts=log.list(state).plays;
  assert.equal(attempts.length,64);
  assert.equal(attempts[0].id,ids[64]);
  assert.equal(attempts.at(-1).id,ids[0]);
  assert(!attempts.some(r=>r.id===ids[14]));
  assert.ok(log.update(state,'play',ids[1],true,101,ok));
  assert.equal(log.list(state).plays[0].first,false);
  assert.equal(log.list(state).plays.length,64);
  assert.equal(log.list(state).mine.length,24);
});

test('only canonical codes and bounded outcomes cross the profile boundary, with a separate Studio bookmark cap',()=>{
  const {StudyMarks:marks,StudioLog:log,SavedShelf:shelf,CleanProfile:clean}=client();
  const row={id:ids[0],day:100,first:false,correct:true,missed:false};
  const ref=id=>({kind:'studio',id});
  const attempts=[{...row,private:'private'},Object.create({...row,id:ids[1]}),
    {...row,id:ids[2],correct:1},{...row,id:ids[3],day:3000000},{...row,id:'private'},row];
  const dirty={studio:{mine:['private',...ids],plays:attempts,note:'private'},
    marks:[ref('private'),...ids.map(id=>({...ref(id),answer:'private'})),{kind:'lab',id:2}]};
  const state=clean.copy(dirty);
  assert.equal(JSON.stringify(state).includes('private'),false);
  assert.deepEqual(plain(log.list(state)),{mine:ids.slice(0,24),plays:[{...row,missed:true}]});
  assert.equal(marks.has(dirty,ref(ids[64])),false);
  assert.equal(state.marks.length,65);
  let message;
  const controls=shelf.controls(state,ok,text=>{message=text;});
  assert.equal(controls.change(ref(ids[64])),false);
  assert.match(message,/64 Studio questions/);
  assert.ok(controls.change({kind:'card',id:0}));
  assert.ok(controls.change(ref(ids[63])));
  assert.ok(controls.change(ref(ids[64])));
  assert.ok(marks.has(state,{kind:'lab',id:2}));
  assert.ok(marks.has(state,ref(ids[64])));
  assert.equal(clean.copy({studio:{mine:['private']}}).studio,undefined);
});

test('a Studio-only guest profile can be imported and played privately with no homework receipt',async()=>{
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
      assert.equal(candidates.length,1);
      assert.equal(candidates[0].studioCreated,1);
      assert.equal(candidates[0].studioPlayed,0);
      return candidates[0].id;
    }}
  };
  const {StudioLog:log,LocalProfiles:guest,CloudProgress:cloud,StudyMarks:marks}=client({
    window,localStorage:storage(),sessionStorage:storage(),URL,location:{href:'https://example.invalid/',reload(){}},
    document:{querySelector:()=>panel,addEventListener(){}},crypto:{getRandomValues:b=>b.fill(2)},
    setTimeout(){},clearTimeout(){}
  },['profiles','cloud-progress']);
  guest.open('guest');
  const local={draft:'private'};
  assert.ok(log.update(local,'keep',ids[1],null,102,()=>guest.save(local)));
  const previous=guest.read();
  await cloud.open(guest);
  await login('test','synthetic');
  const account=await cloud.open(guest);
  await account.flush();
  const state=JSON.parse(account.read());
  const ref={kind:'studio',id:ids[2]};
  assert.ok(marks.toggle(state,ref));
  assert.ok(log.update(state,'play',ref.id,false,103,()=>account.save(state)));
  await account.flush();
  const saved=JSON.parse(head.payload);
  assert.equal(head.payload.includes('private'),false);
  assert.deepEqual(saved.studio,{mine:[ids[1]],plays:[{id:ref.id,day:103,first:false,correct:false,missed:true}]});
  assert.deepEqual(saved.marks,[ref]);
  assert.equal(guest.read(),previous);
});
