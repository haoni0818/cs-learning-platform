'use strict';

// Patrol 2026-12-30 21:55 regressions (JS): community silent-poll focus /
// anchor / failure handling, malformed-payload guards across school-ui
// modules, practice-sets integer-equivalent rewrites, mobile-nav backdrop.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const school = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');

test('community silent poll restores post focus, filter focus and scroll anchor', () => {
  const src = school('community.js');
  assert.match(src, /activeKey/);
  assert.match(src, /co-stream-filter/);
  assert.match(src, /anchorTop/);
  // A failed silent poll keeps the page being read.
  assert.match(src, /if\(silent&&last&&!\(dialog\.open&&topicDeck\)\)\{message\(errorText\(e\)\);return;\}/);
  // Selection ranges survive creator/cards re-renders, not just the caret.
  assert.match(src, /caretEnd/);
});

test('timed-feedback guards malformed items and clears signature on failure', () => {
  const src = school('timed-feedback.js');
  assert.match(src, /typeof q\.answer==='string'/);
  assert.match(src, /Array\.isArray\(data\.items\)/);
  assert.match(src, /if\(!q\)\{body\.replaceChildren\(\)/);
  assert.match(src, /v\.signature=null;\n      if\(mode\)\{/);
  assert.match(src, /hadFocus/);
  assert.match(src, /summaryFocus/);
});

test('daily-history stem, options and date guards', () => {
  const src = school('daily-history.js');
  assert.match(src, /typeof item\.stem==='string'/);
  assert.match(src, /Array\.isArray\(item\.options\)/);
  assert.match(src, /Number\.isNaN\(parsed\.getTime\(\)\)\|\|parsed\.toISOString\(\)\.slice\(0,10\)!==day\?'—':/);
});

test('attempt-history synchronize normalises malformed payloads', () => {
  const src = school('attempt-history.js');
  assert.match(src, /Array\.isArray\(fresh\)/);
  // 08:55: malformed success now keeps loaded history instead of normalising to empty.
  assert.match(src, /!Array\.isArray\(model\.questions\)/);
  assert.match(src, /const eligible=\(\)=>/);
});

test('network-run meter clamps and path/finish tolerate bad units and steps', () => {
  const src = school('network-run.js');
  assert.match(src, /Math\.min\(cap,Math\.max\(0/);
  assert.match(src, /units\.find\(u=>u\.status!=='complete'\)/);
  assert.match(src, /\(options\.find\(o=>!o\.disabled\)\|\|submit\)\.focus/);
  assert.match(src, /mixed&&steps\.length/);
});

test('lesson-path warmup goal/done and progress are clamped', () => {
  const src = school('lesson-path.js');
  assert.match(src, /Math\.min\(10,Math\.max\(1,Math\.trunc\(item\.warmup\.goal\)/);
  assert.match(src, /Array\.isArray\(j\.progress\)/);
  assert.match(src, /const n=Math\.min\(max,Math\.max\(0/);
});

test('relay-lesson guards cards/topics/choices and labels practised state', () => {
  const src = school('relay-lesson.js');
  assert.match(src, /cardsOf/);
  assert.match(src, /byTopic\.get\(current\.topic\)\|\|\[current\]/);
  assert.match(src, /CardStudio\.get\(topic\.value\)\?\.prompt/);
  assert.match(src, /num\.setAttribute\('role','img'\)/);
});

test('resubmit normalises non-string fields and tolerates missing warn node', () => {
  const src = school('resubmit.js');
  assert.match(src, /const str=s=>typeof s==='string'\?s:'';/);
  assert.match(src, /No text changes/);
  assert.match(src, /const warn=dialog\.querySelector\('\.co-warn'\);if\(warn\)/);
  assert.match(src, /!origin\.previous\|\|typeof origin\.previous!=='object'/);
});

test('practice-sets fold equates integer rewrites but not different values', () => {
  const src = school('practice-sets.js');
  const match = src.match(/const fold=v=>\{[\s\S]*?\};/);
  assert.ok(match, 'fold found');
  const ctx = {};
  vm.runInNewContext(match[0] + '\nthis.fold = fold;', ctx);
  const fold = ctx.fold;
  assert.equal(fold('05'), fold('5'));
  assert.equal(fold('+5'), fold('5'));
  assert.equal(fold('−5'), fold('-5'));
  assert.equal(fold('5.0'), fold('5'));
  assert.equal(fold('-0'), fold('0'));
  assert.equal(fold('５'), fold('5'));
  assert.notEqual(fold('5'), fold('6'));
  assert.notEqual(fold('-5'), fold('5'));
  assert.match(src, /Array\.isArray\(data\.answers\)/);
});

test('mobile-nav backdrop closes below the sheet and unmount restores focus', () => {
  const src = school('mobile-nav.js');
  assert.match(src, /event\.clientY>r\.bottom/);
  assert.match(src, /hadFocus/);
});

test('peer-checkpoint guards topics/parts/date and unknown phase', () => {
  const src = school('peer-checkpoint.js');
  assert.match(src, /Array\.isArray\(d\.topics\)/);
  assert.match(src, /Array\.isArray\(point\.parts\)/);
  assert.match(src, /typeof s==='string'\?s\.slice\(5\)/);
  assert.match(src, /default:return 'This check is paused/);
});

test('materials reader guards invalid date and unknown chapter', () => {
  const src = school('materials.js');
  assert.match(src, /Number\.isNaN\(changed\.getTime\(\)\)\?'—'/);
  assert.match(src, /chapters\[row\.chapter-1\]\?' {3}\/ {3}'\+chapters\[row\.chapter-1\]:''/);
});
