'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const browser = {};
for (const file of ['recall', 'week-one', 'transfer', 'follow-up', 'card-plan']) {
  vm.runInNewContext(readFileSync(path.join(__dirname, '../deploy/vercel/' + file + '.js'), 'utf8'),
    {window:browser});
}
const {GuestCards, GuestRecall, WeekOne, GuestTransfer} = browser;
const topics = [4,4,3,5,4,4].map(n => ({cards:Array.from({length:n}, () => ({}))}));
const ids = topics.flatMap((t,i) => t.cards.map((_,j) => 10*i+j));
const pick = (state, day, pending) => ({...browser.GoalCard.pick(state, day, topics, pending)});

test('an older Again goes first, including undated legacy ratings, without changing any work', () => {
  const state = {cards:{2:false}, days:[1], passed:{2:true}};
  assert.deepEqual(pick(state, 2), {id:2, reason:'Marked Again'});
  assert.equal(state.cardReviews, undefined);
  GuestCards.record(state, 2, 3, true);
  GuestCards.record(state, 10, 5, false);
  GuestCards.record(state, 21, 4, false);
  const before = JSON.stringify(state);
  assert.deepEqual(pick(state, 7), {id:21, reason:'Marked Again'});
  assert.equal(JSON.stringify(state), before);
  GuestCards.record(state, 21, 7, false);
  assert.equal(pick(state, 7).id, 10);
});

test('recent mistakes link to concepts, excluding unrelated, pending and early cards', () => {
  const state = {};
  // Sunday day 24 miss, due Monday day 25: the concept card links around it.
  GuestRecall.record(state, 18, 0, 24, false);
  assert.deepEqual(pick(state, 24), {id:43, reason:'From a missed question'});
  assert.equal(pick(state, 25).id, 43);
  assert.notEqual(pick(state, 25, [18]).id, 43);
  assert.equal(pick(state, 32).reason, 'New card');
  GuestCards.record(state, 43, 24, true);
  GuestCards.record(state, 43, 25, true);
  assert.notEqual(pick(state, 26).id, 43);
  GuestRecall.record(state, 18, 1, 26, true, true);
  assert.equal(pick(state, 28).reason, 'Due for review');
  const other = {};
  GuestRecall.record(other, 11, 2, 24, false);
  GuestRecall.record(other, 23, 2, 24, false);
  assert.equal(pick(other, 25).reason, 'New card');
});

test('a homework link waits for Shanghai midnight and respects pending transfer questions', () => {
  const id = WeekOne.items[1].id;
  const answers = Object.fromEntries(WeekOne.items.map(q => [q.id, q.answer]));
  answers[id] = GuestTransfer.items[id][0].answer;
  const homework = {id:WeekOne.id, versions:[], draft:{answers}};
  const state = {homework};
  assert.equal(pick(state, 46).reason, 'New card');
  // Submitted just before Shanghai midnight into Monday day 46 (Sunday day 45),
  // so the homework check is due on day 46 itself.
  const submitted = new Date(46*86400000 - 8*3600000 - 1).toISOString();
  homework.versions.push({version:1, submitted, answers});
  const before = JSON.stringify(state);
  assert.equal(pick(state, 45).reason, 'New card');
  assert.deepEqual(pick(state, 46), {id:2, reason:'From homework'});
  assert.notEqual(pick(state, 46, [id]).id, 2);
  assert.notEqual(pick(state, 46, [2]).id, 2);
  assert.equal(JSON.stringify(state), before);
  const retry = JSON.parse(before);
  // A scheduled miss on Sunday day 52 moves the check to Monday day 53 and
  // the concept card still links on the day of that failed transfer.
  assert.ok(browser.GuestFollowUp.record(retry, id, 0, 52, false, true));
  retry.logs = {52:[{id, index:0, scheduled:true, correct:false},
    {id:8, index:0, scheduled:false, correct:true}, {id:16, index:0, scheduled:false, correct:true}]};
  assert.deepEqual(pick(retry, 52), {id:2, reason:'From homework'});
  homework.versions.push({version:2, submitted, answers:{...answers, [id]:WeekOne.items[1].answer}});
  assert.equal(pick(state, 46).reason, 'New card');
});

test('one rating per day introduces every concept and keeps older cards in rotation', () => {
  for (const known of [() => false, () => true, id => id !== 0, (_,d) => d%3 !== 0]) {
    const state = {goalCards:{}};
    const picks = [];
    for (let d=1; d<=120; d++) {
      const pending = [0,1,2].map(i => (d*3+i)*7%24);
      const {id} = pick(state, d, pending);
      assert.ok(GuestCards.record(state, id, d, known(id,d)));
      state.goalCards[d] = id;
      delete state.goalCards[d-90];
      picks.push(id);
    }
    assert.equal(new Set(picks.slice(0,72)).size, ids.length);
    assert.equal(new Set(picks.slice(-48)).size, ids.length);
    assert.equal(state.passed, undefined);
    assert.equal(state.days, undefined);
  }
});

test('a full deck between due dates skips today’s ratings and keeps the review dates', () => {
  const state = {};
  for (const id of ids) {
    GuestCards.record(state, id, 5, true);
    GuestCards.record(state, id, 6, true);
  }
  GuestCards.record(state, 0, 7, false);
  const before = JSON.stringify(state);
  assert.deepEqual(pick(state, 7), {id:1, reason:'Recall practice'});
  assert.equal(JSON.stringify(state), before);
});
