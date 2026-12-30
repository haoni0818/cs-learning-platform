'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const browser = {};
vm.runInNewContext(readFileSync(path.join(__dirname, '../deploy/vercel/recall.js'), 'utf8'), {window:browser});
const {queue, pick, record} = browser.GuestRecall;
const rows = (state, day) => JSON.parse(JSON.stringify(queue(state, day)));

test('existing guest progress and unanswered exercises are never inferred to be errors', () => {
  const state = {passed:{2:true}, tries:{1:6}, sessions:{}, days:[20]};
  const before = JSON.stringify(state);
  assert.deepEqual(rows(state, 21), []);
  for (const id of [-1, 24, 1.2, '1']) assert.equal(record(state, id, 0, 21, false), false);
  for (const answer of [null, undefined, 'false', true]) record(state, 1, 0, 21, answer);
  assert.equal(record(state, 1, 0, 21, true, true), false);
  assert.equal(JSON.stringify(state), before);
});

test('due attempts only, one advancement per visit, overdue intervals start on the answer day', () => {
  const state = {};
  assert.ok(record(state, 23, 6, 0, false));
  assert.deepEqual(rows(state, 0), [{id:23, due:1, stage:0, lastItem:6, status:'waiting', day:0}]);
  assert.equal(record(state, 23, 3, 0, false, true), false);
  assert.equal(record(state, 23, 3, 1, true, false), false);
  assert.equal(rows(state, 1)[0].status, 'due');
  assert.ok(record(state, 23, 3, 4, true, true));
  assert.equal(record(state, 23, 2, 4, true, true), false);
  assert.equal(rows(state, 4)[0].due, 7);
  assert.ok(record(state, 23, 0, 7, true, true));
  assert.equal(rows(state, 7)[0].due, 14);
  assert.ok(record(state, 23, 1, 14, true, true));
  assert.deepEqual(rows(state, 16), [{id:23, due:null, stage:3, lastItem:1, status:'kept', day:14}]);
  assert.equal(record(state, 23, 2, 16, false, true), false);
  assert.ok(record(state, 23, 5, 16, false));
  assert.deepEqual(rows(state, 16), [{id:23, due:17, stage:0, lastItem:5, status:'waiting', day:16}]);
});

test('review misses restart tomorrow, ordered by date and skill, with fresh variants', () => {
  const state = {reviews:{}, tries:{}};
  record(state, 3, 1, 2, false);
  record(state, 3, 2, 3, true, true);
  record(state, 3, 4, 6, false, true);
  record(state, 2, 1, 6, false);
  record(state, 9, 1, 1, false);
  assert.deepEqual(rows(state, 6).map(q => q.id), [9, 2, 3]);
  assert.deepEqual(rows(state, 6)[2], {id:3, due:7, stage:0, lastItem:4, status:'waiting', day:6});
  const seen = new Set();
  for (let i=0; i<7; i++) {
    state.tries[3] = i;
    seen.add(pick(state, 3, 7, 9));
  }
  assert.deepEqual(seen, new Set([0,2,3,5,6,7,8]));
  assert.equal(pick(state, 3, 7, 1), 0);
  assert.equal(pick(state, 3, 7, 0), null);
});

test('exact misses remain available, even outside the schedule, without changing it', () => {
  const {remember, book} = browser.GuestRecall;
  const state = {};
  remember(state, 1, 4, true, 2);
  assert.equal(book(state, 0).length, 0);
  remember(state, 1, 5, false, 4);
  assert.equal(book(state, 1)[0].status, 'extra');
  remember(state, 1, 5, true, 4);
  assert.equal(book(state, 1)[0].corrected, true);
  assert.equal(queue(state, 1).length, 0);
  remember(state, 1, 5, false, 1);
  remember(state, 1, 6, false, 2);
  record(state, 1, 6, 1, false);
  record(state, 1, 7, 2, true, true);
  remember(state, 1, 7, true, 1);
  assert.equal(state.skillMisses[1].length, 2);
  assert.equal(state.skillMisses[1][0].index, 6);
  assert.equal(state.skillMisses[1][1].via, 5);
  assert.equal(state.skillMisses[1][1].corrected, false);
  assert.equal(book(state, 3).length, 1);
  assert.equal(book(state, 3)[0].due, 5);
});
