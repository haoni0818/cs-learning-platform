'use strict';

// Patrol 2026-12-30 19:55 regressions (JS): draft-conflict refresh,
// concurrent render/plan generation guards, assign duplicate guard,
// pilot login panel on session failure, live transcript save retry,
// search normalisation, aria role on labelled generic elements,
// voice focus management, accent/contrast and iOS zoom CSS guards.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');
const web = name => source('../web/' + name);
const school = name => source('../web/school-ui/' + name);

test('render survives a draft conflict instead of blocking refresh', () => {
  const app = web('app.js');
  assert.match(app, /try\{await flushDrafts\(\);\}catch\(e\)\{\s*if\(gen!==renderGen\)return;\s*if\(!draftConflict\(e\)\)throw e;/);
  assert.match(app, /if\(conflict\)\{\s*if\(!window\.confirm/);
  assert.match(app, /latest saved version is shown/);
});

test('concurrent renders and plan refreshes drop stale responses', () => {
  const app = web('app.js');
  assert.match(app, /let renderGen=0;\nasync function render\(\)\{const gen=\+\+renderGen;planGen\+\+;/);
  assert.match(app, /const data=await api\('\/api\/view'\);if\(gen!==renderGen\)return;/);
  assert.match(app, /const learning=await api\('\/api\/learning-plan'\);if\(gen!==renderGen\)return;const ws=mountWorkspace/);
  assert.match(app, /let planGen=0,planAuto=false;\nasync function refreshPlan\(autoAdvance=false\)\{planAuto=planAuto\|\|autoAdvance;const gen=\+\+planGen;/);
  assert.match(app, /const advance=planAuto;planAuto=false;drawPlan\(learning\);await refreshStudy\(learning,advance\);/);
  assert.match(app, /Promise\.allSettled\(\[\.\.\.draftControllers\.values\(\)\]/);
  assert.match(app, /async function refreshHistory\(\)\{const gen=renderGen;const data=await api\('\/api\/view'\);if\(gen!==renderGen\)return;/);
});

test('assign activity cannot be submitted twice after a render failure', () => {
  const app = web('app.js');
  assert.match(app, /if\(p\.dataset\.assigned\)throw Error\('This activity was already assigned\./);
  assert.match(app, /p\.dataset\.assigned='1';notice\('Activity assigned\.'\);await render\(\);/);
});

test('pilot login panel shows when the session check fails', () => {
  assert.match(web('pilot.js'), /\}catch\(e\)\{panel\.hidden=false;notice\(typeof e\?\.message==='string'&&e\.message\?e\.message:'Sign-in unavailable\.'\);}/);
});

test('live transcript save can be retried after a failure', async () => {
  const ctx = {performance, console, setTimeout, clearTimeout};
  vm.runInNewContext(web('live.js') + '\nthis.LiveTutorTransport = LiveTutorTransport;', ctx);
  let attempts = 0;
  const t = new ctx.LiveTutorTransport({
    request: async () => { attempts++; if (attempts === 1) throw Error('offline'); },
    onState() {}, onCaption() {}, onFinish() {},
  });
  t.id = 'session-1';
  await assert.rejects(() => t.save());
  assert.equal(t.saved, undefined);
  await t.save();
  assert.equal(attempts, 2);
  assert.equal(t.saved, true);
  await t.save();  // success is still saved-once
  assert.equal(attempts, 2);
});

test('search normalisation folds curly quotes, dashes and diacritics', () => {
  const line = web('workspace.js').split('\n').find(l => l.startsWith('const normSearch='));
  const normSearch = vm.runInNewContext(line + '\nnormSearch;');
  assert.ok(normSearch('The teacher’s café — naïve').includes(normSearch("teacher's cafe - naive")));
  assert.ok(normSearch('“Binary” search').includes(normSearch('"binary"')));
  assert.equal(normSearch('  Chapter   13 '), 'chapter 13');
});

test('labelled generic elements carry a role so screen readers keep the label', () => {
  assert.match(school('exam-badges.js'), /step\.setAttribute\('role','img'\);step\.setAttribute\('aria-label'/);
  assert.match(school('focus.js'), /dotsEl\.setAttribute\('role','img'\);dotsEl\.setAttribute\('aria-label'/);
  assert.match(school('daily.js'), /p\.setAttribute\('role','img'\);p\.setAttribute\('aria-label','Completed today/);
  assert.match(web('school.html'), /<div class="mode-switch" role="group" aria-label="Question format">/);
});

test('voice call moves focus to End, then back to Start', () => {
  const voice = web('school-voice.js');
  assert.match(voice, /stop\.disabled = false;\n  stop\.focus\(\);/);
  assert.match(voice, /document\.activeElement === stop \|\| document\.activeElement === document\.body\) start\.focus\(\);/);
});

test('notes/mastery focus and text no longer use the pale --accent', () => {
  for (const f of ['notes.css', 'mastery-map.css']) {
    assert.ok(!school(f).includes('var(--accent'), f);
    assert.ok(school(f).includes('#0b6e4f'), f);
  }
  assert.match(school('studio.css'), /#new-feedback\{background:#b9401e\}/);
  assert.ok(!school('daily-history.css').includes('#ffe9a8'));
  assert.ok(!school('today-focus.css').includes('#7aced8'));
  assert.match(school('studio.css'), /\.quick-option:focus-visible\{background:var\(--brand-tint\);outline:3px solid #0b6e4f/);
});

test('iOS zoom guards cover the missed student controls', () => {
  const guards = {
    'paper-filter.css': '.pf-field select,.pf-field input',
    'today-focus.css': '.tf-select',
    'relay-lesson.css': '.ls-header select,.ls-reflect select',
    'creator.css': '.cs-select',
    'workspace.css': '#navigator .form-control,#navigator .form-select',
    'practice-sets.css': '.set-check .form-control',
    'notes.css': '.tn-attempt',
    'review.css': '#catalogue .bank-filters select',
  };
  for (const [file, selector] of Object.entries(guards)) {
    assert.ok(school(file).includes(
      `@media(pointer:coarse){${selector}{font-size:16px}}`), file);
  }
  // Insights guard must out-specify the 14px/15px picker rules.
  assert.match(school('insights.css'),
    /@media\(pointer:coarse\)\{\.ix \.ix-select,\.ix-assignment \.ix-picker select,\.ix \.ix-picker-mobile\{font-size:16px\}\}/);
});
