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
  submit(state, 10, [2], -1);
  submit(state, 10, [1,2,3,4,5,6,7,8]);
  state.homework.draft = {answers:{...answers}};
  const before = JSON.stringify(state);
  const all = rows(state, 10);
  assert.deepEqual(all.map(r => r.number), [2,1,3,4,5,6,7,8]);
  assert.deepEqual(all.map(r => r.skill), [2,0,3,1,5,4,6,6]);
  assert.deepEqual(all[0], {id:id(2), number:2, skill:2, stage:0, due:10, status:'due',
    index:0, corrected:false, misses:[], day:9});
  assert.ok(all.slice(1).every(r => r.due === 11 && r.status === 'waiting'));
  assert.equal(JSON.stringify(state), before);
});

test('reviews advance once per due visit and grow from the actual review day', () => {
  const state = student();
  submit(state, 10, [7,8]);
  const before = JSON.stringify(state);
  const review = day => rows(state, day).find(r => r.number === 7);
  const pass = day => record(state, id(7), review(day).index, day, true, true);
  assert.equal(pass(10), false);
  assert.ok(pass(12));
  assert.equal(pass(12), false);
  assert.equal(pass(14), false);
  assert.equal(review(14).due, 15);
  assert.equal(review(14).index, 1);
  assert.ok(pass(15));
  assert.equal(review(15).due, 22);
  assert.ok(pass(22));
  assert.equal(review(23).stage, 3);
  assert.equal(review(23).due, null);
  assert.equal(review(23).status, 'kept');
  assert.equal(pass(24), false);
  assert.equal(rows(state, 24)[0].id, id(8));
  const {followUps, ...rest} = state;
  assert.equal(JSON.stringify(rest), before);
  assert.deepEqual(Object.keys(followUps), [id(7)]);
});

test('extra practice updates exact misses only, a missed scheduled review restarts tomorrow', () => {
  const state = student();
  submit(state, 10, [1]);
  const first = day => rows(state, day)[0];
  assert.ok(record(state, id(1), 0, 11, true, true));
  assert.ok(record(state, id(1), 4, 12, false, false));
  assert.ok(record(state, id(1), 4, 12, false, false));
  assert.deepEqual(first(12).misses, [{index:4, corrected:false}]);
  browser.GuestFollowUp.rows(state, 12)[0].misses[0].corrected = true;
  assert.equal(first(12).misses[0].corrected, false);
  assert.ok(record(state, id(1), 4, 14, true, false));
  assert.equal(first(14).due, 14);
  assert.equal(first(14).stage, 1);
  assert.equal(first(14).index, 1);
  assert.ok(record(state, id(1), 1, 14, false, true));
  assert.equal(first(14).stage, 0);
  assert.equal(first(14).due, 15);
  assert.equal(first(14).index, 2);
  assert.deepEqual(first(14).misses, [{index:1, corrected:false}, {index:4, corrected:true}]);
  assert.equal(record(state, id(1), 2, 14, true, true), false);
});

test('unchanged answers and corrections keep their dates, a relapse opens a new cycle', () => {
  const state = student();
  submit(state, 20, [1,2,3]);
  submit(state, 21, [2,3,4]);
  assert.deepEqual(rows(state, 21).map(r => r.number), [2,3,1,4]);
  assert.deepEqual(rows(state, 21).map(r => r.due), [21,21,21,22]);
  assert.ok(record(state, id(2), 0, 21, true, true));
  assert.ok(record(state, id(2), 5, 21, false, false));
  submit(state, 22, []);
  const review = () => rows(state, 22).find(r => r.number === 2);
  assert.ok(review().corrected);
  assert.equal(review().due, 24);
  assert.equal(review().stage, 1);
  submit(state, 22, [2], 10);
  assert.equal(review().corrected, false);
  assert.equal(review().stage, 0);
  assert.equal(review().due, 23);
  assert.deepEqual(review().misses, [{index:5, corrected:false}]);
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
