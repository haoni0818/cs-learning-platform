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

test('an older book offers a new question without inferring a review from an undated miss',()=>{
  const s=answer({},3,21000);
  r.remember(s,id,2,false,2);
  s.sessions={daily:{ids:[id],pos:0,item:6,variants:{72:6}}};
  s.recent[id]=10;
  const before=JSON.stringify(s);
  assert.equal(r.another(s,id,2,21001),14);
  assert.equal(r.another(s,id,3,21001),undefined);
  assert.equal(progress(s,2,21001),undefined);
  assert.equal(JSON.stringify(s),before);
});
