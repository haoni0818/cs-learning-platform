'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {execFileSync} = require('node:child_process');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

const root = join(__dirname, '..');
const bank = execFileSync(process.platform === 'win32' ? 'python' : 'python3', [
  '-B', '-c', 'import json; from scripts.guest_advanced import public_topics; print(json.dumps(public_topics()))'
], {cwd:root, encoding:'utf8'});
const window = {};
for (const file of ['networks', 'week-one', 'transfer', 'recall', 'clean-profile']) {
  const source = readFileSync(join(root, 'deploy/vercel', file + '.js'), 'utf8');
  vm.runInNewContext(source.replace('/*NETWORK_TOPICS*/[]', () => bank), {window});
}
const {GuestRecall:r, GuestNetworks:net, CleanProfile:profile} = window;
const copy = state => JSON.parse(JSON.stringify(profile.copy(state)));
const id = 72;
const progress = (state, index, day) => r.forItem(state, id, index, day);
const pick = (state, day) => r.pick(state, id, day, net.variantCount(id));

// Run the real numerical groups on a bank with the Chapter 1 extension.
// The previous bank has no separate numerical operations, so exercise
// the identical scheduling path on its original mixed skill.
const groups=r.sameOperation(3,16,20)?[[72,2,3,net.variantCount(72)]]:[3,6,14].map(skill=>[skill,16,20,32]);
for(const [skill,left,right,size] of groups){
  test('an initial hint leaves both operations independently provable in skill '+skill,()=>{
    let s={};
    for(const source of [left,right]){
      assert.ok(r.record(s,skill,source,21000,false,false,false));
      s=copy(s);
    }
    const credited=new Set();
    for(let i=0;i<7;i++){
      const day=s.reviews[skill].due;
      assert.ok(Number.isInteger(day));
      const next=r.pick(s,skill,day,size),hint=i===0;
      assert.ok(!credited.has(next));
      if(!hint)credited.add(next);
      r.assess(s,skill,next,true,hint);
      assert.ok(r.record(s,skill,next,day,true,true,hint));
      s=copy(s);
    }
    assert.equal(credited.size,6);
    assert.ok(r.mastered(s,skill));
    for(const source of [left,right]){
      const row=r.forItem(s,skill,source,21100);
      assert.equal(row.independent,3);
      assert.equal(row.status,'kept');
      assert.ok(r.mastered(s,skill,source));
    }
  });
}

// Each answer crosses the signed-in profile boundary before the next one.
function answer(state, index, day, correct=false, scheduled=false, hint=false) {
  assert.equal(r.record(state, id, index, day, correct, scheduled, hint), true);
  r.assess(state, id, index, correct, hint);
  r.remember(state, id, index, correct, 1);
  return copy(state);
}

for (const sources of [[2, 3], [2, 3, 0, 1]]) {
  test(sources.length + ' scheduling decisions share one queue slot but earn separate reviews', () => {
    let s = {};
    const seen = new Set(sources);
    for (const source of sources) s = answer(s, source, 21000);
    assert.equal(s.reviews[id].sourceItem, 2);
    assert.equal(s.reviews[id].others.length, sources.length - 1);
    assert.equal(s.skillMisses[id].length, sources.length);
    for (const day of [21004, 21011, 21018]) {
      const pending = new Set(sources);
      while (pending.size) {
        const queue = r.queue(s, day);
        assert.equal(queue.length, 1);
        assert.equal(queue[0].due, day);
        const index = pick(s, day), source = net.choiceOperation(id, index);
        assert.equal(source, s.reviews[id].sourceItem);
        if (day === 21004) assert.equal(source, pending.values().next().value);
        assert.ok(pending.delete(source));
        assert.ok(!seen.has(index));
        seen.add(index);
        const stage = progress(s, index, day).stage;
        s = answer(s, index, day, true, true);
        assert.equal(r.record(s, id, index, day, true, true, false), false);
        const row = progress(s, source, day);
        assert.equal(row.independent, stage + 1);
        assert.equal(r.mastered(s,id,source),stage===2);
        assert.equal(r.mastered(s,id),day===21018&&!pending.size);
        assert.equal(row.status, stage === 2 ? 'kept' : 'waiting');
        for (const other of pending) assert.equal(progress(s, other, day).status, 'due');
      }
    }
    for (const source of sources) assert.equal(progress(s, source, 21019).independent, 3);
    assert.equal(r.queue(s, 21019)[0].status, 'kept');
  });
}

test('a hint, another miss and a stale reserved answer affect only their own operation', () => {
  let s = answer(answer({}, 2, 21000), 3, 21000);
  s = answer(s, 6, 21004, true, true, true);
  assert.equal(progress(s, 2, 21004).due, 21005);
  assert.equal(progress(s, 2, 21004).stage, 0);
  assert.equal(progress(s, 2, 21004).assisted, true);
  assert.equal(s.reviews[id].sourceItem, 3);
  const reserved = pick(s, 21004);
  s = answer(s, 7, 21004);
  assert.equal(s.reviews[id].sourceItem, 2);
  const before = JSON.stringify(s);
  assert.equal(r.record(s, id, reserved, 21005, true, true, false), false);
  assert.equal(JSON.stringify(s), before);
  s = answer(s, pick(s, 21005), 21005, true, true);
  for (let i = 0; i < 2; i++) {
    const next = pick(s, 21011);
    s = answer(s, next, 21011, net.choiceOperation(id, next) === 3, true);
  }
  assert.equal(progress(s, 2, 21011).stage, 0);
  assert.equal(progress(s, 3, 21011).independent, 1);
  assert.equal(progress(s, 0, 21011), undefined);
});

test('the map needs delayed evidence from both operations', () => {
  vm.runInNewContext(readFileSync(join(root,'web/school-ui/mastery-map.js'),'utf8'),{window});
  const topics = Array.from({length:18},()=>({name:'Other',skills:[],cards:[]})).concat(net.topics[12]);
  const skill = s => window.MasteryMap.buildGuest(s,topics,()=>16,r).nodes[18].skills[0];
  let s = answer(answer({},2,21000),3,21000);
  s = answer(s,6,21004,true,true);
  s = answer(s,7,21004,true,true,true);
  assert.notEqual(skill(s).state,'delayed');
  assert.ok(skill(s).evidence.some(e=>e.label.startsWith('1 of 2')));
  s = answer(s,11,21005,true,true);
  assert.equal(skill(s).state,'delayed');
});

test('an older review keeps its original due date and both operations respect the break', () => {
  const legacy = {day:20848, stage:0, due:20849, sourceItem:2, lastItem:2};
  let s = copy({reviews:{72:legacy}});
  assert.deepEqual(s.reviews[id], legacy);
  s = answer(s, 3, 20850);
  assert.equal(progress(s, 2, 20857).due, 20849);
  assert.equal(progress(s, 3, 20857).due, 20864);
  assert.equal(r.queue(s, 20857)[0].status, 'waiting');
  assert.equal(r.record(s, id, 6, 20857, true, true, false), false);
  s = answer(s, 6, 20864, true, true);
  assert.equal(progress(s, 2, 20864).independent, 1);
  assert.equal(progress(s, 3, 20864).status, 'due');
});

test('profile cleaning keeps one numeric row per operation without copying arbitrary data', () => {
  const row = index => ({day:21000, stage:0, due:21004, sourceItem:index, lastItem:index});
  const others = [{...row(3), note:'private', others:[row(1)]}, row(6), row(7)];
  const s = copy({reviews:{72:{...row(2), others}}});
  assert.deepEqual(s.reviews[id].others, [row(3)]);
  assert.equal(progress(s, 1, 21004), undefined);
  assert.deepEqual(copy(s), s);
});

function mixed(){
  let s=answer({},3,20979);
  for(const index of [7,11,15])s=answer(s,index,s.reviews[id].due,true,true);
  return answer(s,2,21000);
}

for(const helped of [true,false]){
  test('distinct scheduled passes survive a prior '+(helped?'hint':'failed check')+' and profile cleaning',()=>{
    let s=answer(mixed(),6,21004,helped,true,helped);
    const passed=[];
    for(let i=0;i<3;i++){
      const day=progress(s,2,21004).due;
      const index=pick(s,day);
      assert.notEqual(index,2);
      if(net.variantCount(id)>=20)assert.notEqual(index,6);
      assert.ok(!passed.includes(index));
      passed.push(index);
      s=answer(s,index,day,true,true);
      const head=s.reviews[id];
      const row=[head,...head.others].find(r=>r.sourceItem===2);
      assert.deepEqual(row.passes,passed);
      assert.equal(row.independent,passed.length);
      assert.equal(r.mastered(s,id,2),i===2);
      assert.ok(r.mastered(s,id,3));
    }
    assert.equal(progress(s,2,21040).status,'kept');
    assert.deepEqual(copy(s),s);
  });
}

test('a repeated pass and the source cannot complete an operation even with three distinct exposures',()=>{
  let s=answer(mixed(),6,21004,true,true,true);
  for(const i of [10,14,10,2]){
    s=answer(s,i,s.reviews[id].due,true,true);
  }
  assert.deepEqual(s.reviews[id].passes,[10,14]);
  assert.equal(s.reviews[id].stage,2);
  assert.equal(s.reviews[id].independent,2);
  assert.equal(r.mastered(s,id,2),false);
  assert.equal(r.mastered(s,id),false);
  const day=s.reviews[id].due;
  const next=pick(s,day);
  assert.equal(next,net.variantCount(id)>=20?18:6);
  s=answer(s,next,day,true,true);
  assert.equal(r.mastered(s,id,2),true);
});

test('a new ordinary miss preserves the pending rotation but restarts its passes',()=>{
  let s=answer(mixed(),6,21004,true,true,true);
  s=answer(s,10,21005,true,true);
  s=answer(s,14,21006);
  const row=s.reviews[id];
  assert.equal(row.sourceItem,14);
  assert.deepEqual(row.used,[2,6,10]);
  assert.equal(row.passes,undefined);
  assert.equal(row.independent,0);
  assert.equal(row.stage,0);
  assert.equal(row.due,21011);
  assert.equal(pick(s,row.due),net.variantCount(id)>=20?18:2);
  assert.ok(r.mastered(s,id,3));
});

test('a mixed review accepts only distinct, verified numeric passes from its own rotation',()=>{
  const s=mixed();
  const row=s.reviews[id].others[0];
  assert.deepEqual(row.passes,[7,11,15]);
  for(const passes of [[7,7,15],[7,11],[7,11,15,19],[7,11,3],[7,11,14],[7,11,999],
                       [7,11,'private'],[7,11,{answer:'private'}],[7,,15],{private:true}]){
    row.passes=passes;
    const clean=copy(s);
    assert.equal(r.mastered(s,id,3),false);
    assert.equal(r.mastered(clean,id,3),false);
    assert.equal(clean.reviews[id].others[0].passes,undefined);
    assert.ok(!JSON.stringify(clean).includes('private'));
    assert.deepEqual(copy(clean),clean);
  }
  delete row.passes;
  assert.ok(r.mastered(copy(s),id,3));
});

test('an older book offers a new question without inferring a review from an undated miss',()=>{
  const s=answer({},3,21000);
  r.remember(s,id,2,false,2);
  s.sessions={daily:{ids:[id],pos:0,item:6,variants:{72:6}}};
  s.recent[id]=10;
  const before=JSON.stringify(s);
  const choices=[14,18].filter(i=>i<net.variantCount(id));
  for(const day of [21001,21002]){
    assert.equal(r.another(s,id,2,day),choices[(day+id)%choices.length]);
  }
  assert.equal(r.another(s,id,3,21001),undefined);
  assert.equal(progress(s,2,21001),undefined);
  assert.equal(JSON.stringify(s),before);
});
