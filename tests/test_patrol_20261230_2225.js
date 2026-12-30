'use strict';

// Patrol 2026-12-30 22:25 regressions (JS): the five candidates registered
// last round (class-quest progress>target, mistake-guide string options,
// writer-impact null host, metrics flush discarding failed batches,
// community IME composition) plus malformed-payload guards in
// feedback-check / evidence-signal / due-queue / today-focus / flag-review.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const school = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');

test('class-quest clamps progress to target and validates shape', () => {
  const src = school('class-quest.js');
  assert.match(src, /Math\.min\(data\.target,Math\.max\(0,Math\.trunc\(data\.progress\)\)\)/);
  assert.match(src, /Number\.isInteger\(data\.target\)/);
  assert.match(src, /Number\.isFinite\(data\.progress\)/);
});

test('mistake-guide requires a real options array of strings', () => {
  const src = school('mistake-guide.js');
  assert.match(src, /Array\.isArray\(g\.options\)/);
  assert.match(src, /g\.options\.every\(o=>typeof o==='string'&&o\)/);
  assert.match(src, /typeof r\.title!=='string'/);
});

test('writer-impact tolerates null parent and missing community root', () => {
  const src = school('writer-impact.js');
  assert.match(src, /if\(!parent\)return \{panel:null,open:false,focus:''\};/);
  assert.match(src, /if\(!parent\)\{stop\(\);return;\}/);
  assert.match(src, /root\?\.scrollTop/);
});

test('metrics flush requeues failed batches and sends every batch', async () => {
  const source = school('metrics.js');
  let fail = true;
  const sent = [];
  const sandbox = {
    console,
    fetch: (url, options) => {
      if (fail) return Promise.reject(new Error('offline'));
      sent.push(JSON.parse(options.body).events.map(e => e.type));
      return Promise.resolve({});
    },
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.CS_METRICS_ENABLED = true;
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  const api = sandbox.window.CSMetrics;
  for (let i = 0; i < 25; i++) api.track('feedback_open');
  // track() flushed at 10; those batches failed and must be back in queue.
  await new Promise(r => setImmediate(r));
  assert.equal(api._queueLength(), 25);
  fail = false;
  api.flush();
  await new Promise(r => setImmediate(r));
  assert.equal(api._queueLength(), 0);
  assert.deepEqual(sent.map(b => b.length), [20, 5]);
  // Turning collection off drops anything still queued.
  api.track('feedback_open');
  sandbox.window.CS_METRICS_ENABLED = false;
  api.flush();
  assert.equal(api._queueLength(), 0);
});

test('community IME composition does not flip, rate, close or filter', () => {
  assert.match(school('community.js'), /e\.key==='Escape'&&!e\.isComposing/);
  assert.match(school('community.js'), /if\(e\.isComposing\|\|e\.repeat/);
  const creator = school('creator.js');
  assert.match(creator, /if\(e\.isComposing\)return;params\.term=q\.value;list\(\);/);
  assert.match(creator, /addEventListener\('compositionend'/);
});

test('feedback-check hides itself on malformed payloads', () => {
  const src = school('feedback-check.js');
  assert.match(src, /typeof data\.skill\.label!=='string'/);
  assert.match(src, /!Array\.isArray\(data\.options\)/);
});

test('evidence-signal badge/daily counts tolerate null host and bad counts', () => {
  const src = school('evidence-signal.js');
  const ctx = {window: {}};
  vm.runInNewContext(src, ctx);
  const api = ctx.window.EvidenceSignal;
  assert.equal(api.badge(null, 'completed'), null);
  assert.equal(api.dailySummary(null, {}), null);
  assert.equal(api.legend(null), null);
  assert.equal(
    api.dailyBadges({firstTry: 1.9, corrected: -2}).map(r => r.label).join('|'),
    'Daily three done|1 correct first try');
  assert.match(src, /Object\.hasOwn\(STATES,state\)/);
});

test('due-queue tolerates null options and invalid deferral day', () => {
  const src = school('due-queue.js');
  const ctx = {window: {}};
  vm.runInNewContext(src, ctx);
  const api = ctx.window.DueQueue;
  assert.equal(api.plan([{kind: 'card', due: 1}], 10, null).today.length, 1);
  assert.match(api.deferralCopy(2, NaN), /next few days/);
  assert.match(api.deferralCopy(2, 1e12), /next few days/);
});

test('today-focus normalises tallies, level and next_on', () => {
  const src = school('today-focus.js');
  assert.match(src, /cards:tally\(t\.cards\),peers:tally\(t\.peers\)/);
  assert.match(src, /Math\.min\(earned\.length-1,count\(t\.level\)\)/);
  assert.match(src, /typeof day!=='string'\|\|day\.length<10/);
  assert.match(src, /Array\.isArray\(point\.parts\)/);
});

test('flag-review sync/open tolerate non-array inputs', () => {
  const src = school('flag-review.js');
  assert.match(src, /if\(!Array\.isArray\(filtered\)\)filtered=\[\];/);
  assert.match(src, /\(Array\.isArray\(ids\)\?ids:\[\]\)/);
  assert.match(src, /Array\.isArray\(data\.reading\)/);
});

test('card-trail guards catalogue shape, IME search and progress meter', () => {
  const src = school('card-trail.js');
  assert.match(src, /Array\.isArray\(g\.topics\)/);
  assert.match(src, /Array\.isArray\(g\.shared\)/);
  assert.match(src, /if\(e\.isComposing\)return;params\.term=input\.value;render\(\);/);
  assert.match(src, /progress\.max=Math\.max\(1,total\)/);
});

test('timed-feedback AI consent focus lands on an enabled control', () => {
  assert.match(school('timed-feedback.js'),
    /querySelector\('input,button:not\(:disabled\)'\)/);
});

test('materials reader focus survives poll and mark-as-read reload', () => {
  const src = school('materials.js');
  assert.match(src, /captureReaderFocus/);
  assert.match(src, /readerFocus=null;\n          \(target&&!target\.disabled\?target:title\)\.focus/);
});

test('peer-checkpoint classroom counts clamp passed to assessed', () => {
  const src = school('peer-checkpoint.js');
  assert.match(src, /passed=Math\.min\(assessed,whole\(d\.passed\)\)/);
  assert.match(src, /bar\.max=Math\.max\(1,assessed\)/);
});

test('relay-lesson practised count above three reads as complete', () => {
  const src = school('relay-lesson.js');
  assert.match(src, /n>=3\?'Your turn to write a question'/);
  assert.match(src, /n>=3\?'Practise again'/);
  assert.doesNotMatch(src, /n===3/);
});

test('class-relay goals complete above three and dates guard NaN', () => {
  const src = school('class-relay.js');
  assert.match(src, /t\.published>=3/);
  assert.match(src, /t\.practiced>=3/);
  assert.match(src, /Math\.min\(3,t\.published\)/);
  assert.match(src, /Number\.isNaN\(d\.getTime\(\)\)\|\|d\.toISOString\(\)\.slice\(0,10\)!==day\?'—':/);
});
