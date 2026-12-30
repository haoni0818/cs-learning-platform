'use strict';

// Patrol 2026-12-31 01:25 (JS): StudyMap background-refresh failure and
// focus loss, focus-loss cluster (exam badges / materials / review /
// class relay / daily history / accounts / feedback check), metrics
// HTTP-error retry, and overflow-date guards. Collection switches are
// untouched (still off by default); only error handling changed.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ui = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

test('study-map background refresh failure keeps the loaded map', () => {
  const src = ui('study-map.js');
  assert.match(src, /if\(data&&root\.querySelector\('\.sm-banner'\)\)/);
  assert.match(src, /Showing your last loaded map/);
  assert.match(src, /querySelector\('\.sm-refresh-error'\)\?\.remove\(\)/);
  // The wipe-to-error path remains only for the first load.
  assert.match(src, /data=null;root\.replaceChildren\(\);\s*\n\s*const err=box\(root,'sm-note'\)/);
});

test('study-map background re-render restores focus to the same control', () => {
  const src = ui('study-map.js');
  assert.match(src, /const restoreFocus=\(\)=>/);
  assert.match(src, /if\(mode==='calendar'\)\{calendar\(\);restoreFocus\(\);return;\}/);
  assert.match(src, /\}else restoreFocus\(\);/);
  // Show more moves focus to the next Show more / newly revealed card.
  assert.match(src, /cards\[shown\]\?\.querySelector\('button'\)/);
});

test('study-map date label rejects malformed dates instead of slicing garbage', () => {
  const src = ui('study-map.js');
  // 02:55 patrol strengthened this to a real-date round trip (02/31 too).
  assert.match(src, /const realDay=d=>\{/);
  assert.match(src, /parsed\.toISOString\(\)\.slice\(0,10\)===d/);
  assert.match(src, /const date=d=>realDay\(d\)\?d\.slice\(5\)/);
});

test('exam-badges Suggested button does not drop focus when it self-disables', () => {
  const src = ui('exam-badges.js');
  assert.match(src, /document\.activeElement===reset&&reset\.disabled/);
  assert.match(src, /\(select\.disabled\?input:select\)\.focus/);
});

test('materials download and toggle failure return focus', () => {
  const src = ui('materials.js');
  assert.match(src, /const wasFocused=document\.activeElement===b;/);
  assert.match(src, /wasFocused&&b\.isConnected&&document\.activeElement===document\.body/);
  assert.match(src, /error\(err\); change\.disabled=false;\s*\n\s*if \(document\.activeElement===document\.body\) change\.focus/);
});

test('review publish failure returns focus to the publish button', () => {
  const src = ui('review.js');
  assert.match(src, /\(button\.disabled\?score:button\)\.focus\(\{preventScroll:true\}\)/);
  assert.match(src, /score\.focus\(\{preventScroll:true\}\);/);
});

test('class-relay focus restore matches summary and does not drift rl-next', () => {
  const src = ui('class-relay.js');
  assert.match(src, /n\.tagName===keepTag&&n\.className===keep/);
  assert.match(src, /!n\.classList\.contains\('rl-next'\)\|\|n\.dataset\.topic===oldNext/);
});

test('overflow dates are rejected across date-label helpers', () => {
  for (const name of ['class-relay.js', 'community.js', 'daily-brief.js',
                      'daily-history.js', 'progress.js', 'study-plan.js']) {
    assert.match(ui(name), /toISOString\(\)\.slice\(0,10\)!==/,
      name + ' must round-trip-check the date');
  }
  // study-plan dateText previously had no NaN guard ("Invalid Date").
  assert.match(ui('study-plan.js'), /Number\.isNaN\(t\.getTime\(\)\)\|\|t\.toISOString/);
});

test('daily-history, accounts and feedback-check failures return focus', () => {
  assert.match(ui('daily-history.js'),
    /earlier\.disabled=false;\s*\n\s*if\(document\.activeElement===document\.body\)earlier\.focus/);
  assert.match(ui('accounts.js'),
    /command\.disabled=false;\s*\n\s*if \(document\.activeElement===document\.body&&command\.isConnected\)/);
  assert.match(ui('feedback-check.js'),
    /check\.textContent='Retry';\s*\n\s*if\(document\.activeElement===document\.body\)check\.focus/);
});

test('metrics HTTP 500 queues the fresh tail for one retry, like a network failure', async () => {
  const sent = [];
  const window = {CS_METRICS_ENABLED: true, addEventListener() {}};
  vm.runInNewContext(ui('metrics.js'), {
    window,
    fetch(url, options) {
      sent.push(JSON.parse(options.body).events);
      return Promise.resolve({ok: false, status: 500});
    }
  });
  const api = window.CSMetrics;
  api.feedbackOpen();
  api.flush();
  await settle();
  assert.equal(sent.length, 1);
  assert.equal(api._queueLength(), 1, 'failed event must be queued for retry, not dropped');
  api.flush();
  await settle();
  assert.equal(sent.length, 2, 'retry sends the event once more');
  assert.equal(api._queueLength(), 0, 'retried event is not queued a second time');
});

test('metrics HTTP 200 does not queue a retry; switch still defaults off', async () => {
  const src = ui('metrics.js');
  assert.match(src, /response\.ok === false/);
  assert.match(src, /window\.CS_METRICS_ENABLED === true/);
  const window = {CS_METRICS_ENABLED: true, addEventListener() {}};
  vm.runInNewContext(src, {
    window,
    fetch() { return Promise.resolve({ok: true, status: 200}); }
  });
  window.CSMetrics.feedbackOpen();
  window.CSMetrics.flush();
  await settle();
  assert.equal(window.CSMetrics._queueLength(), 0);
});
