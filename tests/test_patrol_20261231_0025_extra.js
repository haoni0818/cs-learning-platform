'use strict';

// Patrol 2026-12-31 00:25 extra scan: malformed API/static data must not
// crash a whole surface or print undefined/NaN/Invalid Date/[object Object]
// (today-task, evidence-signal, mastery-map, card-trail, today-focus,
// peer-checkpoint, daily).
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const school = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');

class El {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.dataset = {};
    this.style = {setProperty() {}}; this.attrs = {}; this.value = '';
    this.hidden = false; this.disabled = false; this._text = '';
    this.parent = null; this._classes = new Set(); this.listeners = {};
    this.classList = {
      add: c => this._classes.add(c),
      toggle: (c, on) => on ? this._classes.add(c) : this._classes.delete(c),
      contains: c => this._classes.has(c),
      remove: c => this._classes.delete(c),
    };
  }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._classes].join(' '); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  get firstChild() { return this.children[0] || null; }
  get options() { return this.children; }
  get ownerDocument() { return {createElement: t => new El(t)}; }
  get isConnected() { return true; }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') { const t = new El('#text'); t._text = n; this.appendChild(t); }
      else this.appendChild(n);
    }
  }
  appendChild(n) {
    if (n.parent) n.parent.children = n.parent.children.filter(c => c !== n);
    n.parent = this; this.children.push(n); return n;
  }
  prepend(n) { this.appendChild(n); this.children.unshift(this.children.pop()); }
  replaceChildren(...nodes) {
    this.children.forEach(c => { c.parent = null; });
    this.children = []; this._text = ''; this.append(...nodes);
  }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; }
  add(n) { this.appendChild(n); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const all = []; const walkAll = n => { all.push(n); n.children.forEach(walkAll); };
    walkAll(this);
    if (sel.startsWith('.')) return all.filter(n => n._classes?.has(sel.slice(1)));
    return all.filter(n => n.tagName === sel);
  }
  contains(n) { let cur = n; while (cur) { if (cur === this) return true; cur = cur.parent; } return false; }
  closest() { return null; }
  focus() { this.focused = true; }
  scrollIntoView() {}
}
const load = (name, globals = {}) => {
  const window = globals.window || {};
  vm.runInNewContext(school(name), {
    window,
    document: {createElement: t => new El(t), addEventListener() {}},
    Option: class { constructor(text, value) { this.text = text; this.value = value; } },
    ...globals, window,
  });
  return window;
};
const clean = text => assert.doesNotMatch(text, /undefined|NaN|Invalid Date|\[object|function Object/);

test('today-task rejects prototype kinds and renders malformed results', () => {
  const {TodayTask} = load('today-task.js');
  for (const kind of ['__proto__', 'constructor', 'toString']) {
    const plan = TodayTask.plan({candidates: [{kind, title: 'X'}]});
    assert.equal(plan.primary, null, kind);
    assert.equal(plan.state, 'empty', kind);
  }
  const plan = TodayTask.plan({candidates: [
    {kind: 'daily', title: 'Daily three', reason: {bad: 1}, etaMinutes: NaN, cta: null},
  ]});
  assert.equal(typeof plan.primary.reason, 'string');
  assert.ok(Number.isFinite(plan.primary.etaMinutes));
  assert.equal(typeof plan.primary.cta, 'string');
  for (const result of [null, undefined, 'x', {state: '__proto__'},
    {state: 'active', primary: {title: 'T'}, secondary: 'nope', deferred: {}}]) {
    const host = new El('div');
    TodayTask.render(host, result, () => {});
    clean(host.textContent);
  }
});

test('evidence-signal fromState never returns prototype members', () => {
  const {EvidenceSignal} = load('evidence-signal.js');
  for (const state of ['__proto__', 'constructor', 'toString', 'whatever', null, undefined])
    assert.equal(EvidenceSignal.fromState(state), 'completed', String(state));
  assert.equal(EvidenceSignal.fromState('retained'), 'delayed');
});

test('mastery-map buildSchool/buildGuest skip malformed entries', () => {
  const {EvidenceSignal} = load('evidence-signal.js');
  const {MasteryMap} = load('mastery-map.js', {window: {EvidenceSignal}});
  const model = MasteryMap.buildSchool(
    {topics: [null, 'x', {topic: 'Binary', chapter: 1, stage: '__proto__', chain: 'bad'},
      {topic: 'Logic', chapter: 3, stage: 'constructor', chain: [null, {passed: true, question_id: 'q'}]}]},
    {groups: [null, {gid: 'g', section: '13.1', sources: [null, {id: 'q'}]}],
     chapters: {13: null, 14: {sections: [null, {code: '14.1'}, {name: 'No code'}]}}},
    {Binary: 'bad', Logic: [{chapter: 'x'}], Extra: [{chapter: 2}]},
    null);
  const names = model.nodes.map(n => n.name);
  assert.ok(names.includes('Binary') && names.includes('Logic') && names.includes('Extra'));
  assert.ok(model.nodes.every(n => typeof n.state === 'string'));
  assert.equal(model.nodes.find(n => n.name === 'Binary').state, 'completed');
  assert.equal(Object.values(model.counts).reduce((a, b) => a + b, 0), model.total);
  assert.equal(MasteryMap.medianState(['__proto__', 'delayed']), 'unseen');
  const guest = MasteryMap.buildGuest({}, [null, {name: 'T', skills: 'bad', cards: 'bad'}],
    () => 1, null);
  assert.equal(guest.total, 1);
  const summary = MasteryMap.chapterSummary({chapter: 1, nodes: [{state: '__proto__'}, null]});
  assert.equal(summary.counts.unseen, 1);
});

test('card-trail hero tolerates null/malformed catalogue data', () => {
  const {CardTrail} = load('card-trail.js', {
    window: {CardStudio: {label: t => 'Topic ' + t}, CSEnglish: {text: s => String(s ?? '')}},
    navigation: {chapterTitle: n => 'Chapter ' + n},
  });
  for (const g of [null, undefined, {}, {next: 'x'},
    {next: {kind: '__proto__', count: 'x', reason: {}}},
    {tracks: {1: {kind: 'constructor', count: NaN}}, next: {kind: 'learn', count: 2, topic: 'T'}}]) {
    const host = new El('div');
    CardTrail.hero(host, g, () => {});
    clean(host.textContent);
  }
  const host = new El('div');
  CardTrail.hero(host, {next: {kind: 'review', count: 3, reason: 'Due'}}, () => {});
  assert.match(host.textContent, /3 due/);
  assert.match(host.textContent, /Review · 3 cards/);
});

test('today-focus proof skips malformed parts and prototype labels', () => {
  const {TodayFocus} = load('today-focus.js', {
    window: {CardStudio: {label: () => 'Topic', all: () => []},
      CSEnglish: {text: s => String(s ?? '')}},
    navigation: {describe: () => ({label: 'Paper Q'}), chapterTitle: () => 'Chapter'},
    el: () => new El('div'),
  });
  const host = new El('div');
  TodayFocus.render(host, {
    topic: 'T', stage: 'retry', action: '__proto__', reason: '__proto__',
    latest: {question_id: 'q', parts: [null, {part: '(a)'}, {part: '(b)', score: 9, max_marks: 2},
      {part: '(c)', score: 1, max_marks: 2}]},
    task: {kind: '__proto__', question_id: 'q'},
  }, () => {}, () => {}, false);
  clean(host.textContent);
  assert.match(host.textContent, /\(c\) 1\/2/);
  assert.match(host.textContent, /Open task/);
  const empty = new El('div');
  TodayFocus.render(empty, {topic: 'T', action: 'wait', next_on: 'not-a-date'},
    () => {}, () => {}, false);
  clean(empty.textContent);
  assert.match(empty.textContent, /Awaiting review/);
});

test('peer-checkpoint draw tolerates null data, parts and prototype phases', () => {
  const community = new El('div');
  const {PeerCheck} = load('peer-checkpoint.js', {
    window: {CardStudio: {label: t => 'Topic ' + t}},
    navigation: {describe: () => ({label: 'Paper Q'})},
    el: () => community, leaving: false, role: 'student',
  });
  for (const data of [null, undefined, {}, {topics: 'bad'},
    {day: '2026-12-31', topics: [null, {topic: 'T', phase: '__proto__', question_id: 'q',
      evidence: {score: undefined, max_marks: undefined, parts: [null, {score: 1, max_marks: 2}]}}]}]) {
    const host = new El('div');
    PeerCheck.draw(host, data, false, false);
    clean(host.textContent);
  }
  const host = new El('div');
  PeerCheck.draw(host, {day: '2026-12-31', percent: 'bad', topics: [
    {topic: 'T', phase: 'passed', question_id: 'q',
     evidence: {source: 'teacher', score: 2, max_marks: 2, parts: [{part: '(a)', score: 2, max_marks: 2}]}},
  ]}, false, false);
  assert.match(host.textContent, /\(a\) 2\/2/);
  clean(host.textContent);
});

test('daily validates reload/check payloads and review dates', () => {
  const src = school('daily.js');
  // reload() must apply the same shape check as refresh() before paint().
  assert.match(src, /if\(!validPath\(v\)\)throw Error\('Daily unavailable'\);/);
  assert.match(src, /if\(!reply\|\|typeof reply!=='object'\|\|!validPath\(reply\.path\)\)/);
  // Malformed review dates never print Invalid Date / Step NaN.
  assert.match(src, /if\(Number\.isNaN\(when\.getTime\(\)\)\|\|when\.toISOString\(\)\.slice\(0,10\)!==d\)return 'Review soon';/);
  assert.match(src, /Number\.isInteger\(item\.step_index\)/);
  // Prototype keys never become glyphs, source labels or paper kinds.
  assert.match(src, /Object\.hasOwn\(extra,topic\)/);
  assert.match(src, /Object\.hasOwn\(sources,point\.source\)/);
  assert.match(src, /Object\.hasOwn\(kinds,p\.kind\)/);
});
