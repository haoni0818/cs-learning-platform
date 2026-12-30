'use strict';

// Patrol 2026-12-30 21:25 regressions (JS): paper-drill rewritten wrong
// answers must not burn another try; card-drafts empty/malformed examples
// and draft rows must not crash the editor.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');
const school = name => source('../web/school-ui/' + name);

function paperFold(format) {
  const src = school('paper-drill.js');
  const match = src.match(/const fold=v=>\{[\s\S]*?\n    \};/);
  assert.ok(match, 'fold found');
  const ctx = {q: {format}};
  vm.runInNewContext(match[0] + '\nthis.fold = fold;', ctx);
  return ctx.fold;
}

test('paper-drill fold equates rewritten integer answers', () => {
  const fold = paperFold('integer');
  assert.equal(fold('５'), fold('05'));
  assert.equal(fold('+5'), fold('5'));
  assert.equal(fold('-0'), fold('0'));
  assert.equal(fold('3,072'), fold('3072'));
  assert.equal(fold('3072 bytes'), fold('3072'));
  assert.equal(fold('−68'), fold('-68'));
  assert.notEqual(fold('5'), fold('6'));
  assert.notEqual(fold('-5'), fold('5'));
});

test('paper-drill fold equates rewritten binary/hex answers', () => {
  const hex = paperFold('hex');
  assert.equal(hex('0x3f'), hex('3F'));
  assert.equal(hex('3 f'), hex('3F'));
  assert.notEqual(hex('3F'), hex('3E'));
  const binary = paperFold('binary');
  assert.equal(binary('0b0010 0010'), binary('00100010'));
  // Leading zeros are part of the required width, keep them distinct.
  assert.notEqual(binary('0010'), binary('010'));
});

test('paper-drill fold equates rewritten word/term answers', () => {
  const fold = paperFold('term');
  assert.equal(fold('Property'), fold('property'));
  assert.equal(fold('ＬＡＮ'), fold('lan'));
  assert.equal(fold('l.a.n.'), fold('LAN'));
  assert.equal(fold('local  area network'), fold('local area network'));
  // A space is meaningful between words; do not merge distinct terms.
  assert.notEqual(fold('local area'), fold('localarea'));
});

test('paper-drill missed check uses the fold everywhere', () => {
  const src = school('paper-drill.js');
  assert.match(src, /fold\(answer\.value\)===missed/);
  assert.match(src, /fold\(value\)===missed/);
  assert.match(src, /missed=fold\(value\)/);
});

test('card-drafts guide survives empty or malformed examples', () => {
  const src = school('card-drafts.js');
  assert.match(src, /Array\.isArray\(set\.items\)\?set\.items\.filter\(/);
  assert.match(src, /typeof item\.front==='string'&&typeof item\.back==='string'/);
  assert.match(src, /if\(!usable\.length\)\{read\.textContent='No example for this topic yet\./);
  assert.match(src, /set\?\.topic!==topic/);
});

test('card-drafts shelf survives malformed items and titles', () => {
  const src = school('card-drafts.js');
  assert.match(src, /!data\|\|!Array\.isArray\(data\.items\)/);
  assert.match(src, /typeof d\.title==='string'\?d\.title\.trim\(\):''/);
});

test('teacher class overview failure cannot take down the review queue', () => {
  const app = source('../web/app.js');
  assert.match(app, /try\{classPane\.append\(classOverview\(await api\('\/api\/class-overview'\)\)\);\}/);
  assert.match(app, /Class progress unavailable\./);
  assert.match(app, /\.filter\(Boolean\)/);
  assert.match(app, /Array\.isArray\(data\?\.types\)/);
});

test('homework update success returns focus to the edit button', () => {
  const src = school('homework-editor.js');
  assert.match(src, /let updated=false;/);
  assert.match(src, /edits\.delete\(id\);updated=true;/);
  assert.match(src, /if\(updated&&live\.edit&&!live\.edit\.launch\.hidden\)live\.edit\.launch\.focus/);
});

test('community compose type switch keeps focus on the pressed type', () => {
  const src = school('community.js');
  assert.match(src, /const refocus=types\.contains\(document\.activeElement\);/);
  assert.match(src, /if\(refocus\)types\.querySelector\('\[aria-pressed="true"\]'\)\?\.focus/);
});

test('daily background refresh skips unchanged data and guards steps', () => {
  const src = school('daily.js');
  assert.match(src, /if\(!validPath\(updated\)\)throw Error\('Daily unavailable'\)/);
  // 02:55 patrol added focus restore inside the repaint branch.
  assert.match(src, /if\(sig!==refreshSig\|\|!home\?\.children\.length\)\{\s*\n\s*refreshSig=sig;paint\(\);/);
  assert.match(src, /const steps=Array\.isArray\(path\.steps\)\?path\.steps:\[\];/);
});

test('materials background load guards counts/items and restores row focus', () => {
  const src = school('materials.js');
  assert.match(src, /if \(!Array\.isArray\(data\.items\)\) data\.items=\[\];/);
  assert.match(src, /if \(!data\.counts \|\| typeof data\.counts !== 'object'\) data\.counts=\{\};/);
  assert.match(src, /const focusedId=background&&list\.contains\(document\.activeElement\)/);
  assert.match(src, /CSS\.escape\(focusedId\)/);
});

test('timed paper survives malformed items and question ids', () => {
  const src = school('timed-paper.js');
  assert.match(src, /typeof item\?\.question_id!=='string'/);
  assert.match(src, /Array\.isArray\(latest\?\.items\)\?latest\.items\[index\]:undefined/);
  assert.match(src, /fail\('Could not check the saved version\. Your text is still here\.',\(\)=>screenCheck\(\)\)/);
  assert.match(src, /expand\.setAttribute\('aria-pressed','false'\);/);
});

test('insights question index survives malformed bank rows', () => {
  const src = school('insights.js');
  const match = src.match(/function indexQuestions\(available,topics\)\{[\s\S]*?\n  \}\n  function findQuestions/);
  assert.ok(match, 'indexQuestions found');
  const ctx = {
    window: {StudyPlan: {topicName: k => k}},
    en: v => v,
    label: id => (id ? 'Label ' + id : ''),
  };
  vm.runInNewContext(match[0].replace(/\n  function findQuestions$/, '') +
    '\nthis.indexQuestions = indexQuestions;', ctx);
  const rows = ctx.indexQuestions([
    {id: '9618_s22_13_q1', topic: 'Chapter 1', task_type: 'binary_addition'},
    {id: 'demo-1', topic: null, task_type: 7},
    {id: null},
    null,
  ], {});
  assert.equal(rows[0].title, 'Jun 2022 · 9618/13 · Q1');
  assert.equal(rows[1].title, 'Label demo-1');
  assert.equal(rows[2].title, 'Question');
  assert.equal(rows[3].title, 'Question');
});

test('progress stamp is written only after a successful render', () => {
  assert.match(school('progress.js'),
    /if\(stamp!==next\|\|wanted\)\{data=value;render\(\);stamp=next;\}/);
});

test('teacher review card survives a missing mark scheme', () => {
  assert.match(school('review.js'),
    /typeof row\.rubric==='string'&&row\.rubric[\s\S]*?'Mark scheme unavailable'/);
});
