'use strict';

// Patrol 2026-12-30 15:25 regressions:
// - DueQueue.plan spun forever on an unknown item kind or a
//   non-positive cap (browser freeze); it now fails fast.
// - G12 insights render crashed when the item list was empty but a
//   returned/pending row existed (questions[0] was undefined).

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const load = (file, sandbox) => {
  vm.runInNewContext(readFileSync(path.join(__dirname, file), 'utf8'), sandbox);
  return sandbox;
};

test('due queue rejects unknown kinds and bad caps instead of hanging', () => {
  const {window} = load('../web/school-ui/due-queue.js', {window: {}});
  const {plan} = window.DueQueue;
  const item = {kind: 'quiz', due: 20000, skill: 's', id: 1};
  assert.throws(() => plan([item], 20000), /Unknown due-queue/);
  const mistake = {kind: 'mistake', due: 20000, skill: 's', id: 1};
  assert.throws(() => plan([mistake], 20000, {caps: {mistake: 0}}),
    /Unknown due-queue/);
  assert.throws(() => plan([mistake], 20000, {caps: {mistake: 1.5}}),
    /Unknown due-queue/);
  assert.equal(plan([mistake], 20000, {caps: {mistake: 1}}).today.length, 1);
});

test('g12 insights render with no items resets instead of crashing', () => {
  const sandbox = load('../deploy/vercel/g12-insights.js', {window: {}});
  const host = {open: true, hidden: false, replaceChildren() {}};
  const add = () => { throw new Error('must not render rows'); };
  const insights = sandbox.createG12Insights(host, [], add);
  insights.render([{versions: [{feedback: {marks: {}}}]}]);
  assert.equal(host.hidden, true);
});
