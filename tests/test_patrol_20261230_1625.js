'use strict';

// Patrol 2026-12-30 16:25 regressions: damaged pending snapshot blocking
// sign-in, answer boxes letting iOS rewrite code, iOS focus zoom,
// invisible keyboard focus, low contrast, reduced-motion gaps, and
// device-timezone dates.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');

async function openWithPending(pendingValue) {
  const storage = new Map([['cs-pending:/:student', pendingValue]]);
  const payload = JSON.stringify({days: [], tries: {}, cards: {}});
  const server = {head: {payload, revision: 3, version: 1, stamp: '3'}};
  const app = {inert: false};
  const api = {
    code: 'student', resume: () => 'student', logout() { this.code = null; },
    snapshot: async () => ({...server.head}),
    async commit() { throw Error('unused'); },
    async writeGoals() {},
  };
  const window = {ClassCloud: api,
    StudentLogin: {mount() {}, status() {}}, addEventListener() {}};
  const context = vm.createContext({window, URL,
    document: {body: {replaceChildren() {}}, querySelector: () => app,
      addEventListener() {}},
    location: {href: 'https://example.invalid/', reload() {}},
    sessionStorage: {getItem: k => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k)},
    setTimeout() {}, clearTimeout() {}});
  for (const name of ['week-one', 'recall', 'clean-profile', 'goal-sync', 'cloud-progress'])
    vm.runInContext(source('../deploy/vercel/' + name + '.js'), context);
  const account = await window.CloudProgress.open({candidates: () => []});
  return {account, storage, payload};
}

test('damaged pending snapshot is discarded, account still opens', async () => {
  for (const bad of ['{broken', '"text"', '[1]', '{"revision":"3"}',
      '{"revision":3,"payload":"{broken"}',
      '{"revision":3,"payload":42}',
      '{"revision":3,"payload":"{}","sent":"{broken"}']) {
    const {account, storage} = await openWithPending(bad);
    assert.deepEqual(JSON.parse(account.read()).days, [], bad);
    assert.equal(storage.has('cs-pending:/:student'), false, bad);
  }
});

test('valid pending snapshot is still honoured', async () => {
  const pending = JSON.stringify({days: [1], tries: {}, cards: {}});
  const {account} = await openWithPending(
    JSON.stringify({revision: 3, payload: pending}));
  assert.equal(JSON.parse(account.read()).days.length, 1);
});

test('storage failure at sign-in is not reported as a network error', () => {
  assert.match(source('../deploy/vercel/cloud.js'),
    /Browser storage is unavailable in this tab/);
  assert.match(source('../deploy/vercel/cloud-progress.js'),
    /startsWith\('Browser storage'\)/);
});

test('answer boxes opt out of spellcheck/autocapitalise/autocorrect', () => {
  assert.match(source('../web/school.html'),
    /id="answer" autocomplete="off" spellcheck="false" autocapitalize="off" autocorrect="off"/);
  // p3-practice.js is fingerprint-locked by exam_review; its answer
  // boxes need the same attrs but only with a layout review update.
  const past = source('../deploy/vercel/past-papers.js');
  assert.equal((past.match(/autocapitalize='off'/g) || []).length, 4);
  assert.match(source('../deploy/vercel/concept-book.js'),
    /search\.spellcheck=false;search\.autocapitalize='off'/);
  assert.match(source('../deploy/vercel/paper-card-teacher.js'),
    /input\.spellcheck=false;input\.autocapitalize='off'/);
});

test('coarse-pointer inputs reach 16px so iOS does not zoom on focus', () => {
  const cases = [
    ['../web/school-ui/workspace.css', /@media\(pointer:coarse\)\{#answer\{font-size:16px\}\}/],
    ['../web/school-ui/insights.css', /@media\(pointer:coarse\)\{\.ix \.ix-select,\.ix-assignment \.ix-picker select,\.ix \.ix-picker-mobile\{font-size:16px\}\}/],
    ['../deploy/vercel/past-papers.css', /@media\(pointer:coarse\)\{\.past-pin input/],
    ['../deploy/vercel/p3-round.css', /@media\(pointer:coarse\)\{\.p3-round select,\.p3-round input\{font-size:16px\}\}/],
    ['../deploy/vercel/g12-homework.css', /@media\(pointer:coarse\)\{\.library textarea,\.library-lines\{font-size:16px\}\}/],
    ['../deploy/vercel/oop.css', /@media\(pointer:coarse\)\{\.oop-input,\.oop-mirror,\.oop-lines\{font-size:16px\}\}/],
    ['../deploy/vercel/homework-workspace.css', /@media\(pointer:coarse\)\{\.library \.hw-parts textarea\{font-size:16px\}\}/],
  ];
  for (const [file, pattern] of cases) assert.match(source(file), pattern, file);
});

test('keyboard-focusable scroll regions show a focus outline', () => {
  assert.match(source('../web/school-ui/daily-history.css'),
    /\.dh-body:focus-visible[^{]*\{outline:3px solid/);
  assert.match(source('../web/school-ui/chapter-class.css'),
    /\.cc-body:focus-visible\{outline:3px solid/);
});

test('completed chapter chip meets AA contrast for small text', () => {
  const css = source('../web/school-ui/studio.css');
  const bg = /\.rv-chapter-row\.chapter-done span\{background:(#[0-9a-f]{6});color:#fff\}/i
    .exec(css)[1];
  const lum = hex => {
    const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  assert.ok(1.05 / (lum(bg) + 0.05) >= 4.5, bg);
});

test('reduced-motion rules cover the remaining transitions', () => {
  assert.match(source('../web/school-ui/focus.css'),
    /prefers-reduced-motion:reduce\)\{\.fb-arc,\.fb-toggle,\.fb-primary\{transition:none\}/);
  assert.match(source('../web/school-ui/study-plan.css'),
    /prefers-reduced-motion:reduce\)\{\.sp-today button,\.sp-tab,\.sp-empty button\{transition:none\}\}/);
  assert.match(source('../web/school-ui/studio.css'),
    /\.icon-btn,\.rv-record summary,\.top-links button\{transition:none\}/);
  assert.match(source('../web/school-ui/chapter-run.css'),
    /\.cr-shell \*,\.sp-today button\.cr-launch\{transition:none!important\}/);
  assert.match(source('../deploy/vercel/p3-round.css'),
    /prefers-reduced-motion:reduce\)\{\.p3-round button\{transition:none\}\}/);
});

test('record dates use the Shanghai calendar day, not the device zone', () => {
  for (const file of ['../web/school-ui/materials.js',
      '../web/school-ui/navigation.js', '../web/school-ui/revision.js'])
    assert.match(source(file),
      /toLocaleDateString\('en-GB',\{timeZone:'Asia\/Shanghai'\}\)/, file);
  assert.match(source('../web/school-ui/accounts.js'),
    /timeZone:'Asia\/Shanghai'\}\)\+' \(Shanghai\)'/);
});

test('code editor scroll step survives line-height:normal', () => {
  const src = source('../deploy/vercel/code-coach.js');
  assert.equal((src.match(/lineHeight\)\|\|parseFloat/g) || []).length, 2);
});
