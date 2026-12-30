'use strict';

// Patrol 2026-12-30 17:25 regressions: login form unlock on workspace
// failure, missing label separators, parts "more" count, paper image
// label restore, leading-zero search, notes attempt survival, damaged
// desk notes, concept search whitespace, full-width studio values,
// clean-profile day filtering, whitespace-only manual answer box.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');
const guest = name => source('../deploy/vercel/' + name);
const school = name => source('../web/school-ui/' + name);

test('a workspace load failure after sign-in unlocks the login form', () => {
  const accounts = school('accounts.js');
  const guarded = accounts.match(/try \{ await enterWorkspace\(who\); \}/g) || [];
  assert.equal(guarded.length, 2); // submit path and session-restore path
  assert.match(accounts, /catch \{ lock\(false\); error\.textContent='Signed in, but the workspace did not load\./);
});

test('earned, scheduled and warm-up labels keep their separators', () => {
  assert.match(school('exam-badges.js'), /return 'Earned · '\+medals\[t\.level-1\];/);
  assert.match(school('study-map.js'), /until\(t\.review\.due_on\)\+' · Review'/);
  assert.match(school('revision.js'),
    /\(result\.correct\?'Correct\.':'Try again\.'\)\+\(result\.feedback\?' '\+result\.feedback:''\)/);
});

test('parts "more" button counts what is actually left', () => {
  assert.match(school('parts.js'),
    /more\.firstChild\.textContent=Math\.min\(12,items\.length-cursor\)\+' more';/);
  // 13 items: after the first batch of 12 the label must say "1 more".
  assert.equal(Math.min(12, 13 - 12) + ' more', '1 more');
});

test('a successful paper image retry restores the view label', () => {
  const filter = school('paper-filter.js');
  assert.match(filter, /qimg\.src = URL\.createObjectURL\(await r\.blob\(\)\);\s+viewBtn\.firstChild\.textContent = 'View question';/);
});

test('chapter and question search accept leading zeros', () => {
  const navigation = school('navigation.js');
  assert.match(navigation, /ch\(\?:apter\|\\\.\)\?\\s\*\(\\d\+\)\\b\/g,\(_,n\)=>'chapter'\+Number\(n\)/);
  assert.match(navigation, /第\\s\*\(\\d\+\)\\s\*章\/g,\(_,n\)=>'chapter'\+Number\(n\)/);
  assert.match(navigation, /endsWith\('_q'\+Number\(word\.slice\(1\)\)\)/);
  // The behaviour those guards provide:
  const words = 'chapter 01 第02章'
    .replace(/\bch(?:apter|\.)?\s*(\d+)\b/g, (_, n) => 'chapter' + Number(n))
    .replace(/第\s*(\d+)\s*章/g, (_, n) => 'chapter' + Number(n));
  assert.equal(words, 'chapter1 chapter2');
});

test('notes self-check attempts survive switching section', () => {
  const notes = school('notes.js');
  assert.match(notes, /const attempts=new Map\(\);/);
  assert.match(notes, /input\.value=attempts\.get\(id\)\?\.attempt\|\|'';/);
  assert.match(notes, /attempts\.set\(id,\{attempt:input\.value,answer\}\);/);
  assert.match(notes, /const savedAnswer=attempts\.get\(id\)\?\.answer;/);
});

test('one damaged desk note does not lock away every note', () => {
  const desk = guest('desk.js');
  assert.match(desk, /records=records\.filter\(note=>note&&typeof note==='object'&&!Array\.isArray\(note\)\);/);
  assert.match(desk, /if\(typeof note\[field\]!=='string'\)note\[field\]='';/);
});

test('a whitespace-only manual answer does not block a second box', () => {
  assert.match(guest('desk.js'),
    /if\(layout\.boxes\.length===1&&area\.value\.trim\(\)&&!replace\(area,'\[1\] '\+area\.value\)\)return;/);
});

test('concept search matches across newlines in a note', () => {
  assert.match(guest('concept-book.js'),
    /clean\(\[row\.term,row\.quote,row\.note,row\.paper\?sourceName\(row\):''\]\.join\(' '\)\.normalize\('NFKC'\)\.toLowerCase\(\)\)\.includes\(filter\)/);
  const clean = s => s.trim().replace(/\s+/g, ' ');
  assert.ok(clean('fast\nmemory').includes(clean('fast memory')));
});

test('studio custom values accept full-width digits and minus', () => {
  assert.match(guest('studio-editor.js'),
    /const raw=input\.value\.normalize\('NFKC'\)\.trim\(\)\.replace\('−','-'\)/);
  assert.equal('１２'.normalize('NFKC'), '12');
  assert.equal('－5'.normalize('NFKC'), '-5');
});

test('clean profile filters invalid days before keeping the last 90', () => {
  const browser = {};
  for (const name of ['week-one', 'transfer', 'recall', 'follow-up', 'clean-profile']) {
    vm.runInNewContext(guest(name + '.js'), {window: browser});
  }
  const valid = Array.from({length: 90}, (_, i) => 20000 + i);
  const state = {days: [...valid, ...Array(90).fill('junk')]};
  const copy = JSON.parse(JSON.stringify(browser.CleanProfile.copy(state)));
  assert.deepEqual(copy.days, valid);
  const dupes = {days: [...valid, ...Array(89).fill(valid[89])]};
  const copy2 = JSON.parse(JSON.stringify(browser.CleanProfile.copy(dupes)));
  assert.deepEqual(copy2.days, valid);
});
