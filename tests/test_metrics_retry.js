'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'school-ui', 'metrics.js'), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function load(request) {
  const sent = [];
  const window = { CS_METRICS_ENABLED: true, addEventListener(name, fn) { this[name] = fn; } };
  vm.runInNewContext(source, {
    window,
    fetch(url, options) {
      sent.push(JSON.parse(options.body).events);
      return request();
    }
  });
  return { window, api: window.CSMetrics, sent };
}

test('sustained offline use retries each event once, without flushing on each click', async () => {
  const { window, api, sent } = load(() => Promise.reject(new Error('offline')));
  for (let seconds = 0; seconds < 100; seconds++) {
    assert.equal(api.track('first_action', { seconds }), true);
    await settle();
  }
  assert.equal(sent.length, 10);
  assert.equal(api._queueLength(), 10);
  window.pagehide();
  await settle();
  api.flush();
  assert.equal(sent.length, 11);
  assert.ok(sent.every(batch => batch.length <= 20));
  assert.equal(api._queueLength(), 0);
  const attempts = sent.flat().map(event => event.seconds).sort((a, b) => a - b);
  assert.deepEqual(attempts, Array.from({ length: 200 }, (_, i) => Math.floor(i / 2)));
});

test('synchronous failure retries only the fresh tail of a mixed batch', () => {
  const { api, sent } = load(() => { throw new Error('offline'); });
  api.dailyComplete(2);
  assert.equal(api._queueLength(), 1);
  api.correctionComplete();
  assert.equal(api._queueLength(), 1);
  api.flush();
  assert.deepEqual(sent.map(batch => batch.map(event => event.type)), [
    ['daily_complete'], ['daily_complete', 'correction_complete'], ['correction_complete']
  ]);
  assert.equal(api._queueLength(), 0);
  for (let i = 0; i < 9; i++) api.feedbackOpen();
  api.dailyComplete(1);
  assert.equal(api._queueLength(), 10, 'completion at the threshold must not flush twice');
});

test('late rejection after opt-out cannot restore events even after re-enabling', async () => {
  let reject;
  const { window, api, sent } = load(() => new Promise((_, fail) => { reject = fail; }));
  api.dailyComplete(2);
  api.correctionStart();
  window.CS_METRICS_ENABLED = false;
  api.flush();
  window.CS_METRICS_ENABLED = true;
  api.feedbackOpen();
  reject(new Error('offline'));
  await settle();
  api.flush();
  assert.deepEqual(sent[1], [{ type: 'feedback_open' }]);
  window.CS_METRICS_ENABLED = false;
  reject(new Error('offline'));
  await settle();
  window.CS_METRICS_ENABLED = true;
  assert.equal(api._queueLength(), 0);
});

test('stalled requests are capped and a full failed buffer can recover', async () => {
  let reject;
  const pending = new Promise((_, fail) => { reject = fail; });
  let offline = true;
  const { api, sent } = load(() => offline ? pending : Promise.resolve({}));
  const accepted = Array.from({ length: 500 }, () => api.feedbackOpen());
  assert.equal(accepted.filter(Boolean).length, 100);
  assert.equal(sent.length, 10);
  reject(new Error('offline'));
  await settle();
  assert.equal(api._queueLength(), 100);
  offline = false;
  api.feedbackOpen();
  await settle();
  assert.deepEqual(sent.slice(10).map(batch => batch.length), [20, 20, 20, 20, 20]);
  assert.equal(api.feedbackOpen(), true);
});
