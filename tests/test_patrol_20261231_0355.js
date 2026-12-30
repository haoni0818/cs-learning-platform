'use strict';

// Patrol 2026-12-31 03:55 (JS): card-draft Save TDZ crash and inactive-editor
// unsaved-text warning, catalogue row clicks during paging and Refresh
// races, student homework background-refresh failure keeping loaded
// content, feedback-check deterministic 4xx unlocking, knowledge write
// refresh failure not masquerading as a failed write, materials paging
// failure leaving a Retry, paper-filter blob leak and View/Hide label.
// No rule, privacy or switch changes; collection stays off by default.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');

const ui = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');
const web = name => readFileSync(path.join(__dirname, '../web/', name), 'utf8');

test('card draft persist does not shadow the origin parameter (TDZ crash)', () => {
  const src = ui('card-drafts.js');
  // The parent-card origin is read for parent_id before the focus origin is
  // captured; declaring both as `origin` made every Save throw ReferenceError.
  assert.match(src, /if\(origin\)payload\.parent_id=origin\.id;/);
  assert.match(src, /const focusOrigin=form\.contains\(document\.activeElement\)/);
  assert.doesNotMatch(src, /const origin=form\.contains/);
  assert.match(src, /const target=\[focusOrigin,copy,submit,title\]/);
});

test('inactive card editor still tracks unsaved text for the close warning', () => {
  const src = ui('card-drafts.js');
  assert.match(src, /if\(!active&&!current\(\)\)return;/);
  const update = src.slice(src.indexOf('function update()'));
  assert.ok(update.indexOf('dirty=key()!==original') <
    update.indexOf('if(!active)return;'),
    'dirty is computed before the inactive early-return');
  assert.match(src, /toggle\(ready\)\{\s+active=ready;\s+if\(original===null\)original=key\(\);/);
});

test('catalogue rows are disabled while a page loads', () => {
  const src = web('school-catalog.js');
  assert.match(src, /el\('bank-rows'\)\.querySelectorAll\('button'\)\.forEach\(b => \{ b\.disabled = true; \}\);/);
  assert.match(src, /el\('bank-rows'\)\.querySelectorAll\('button'\)\.forEach\(b => \{ b\.disabled = false; \}\);/);
});

test('catalogue Refresh drops stale opens and only initializes after a page loads', () => {
  const src = web('school-catalog.js');
  assert.match(src, /let openVersion = 0;/);
  assert.match(src, /const version = \+\+openVersion;/);
  assert.match(src, /if \(version !== openVersion\) return;/);
  assert.match(src, /initialized = await list\(0\);/);
  assert.match(src, /return true;/);
  assert.match(src, /return false;/);
});

test('student homework poll failure keeps the loaded list', () => {
  const src = ui('insights.js');
  assert.match(src, /if\(studentWork\)return;\s+studentSig='';studentWork=null;/);
});

test('feedback check deterministic 4xx unlocks choices and drops pending', () => {
  const src = ui('feedback-check.js');
  assert.match(src, /e\.status>=400&&e\.status<500&&e\.status!==408&&e\.status!==429/);
  assert.match(src, /pending=null;busy=false;\s+list\.disabled=false;check\.disabled=false;/);
});

test('knowledge refresh failure after a saved write is reported as saved', () => {
  const src = web('knowledge.js');
  assert.match(src, /let busy=0,stale=false;/);
  assert.match(src, /Change saved, but the panel could not refresh\./);
  // 05:25 patrol: stale disables all controls and marks buttons
  // keepDisabled so action()'s finally cannot re-enable them.
  assert.match(src, /n\.disabled=stale\?true:was\.includes\(n\)/);
  assert.match(src, /n\.dataset\.keepDisabled='1'/);
});

test('materials foreground load failure leaves a retry for the same page', () => {
  const src = ui('materials.js');
  assert.match(src, /const retry=button\(list,'Retry loading resources',\(\)=>load\(\),'btn btn-sm'\);/);
});

test('paper filter does not pin blob URLs on detached cards and toggles its label', () => {
  const src = ui('paper-filter.js');
  assert.match(src, /if \(!card\.isConnected\) return;/);
  assert.match(src, /viewBtn\.firstChild\.textContent = 'Hide question';/);
  assert.match(src, /qimg\.hidden = true; viewBtn\.firstChild\.textContent = 'View question';/);
});
