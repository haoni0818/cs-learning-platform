'use strict';


const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const school = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');
const web = name => readFileSync(path.join(__dirname, '../web/', name), 'utf8');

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
    };
  }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._classes].join(' '); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  get firstChild() { return this.children[0] || null; }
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
  getAttribute(k) { return this.attrs[k]; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const all = []; const walkAll = n => { all.push(n); n.children.forEach(walkAll); };
    walkAll(this);
    if (sel === '[data-focus]') return all.filter(n => n.dataset && n.dataset.focus);
    if (sel.startsWith('.')) return all.filter(n => n._classes?.has(sel.slice(1)));
    return [];
  }
  contains(n) { let cur = n; while (cur) { if (cur === this) return true; cur = cur.parent; } return false; }
  closest() { return null; }
  get parentElement() { return this.parent; }
  get isConnected() { return true; }
  get firstElementChild() { return this.children[0] || null; }
  get childElementCount() { return this.children.length; }
  add(option, index) {
    const o = new El('option'); o.textContent = option.text; o.value = option.value;
    o.disabled = !!option.disabled;
    if (index == null) this.appendChild(o); else { o.parent = this; this.children.splice(index, 0, o); }
  }
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); }
  getBoundingClientRect() { return {top: 0, bottom: 0}; }
  setSelectionRange() {}
  focus() { this.focused = true; }
  scrollIntoView() {}
}
const walk = (root, out = []) => { out.push(root); root.children.forEach(c => walk(c, out)); return out; };
const byClass = (root, cls) => walk(root).filter(n => n._classes?.has(cls));
class FakeOption { constructor(text, value) { this.text = text; this.value = value; } }
const navigationStub = {chapterTitle: n => 'Chapter ' + n + ' title'};

test('card-trail: missing seen/total/due renders 0, never NaN', () => {
  const window = {CardStudio: {label: t => t, normalize: q => String(q).toLowerCase(),
    get: () => null, matches: () => false}};
  const document = {createElement: tag => new El(tag)};
  vm.runInNewContext(school('card-trail.js'),
    {window, document, navigation: navigationStub, Option: FakeOption});
  const host = new El('div');
  window.CardTrail.draw(host, {topics: [{chapter: 1, topic: 'x'}],
    shared: [{topic: 'y'}], summary: {}}, () => {});
  assert.doesNotMatch(host.textContent, /NaN|undefined/);
  assert.match(host.textContent, /Reviewed 0 \/ 0/);
});

test('mastery-map thumbnail tolerates missing chapters/nodes', () => {
  const window = {};
  const document = {createElement: tag => new El(tag)};
  vm.runInNewContext(school('mastery-map.js'), {window, document});
  const add = (p, tag, cls = '', value) => {
    const n = new El(tag); n.className = cls;
    if (value != null) n.textContent = value;
    p.append(n); return n;
  };
  const button = (p, cls, value, fn) => { const b = add(p, 'button', cls, value); b.onclick = fn; return b; };
  for (const model of [{}, {chapters: 'nope'}, {current: {chapter: 3, name: 'X'},
      chapters: [{chapter: 3}]}, null]) {
    const host = new El('div');
    window.MasteryMap.thumbnail(host, model, {add, button, onOpen() {}});
    assert.doesNotMatch(host.textContent, /NaN|undefined/);
  }
});

test('creator draw/picker tolerate malformed topics and suggestions', () => {
  const window = {StudyPlan: {topicName: t => t}, Community: {practiceTopic() {}}};
  const document = {createElement: tag => new El(tag),
    createDocumentFragment: () => new El('#frag')};
  vm.runInNewContext(school('creator.js'),
    {window, document, navigation: navigationStub, Option: FakeOption, api: async () => []});
  const host = new El('div');
  window.CardStudio.draw(host, {topics: 'nope', suggestions: null}, () => {}, () => {});
  assert.doesNotMatch(host.textContent, /NaN|undefined/);
  const host2 = new El('div');
  window.CardStudio.draw(host2, {topics: [
    {topic: 'a', label: 123, chapter: '1', prompt: null, aliases: [1, 'x']},
    null, {label: 'no topic'}],
    suggestions: [{topic: 'a', reason: 'r'}, null, 'junk'],
    published: 'x', chapters: null, pending: undefined}, () => {}, () => {});
  assert.doesNotMatch(host2.textContent, /NaN|undefined/);
  assert.equal(window.CardStudio.normalize(123), '123');
  // Picker for a chapter with no topics must not crash on change().
  const host3 = new El('div');
  const field = window.CardStudio.picker(host3, 'a', () => {});
  assert.ok(field);
  assert.doesNotMatch(host3.textContent, /undefined/);
});

test('daily-brief: invalid dates and string counts never show Invalid Date/210', () => {
  const window = {CSEnglish: {text: s => String(s ?? '')},
    StudyPlan: {topicName: t => t}};
  const document = {createElement: tag => new El(tag), body: new El('body'),
    activeElement: null};
  class MO { observe() {} }
  vm.runInNewContext(school('daily-brief.js'),
    {window, document, MutationObserver: MO});
  const host = new El('div');
  const skill = {topic: 'Stack', skill: 1, label: 'Stack',
    unresolved: '2', corrected: 1, first: 0,
    lesson: {prompt: 'Q?', options: 'ABC'}};
  window.DailyBrief.render(host, {from_day: 'bad', today: undefined,
    started: '3', total: 5, completed: null, skills: [skill]},
    async () => [], () => {}, null);
  assert.doesNotMatch(host.textContent, /Invalid Date|NaN|undefined/);
  assert.match(host.textContent, /1 student tried this skill/);
  // No solution -> no dead Present button.
  assert.equal(byClass(host, 'dbf-present').length, 0);
  // Malformed skills container renders the empty state, not a crash.
  const host2 = new El('div');
  window.DailyBrief.render(host2, {skills: 'nope'}, async () => [], () => {}, null);
  assert.match(host2.textContent, /No Daily three answers/);
});

test('class-screen: string options are not split into letters', () => {
  const window = {StudyPlan: {topicName: t => t}};
  const body = new El('body');
  const document = {createElement: tag => new El(tag), body};
  vm.runInNewContext(school('class-screen.js'),
    {window, document, role: 'teacher', leaving: false});
  window.ClassScreen.present({topic: 'Stack',
    lesson: {prompt: 'Q?', solution: 'A', options: 'ABC'}});
  assert.equal(byClass(body, 'cscreen-options').length, 0);
  assert.match(body.textContent, /Q\?/);
});

test('app.js eval/countdown and workspace IME guards are in place', () => {
  const app = web('app.js');
  assert.match(app, /Number\.isFinite\(r\.grading\.exact_all_cases\)/);
  assert.match(app, /Number\.isFinite\(a\.deadline\)&&Number\.isFinite\(a\.server_time\)/);
  assert.doesNotMatch(app, /a\.deadline===null\)return/);
  const ws = web('workspace.js');
  assert.equal((ws.match(/isComposing/g) || []).length, 3);
  assert.equal((ws.match(/compositionend/g) || []).length, 3);
});

test('community XP, study-plan week, recall and revision guards are in place', () => {
  assert.match(school('community.js'), /g=g&&typeof g==='object'\?g:\{\}/);
  assert.match(school('community.js'), /Array\.isArray\(g\.badges\)/);
  const sp = school('study-plan.js');
  assert.match(sp, /cleanDays/);
  assert.match(sp, /catch\(e\)\{signature='';throw e;\}/);
  const rc = school('recall.js');
  assert.match(rc, /Array\.isArray\(q\.options\)/);
  assert.match(rc, /Math\.min\(50,Math\.max\(1/);
  const rv = school('revision.js');
  assert.match(rv, /const percent=v=>Number\.isFinite\(v\)/);
  assert.match(rv, /Array\.isArray\(model\.chapters\)/);
  assert.doesNotMatch(rv, /model\.percent\+'%'/);
});
