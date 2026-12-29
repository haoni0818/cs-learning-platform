'use strict';
/* Node test: emitter is off by default and strips non-allowlisted fields. */
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'school-ui', 'metrics.js'), 'utf8');
assert.ok(!source.includes('innerHTML'), 'metrics.js must not use innerHTML');

function load(enabled) {
  const sent = [];
  const sandbox = {
    console,
    fetch: (url, options) => { sent.push({ url, body: JSON.parse(options.body) }); return Promise.resolve({}); },
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  if (enabled) sandbox.window.CS_METRICS_ENABLED = true;
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return { api: sandbox.window.CSMetrics, sent };
}

// Default off: nothing queued, nothing sent.
let { api, sent } = load(false);
assert.strictEqual(api.todayView(), false);
assert.strictEqual(api.track('daily_complete', { first_try_correct: 2 }), false);
api.flush();
assert.strictEqual(sent.length, 0);

// Enabled: allowlisted fields only; identity/content fields never leave.
({ api, sent } = load(true));
api.todayView();
api.primaryTaskClick('daily');
api.firstAction();
api.firstAction(); // once only
api.track('daily_complete', { first_try_correct: 2, student_id: 'x', answer: 'y' });
assert.strictEqual(api.track('page_view', {}), false);
api.flush();
assert.strictEqual(sent.length, 1);
const events = sent[0].body.events;
assert.deepStrictEqual(events.map(e => e.type),
  ['today_view', 'primary_task_click', 'first_action', 'daily_complete']);
assert.deepStrictEqual(Object.keys(events[3]).sort(), ['first_try_correct', 'type']);
assert.ok(!JSON.stringify(events).includes('student_id'));
console.log('test_metrics.js OK');
