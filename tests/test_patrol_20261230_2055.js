'use strict';

// Patrol 2026-12-30 20:55 regressions (JS): full-width question ID and
// sign-in codes, invalid review dates, malformed voice control/PCM,
// malformed overview/editor/knowledge/navigation payloads, live events.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');
const web = name => source('../web/' + name);
const school = name => source('../web/school-ui/' + name);

test('teacher bank lookup accepts a full-width question ID', () => {
  assert.match(web('school-catalog.js'),
    /el\('bank-id'\)\.value\.normalize\('NFKC'\)\.trim\(\)\.toLowerCase\(\)/);
  assert.equal('９６１８＿ｓ２２＿１３＿ｑ１'.normalize('NFKC').trim().toLowerCase(),
    '9618_s22_13_q1');
});

test('sign-in normalises username/invite/token but never the password', () => {
  const accounts = school('accounts.js');
  assert.match(accounts, /token\.value\.normalize\('NFKC'\)\.trim\(\)/);
  assert.match(accounts, /name\.value\.normalize\('NFKC'\)\.trim\(\)/);
  assert.match(accounts, /inviteCode=invite\.value\.normalize\('NFKC'\)\.trim\(\)/);
  assert.match(accounts, /invite:inviteCode/);
  assert.doesNotMatch(accounts, /password\.value\.normalize/);
});

test('community review date survives missing or invalid dates', () => {
  const community = school('community.js');
  const match = community.match(/function reviewDate\(iso\)\{[^}]*\}[^}]*\}/);
  assert.ok(match, 'reviewDate found');
  const ctx = {};
  vm.runInNewContext(match[0] + '\nthis.reviewDate = reviewDate;', ctx);
  assert.equal(ctx.reviewDate(null), '—');
  assert.equal(ctx.reviewDate(undefined), '—');
  assert.equal(ctx.reviewDate('not-a-date'), '—');
  assert.equal(ctx.reviewDate('2027-01-05T00:00:00Z'), '5 Jan');
});

test('school voice ignores malformed control frames and odd PCM bytes', () => {
  const voice = web('school-voice.js');
  assert.match(voice, /if \(!control \|\| typeof control !== 'object' \|\| Array\.isArray\(control\)\) return;/);
  assert.match(voice, /if \(!\(data instanceof ArrayBuffer\)\) return;/);
  assert.match(voice, /data\.byteLength % 2 \? data\.slice\(0, data\.byteLength - 1\) : data/);
});

test('live transport ignores non-object events', () => {
  const ctx = {performance, console, setTimeout, clearTimeout};
  vm.runInNewContext(web('live.js') + '\nthis.LiveTutorTransport = LiveTutorTransport;', ctx);
  const t = new ctx.LiveTutorTransport({
    request: async () => {}, onState() {}, onCaption() {}, onFinish() {},
  });
  for (const bad of [null, undefined, 'x', 42]) t.receive(bad); // must not throw
  assert.equal(t.events.length, 0);
});

test('student overview survives malformed learning payloads', () => {
  const workspace = web('workspace.js');
  assert.match(workspace, /Array\.isArray\(learning\?\.types\)/);
  assert.match(workspace, /due===null\?'—':String\(due\)/);
  assert.doesNotMatch(workspace, /String\(learning\.due_count\)/);
});

test('editors survive malformed diagram, truth-table and worked-example data', () => {
  const editors = web('editors.js');
  assert.match(editors, /Array\.isArray\(payload\?\.nodes\)/);
  assert.match(editors, /if\(!Array\.isArray\(edge\)\)continue;/);
  assert.match(editors, /q\?\.answer_format\?\.directed/);
  assert.match(editors, /!Array\.isArray\(payload\.outputs\)/);
  assert.match(editors, /No worked example available\./);
});

test('navigation describe and setItems survive malformed question rows', () => {
  const navigation = school('navigation.js');
  assert.match(navigation, /typeof q\.id!=='string'\)return \{label:''/);
  assert.match(navigation, /\(Array\.isArray\(data\)\?data:\[\]\)\.filter\(q=>q&&typeof q==='object'&&typeof q\.id==='string'\)/);
});

test('teacher knowledge panel survives malformed payloads', () => {
  const knowledge = web('knowledge.js');
  assert.match(knowledge, /!Array\.isArray\(data\.types\)/);
  assert.match(knowledge, /Array\.isArray\(card\.misconceptions\)/);
  assert.match(knowledge, /Array\.isArray\(t\.published\?\.misconceptions\)/);
  assert.match(knowledge, /Array\.isArray\(t\.annotations\)/);
});

test('catalog folds q01 and full-width syllabus codes; search folds paper 01', () => {
  const catalog = web('school-catalog.js');
  assert.match(catalog, /replace\(\/_q0\+\(\\d\+\)\$\/, '_q\$1'\)/);
  assert.match(catalog, /el\('bank-topics'\)\.value\.normalize\('NFKC'\)/);
  assert.match(school('navigation.js'), /paper\\s\*0\*\(\[1-4\]\)\\b/);
});

test('notes chips expose pressed state and empty badge step meets AA contrast', () => {
  const notes = school('notes.js');
  assert.match(notes, /chip\.setAttribute\('aria-pressed','false'\)/);
  assert.match(notes, /c\.setAttribute\('aria-pressed',String\(on\)\)/);
  // #5f6f6a on #f4f5f4 is 4.84:1 (was #677671 at 4.36:1).
  assert.match(school('exam-badges.css'), /\.eb-step\.is-empty b\{color:#5f6f6a;background:#f4f5f4\}/);
});
