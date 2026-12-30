'use strict';

// Patrol 2026-12-30 15:55 regressions: double-encoded question ids,
// empty/invalid inputs crashing pure UI engines, NaN copy/widths, and
// corrupt profile storage throwing out of read().

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const load = (file, sandbox = {window: {}}) => {
  vm.runInNewContext(readFileSync(path.join(__dirname, file), 'utf8'), sandbox);
  return sandbox;
};
const source = file => readFileSync(path.join(__dirname, file), 'utf8');

test('due queue rejects bad items/today and copy never shows NaN', () => {
  const {window} = load('../web/school-ui/due-queue.js');
  const {plan, deferralCopy} = window.DueQueue;
  assert.throws(() => plan(null, 20000), /Unknown due-queue/);
  assert.throws(() => plan([null], 20000), /Unknown due-queue/);
  assert.throws(() => plan([], NaN), /Invalid due-queue day/);
  assert.equal(deferralCopy(NaN, 20001), '');
  assert.equal(deferralCopy(-2, 20001), '');
  assert.match(deferralCopy(2.9, Infinity), /^2 more are paced over/);
  assert.match(deferralCopy(1, 20001), /^1 more is paced from/);
});

test('today task tolerates null input and non-array candidates', () => {
  const {window} = load('../web/school-ui/today-task.js');
  assert.equal(window.TodayTask.plan(null).primary, null);
  assert.equal(window.TodayTask.plan({candidates: 'x'}).state, 'empty');
  assert.equal(window.TodayTask.dailyState(null).allDone, false);
});

test('mastery map tolerates empty/unknown evidence', () => {
  const {window} = load('../web/school-ui/mastery-map.js');
  const map = window.MasteryMap;
  assert.equal(map.medianState(null), 'unseen');
  assert.equal(map.guestSkill(null, 1).state, 'unseen');
  const summary = map.chapterSummary({chapter: 1, nodes: [{state: 'bogus'}]});
  assert.equal(summary.total, 1);
  assert.equal(summary.proven, 0);
  assert.ok(Object.values(summary.counts).every(Number.isFinite));
  assert.equal(map.chapterSummary(null).total, 0);
});

test('evidence signal tolerates null attempt/counts', () => {
  const {window} = load('../web/school-ui/evidence-signal.js');
  assert.equal(window.EvidenceSignal.classify(null), 'completed');
  assert.equal(window.EvidenceSignal.dailyBadges(null).length, 1);
});

test('timed paper does not double-encode the question id', () => {
  const src = source('../web/school-ui/timed-paper.js');
  assert.match(src, /const run=page,id=encodeURIComponent\(item\.question_id\)/);
  assert.doesNotMatch(src, /questions\/'\+encodeURIComponent\(id\)/);
  assert.match(src, /questions\/'\+id\+'\/image'/);
});

test('empty/invalid server fields have guards', () => {
  assert.match(source('../web/school-ui/insights.js'),
    /split\('_'\)\[2\]\?\.\[0\]/);
  assert.match(source('../web/school-ui/study-map.js'),
    /Number\.isFinite\(Date\.parse\(data\.day\)\)/);
  // 02:55 patrol: counts now go through the tally clamp before the width.
  assert.match(source('../web/school-ui/paper-drill.js'),
    /const \[completed,total\]=tally\(data\.completed,data\.total\);/);
  assert.match(source('../web/school-ui/peer-checkpoint.js'),
    /assessed\?passed\*100\/assessed:0/);
  const creator = source('../web/school-ui/creator.js');
  assert.match(creator, /create\.disabled=true/);
  assert.match(creator, /No topics available yet/);
  assert.match(creator, /aliases:Array\.isArray\(r\.aliases\)\?r\.aliases\.filter/);
});

test('paper filter honours reduced motion', () => {
  assert.match(source('../web/school-ui/paper-filter.css'),
    /prefers-reduced-motion:reduce\)\{\.pf-freq-item,\.pf-answer-btn\{transition:none\}/);
});

test('corrupt profile storage does not throw out of read()', () => {
  const src = source('../deploy/vercel/profiles.js');
  assert.match(src, /typeof result!=='object'\|\|Array\.isArray\(result\)/);
  assert.match(src, /Corrupt bytes go back untouched/);
});
