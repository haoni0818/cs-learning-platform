'use strict';

// Patrol 2026-12-31 04:55 (JS): background refreshes must not blank what
// is already on screen (chapter-class, materials, study-plan, daily,
// recall, chapter-run, writer-impact, insights transfer/queue), stale
// states must stay read-only / clear on recovery (knowledge, insights),
// a transient deck check must not close the flashcard dialog, a detail
// opened during catalogue paging survives, double-open is guarded, and
// malformed roster/catalog payloads degrade instead of half-rendering.
// No rule, privacy or switch changes; collection stays off by default.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ui = name => fs.readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');
const web = name => fs.readFileSync(path.join(__dirname, '../web/', name), 'utf8');

test('knowledge stale panel stays read-only after switching type', () => {
  const src = web('knowledge.js');
  const draw = src.slice(src.indexOf('function draw()'));
  // 05:25 patrol widened stale read-only to all controls + keepDisabled.
  assert.equal((draw.match(/if\(stale\)body\.querySelectorAll\('button,select,input,textarea'\)/g) || []).length, 2,
    'both draw exits disable fresh controls when stale');
});

test('chapter-class poll failure keeps the loaded roster', () => {
  const src = ui('chapter-class.js');
  assert.match(src, /if\(!data\)\{last='';stamp\.textContent='';body\.replaceChildren\(\);expanded\.clear\(\);\}/);
  assert.doesNotMatch(src, /last='';data=null;/);
  assert.match(src, /if\(signature===last\)\{status\.hidden=!notice;/,
    'recovery with identical data clears the retry note');
});

test('materials background detail failure keeps the reader', () => {
  assert.match(ui('materials.js'),
    /if\(!background\|\|err\.status===404\|\|!reader\.children\.length\)reader\.replaceChildren\(\);/);
});

test('study-plan partial refresh failure keeps old path and week', () => {
  const src = ui('study-plan.js');
  // 08:55: partial path also shape-validated before committing.
  assert.match(src, /p\.status==='fulfilled'&&p\.value&&Array\.isArray\(p\.value\.items\)/);
  assert.match(src, /if\(w\.status==='fulfilled'&&w\.value\)week=w\.value;/);
  assert.doesNotMatch(src, /path=p\.value;week=w\.value;/);
});

test('daily background refresh failure keeps the home card', () => {
  const src = ui('daily.js');
  const guard = src.indexOf('if(path&&home?.children.length)return;');
  assert.ok(guard > 0 && guard < src.indexOf('window.StudyPlan?.daily(null);'),
    'keep-card guard runs before the Reload fallback');
});

test('recall tab-return refresh is silent and keeps the board on failure', () => {
  const src = ui('recall.js');
  assert.match(src, /load\(false,null,true\)/);
  assert.match(src, /async function load\(next=false,returnTo=null,silent=false\)/);
  assert.match(src, /if\(silent&&root\.querySelector\('\.rc-hero'\)\)/);
  assert.match(src, /catch\{if\(id===ref&&!last\)\{drawEntry\(\);\}\}/,
    'entry summary failure keeps the last badge data');
});

test('chapter-run tab-return refresh is silent and keeps the map on failure', () => {
  const src = ui('chapter-run.js');
  assert.match(src, /load\(null,'map',false,true\)/);
  assert.match(src, /if\(!silent\)root\.querySelectorAll\('button'\)\.forEach\(b=>b\.disabled=true\);/);
  // 05:25 patrol widened this from map-only to any rendered screen.
  assert.match(src, /if\(silent&&root\.children\.length&&!root\.querySelector\('\.cr-wait'\)\)/);
});

test('catalogue detail opened during paging survives the arriving list', () => {
  assert.match(web('school-catalog.js'),
    /if \(autoSelectVersion === detailVersion\) clearDetail\(\);/);
});

test('deck availability check only closes on confirmed auth/gone', () => {
  const src = ui('community.js');
  const check = src.slice(src.indexOf('async function checkDeck'), src.indexOf('function changed'));
  assert.match(check, /\[401,403,404,410\]\.includes\(e\?\.status\)/);
  assert.match(check, /if\(!state\.available\)\{/);
});

test('study-plan start and homework guard double-open', () => {
  const src = ui('study-plan.js');
  assert.match(src, /if\(!visible\(\)\|\|opening\)return;\n    opening\+\+;/);
  assert.match(src, /finally\{opening--;\}/);
  assert.match(src, /if\(!opening\)\{opening\+\+;try\{return await homeworkInner\(item,from\);\}finally\{opening--;\}\}/);
});

test('revision roster validates shape before replacing the good roster', () => {
  const src = ui('revision.js');
  const validate = src.indexOf('const rosterOk=');
  assert.ok(validate > 0 && validate < src.indexOf("el('rv-roster')?.remove();"),
    'validation runs before the old roster is removed');
  assert.match(src, /Array\.isArray\(row\.understanding\.chapters\)/);
  assert.match(src, /Array\.isArray\(c\.evidence\)/);
});

test('insights compose rejects malformed catalog inside the try', () => {
  const src = ui('insights.js');
  const guard = src.indexOf("if(!Array.isArray(catalog?.items)||!Array.isArray(current?.items))");
  assert.ok(guard > 0 && guard < src.indexOf('bank=catalog.items.filter'),
    'shape check precedes assignment, inside the handled try');
});

test('insights poll failures keep transfer/queue and stale notes clear', () => {
  const src = ui('insights.js');
  assert.match(src, /if\(transferData\)return;/);
  assert.match(src, /if\(queueData\)return;/);
  assert.doesNotMatch(src, /transferData=null;transferError=true;/);
  assert.doesNotMatch(src, /queueData=null;queueError=true;/);
  assert.match(src, /body\.querySelector\('\.ix-stale'\)\?\.remove\(\);return;/);
  assert.match(src, /briefHost\.querySelector\('\.ix-stale'\)\?\.remove\(\);return;/);
});

test('writer-impact poll failure keeps the ready panel', () => {
  assert.match(ui('writer-impact.js'),
    /if\(!data&&host\.dataset\.status==='ready'\)return;/);
});
