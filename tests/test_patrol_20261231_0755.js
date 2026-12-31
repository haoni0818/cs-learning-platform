'use strict';

// Patrol 2026-12-31 07:55 (JS): malformed success responses must not trap
// students/teachers or poison a screen, timers/frames/transcripts stay
// bounded, stale owners cannot start focus actions, stranded nav focus
// returns to the visible tab, and server ids are encoded in API paths.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const web = name => fs.readFileSync(path.join(__dirname, '../web/', name), 'utf8');
const ui = name => web('school-ui/' + name);

test('daily validates day and clamps rollover timer', () => {
  const src = ui('daily.js');
  assert.match(src, /typeof v\.day==='string'&&\/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\.test\(v\.day\)/);
  assert.match(src, /\(v\.finished\|\|v\.completed<v\.steps\.length\)/);
  assert.match(src, /Math\.min\(86400000,Math\.max\(next-Date\.now\(\)\+1000,60000\)\)/);
});

test('recall validates check reply before removing submit', () => {
  const src = ui('recall.js');
  const validate = src.indexOf("typeof r.correct!=='boolean'");
  const remove = src.indexOf('pending=null;send.remove();');
  assert.ok(validate >= 0 && remove > validate);
});

test('feedback-check malformed success unlocks instead of pinning pending', () => {
  const src = ui('feedback-check.js');
  assert.match(src, /\['passed','retry','exhausted','unavailable'\]\.includes\(next\.status\)/);
  const validate = src.indexOf("includes(next.status)");
  const unlock = src.indexOf('pending=null;busy=false;', validate);
  assert.ok(validate >= 0 && unlock > validate && unlock - validate < 400);
});

test('school voice double interrupt and oversized frames are safe', () => {
  const src = web('school-voice.js');
  assert.match(src, /const playing=\[\.\.\.call\.playing\];call\.playing\.clear\(\);/);
  assert.match(src, /try\{source\.stop\(\);\}catch\{\}/);
  const bound = src.indexOf('data.byteLength>48000*2');
  const convert = src.indexOf('new Int16Array');
  assert.ok(bound >= 0 && convert > bound);
});

test('study-map scheduled without review degrades, questions filtered', () => {
  const src = ui('study-map.js');
  assert.match(src, /status:t\.status==='scheduled'&&!review\?'learning':t\.status/);
  assert.match(src, /\.filter\(q=>q&&typeof q==='object'\)/);
});

test('teacher publish requires object confirmation before locking card', () => {
  const src = ui('review.js');
  const validate = src.indexOf("typeof published!=='object'");
  const lock = src.indexOf('view.submitted = true;');
  assert.ok(validate >= 0 && lock > validate);
});

test('attempt history bounds rows and overview questions', () => {
  const src = ui('attempt-history.js');
  assert.match(src, /slice\(0,30\)/);
  assert.match(src, /slice\(0,500\)/);
  assert.match(src, /slice\(0,2000\)/);
});

test('live transcript retention is bounded by total characters', () => {
  const context = {performance, console};
  vm.createContext(context);
  vm.runInContext(web('live.js') + ';this.LiveTutorTransport=LiveTutorTransport;', context);
  const t = new context.LiveTutorTransport({
    request: async () => ({}), onState() {}, onCaption() {}, onFinish() {}});
  for (let i = 0; i < 200; i++)
    t.receive({type: 'session.output_transcript.delta',
      delta: 'x'.repeat(8000), event_id: 'e' + i});
  const chars = t.events.reduce((n, e) => n + e.delta.length, 0);
  assert.ok(chars <= 64000, 'retained ' + chars);
  assert.ok(t.transcript().length <= 8000);
});

test('mastery-map buildGuest tolerates null guest state', () => {
  const context = {window: {}, console};
  context.window = context;
  vm.createContext(context);
  vm.runInContext(ui('mastery-map.js'), context);
  const model = context.window.MasteryMap.buildGuest(
    null, [{name: 'T', skills: [], cards: [1]}], () => 1, null);
  assert.ok(model && Array.isArray(model.chapters));
});

test('focus stale owner cannot start break/resume/preset/sound', () => {
  const src = ui('focus.js');
  assert.match(src, /function startBreak\(\)\{\s+if\(!owner\|\|owner!==activeOwner\(\)\|\|mode!=='done'\)return;/);
  assert.match(src, /function pause\(\)\{\s+if\(!owner\|\|owner!==activeOwner\(\)\)return;/);
  assert.match(src, /sessions=sessions\.slice\(-400\)/);
});

test('mobile-nav stranded focus remembers tab vs sheet source', () => {
  const src = ui('mobile-nav.js');
  assert.match(src, /strandedFocus=\{key,tab:!!buttons\[key\]&&b===buttons\[key\]\}/);
  assert.match(src, /strandedFocus\.tab\?/);
});

test('chapter-class validates nested report before assigning', () => {
  const src = ui('chapter-class.js');
  const validate = src.indexOf('Array.isArray(report.priorities)');
  const assign = src.indexOf('last=signature;data=report;');
  assert.ok(validate >= 0 && assign > validate);
});

test('remaining server ids are encoded in API paths', () => {
  assert.match(ui('chapter-class.js'), /quick-checks\/'\+encodeURIComponent\(task\.id\)/);
  assert.match(ui('community.js'), /community\/drafts\/'\+encodeURIComponent\(saved\.id\)/);
  assert.match(ui('community.js'), /study-growth\/cards\/'\+encodeURIComponent\(card\.id\)/);
  assert.match(ui('materials.js'), /encodeURIComponent\(row\.id\)\+'\/pdf'/);
  assert.match(ui('card-drafts.js'), /const url=base\+'\/'\+encodeURIComponent\(d\.id\)/);
  assert.match(ui('card-drafts.js'), /new URLSearchParams\(\{revision:d\.revision\}\)/);
  assert.match(ui('card-drafts.js'), /api\(base\+'\/'\+encodeURIComponent\(next\)/);
});
