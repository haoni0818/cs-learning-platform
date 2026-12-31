'use strict';

// Patrol 2026-12-31 11:55 (JS): the study map's own "learning" status
// must have a label/glyph/rank, unknown statuses degrade instead of
// printing undefined or native functions, IME candidate confirmation
// never submits deploy-side short-answer/profile/concept forms,
// prototype keys never become placeholders/hints, and search /
// concept / breakdown lists stay bounded.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const IME = /key ?=== ?'Enter' ?&& ?\(e\.isComposing ?\|\| ?e\.keyCode ?=== ?229\)/;

test('study-map learning status has label, glyph and rank', () => {
  const src = read('web/school-ui/study-map.js');
  assert.match(src, /learning:'Learning'/);
  assert.match(src, /learning:'book-2'/);
  assert.match(src, /'scheduled','learning','new'/);
  assert.match(src, /const rank=r=>\{const i=order\.indexOf\(r\.status\);return i<0\?order\.length:i;\};/);
});

test('study-map unknown status degrades, search bounded, arrows land on buttons', () => {
  const src = read('web/school-ui/study-map.js');
  assert.match(src, /Object\.hasOwn\(glyph,t\.status\)\?glyph\[t\.status\]:'info-circle'/);
  assert.equal((src.match(/Object\.hasOwn\(status,t\.status\)\?status\[t\.status\]:''/g) || []).length, 2);
  assert.match(src, /if\(shown>=20\)break;/);
  assert.match(src, /results\.querySelector\('button'\)/);
  assert.doesNotMatch(src, /results\.firstElementChild\?\.focus/);
  assert.match(src, /Number\.isFinite\(data\.topic_count\)\?data\.topic_count:data\.topics\.length/);
  assert.match(src, /Number\.isFinite\(q\.max_marks\)\?' · '\+q\.max_marks\+' marks':''/);
});

test('class-profile and concept-book forms guard IME Enter', () => {
  assert.match(read('deploy/vercel/class-profile.js'), IME);
  const book = read('deploy/vercel/concept-book.js');
  assert.match(book, IME);
  assert.match(book, /search\.oninput=e=>\{if\(!e\?\.isComposing\)draw\(\);\};/);
  assert.match(book, /search\.oncompositionend=\(\)=>draw\(\);/);
});

test('concept-book render and highlight pattern stay bounded', () => {
  const book = read('deploy/vercel/concept-book.js');
  assert.match(book, /if\(shown>=100\)break;/);
  assert.match(book, /\.slice\(0,500\)/);
});

test('format/status lookups ignore prototype keys', () => {
  assert.match(read('web/school-ui/chapter-run.js'),
    /Object\.hasOwn\(hint,q\.format\)\?hint\[q\.format\]:''/);
  assert.match(read('web/school-ui/recall.js'),
    /Object\.hasOwn\(placeholders,q\.format\)\?placeholders\[q\.format\]:'Whole number only'/);
  assert.match(read('web/school-ui/paper-drill.js'),
    /Object\.hasOwn\(placeholders,q\.format\)\?placeholders\[q\.format\]:'Your answer'/);
  assert.match(read('web/school-ui/revision.js'),
    /Object\.hasOwn\(levels,q\.status\)\?levels\[q\.status\]:typeof q\.status==='string'\?q\.status:''/);
});

test('deploy short-answer forms guard IME Enter', () => {
  for (const file of ['warmup-view.js', 'goal-recap.js', 'homework.js',
                      'studio-remix-view.js', 'g12-recall.js']) {
    assert.match(read('deploy/vercel/' + file), IME, file);
  }
  // study.js has two such forms (homework retry + main answer).
  assert.equal((read('deploy/vercel/study.js').match(new RegExp(IME.source, 'g')) || []).length, 2);
});

test('homework draft save waits for IME composition to finish', () => {
  assert.match(read('deploy/vercel/homework.js'),
    /input\.oninput = e => \{ if \(!e\?\.isComposing\) change\(\); \};/);
});

test('AI/teacher breakdown and transfer parts stay bounded and well-formed', () => {
  const school = read('web/school.js');
  assert.match(school, /points\.slice\(0,50\)/);
  assert.match(school, /teacherPoints\.slice\(0,50\)/);
  assert.match(read('web/school-ui/insights.js'),
    /mark\.parts\.filter\(p=>p&&typeof p\.part==='string'&&Number\.isFinite\(p\.score\)&&Number\.isFinite\(p\.max_marks\)\)\.slice\(0,50\)/);
});
