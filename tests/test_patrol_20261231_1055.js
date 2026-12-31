'use strict';

// Patrol 2026-12-31 10:55 (JS): prototype-key labels must not print
// native functions, malformed success payloads must not clear the
// screen the student/teacher is using, lists and counters stay
// bounded, duplicate self-check ids stay independent, blob URLs are
// revoked after decode races, focus returns after a failed start,
// and IME candidate confirmation (keyCode 229) never triggers search.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('insights tracking status ignores prototype keys', () => {
  assert.match(read('web/school-ui/insights.js'),
    /Object\.hasOwn\(levels,r\.status\)\?levels\[r\.status\]:levels\['Not Assessed'\]/);
});

test('chapterTitle only accepts in-range integer chapters', () => {
  assert.match(read('web/school-ui/navigation.js'),
    /chapterTitle:number=>Number\.isInteger\(number\)&&number>=1&&number<chapters\.length\?chapters\[number\]:''/);
});

test('study-plan topic names ignore prototype keys', () => {
  const src = read('web/school-ui/study-plan.js');
  assert.match(src, /Object\.hasOwn\(topics,item\.topic\)\?topics\[item\.topic\]:''/);
  assert.match(src, /topicName:topic=>window\.CSEnglish\.text\(Object\.hasOwn\(topics,topic\)\?topics\[topic\]:topic\)/);
});

test('app study stop/outcome labels ignore prototype keys', () => {
  const src = read('web/app.js');
  assert.match(src, /Object\.hasOwn\(studyStops,session\.reason\)\?studyStops\[session\.reason\]:'Session ended\.'/);
  assert.match(src, /Object\.hasOwn\(studyOutcomes,result\)\?studyOutcomes\[result\]:'Current task'/);
});

test('catalog task type names ignore prototype keys', () => {
  assert.match(read('web/school-catalog.js'),
    /Object\.hasOwn\(names,t\) \? names\[t\] : t\.replaceAll\('_',' '\)/);
});

test('teacher queue audit line needs a real reviewer and date', () => {
  assert.match(read('web/app.js'),
    /typeof audit\.reviewer==='string'&&Number\.isFinite\(audit\.created\)&&Math\.abs\(audit\.created\)<8\.64e9/);
});

test('timed feedback malformed payload keeps the current screen', () => {
  const src = read('web/school-ui/timed-feedback.js');
  assert.match(src, /if\(!data\|\|typeof data!=='object'\|\|Array\.isArray\(data\)\)\{/);
  assert.match(src, /const points=\(Array\.isArray\(r\.points\)\?r\.points:\[\]\)/);
  assert.match(src, /typeof p\.part==='string'&&Number\.isFinite\(p\.awarded\)/);
  assert.match(src, /\.slice\(0,20\)/);
});

test('relay lesson reload rejects empty cards before replacing the editor', () => {
  const src = read('web/school-ui/relay-lesson.js');
  assert.match(src, /!updated\.cards\.length\|\|!updated\.cards\.every\(c=>c&&typeof c==='object'\)/);
  assert.match(src, /dialog\.querySelector\('\.ls-topic'\)\?\.focus/);
});

test('notes duplicate self-check ids get independent local state', () => {
  const src = read('web/school-ui/notes.js');
  assert.match(src, /_index:Number\.isInteger\(c\._index\)&&c\._index>0\?c\._index:i\+1/);
  assert.match(src, /const usedKeys=new Set\(\);/);
  assert.match(src, /while\(usedKeys\.has\(id\)\)id=cardId\+'#'\+\(\+\+suffix\);/);
  assert.match(src, /\{card_id:cardId,attempt:input\.value\.trim\(\)\}/);
});

test('network run letters cover six options and selected is normalised', () => {
  const src = read('web/school-ui/network-run.js');
  assert.match(src, /'ABCDEF'\[i\]\|\|''/);
  assert.match(src, /if\(unit&&\(!Number\.isInteger\(d\.selected\)\|\|d\.selected<1\|\|d\.selected>d\.units\.length\)\)\s*\n\s*d\.selected=unit;/);
});

test('class relay topics and counters are bounded', () => {
  const src = read('web/school-ui/class-relay.js');
  assert.match(src, /typeof x\.topic==='string'\)\.slice\(0,50\)/);
  assert.match(src, /const num=v=>Number\.isFinite\(v\)&&v>0\?Math\.min\(9999,Math\.trunc\(v\)\):0;/);
});

test('feedback check hint must be a string and tries are capped', () => {
  const src = read('web/school-ui/feedback-check.js');
  assert.match(src, /Math\.min\(3,data\.tries\)/);
  assert.match(src, /hint:typeof data\.hint==='string'\?data\.hint:''/);
});

test('paper filter revokes the blob URL when the card leaves during decode', () => {
  const src = read('web/school-ui/paper-filter.js');
  assert.match(src, /if \(!card\.isConnected\) \{ qimg\.removeAttribute\('src'\); URL\.revokeObjectURL\(url\); return; \}/);
});

test('exam badges start restores focus after a failed check', () => {
  const src = read('web/school-ui/exam-badges.js');
  assert.match(src, /const hadFocus=document\.activeElement===b;/);
  assert.match(src, /hadFocus&&b\.isConnected&&document\.activeElement===document\.body/);
  assert.match(src, /b\.getClientRects\(\)\.length&&!document\.querySelector\('dialog\[open\]'\)/);
});

test('search Enter handlers ignore IME candidate confirmation (229)', () => {
  assert.match(read('web/school-ui/daily-brief.js'), /if\(e\.isComposing\|\|e\.keyCode===229\)return;/);
  assert.match(read('web/school-ui/navigation.js'), /if \(e\.isComposing\|\|e\.keyCode===229\) return;/);
  assert.match(read('web/school-ui/revision.js'), /if\(ev\.isComposing\|\|ev\.keyCode===229\)return;/);
  assert.match(read('web/school-ui/study-map.js'), /if\(e\.isComposing\|\|e\.keyCode===229\)return;/);
});

test('next review never offers a damaged paused deck or apply slot', () => {
  const window = {
    GuestCards: {entry: () => null},
    CasePractice: {misses: () => [], describe: () => ({})},
    CSLab: {misses: () => [], describe: () => ({})},
  };
  vm.runInNewContext(read('deploy/vercel/next-review.js'), {window});
  const pick = deck => window.NextReview.pick({
    state: {chapter: 1, sessions: {}}, today: 45, current: () => true,
    skills: [], deck, skillName: id => 'S' + id, cardName: id => 'C' + id,
  });
  assert.equal(pick({ready: [], paused: {ids: [60, 61], pos: 5}}), null);
  assert.equal(pick({ready: [], paused: {ids: [60, 61], pos: NaN}}), null);
  assert.equal(pick({ready: [], paused: {ids: [60, 61], pos: 1}}).label,
    'Resume 1 flashcard');
  assert.equal(pick({ready: [], apply: {day: 45, ids: [], results: []}}), null);
  assert.equal(window.NextReview.pick({
    state: null, today: 45, current: () => true, skills: [],
    skillName: id => 'S' + id, cardName: id => 'C' + id,
  }), null);
});

test('review progress clamps a damaged stage', () => {
  class El {
    constructor(tag) {
      this.tag = tag; this.children = []; this.attrs = {};
      this.classList = {add: () => {}};
    }
    append(el) { this.children.push(el); }
    setAttribute(k, v) { this.attrs[k] = v; }
  }
  const document = {
    createElement: t => new El(t),
    createElementNS: (ns, t) => new El(t),
  };
  const window = {};
  vm.runInNewContext(read('deploy/vercel/review-progress.js'), {window, document});
  const host = new El('div');
  window.ReviewProgress.steps(host, {stage: 5, independent: 0, due: 1, status: 'due'},
    () => 'tomorrow');
  const label = host.children[0].children[1];
  assert.equal(label.textContent, '0 / 3 · tomorrow');
  const host2 = new El('div');
  window.ReviewProgress.steps(host2, null, () => 'tomorrow');
  assert.equal(host2.children[0].children[1].textContent, '0 / 3 · tomorrow');
});
