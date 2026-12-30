'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const browser = {};
for (const file of ['week-one', 'transfer', 'follow-up']) {
  vm.runInNewContext(readFileSync(path.join(__dirname, '../deploy/vercel/' + file + '.js'), 'utf8'),
    {window:browser});
}
const {record} = browser.GuestFollowUp;
const rows = (state, day) => JSON.parse(JSON.stringify(browser.GuestFollowUp.rows(state, day)));
const week = browser.WeekOne;
const id = n => week.items[n - 1].id;
const answers = Object.fromEntries(week.items.map(q => [q.id, q.answer]));
function student() {
  return {days:[10], reviews:{0:{stage:1}}, cards:{4:true}, homework:{id:week.id, versions:[]}};
}
function submit(state, day, wrong, offset = 0) {
  const response = {...answers};
  for (const n of wrong) response[id(n)] = browser.GuestTransfer.items[id(n)][0].answer;
  const submitted = new Date(day * 86400000 - 8 * 3600000 + offset).toISOString();
  const history = state.homework.versions;
  history.push({version:history.length + 1, submitted, answers:response});
}

test('only actual submitted misses produce rows, across Shanghai midnight and independent of drafts', () => {
  const state = student();
  state.homework.draft = {answers:{...answers, [id(1)]:'12'}};
  assert.deepEqual(rows(state, 10), []);
  // Just before Shanghai midnight into Monday day 11 is still Sunday day 10,
  // so that miss is due on day 11 while Monday's misses wait until day 18.
  submit(state, 11, [2], -1);
  submit(state, 11, [1,2,3,4,5,6,7,8]);
  state.homework.draft = {answers:{...answers}};
  const before = JSON.stringify(state);
  const all = rows(state, 11);
  assert.deepEqual(all.map(r => r.number), [2,1,3,4,5,6,7,8]);
  assert.deepEqual(all.map(r => r.skill), [2,0,3,1,5,4,6,6]);
  assert.deepEqual(all[0], {id:id(2), number:2, skill:2, stage:0, due:11, status:'due',
    index:0, corrected:false, misses:[], day:10});
  assert.ok(all.slice(1).every(r => r.due === 18 && r.status === 'waiting'));
  assert.equal(JSON.stringify(state), before);
});

test('reviews advance once per due visit and grow from the actual review day', () => {
  const state = student();
  submit(state, 10, [7,8]);
  const before = JSON.stringify(state);
  const review = day => rows(state, day).find(r => r.number === 7);
  const pass = day => record(state, id(7), review(day).index, day, true, true);
  assert.equal(pass(10), false);
  // Due Monday day 11 but answered overdue in the following week (day 19),
  // so the next check is the Monday after the answer week.
  assert.ok(pass(19));
  assert.equal(pass(19), false);
  assert.equal(pass(24), false);
  assert.equal(review(24).due, 25);
  assert.equal(review(24).index, 1);
  assert.ok(pass(25));
  assert.equal(review(25).due, 32);
  assert.ok(pass(32));
  assert.equal(review(33).stage, 3);
  assert.equal(review(33).due, null);
  assert.equal(review(33).status, 'kept');
  assert.equal(pass(34), false);
  assert.equal(rows(state, 34)[0].id, id(8));
  const {followUps, ...rest} = state;
  assert.equal(JSON.stringify(rest), before);
  assert.deepEqual(Object.keys(followUps), [id(7)]);
});

test('extra practice updates exact misses only, a missed scheduled review restarts next week', () => {
  const state = student();
  submit(state, 10, [1]);
  const first = day => rows(state, day)[0];
  assert.ok(record(state, id(1), 0, 11, true, true));
  assert.ok(record(state, id(1), 4, 12, false, false));
  assert.ok(record(state, id(1), 4, 12, false, false));
  assert.deepEqual(first(12).misses, [{index:4, corrected:false}]);
  browser.GuestFollowUp.rows(state, 12)[0].misses[0].corrected = true;
  assert.equal(first(12).misses[0].corrected, false);
  assert.ok(record(state, id(1), 4, 18, true, false));
  assert.equal(first(18).due, 18);
  assert.equal(first(18).stage, 1);
  assert.equal(first(18).index, 1);
  assert.ok(record(state, id(1), 1, 18, false, true));
  assert.equal(first(18).stage, 0);
  assert.equal(first(18).due, 25);
  assert.equal(first(18).index, 2);
  assert.deepEqual(first(18).misses, [{index:1, corrected:false}, {index:4, corrected:true}]);
  assert.equal(record(state, id(1), 2, 18, true, true), false);
});

test('unchanged answers and corrections keep their dates, a relapse opens a new cycle', () => {
  const state = student();
  // Sunday day 24 misses are due Monday day 25; a new Monday miss waits to day 32.
  submit(state, 24, [1,2,3]);
  submit(state, 25, [2,3,4]);
  assert.deepEqual(rows(state, 25).map(r => r.number), [2,3,1,4]);
  assert.deepEqual(rows(state, 25).map(r => r.due), [25,25,25,32]);
  assert.ok(record(state, id(2), 0, 25, true, true));
  assert.ok(record(state, id(2), 5, 25, false, false));
  submit(state, 26, []);
  const review = day => rows(state, day).find(r => r.number === 2);
  assert.ok(review(26).corrected);
  assert.equal(review(26).due, 32);
  assert.equal(review(26).stage, 1);
  submit(state, 33, [2], 10);
  assert.equal(review(33).corrected, false);
  assert.equal(review(33).stage, 0);
  assert.equal(review(33).due, 39);
  assert.deepEqual(review(33).misses, [{index:5, corrected:false}]);
});

test('foreign assignments, invalid receipts and invalid attempts cannot create reviews', () => {
  const state = student();
  submit(state, 8, []);
  assert.deepEqual(rows(state, 20), []);
  submit(state, 10, [3]);
  const before = JSON.stringify(state);
  for (const bad of [id(1), '__proto__', 1, null]) {
    assert.equal(record(state, bad, 0, 11, true, true), false);
  }
  const end = browser.GuestTransfer.items[id(3)].length;
  for (const args of [[0, 9, true], [0, 11, null], [0, 11, true, 1], [0, NaN, true], [end, 11, false], [-1, 11, false]]) {
    assert.equal(record(state, id(3), ...args), false);
  }
  assert.equal(JSON.stringify(state), before);
  for (const patch of [{version:8}, {answers:{}}, {submitted:'invalid'}]) {
    const broken = JSON.parse(before);
    Object.assign(broken.homework.versions[1], patch);
    assert.deepEqual(rows(broken, 20), []);
  }
  state.homework.id = 'another-assignment';
  assert.deepEqual(rows(state, 20), []);
});

test('Spring Festival break defers a homework check to 20864 and blocks it during the break', () => {
  const state = student();
  // Missed on Monday 20850; next Monday 20857 is inside 20854..20862.
  submit(state, 20850, [1]);
  const first = day => rows(state, day)[0];
  assert.equal(first(20853).due, 20864);
  assert.equal(first(20853).status, 'waiting');
  assert.equal(first(20857).status, 'waiting');
  assert.equal(first(20862).status, 'waiting');
  assert.equal(record(state, id(1), 0, 20857, true, true), false);
  assert.equal(first(20863).status, 'waiting');
  assert.equal(first(20864).status, 'due');
  assert.ok(record(state, id(1), 0, 20864, true, true));
  assert.equal(first(20864).due, 20871);
  assert.equal(first(20864).stage, 1);
});
