'use strict';

// Patrol 2026-12-30 23:55: focus kept across redraws (insights,
// chapter-class, roster), invite race, Invalid Date displays, and
// malformed-response guards (accounts, lesson-path, card-drafts,
// attempt-history, navigation, paper-drill, parts, progress, catalog,
// school attempt card).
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
      remove: c => this._classes.delete(c),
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
    if (sel.startsWith('.')) return all.filter(n => n._classes?.has(sel.slice(1)));
    return all.filter(n => n.tagName === sel);
  }
  contains(n) { let cur = n; while (cur) { if (cur === this) return true; cur = cur.parent; } return false; }
  closest() { return null; }
  get parentElement() { return this.parent || new El('div'); }
  get isConnected() { return true; }
  after(n) { this.parent?.appendChild(n); }
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); }
  focus() { this.focused = true; }
  scrollIntoView() {}
}
const walk = (root, out = []) => { out.push(root); root.children.forEach(c => walk(c, out)); return out; };
const load = (src, globals) => {
  const window = globals.window || {};
  vm.runInNewContext(src, {window, document: {createElement: t => new El(t)}, ...globals, window});
  return window;
};

test('lesson-path hero tolerates null journey and never labels undefined', () => {
  for (const journey of [null, {}, {unit: 'x'}]) {
    const window = load(school('lesson-path.js'), {window: {CSEnglish: {text: s => String(s ?? '')}}});
    const host = new El('div');
    window.LessonPath.hero(host, journey, () => {}, () => {}, null, () => {});
    const labels = walk(host).map(n => n.attrs['aria-label']).filter(Boolean).join(' ');
    assert.doesNotMatch(labels + host.textContent, /undefined/);
  }
});

test('card-drafts shelf skips malformed items and missing limit', () => {
  const window = load(school('card-drafts.js'),
    {window: {CardStudio: {label: t => typeof t === 'string' ? t : 'Other cards'}}, api: async () => {}});
  const parent = new El('div'), root = new El('div'), top = new El('div');
  root.className = 'cs-root'; top.className = 'cs-top';
  root.append(top); parent.append(root);
  window.CardDrafts.shelf(parent, {items: [null, 'x', {title: 'Keep me'}]},
    {active: () => true, refresh() {}, message() {}, resume() {}});
  assert.match(parent.textContent, /Keep me/);
  assert.doesNotMatch(parent.textContent, /undefined/);
});

test('parts badges reject out-of-range marks and prototype sources', () => {
  const window = load(school('parts.js'), {});
  const host = new El('div');
  window.PartPractice.badges(host, [
    {part: '(a)', score: -1, max_marks: -2, source: '__proto__'},
    {part: '(b)', score: 99, max_marks: 2, source: 'constructor'},
    {part: '(c)', score: 1, max_marks: 2, source: '__proto__'},
    {part: '(d)', score: 2, max_marks: 2, source: 'teacher'},
  ]);
  assert.doesNotMatch(host.textContent, /\[object|function|-1|99/);
  assert.match(host.textContent, /Marked \(c\)\s+1\/2/);
  assert.match(host.textContent, /Teacher \(d\)\s+2\/2/);
});

test('insights redraw restores focus inside the view only', () => {
  const src = school('insights.js');
  assert.match(src, /const held=active&&body\.contains\(active\)\?active:null;/);
  assert.match(src, /if\(!held\|\|document\.activeElement!==document\.body\)return;/);
  assert.match(src, /drawView\(\);/);
  assert.match(src, /Number\.isNaN\(d\.getTime\(\)\)\?'—':/);
});

test('chapter-class poll redraw restores focus', () => {
  const src = school('chapter-class.js');
  assert.match(src, /const held=body\.contains\(document\.activeElement\)\?document\.activeElement:null;/);
  assert.match(src, /document\.activeElement===dlg/);
});

test('roster poll cannot hide an in-flight invite or drop focus', () => {
  const src = school('revision.js');
  // Skipped background polls must not bump the generation.
  assert.match(src, /if\(background && \(document\.hidden[\s\S]{0,160}return;\n\s+const load=\+\+generation;/);
  // Invite started during the fetch blocks the roster replacement.
  assert.match(src, /if\(el\('rv-roster'\)\?\.querySelector\('\.invite-action:disabled'\)\)return;/);
  assert.match(src, /const held=current\?\.contains\(document\.activeElement\)/);
  assert.match(src, /Date\.parse\(row\.last_login\)/);
});

test('accounts null auth response cannot leave the form inert', () => {
  assert.match(school('accounts.js'),
    /const issuedTag=who&&typeof who==='object'\?who\.session_tag:undefined;/);
});

test('attempt-history tolerates missing latest and null pages', () => {
  const src = school('attempt-history.js');
  assert.match(src, /attempt!==index\.get\(id\)\?\.latest\?\.id/);
  assert.match(src, /Array\.isArray\(result\?\.rows\)/);
});

test('navigation journal guards dates and teacher marks', () => {
  const src = school('navigation.js');
  assert.match(src, /row\.revision && Number\.isInteger\(row\.score\)/);
  assert.match(src, /Number\.isNaN\(when\.getTime\(\)\)\?'—':/);
  assert.match(src, /Number\.isInteger\(q\.max_marks\)/);
});

test('paper-drill guards units, choice options and empty replies', () => {
  const src = school('paper-drill.js');
  assert.match(src, /!Array\.isArray\(data\.units\)/);
  assert.match(src, /Array\.isArray\(q\.options\)&&q\.options\.length===3/);
  assert.match(src, /if\(!reply\|\|typeof reply!=='object'\)throw Error\('Empty reply'\);/);
});

test('progress normalizes topic chain/options and percent', () => {
  const src = school('progress.js');
  assert.match(src, /chain:Array\.isArray\(t\.chain\)/);
  assert.match(src, /options:Array\.isArray\(t\.options\)\?t\.options:\[\]/);
  assert.equal((src.match(/Number\.isFinite\(data\.percent\)/g) || []).length, 3);
});

test('catalog keeps malformed detail/mapping retryable', () => {
  const src = web('school-catalog.js');
  assert.match(src, /topics\.delete\(id\); throw Error\('Malformed mapping'\);/);
  assert.match(src, /selected = ''; questions\.delete\(id\); topics\.delete\(id\);/);
});

test('school attempt card filters teacher points and renders before versioning', () => {
  const src = web('school.js');
  assert.match(src, /const teacherPoints=Array\.isArray\(row\.teacher_points\)/);
  const versionAt = src.indexOf('view.version=key;');
  assert.ok(versionAt > src.indexOf('window.Community?.attach(outcome,row);'));
});
