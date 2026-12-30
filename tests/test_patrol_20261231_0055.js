'use strict';

// Patrol 2026-12-31 00:55 (JS): catalogue page-load failure recovery,
// fetch timeouts, knowledge-panel write lock, question-list pagination
// bound, draft autosave retry, and malformed-data guards for exam
// badges / creator / class relay / practice sets / network paper link.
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

// El.select helpers used by several modules under test.
El.prototype.add = function (option) { this.appendChild(option); };
class FakeOption extends El {
  constructor(text, value) { super('option'); this._text = String(text); this.value = value; }
}

function loadModule(file, sandbox) {
  sandbox.window = sandbox;
  sandbox.document = sandbox.document || makeDoc([]).doc;
  sandbox.document.createDocumentFragment = () => new El('#fragment');
  vm.createContext(sandbox);
  vm.runInContext(file, sandbox);
  return sandbox;
}

test('exam-badges malformed summary/percent/action/proof degrade, not junk', () => {
  const {doc} = makeDoc([]);
  const sandbox = loadModule(school('exam-badges.js'), {
    document: doc, console, Option: FakeOption,
    navigation: {describe: () => ({label: 'Paper Q1'}), chapterTitle: () => 'Data'},
    CardStudio: {label: t => 'Topic ' + t, normalize: s => String(s).toLowerCase(),
      get: () => null, matches: () => false},
    role: 'student', leaving: false,
  });
  const host = new El('div'); host._root = true;
  const topic = {topic: 'fifo', chapter: 'x', level: 1, stage: 'new', action: '__proto__',
    capacity: 3, target: {question_id: 'q1', focus: {bad: 1}},
    proof: [{question_id: 'q0', day: '2026-12-30', first: true, score: 4, max_marks: 5,
      parts: [{part: '(a)', score: undefined, max_marks: undefined},
              {part: '(b)', score: 4, max_marks: 5}]}]};
  sandbox.ExamBadges.render(host, {topics: [topic], summary: {}, percent: 'x',
    recommended: 'other'}, () => {}, null);
  const text = host.textContent;
  noJunk(text);
  assert.match(text, /Passed · 0 topics in 0 chapters/);
  assert.match(text, /Target 80%/);
  assert.match(text, /Start question/);
  assert.match(text, /\(b\) 4\/5/);
});

test('creator unknown state, object reason and empty picker chapter', () => {
  const {doc} = makeDoc([]);
  const sandbox = loadModule(school('creator.js'), {
    document: doc, console, Option: FakeOption,
    navigation: {chapterTitle: n => 'Chapter ' + n},
    Community: {practiceTopic() {}, shareCard() {}},
    CSEnglish: {text: s => s},
    StudyPlan: {topicName: t => t},
    api: async () => ({}),
  });
  const host = new El('div'); host._root = true;
  sandbox.CardStudio.draw(host, {
    topics: [{topic: 'fifo', label: 'FIFO', chapter: 1, prompt: 'p', aliases: [],
      state: '__proto__', shared: 'many'}],
    suggestions: [{topic: 'fifo', reason: {bad: 1}}],
    published: 'x', chapters: null, pending: undefined,
  }, () => {}, () => {});
  noJunk(host.textContent);
  assert.match(host.textContent, /Unpublished/);
  assert.match(host.textContent, /Pick a topic/);
  // Picker: switching to a chapter with no topics must not crash.
  const pickerHost = new El('div'); pickerHost._root = true;
  const field = sandbox.CardStudio.picker(pickerHost, 'fifo', () => {});
  const group = byClass(pickerHost, 'co-field')[0];
  group.value = '7';
  group.onchange();
  assert.equal(field.disabled, true);
  assert.match(pickerHost.textContent, /No topics in this chapter yet/);
});

test('class-relay malformed payload renders an empty board', () => {
  const {doc} = makeDoc([]);
  const sandbox = loadModule(school('class-relay.js'), {
    document: doc, console, crypto,
    navigation: {chapterTitle: n => 'Chapter ' + n},
    CardStudio: {label: t => 'Topic ' + t, get: () => null},
    RelayLesson: {home() {}, show() {}},
    Community: {relay() {}, checkpoint() {}},
    requestAnimationFrame: fn => fn(),
  });
  const host = new El('div'); host._root = true; doc.body.appendChild(host);
  const actions = {practice() {}, write() {}, warm() {}, mine() {}, check() {}};
  sandbox.ClassRelay.draw(host, {chapter: 'x', team: null, topics: 'nope',
    mine: undefined, previous: null, lesson: {cards: 'nope'}}, false, actions);
  noJunk(host.textContent);
  assert.match(host.textContent, /0 \/ 3 topics/);
  const host2 = new El('div'); host2._root = true; doc.body.appendChild(host2);
  sandbox.ClassRelay.draw(host2, null, true, actions);
  noJunk(host2.textContent);
});

test('practice-sets staff/status/quick-check tolerate missing fields', () => {
  const editor = new El('div');
  const {doc} = makeDoc([]);
  const sandbox = loadModule(school('practice-sets.js'), {
    document: doc, console, history: {state: {}},
    text: (parent, tag, value) => {
      const n = new El(tag); if (value !== undefined) n.textContent = value;
      parent.appendChild(n); return n;
    },
    navigation: {describe: () => ({label: 'Paper Q1'})},
    CSEnglish: {text: s => s},
    StudyPlan: {homework() {}, go() {}},
    el: () => editor,
  });
  const host = new El('div'); host._root = true;
  sandbox.PracticeSets.staff(host, null, null);
  noJunk(host.textContent);
  const host2 = new El('div'); host2._root = true;
  sandbox.PracticeSets.staff(host2, {title: {bad: 1}, items: [
    {question_id: 'q1', title: undefined, attempted: false},
    {question_id: 'q2', title: 'Two', attempted: true, score: 3},
  ]}, null);
  noJunk(host2.textContent);
  assert.match(host2.textContent, /Awaiting marks/);
  assert.doesNotMatch(host2.textContent, /\/ 0 marks/);
  // Quick check without prompt/feedback: correct answer must not print undefined.
  sandbox.PracticeSets.guide({items: [{question_id: 'q9', title: 'T', guide: {bad: 1},
    check: {answers: [7]}}]}, 'q9');
  const form = walk(editor).find(n => n.tagName === 'FORM');
  const input = walk(form).find(n => n.tagName === 'INPUT');
  input.value = '7';
  form.onsubmit({preventDefault() {}});
  noJunk(editor.textContent);
  assert.match(editor.textContent, /Correct\./);
});

test('network-run paperLink/path tolerate null payloads', async () => {
  const {doc} = makeDoc([]);
  let payload = null;
  const sandbox = loadModule(school('network-run.js'), {
    document: doc, console,
    api: async () => payload,
    StudyPlan: {go() {}, remember() {}},
    PaperDrill: {open() {}},
    leaving: false, el: () => new El('div'),
  });
  const host = new El('div'); host._root = true; doc.body.appendChild(host);
  await sandbox.NetworkRun.paperLink(host, 0, null, null, 2);
  payload = {chapter: 2, total: 4, completed: 'x', units: 'nope'};
  await sandbox.NetworkRun.paperLink(host, 3, new El('button'), new El('details'), 2);
  noJunk(host.textContent);
  const page = new El('div'); page._root = true;
  sandbox.NetworkRun.path(page, null, 2, () => {});
  noJunk(page.textContent);
});

test('catalogue failure keeps the page and restores controls (source)', () => {
  const src = web('school-catalog.js');
  // Previous page is only cleared after a successful fetch.
  const list = src.slice(src.indexOf('async function list(at'));
  assert.ok(list.indexOf('await api(') < list.indexOf("el('bank-rows').replaceChildren(...rowNodes"),
    'rows render after fetch');
  assert.match(src, /bank-choice'\)\.disabled = !el\('bank-choice'\)\.children\.length/);
  assert.match(src, /bank-next'\)\.disabled = !hasNext/);
  assert.match(src, /Array\.isArray\(rows\)/);
});

test('fetch timeouts bound app api and catalogue image fetch (source)', () => {
  assert.match(web('app.js'), /signal:AbortSignal\.timeout\(120000\)/);
  assert.match(web('school.js'), /cache:'no-store',signal:AbortSignal\.timeout\(35000\)/);
});

test('question list pagination is bounded and stops on empty pages (source)', () => {
  const src = web('school.js');
  assert.match(src, /for \(let pages=0; pages<100; pages\+\+\)/);
  assert.match(src, /!page\.items\.length\) break/);
});

test('draft autosave retries with backoff and on reconnect (source)', () => {
  const src = web('app.js');
  assert.match(src, /retryTimer=setTimeout\(\(\)=>flush\(\)\.catch/);
  assert.match(src, /Math\.min\(30000,5000\*2\*\*retries\+\+\)/);
  assert.match(src, /addEventListener\('online',online\)/);
  assert.match(src, /!draftConflict\(e\)/);
});

test('knowledge writes are locked and refresh targets the live panel (source)', () => {
  const src = web('knowledge.js');
  assert.match(src, /const publish=action\('Publish reviewed card',lock\(async/);
  assert.match(src, /action\('Withdraw active card',lock\(async/);
  assert.match(src, /panel\.isConnected\?panel:document\.querySelector\('\.knowledge-panel'\)/);
});

test('timed-paper expiry check joins instead of running twice (source)', () => {
  const src = school('timed-paper.js');
  assert.match(src, /if\(checking\)return checking;/);
  assert.match(src, /checking=screenCheckRun\(\);/);
});
