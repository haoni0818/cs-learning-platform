'use strict';

// Patrol 2026-12-30 16:55 regressions: Shanghai submission times, IME
// composition Enter, full-width search/answers, friendly import errors,
// malformed base64, FileReader abort, light colour scheme.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');
const guest = name => source('../deploy/vercel/' + name);
const school = name => source('../web/school-ui/' + name);

test('paper submission times render in Shanghai time, not device time', () => {
  assert.match(guest('paper-pack.js'),
    /formatTime=iso=>new Date\(iso\)\.toLocaleString\('en-GB',\{dateStyle:'medium',timeStyle:'short',timeZone:'Asia\/Shanghai'\}\)/);
});

test('Enter that confirms an IME composition does not submit', () => {
  assert.match(guest('p3-practice.js'), /e\.key==='Enter'&&!e\.isComposing\)advance\(\)/);
  assert.match(guest('p3-practice.js'), /ev\.key==='Enter'&&!ev\.isComposing\)check\(\)/);
  assert.match(school('revision.js'),
    /if\(ev\.isComposing\|\|ev\.keyCode===229\)return;[\s\S]*?ev\.key==='Enter' && ev\.target===input/);
});

test('search boxes match full-width queries typed with a Chinese IME', () => {
  for (const [file, pattern] of [
    [guest('concept-book.js'), /clean\(search\.value\)\.normalize\('NFKC'\)/],
    [guest('paper-card-teacher.js'), /search\.value\.trim\(\)\.normalize\('NFKC'\)/],
    // 18:25 patrol: keyword folding moved into normKw (still NFKC).
    [school('paper-filter.js'), /normKw = s => String\(s \?\? ''\)\.normalize\('NFKC'\)/],
    [school('study-map.js'), /' ch'\+row\.chapter\)\.normalize\('NFKC'\)/],
    [guest('past-papers.js'), /words=value=>value\.normalize\('NFKC'\)/],
    [guest('personal-review.js'), /words=s=>s\.normalize\('NFKC'\)/],
  ]) assert.match(file, pattern);
  // The behaviour those guards provide:
  assert.equal('ＳＱＬ'.normalize('NFKC').toLowerCase(), 'sql');
});

test('full-width answer characters grade like their ASCII forms', () => {
  assert.match(guest('p3-practice.js'), /\\uFF01-\\uFF5E/);
  assert.match(guest('weekly-editor.js'), /\\uFF01-\\uFF5E/);
  const fold = s => s.replace(/[\uFF01-\uFF5E]/g,
    c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  assert.equal(fold('８'), '8');
  assert.equal(fold('Ｔｒｕｅ'), 'True');
  assert.equal(fold('²'), '²'); // not a keyboard character: unchanged
});

test('malformed Paper 3 pack JSON gets the friendly error', async () => {
  const window = {};
  const context = vm.createContext({window, TextEncoder, crypto, btoa});
  vm.runInContext(guest('p3-pack.js'), context);
  await assert.rejects(
    window.P3Pack.read({size: 7, text: async () => '{broken'}),
    /Choose the complete Paper 3 round file\./);
});

test('bad selection codes get the friendly error, not a DOMException', () => {
  const window = {P3Practice: {}, P3Pack: {ids: ['a', 'b']}};
  const context = vm.createContext({window, atob, btoa});
  vm.runInContext(guest('p3-teacher.js'), context);
  for (const bad of [undefined, null, 42, 'P3R1-!!!', 'P3R1-']) {
    assert.throws(() => window.P3Teacher.selectionKeys(bad),
      /Check the round selection code\./, String(bad));
  }
  const code = window.P3Teacher.selectionCode(new Set(['a']));
  assert.deepEqual([...window.P3Teacher.selectionKeys(code)], ['a']);
});

test('malformed base64 raises the domain error, validImage returns false', () => {
  assert.match(guest('cloud.js'), /try\{binary=atob\(encoded\);\}/);
  assert.match(guest('cloud.js'), /try\{raw=atob\(data\);\}/);
  assert.match(guest('cloud.js'), /\^\[A-Za-z0-9\+\/\]\*=\{0,2\}\$/);
  assert.match(guest('past-papers.js'), /try\{raw=atob\(base64\);\}/);
  assert.match(guest('teacher-papers.js'),
    /try\{return cloud\.losslessImage\?\.\(url\)\?\.blob\?\.type==='image\/webp';\}catch\{return false;\}/);
});

test('an aborted PDF read settles instead of hanging the save', () => {
  assert.match(school('materials.js'), /reader\.onerror=reader\.onabort=/);
});

test('light pages declare a light colour scheme for form controls', () => {
  assert.match(guest('study.css'), /:root\{color-scheme:light;/);
  assert.match(school('workspace.css'), /:root \{\n  color-scheme:light;/);
});
