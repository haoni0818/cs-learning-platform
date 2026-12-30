'use strict';

// Patrol 2026-12-31 00:25 (JS): paper-filter static-data normalisation,
// progress activity-zone focus across redraws (+ malformed activity),
// daily-history malformed days/items, flag-review missing max_marks,
// school question-list pagination repeating-cursor guard.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const school = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');
const web = name => readFileSync(path.join(__dirname, '../web/', name), 'utf8');

let activeDoc = null;
class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase(); this.children = []; this.dataset = {};
    this.style = {setProperty() {}}; this.attrs = {}; this.value = '';
    this.hidden = false; this.disabled = false; this._text = '';
    this.parent = null; this._classes = new Set(); this.listeners = {};
    this.scrollLeft = 0; this.scrollWidth = 0; this.clientWidth = 100; this.offsetLeft = 0; this.offsetWidth = 10;
    this.classList = {
      add: (...cs) => cs.forEach(c => this._classes.add(c)),
      toggle: (c, on) => on ? this._classes.add(c) : this._classes.delete(c),
      contains: c => this._classes.has(c),
      remove: c => this._classes.delete(c),
    };
  }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._classes].join(' '); }
  set textContent(v) { this._text = String(v); this.children.forEach(c => { c.parent = null; }); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  get firstChild() { return this.children[0] || null; }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children[this.children.length - 1] || null; }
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
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  matchesOne(sel) {
    sel = sel.trim();
    const attr = sel.match(/\[([\w-]+)(?:=([^\]]+))?\]/);
    if (attr) {
      const [, name, value] = attr;
      const actual = name === 'open' ? (this.open ? '' : null) : this.getAttribute(name);
      if (actual == null) return false;
      if (value !== undefined && actual !== value.replace(/["']/g, '')) return false;
      sel = sel.replace(attr[0], '');
      if (!sel) return true;
    }
    const parts = sel.split('.');
    if (parts[0] && this.tagName !== parts[0].toUpperCase()) return false;
    return parts.slice(1).every(c => this._classes.has(c));
  }
  matches(sel) { return sel.split(',').some(s => this.matchesOne(s)); }
  closest(sel) { let n = this; while (n) { if (n.matches?.(sel)) return n; n = n.parent; } return null; }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } };
    walk(this); return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  contains(n) { let cur = n; while (cur) { if (cur === this) return true; cur = cur.parent; } return false; }
  get parentElement() { return this.parent; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n === activeDoc?.body || !!n._root; }
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); }
  focus() { if (activeDoc) activeDoc.activeElement = this; this.focused = true; }
  scrollIntoView() {}
  scrollBy() {}
  click() { this.onclick?.(); }
}
const walk = (root, out = []) => { out.push(root); root.children.forEach(c => walk(c, out)); return out; };
const byClass = (root, cls) => walk(root).filter(n => n._classes?.has(cls));
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
const noJunk = text => assert.doesNotMatch(text, /undefined|NaN|Invalid Date|\[object|function\s*\(/);

function makeDoc(ids = []) {
  const els = Object.fromEntries(ids.map(id => [id, new El('div')]));
  const doc = {
    body: new El('body'), activeElement: null, hidden: false, readyState: 'complete',
    createElement: t => new El(t),
    getElementById: id => els[id] || null,
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {},
  };
  doc.body._root = true;
  activeDoc = doc;
  return {doc, els};
}

test('paper-filter malformed static data degrades entries, not the page', () => {
  const ids = ['pf-freq-grid', 'pf-f-chapter', 'pf-f-section', 'pf-f-year', 'pf-f-season',
    'pf-f-kw', 'pf-reset', 'pf-list', 'pf-count', 'study', 'staff', 'revision',
    'journal', 'paper-filter-page', 'paper-filter-link', 'topbar'];
  const {doc, els} = makeDoc(ids);
  els['paper-filter-page'].hidden = true;
  const window = {PAPER_FILTER: {
    total_seasons: 'x',
    chapters: {
      13: {name: {bad: 1}, sections: [
        {code: '13.1', name: 'Types', seasons: 99, groups: 'many'},
        {name: 'No code', seasons: 2},
        {code: 'constructor', seasons: null},
        null, 'junk',
      ]},
      14: 'not-an-object',
    },
    section_names: {'13.1': 'Data types', bad: {nested: true}},
    groups: [
      {gid: 'q1', chapter: 13, section: '13.1', sources: [{label: '9618/31/M/J/2021 Q1', year: '2021', season: 'M/J'}, null, {label: 42}]},
      {gid: 'q2', chapter: 'x', section: 'constructor'},            // no sources at all
      {chapter: 13, section: '13.1', sources: []},                  // no gid: dropped
      null,
      {gid: 'q3', chapter: 13, section: '13.1', secondary: {x: 1}, fine_codes: ['13.1-A', 7, null],
       sources: 'not-an-array'},
    ],
  }};
  vm.runInNewContext(school('paper-filter.js'), {
    window, document: doc, location: {hash: ''}, history: {state: {}, replaceState() {}},
    MutationObserver: class { observe() {} disconnect() {} },
    URL, console,
  });
  window.PaperFilter.render();
  assert.equal(els['pf-count'].textContent, '3 of 3 question groups');
  const cards = byClass(els['pf-list'], 'pf-card');
  assert.equal(cards.length, 3);
  noJunk(els['pf-list'].textContent + els['pf-freq-grid'].textContent);
  // Frequency bar width clamped even when seasons > total.
  const fill = byClass(els['pf-freq-grid'], 'pf-freq-fill')[0];
  assert.equal(fill.style.width, '100%');
});

test('daily-history tolerates malformed days/items and missing completed', async () => {
  const {doc} = makeDoc();
  let payload = {days: 'nope', items: null, selected: '2026-12-30', today: '2026-12-30'};
  const window = {StudyPlan: {topicName: t => 'Topic ' + t, go() {}, tab() {}}};
  vm.runInNewContext(school('daily-history.js'), {
    window, document: doc, role: 'student', leaving: false,
    el: () => new El('div'), api: async () => payload,
    location: {hash: '', pathname: '/', search: ''}, history: {state: {}, replaceState() {}},
    ResizeObserver: class { observe() {} disconnect() {} },
    URLSearchParams, console,
  });
  window.DailyHistory.open();
  await flush();
  let dialog = doc.body.children.at(-1);
  assert.match(dialog.textContent, /appear here after your first answer/);
  noJunk(dialog.textContent);

  payload = {
    today: '2026-12-30', selected: '2026-12-30',
    days: [{day: '2026-12-30', attempted: 2}, null, {day: '2026-12-29', attempted: 3, completed: 9}],
    items: [
      {step_index: 0, topic: 'binary', label: 'binary', status: 'passed', stem: 'Q?', options: ['a', 5, null], worked: 'Because.'},
      {step_index: 'x', topic: 'junk'},
      null,
    ],
    earlier: 'nope',
  };
  window.DailyHistory.open(); // reloads current dialog
  await flush();
  dialog = doc.body.children.at(-1);
  assert.match(dialog.textContent, /0 of 3 passed/);
  noJunk(dialog.textContent);
});

test('flag-review omits missing max_marks instead of printing undefined', async () => {
  const {doc, els} = makeDoc(['flag-review-start', 'study', 'flagged-only']);
  els.study.hidden = false;
  const window = {addEventListener() {}};
  vm.runInNewContext(school('flag-review.js'), {
    window, document: doc, role: 'student', leaving: false,
    el: id => els[id] || new El('div'),
    api: async url => url.includes('review')
      ? {question_id: 'q1', status: 'ready', previous: {answer: 'old', score: 2, feedback: 'ok'}}
      : {id: 'q1', prompt: 'Explain binary.'},
    navigation: {describe: () => ({label: '9618/31 Q1'}), readFlags() {}, removeFlag: async () => true},
    paperLayoutURL: () => null, originalBlob: async () => ({}), openImage() {},
    URLSearchParams, AbortController, console,
  });
  window.FlagReview.sync(new Set(['q1']), [{id: 'q1'}]);
  window.FlagReview.open(['q1']);
  await flush();
  const dialog = doc.body.children.at(-1);
  assert.match(dialog.textContent, /Explain binary/);
  noJunk(dialog.textContent);
  const compare = walk(dialog).find(n => n.tagName === 'BUTTON' && n.textContent.includes('Compare'));
  compare.onclick();
  await flush();
  assert.match(dialog.textContent, /Teacher feedback · 2(?! \/)/);
  noJunk(dialog.textContent);
});

test('school question list stops on a repeated pagination cursor', async () => {
  const src = web('school.js').match(/async function list\(\) \{[\s\S]*?\n\}/)[0];
  const run = pages => {
    let calls = 0;
    const api = async () => pages[Math.min(calls++, pages.length - 1)];
    const fn = vm.runInNewContext(`(${src.replace('async function list', 'async function')})`, {
      api, leaving: false, inform() {}, URLSearchParams, console,
    });
    return fn().then(all => ({all, calls}));
  };
  // Server keeps returning the same next cursor: must terminate.
  let r = await run([{items: [{id: 1}], next: 'abc'}, {items: [{id: 2}], next: 'abc'}]);
  assert.equal(r.calls, 2);
  assert.equal(r.all.map(q => q.id).join(','), [1, 2].join(','));
  // Malformed page shape: stop with what we have, no throw.
  r = await run([{items: [{id: 1}], next: 'abc'}, null]);
  assert.equal(r.all.map(q => q.id).join(','), [1].join(','));
  r = await run([{items: 'nope', next: 'abc'}]);
  assert.equal(r.all.length, 0);
  // Normal multi-page still walks to the end.
  r = await run([{items: [{id: 1}], next: 'a'}, {items: [{id: 2}], next: 'b'}, {items: [{id: 3}], next: null}]);
  assert.equal(r.all.map(q => q.id).join(','), [1, 2, 3].join(','));
});

test('progress redraw keeps focus in the activity zone and tolerates malformed activity', async () => {
  const {doc, els} = makeDoc(['revision']);
  els.revision.hidden = false;
  const activity = due => ({
    topics: [{unit: 1, topic: 'binary', title: 'Binary', skills: [{label: 'Convert', state: 'first', step: 0}],
      checked: {first: 1, retry: 0, pending: 0, total: 1}, cards: {seen: 0, known: 0}}],
    checked: {first: 1, retry: 0, pending: 0, total: 1},
    mixed: {passed: 0, total: 1, unlocked: true, finished: false},
    cards: {seen: 1, known: 1, missed: 0, due, total: 5},
    next: null, networks: null,
  });
  let payload = {topics: [], summary: {}, percent: 70, activity: activity(1), papers: null};
  const window = {
    StudyPlan: {topicName: t => 'Topic ' + t, go() {}, tab() {}},
    Community: {achievements() {}, reviewDue() {}, cardsHome() {}, practiceTopic() {}, shareCard() {}},
    StudyMap: {toTopic() {}, guide() {}},
  };
  vm.runInNewContext(school('progress.js'), {
    window, document: doc, role: 'student', leaving: false,
    el: id => els[id] || new El('div'), api: async () => payload,
    navigation: {describe: () => ({label: 'Q'}), openPractice: async () => {}},
    requestAnimationFrame: fn => fn(), console,
  });
  const root = new El('div'); root._root = true; doc.body.append(root);
  window.SkillProgress.mount(root);
  window.SkillProgress.ready(new Map());
  await flush();
  const mixedBtn = walk(root).find(n => n.tagName === 'BUTTON' && n.textContent === 'Start');
  assert.ok(mixedBtn, 'mixed challenge button rendered');
  mixedBtn.focus();
  assert.equal(doc.activeElement, mixedBtn);

  payload = {topics: [], summary: {}, percent: 70, activity: activity(2), papers: null};
  window.SkillProgress.open(); // background refresh redraw
  await flush();
  assert.notEqual(doc.activeElement, mixedBtn);
  assert.equal(doc.activeElement?.textContent, 'Start');
  assert.ok(root.contains(doc.activeElement));

  // Malformed activity shape must not crash the whole progress view.
  payload = {topics: [], summary: {}, percent: 70, activity: {topics: 'x'}, papers: null};
  window.SkillProgress.open();
  await flush();
  assert.match(root.textContent, /Progress/);
  noJunk(root.textContent);
});
