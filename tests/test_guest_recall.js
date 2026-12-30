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

test('due attempts only, one advancement per visit, overdue checks land next natural week', () => {
  const state = {};
  // Day 0 is a Thursday; the next natural week starts on Monday day 4.
  assert.ok(record(state, 23, 6, 0, false));
  assert.deepEqual(rows(state, 0), [{id:23, due:4, stage:0, lastItem:6, status:'waiting', day:0}]);
  assert.equal(record(state, 23, 3, 0, false, true), false);
  assert.equal(record(state, 23, 3, 1, true, false), false);
  assert.equal(rows(state, 3)[0].status, 'waiting');
  assert.equal(rows(state, 4)[0].status, 'due');
  // Answered overdue on day 6, so the next check is Monday of the week after.
  assert.ok(record(state, 23, 3, 6, true, true));
  assert.equal(record(state, 23, 2, 6, true, true), false);
  assert.equal(rows(state, 6)[0].due, 11);
  assert.ok(record(state, 23, 0, 11, true, true));
  assert.equal(rows(state, 11)[0].due, 18);
  assert.ok(record(state, 23, 1, 18, true, true));
  assert.deepEqual(rows(state, 20), [{id:23, due:null, stage:3, lastItem:1, status:'kept', day:18}]);
  assert.equal(record(state, 23, 2, 20, false, true), false);
  assert.ok(record(state, 23, 5, 20, false));
  assert.deepEqual(rows(state, 20), [{id:23, due:25, stage:0, lastItem:5, status:'waiting', day:20}]);
});

test('review misses restart next natural week, ordered by date and skill, with fresh variants', () => {
  const state = {reviews:{}, tries:{}};
  record(state, 3, 1, 2, false);
  record(state, 3, 2, 4, true, true);
  record(state, 3, 4, 11, false, true);
  record(state, 2, 1, 11, false);
  record(state, 9, 1, 1, false);
  assert.deepEqual(rows(state, 11).map(q => q.id), [9, 2, 3]);
  assert.deepEqual(rows(state, 11)[2], {id:3, due:18, stage:0, lastItem:4, status:'waiting', day:11});
  const seen = new Set();
  for (let i=0; i<7; i++) {
    state.tries[3] = i;
    seen.add(pick(state, 3, 18, 9));
  }
  assert.deepEqual(seen, new Set([0,2,3,5,6,7,8]));
  assert.equal(pick(state, 3, 18, 1), 0);
  assert.equal(pick(state, 3, 18, 0), null);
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
  record(state, 1, 7, 4, true, true);
  remember(state, 1, 7, true, 1);
  assert.equal(state.skillMisses[1].length, 2);
  assert.equal(state.skillMisses[1][0].index, 6);
  assert.equal(state.skillMisses[1][1].via, 5);
  assert.equal(state.skillMisses[1][1].corrected, false);
  assert.equal(book(state, 10).length, 1);
  assert.equal(book(state, 10)[0].due, 11);
});

test('a later check cannot dismiss another origin, an open variant or a scheduled review',()=>{
  const {book}=browser.GuestRecall;
  const passed={index:0,via:4,quickCheck:true,quickDay:100,quickPassed:102,corrected:false};
  const state={skillMisses:{1:[passed]}};
  for(const patch of [{via:5},{via:6},{via:12},{quickPassed:101},{quickPassed:104},{quickDay:103}]){
    const row=book({skillMisses:{1:[{...passed,...patch}]}},103)[0];
    assert.equal(row.status,'extra');
    assert.equal(row.retry,0);
  }
  state.skillMisses[1].push({index:1,via:4,corrected:false});
  assert.equal(book(state,103)[0].retry,1);
  state.skillMisses[1].pop();
  record(state,1,2,103,false);
  assert.equal(book(state,103)[0].status,'waiting');
  const due=book(state,109)[0];
  assert.equal(due.status,'due');
  assert.equal(due.retry,undefined);
});

test('Spring Festival break defers due dates to 20864 and nothing is due during it', () => {
  // Holiday is day 20854..20862; 20850 and 20857 and 20864 are Mondays.
  const deferred = {};
  assert.ok(record(deferred, 1, 0, 20850, false));
  // Next Monday 20857 falls inside the break, so the check moves to 20864.
  assert.deepEqual(rows(deferred, 20853),
    [{id:1, due:20864, stage:0, lastItem:0, status:'waiting', day:20850}]);
  assert.equal(rows(deferred, 20857)[0].status, 'waiting');
  assert.equal(rows(deferred, 20862)[0].status, 'waiting');
  assert.equal(rows(deferred, 20863)[0].status, 'waiting');
  assert.equal(rows(deferred, 20864)[0].status, 'due');
  assert.ok(record(deferred, 1, 1, 20864, true, true));
  assert.equal(rows(deferred, 20864)[0].due, 20871);

  // A check already due before the break is not overdue during it.
  const overdue = {};
  assert.ok(record(overdue, 2, 0, 20843, false));
  assert.equal(rows(overdue, 20853)[0].status, 'due');
  assert.equal(rows(overdue, 20854)[0].status, 'waiting');
  assert.equal(rows(overdue, 20862)[0].status, 'waiting');
  assert.equal(rows(overdue, 20863)[0].status, 'due');

  // A hinted pass still retries tomorrow, unless tomorrow is in the break.
  const helped = {};
  assert.ok(record(helped, 3, 0, 20843, false));
  assert.ok(record(helped, 3, 1, 20853, true, true, true));
  assert.deepEqual(rows(helped, 20853),
    [{id:3, due:20864, stage:0, lastItem:1, status:'waiting', day:20853, assisted:true, independent:0}]);
  assert.equal(rows(helped, 20854)[0].status, 'waiting');
  assert.equal(rows(helped, 20864)[0].status, 'due');
});
