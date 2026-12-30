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

// Wiring helpers: today_view dedupes per page load (Today re-renders
// often); daily/correction completion flush immediately.
({ api, sent } = load(true));
assert.strictEqual(api.todayView(), true);
assert.strictEqual(api.todayView(), false);
assert.strictEqual(api.todayView(), false);
api.feedbackOpen();
api.correctionStart();
assert.strictEqual(sent.length, 0);
api.correctionComplete();
assert.strictEqual(sent.length, 1);
api.dailyComplete(2);
assert.strictEqual(sent.length, 2);
assert.deepStrictEqual(sent.flatMap(s => s.body.events.map(e => e.type)),
  ['today_view', 'feedback_open', 'correction_start', 'correction_complete', 'daily_complete']);
assert.strictEqual(sent[1].body.events[0].first_try_correct, 2);

// Delayed verification (natural weeks): priorDay/today are epoch day
// numbers; day 4 is a Monday. Same-week and hinted answers are excluded.
({ api, sent } = load(true));
assert.strictEqual(api.delayedCheckResult(4, 11, true, false), true); // next week
assert.strictEqual(api.delayedCheckResult(6, 12, false, false), true); // next week
assert.strictEqual(api.delayedCheckResult(4, 25, true, false), true); // later
assert.strictEqual(api.delayedCheckResult(4, 11, true, true), false); // hinted
assert.strictEqual(api.delayedCheckResult(4, 10, true, false), false); // same week
assert.strictEqual(api.delayedCheckResult(4, 11, true, undefined), false);
assert.deepStrictEqual(sent.flatMap(x => x.body.events).map(e => [e.lag, e.outcome]),
  [['next_week','success'],['next_week','fail'],['later','success']]);
({ api, sent } = load(false));
assert.strictEqual(api.delayedCheckResult(4, 11, true, false), false);
assert.strictEqual(sent.length, 0);

// Call sites exist on both surfaces, and nothing enables collection.
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
assert.ok(read('web/school-ui/today-task.js').includes('CSMetrics?.todayView()'));
assert.ok(read('web/school-ui/today-task.js').includes('CSMetrics?.primaryTaskClick('));
assert.ok(read('web/school-ui/daily.js').includes('CSMetrics?.dailyComplete('));
assert.ok(read('web/school-ui/feedback-check.js').includes('CSMetrics?.feedbackOpen()'));
assert.ok(read('web/school-ui/feedback-check.js').includes('CSMetrics?.correctionStart()'));
assert.ok(read('web/school-ui/feedback-check.js').includes('CSMetrics?.correctionComplete()'));
assert.ok(read('deploy/vercel/study.js').includes('CSMetrics?.dailyComplete('));
assert.ok(read('deploy/vercel/study.js').includes('CSMetrics?.feedbackOpen()'));
assert.ok(read('deploy/vercel/study.js').includes('CSMetrics?.delayedCheckResult('));
assert.ok(read('web/school-ui/recall.js').includes('CSMetrics?.delayedCheckResult('));
for (const p of ['web/school.html', 'web/school-ui/today-task.js', 'web/school-ui/daily.js',
  'web/school-ui/feedback-check.js', 'deploy/vercel/study.js', 'scripts/build_vercel.py',
  'web/school-ui/metrics.js', 'web/school-ui/review.js']) {
  assert.ok(!/CS_METRICS_ENABLED\s*=\s*true/.test(read(p)),
    p + ' must not enable metrics collection');
}
// Teacher marking time: separate teacher endpoint, same default-off
// switch, mode + duration only (docs/METRICS.md "Teacher time").
({ api, sent } = load(false));
assert.strictEqual(api.teacherReviewTime('ai_assisted', 90), false);
assert.strictEqual(sent.length, 0);
({ api, sent } = load(true));
assert.strictEqual(api.teacherReviewTime('ai_assisted', 90), true);
assert.strictEqual(api.teacherReviewTime('teacher_only', 1800), true);
assert.strictEqual(api.teacherReviewTime('fast_teacher', 90), false);
assert.strictEqual(api.teacherReviewTime('ai_assisted', 1801), false);
assert.strictEqual(api.teacherReviewTime('ai_assisted', -1), false);
assert.strictEqual(api.teacherReviewTime('ai_assisted', 90.5), false);
assert.strictEqual(sent.length, 2);
assert.ok(sent.every(x => x.url === '/v1/teacher/metrics/teacher-time'));
assert.deepStrictEqual(sent[0].body.events,
  [{ type: 'teacher_review_time', mode: 'ai_assisted', seconds: 90 }]);
assert.ok(!JSON.stringify(sent).includes('teacher_id'));

console.log('test_metrics.js OK');
