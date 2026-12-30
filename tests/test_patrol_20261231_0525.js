'use strict';

// Patrol 2026-12-31 05:25 (JS): malformed/background responses must not
// blank or corrupt what is already on screen (class-quest, exam-badges,
// study-map, chapter-run, insights transfer/queue, chapter-class,
// materials), and a malformed revision home payload degrades to empty
// sections instead of crashing Today. No rule/privacy/switch changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ui = name => fs.readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');

test('class-quest malformed poll keeps the lit lamps', () => {
  const src = ui('class-quest.js');
  const guard = src.indexOf('view.last!=null&&(!data||typeof data');
  assert.ok(guard > 0 && guard < src.indexOf('render(view.host,data);'),
    'malformed tally returns before render clears the host');
});

test('revision student normalizes malformed home payload', () => {
  const src = ui('revision.js');
  assert.match(src, /records:list\(info\.records\)\.map\(r=>\(\{\.\.\.r,items:list\(r\.items\)\}\)\)/);
  assert.match(src, /revisited=new Set\(Array\.isArray\(info\.revisited\)\?info\.revisited:\[\]\)/);
});

test('exam-badges sync failure/malformed keeps the earned chip', () => {
  const src = ui('exam-badges.js');
  assert.match(src, /if\(!Array\.isArray\(report\?\.topics\)\)return;/);
  assert.doesNotMatch(src, /Badges awaiting update/);
  assert.doesNotMatch(src, /chip\.dataset\.level=0/);
});

test('study-map validates before assigning map data', () => {
  const src = ui('study-map.js');
  const guard = src.indexOf("throw Error('Malformed study map')");
  assert.ok(guard > 0 && guard < src.indexOf('data=result;'),
    'validation runs before data is replaced');
  assert.match(src, /typeof t\.review\.due_on==='string'/);
});

test('chapter-run malformed payload and silent refresh keep screen', () => {
  const src = ui('chapter-run.js');
  assert.match(src, /!Array\.isArray\(data\.units\)/);
  assert.match(src, /data\.selected>data\.units\.length/);
  assert.match(src, /if\(silent&&root\.children\.length&&!root\.querySelector\('\.cr-wait'\)\)/);
});

test('insights transfer/queue validate before storing', () => {
  const src = ui('insights.js');
  assert.match(src, /throw Error\('Malformed transfer report'\)/);
  assert.match(src, /throw Error\('Malformed verification queue'\)/);
  assert.ok(src.indexOf('Malformed transfer report') < src.indexOf('transferData=next'));
  assert.ok(src.indexOf('Malformed verification queue') < src.indexOf('queueData=next'));
});

test('chapter-class malformed roster takes poll-failure path', () => {
  const src = ui('chapter-class.js');
  assert.match(src, /throw Error\('Malformed class report'\)/);
  assert.ok(src.indexOf('Malformed class report') < src.indexOf('data=report;'));
});

test('materials drops malformed rows and non-numeric counts', () => {
  const src = ui('materials.js');
  assert.match(src, /data\.items=data\.items\.filter\(row=>row&&typeof row==='object'&&row\.id!=null\)/);
  assert.match(src, /Number\.isFinite\(data\.counts\[option\.value\]\)/);
});
