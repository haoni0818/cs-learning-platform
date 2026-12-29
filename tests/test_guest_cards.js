'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const browser = {};
vm.runInNewContext(readFileSync(path.join(__dirname, '../deploy/vercel/recall.js'), 'utf8'), {window:browser});
const {entry, queue, record} = browser.GuestCards;
const copy = value => JSON.parse(JSON.stringify(value));

test('old self-ratings do not invent a schedule or modify exercise and day records', () => {
  const state = {cards:{0:true, 2:false}, days:[30], tries:{0:2}, passed:{0:true}, sessions:{}, logs:{}};
  browser.GuestRecall.record(state, 0, 2, 30, false);
  const before = copy(state);
  assert.deepEqual(copy(queue(state, 31)), []);
  assert.equal(entry(state, 2), null);
  assert.ok(record(state, 0, 31, true));
  assert.deepEqual(copy(entry(state, 0)), {id:0, stage:1, day:31, due:32, known:true});
  assert.equal(state.cards[2], false);
  assert.equal(entry(state, 2), null);
  const restored = copy(state);
  delete restored.cardReviews;
  assert.deepEqual(restored, before);
});

test('due successes grow the interval from the rating day and cap it at two weeks', () => {
  const state = {};
  for (const [day, stage, due] of [[0,1,1], [1,2,4], [6,3,13], [13,4,27], [27,4,41]]) {
    assert.ok(record(state, 34, day, true));
    const expected = {id:34, stage, due, day, known:true};
    assert.deepEqual(copy(entry(copy(state), 34)), expected);
    assert.deepEqual(copy(queue(state, due-1)), [{...expected, status:'waiting'}]);
    assert.deepEqual(copy(queue(state, due)), [{...expected, status:'due'}]);
    assert.ok(record(state, 34, day, true));
    assert.deepEqual(copy(entry(state, 34)), expected);
  }
  assert.ok(record(state, 34, 35, true));
  assert.deepEqual(copy(entry(state, 34)), {id:34, stage:4, day:35, due:41, known:true});
  assert.equal(record(state, 34, 34, false), false);
  assert.equal(state.cards[34], true);
});

test('Again shortens a long wait and a same-day retry cannot move tomorrow’s review', () => {
  const state = {};
  record(state, 20, 1, true);
  record(state, 20, 2, true);
  assert.ok(record(state, 20, 3, false));
  assert.deepEqual(copy(entry(state, 20)), {id:20, stage:0, due:4, day:3, known:false});
  assert.equal(state.cards[20], false);
  assert.ok(record(state, 20, 3, true));
  assert.deepEqual(copy(entry(state, 20)), {id:20, stage:1, due:4, day:3, known:true});
  assert.ok(record(state, 20, 4, true));
  assert.equal(entry(state, 20).due, 7);
  assert.ok(record(state, 20, 7, false));
  assert.ok(record(state, 20, 8, true));
  assert.deepEqual(copy(entry(state, 20)), {id:20, stage:1, due:9, day:8, known:true});
});

test('all 24 cards have distinct keys and sort by due date then numeric ID', () => {
  const state = {};
  const ids = [4,4,3,5,4,4].flatMap((size,i) => Array.from({length:size}, (_,j) => i*10+j));
  for (const id of ids.slice().reverse()) assert.ok(record(state, id, id===53 ? 3 : 5, id%2===0));
  const rows = copy(queue(state, 4));
  assert.deepEqual(rows.map(r=>r.id), [53,...ids.slice(0,-1)]);
  assert.equal(rows.filter(r=>r.status==='due').length, 1);
  assert.equal(rows.filter(r=>r.known).length, 13);
  assert.deepEqual(Object.keys(state).sort(), ['cardReviews','cards']);
  assert.deepEqual(Object.keys(state.cardReviews[0]).sort(), ['day','due','stage']);
});

test('invalid input, unsafe arithmetic and corrupted storage do not create reviews', () => {
  const state = {};
  for (const id of [-1,4,9,14,23,35,44,54,0.5,'0',null,Infinity]) {
    assert.equal(record(state, id, 21, true), false);
    assert.equal(entry(state, id), null);
  }
  for (const day of [NaN,-1,4.4,'21',Number.MAX_SAFE_INTEGER]) assert.equal(record(state, 0, day, false), false);
  for (const known of [0,1,'false',null,undefined]) assert.equal(record(state, 0, 1, known), false);
  assert.deepEqual(state, {});
  assert.equal(record(null, 0, 1, true), false);
  const bad = {cards:{0:true,1:true,2:true,3:true,10:false}, cardReviews:{
    0:{day:1,stage:1,due:10}, 1:{day:1,stage:2,due:1}, 2:{day:0,stage:5,due:14},
    3:{day:1,stage:0,due:2}, 10:{day:'1',stage:0,due:2},
  }};
  assert.deepEqual(copy(queue(bad, 100)), []);
  assert.ok(record(bad, 0, 1, true));
  assert.equal(entry(bad, 0).due, 2);
  assert.deepEqual(copy(queue(bad, -1)), []);
});

test('confidence picked before flipping is tallied against the self-rating only', () => {
  const {recordConfidence, calibration, confidenceLevels} = browser.GuestCards;
  assert.deepEqual(copy(confidenceLevels), ['guess', 'unsure', 'sure']);
  const state = {};
  assert.equal(calibration(state), null);
  assert.ok(recordConfidence(state, 'sure', true));
  assert.ok(recordConfidence(state, 'sure', false));
  assert.ok(recordConfidence(state, 'guess', true));
  assert.deepEqual(copy(calibration(state)), {guess:[1,1], sure:[2,1]});
  // A tally is not scheduling or evidence: no card, review or day appears.
  assert.deepEqual(Object.keys(state), ['cardConfidence']);
  for (const level of ['certain', 'Sure', '', null, undefined, 2]) {
    assert.equal(recordConfidence(state, level, true), false);
  }
  for (const known of [0, 1, 'true', null, undefined]) {
    assert.equal(recordConfidence(state, 'sure', known), false);
  }
  assert.deepEqual(copy(calibration(state)), {guess:[1,1], sure:[2,1]});
});

test('corrupted confidence tallies are rejected as a unit and never trusted', () => {
  const {recordConfidence, calibration} = browser.GuestCards;
  for (const saved of [
    {sure:[2,3]}, {sure:[-1,0]}, {sure:[1.5,1]}, {sure:['2',1]}, {sure:[2]},
    {sure:[1000001,0]}, {sure:'private'},
    {sure:[1,1], unsure:[0,1]}, 'sure', [1,1],
  ]) {
    assert.equal(calibration({cardConfidence:saved}), null, JSON.stringify(saved));
  }
  // Unknown levels from a newer client are ignored, not carried along.
  assert.deepEqual(copy(calibration({cardConfidence:{other:[1,1], sure:[1,1]}})), {sure:[1,1]});
  // An empty level carries no information and is dropped, not displayed.
  assert.deepEqual(copy(calibration({cardConfidence:{guess:[0,0], sure:[3,2]}})), {sure:[3,2]});
  assert.equal(calibration({cardConfidence:{guess:[0,0]}}), null);
  // Recording over corrupted storage starts a clean tally instead of
  // adding to numbers that cannot be trusted.
  const state = {cardConfidence:{sure:[2,3]}};
  assert.ok(recordConfidence(state, 'unsure', false));
  assert.deepEqual(copy(calibration(state)), {unsure:[1,0]});
  const full = {cardConfidence:{sure:[1000000,999999]}};
  assert.equal(recordConfidence(full, 'sure', true), false);
  assert.deepEqual(copy(calibration(full)), {sure:[1000000,999999]});
});
