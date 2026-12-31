'use strict';

// Patrol 2026-12-31 06:55 (JS): malformed success responses degrade instead
// of crashing/polluting state (timed-paper save, relay lesson reload, card
// draft save, progress nested fields, homework draft version, plan/study
// panels, creator catalog, notes reveal), stale paper-link responses cannot
// overwrite newer ones, caches/queues/previews are bounded, server ids are
// URL-encoded, and notes focus lands on a real control. No rule/privacy/
// switch changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const web = name => fs.readFileSync(path.join(__dirname, '../web/', name), 'utf8');
const ui = name => web('school-ui/' + name);

test('timed-paper malformed save reply fails visibly, no autosave loop', () => {
  const src = ui('timed-paper.js');
  assert.match(src, /!reply\|\|typeof reply!=='object'\|\|Array\.isArray\(reply\)/);
  assert.match(src, /fail\('Save failed\. Your text is still here\.',retry\);return false;/);
  // fail() fills the warning, which blocks edit()/autosave until Retry.
  assert.match(src, /warning\.childElementCount\)return;/);
});

test('relay lesson validates reload before removing the editor', () => {
  const src = ui('relay-lesson.js');
  const validate = src.indexOf('!Array.isArray(updated.cards)');
  const remove = src.indexOf('form.remove();edit(dialog,updated,message);');
  assert.ok(validate >= 0 && remove > validate);
});

test('card draft save validates id/revision before marking saved', () => {
  const src = ui('card-drafts.js');
  assert.match(src, /typeof result\.id!=='string'\|\|!result\.id\|\|!Number\.isInteger\(result\.revision\)/);
  assert.match(src, /throw new Error\('Save not confirmed\. Please retry\.'\);/);
});

test('progress nested malformed fields degrade', () => {
  const src = ui('progress.js');
  assert.match(src, /Array\.isArray\(e\.parts\)\?e\.parts\.filter/);
  assert.match(src, /activity\.mixed\?\.passed/);
  assert.match(src, /value\.topics=value\.topics\.filter\(t=>t&&typeof t==='object'\)/);
});

test('homework draft requires a valid version on read and save', () => {
  const src = ui('homework-editor.js');
  // Server version is a 64-hex token (homework_drafts.VERSION), not an int;
  // the 08:55 patrol fixed this regression from the int check.
  assert.equal((src.match(/\^\[0-9a-f\]\{64\}\$/g) || []).length, 2);
});

test('plan/study panels normalize types and steps', () => {
  const src = web('app.js');
  assert.match(src, /types:\(Array\.isArray\(data\.types\)\?data\.types:\[\]\)\.filter/);
  assert.match(src, /steps:\(Array\.isArray\(data\.steps\)\?data\.steps:\[\]\)\.filter/);
  assert.match(src, /types:\(Array\.isArray\(learning\.types\)\?learning\.types:\[\]\)\.filter/);
});

test('creator malformed topics do not wipe the catalog cache', () => {
  const src = ui('creator.js');
  assert.match(src, /if\(!Array\.isArray\(rows\)\|\|!rows\.some\(/);
  assert.match(src, /const rawTopics=Array\.isArray\(data\.topics\)\?data\.topics:\[\];/);
});

test('paper link ignores stale responses per host', () => {
  const src = ui('network-run.js');
  assert.match(src, /const paperTokens=new WeakMap\(\);/);
  assert.match(src, /paperTokens\.get\(host\)===token/);
});

test('notes focus lands on back button; reveal answer must be a string', () => {
  const plan = ui('study-plan.js');
  assert.match(plan, /masteryHost\.querySelector\('\.tn-back'\)\?\.focus/);
  assert.match(plan, /loadMastery\(true\)\?\.then/);
  assert.match(ui('notes.js'), /typeof result\?\.answer==='string'&&result\.answer/);
});

test('practice check cache is bounded LRU', () => {
  const src = ui('practice-sets.js');
  assert.match(src, /while\(checks\.size>40\)checks\.delete\(checks\.keys\(\)\.next\(\)\.value\);/);
});

test('voice playback queue is bounded by frame count too', () => {
  assert.match(web('school-voice.js'), /call\.timeline\.length>=600 \|\| call\.playing\.size>=600/);
});

test('server ids are URL-encoded in materials/community/revision', () => {
  assert.match(ui('materials.js'), /api\(root\+'\/'\+encodeURIComponent\(id\)\)/);
  assert.match(ui('materials.js'), /encodeURIComponent\(id\)\+\(staff\?'\/publication':'\/read'\)/);
  assert.match(ui('community.js'), /'\/v1\/community\/'\+encodeURIComponent\(item\.id\)\+'\/action'/);
  assert.match(ui('community.js'), /'\/v1\/teacher\/community\/'\+encodeURIComponent\(item\.id\)/);
  assert.match(ui('revision.js'), /'\/v1\/revision\/items\/'\+encodeURIComponent\(item\.id\)/);
});

test('read-only previews are bounded and degrade on malformed payloads', () => {
  const makeNode = (tag) => ({
    tag, children: [], textContent: '', className: '',
    setAttribute() {}, append(...kids) { this.children.push(...kids); },
  });
  const el = (tag, text) => { const n = makeNode(tag); n.textContent = text ?? ''; return n; };
  const ctx = {
    document: { createElementNS: (ns, tag) => makeNode(tag) },
    el, add: (parent, ...kids) => { parent.append(...kids); return parent; },
    field: () => [makeNode('label'), makeNode('textarea')],
    choiceField: () => [makeNode('label'), makeNode('select')],
    action: () => makeNode('button'),
    matchMedia: () => ({ matches: true }),
    console,
  };
  vm.runInNewContext(web('editors.js'), ctx);
  // Oversize truth table config degrades instead of building a huge DOM.
  const bad = ctx.editorReadOnlyPreview(
    { answer_format: { kind: 'truth_table', columns: ['A', 'B', 'X'], inputs: 99 } },
    { kind: 'truth_table', outputs: [[1]] }, '');
  assert.equal(bad.textContent, 'No preview available.');
  const many = ctx.editorReadOnlyPreview(
    { answer_format: { kind: 'truth_table', columns: ['A', 'B', 'X'], inputs: 2 } },
    { kind: 'truth_table', outputs: Array.from({ length: 500 }, () => [1]) }, '');
  assert.equal(many.textContent, 'No preview available.');
  // Diagram preview caps nodes/edges.
  const nodes = Array.from({ length: 200 }, (_, i) => ({ id: i, type: 'PC', label: '', x: 0.5, y: 0.5 }));
  const edges = Array.from({ length: 500 }, (_, i) => [i % 200, (i + 1) % 200]);
  const canvas = ctx.diagramPreview({ nodes, edges }, false);
  assert.ok(canvas.children.length <= 30 * 3 + 100, 'bounded DOM, got ' + canvas.children.length);
  // Working preview ignores non-string fields.
  const working = ctx.editorReadOnlyPreview({}, { kind: 'working', working: { x: 1 }, result: [1] }, '');
  assert.match(working.textContent, /Working: —/);
  assert.doesNotMatch(working.textContent, /object Object/);
});
