'use strict';

// Patrol 2026-12-30 22:55 regressions (JS): the nine candidates registered
// last round (parts shape, exam-badges level out of range, progress spot
// missing, notes chapter fields, paper-filter IME, focus secondary focus
// loss, homework-editor non-string answer) plus same-family guards in
// revision/search IME, practice-sets, attempt-history, timed-paper,
// lesson-path and the teacher knowledge panel.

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
  querySelector() { return null; }
  querySelectorAll() { return []; }
  focus() { this.focused = true; }
  scrollIntoView() {}
}
const walk = (root, out = []) => { out.push(root); root.children.forEach(c => walk(c, out)); return out; };
const byClass = (root, cls) => walk(root).filter(n => n._classes?.has(cls));
const add = (p, tag, cls = '', value) => {
  const n = new El(tag); n.className = cls;
  if (value != null) n.textContent = value;
  p.append(n); return n;
};
const button = (p, label, cls, fn) => { const b = add(p, 'button', cls, label); b.onclick = fn; return b; };

test('parts tolerates non-array parts, null rows and unknown scope', () => {
  const window = {Community: {}};
  const document = {createElement: tag => new El(tag)};
  vm.runInNewContext(school('parts.js'), {window, document});
  const host = new El('div');
  window.PartPractice.badges(host, 'not-an-array');
  window.PartPractice.badges(host, [null, {source: 'teacher', part: '(a)', score: 1, max_marks: 2}]);
  assert.match(host.textContent, /Teacher \(a\)/);
  const root = new El('div');
  const opts = {qname: () => 'Q1', title: () => 'Topic', launch() {}, topic() {}, choose() {}};
  window.PartPractice.render(root, {parts: 'nope'}, 'bogus-scope', opts);
  assert.match(root.textContent, /Complete an exam question/);
  const root2 = new El('div');
  window.PartPractice.render(root2, {parts: [null, {question_id: 'q', part: '(a)', score: 'x', max_marks: 2},
    {question_id: 'q', part: '(b)', score: 1, max_marks: 2, weak: true, focus: 42}]}, 'all', opts);
  assert.match(root2.textContent, /\(b\)/);
  assert.doesNotMatch(root2.textContent, /undefined|NaN/);
});

test('exam-badges clamps level and guards proof/summary shape', () => {
  const src = school('exam-badges.js');
  assert.match(src, /const levelOf=t=>/);
  assert.match(src, /Math\.min\(3,Math\.max\(0,Math\.trunc\(t\?\.level\)\|\|0\)\)/);
  assert.match(src, /Array\.isArray\(d\.topics\)/);
  assert.match(src, /Array\.isArray\(t\.proof\)/);
  assert.doesNotMatch(src, /medals\[t\.level-1\]/);
  assert.doesNotMatch(src, /medals\[t\.level\]/);
});

test('progress suggested survives a missing spot topic', () => {
  const src = school('progress.js');
  assert.match(src, /n\?\.kind==='cards'&&spot/);
  assert.match(src, /n\?\.kind==='chapter'&&spot/);
  assert.match(src, /Array\.isArray\(activity\.topics\)/);
  assert.match(src, /Malformed progress response/);
});

test('notes tolerates malformed section fields', async () => {
  const window = {};
  vm.runInNewContext(school('notes.js'), {window});
  const host = new El('div');
  window.TopicNotes.render(host, {chapter: 'x', sections: 'nope'},
    {add, button, api: async () => ({}), onPractice() {}, onBack() {}});
  assert.doesNotMatch(host.textContent, /undefined/);
  const host2 = new El('div');
  const calls = [];
  window.TopicNotes.render(host2, {chapter: 15, sections: [null,
    {number: 1, title: 'T', syllabus: '15.1', must_know: 'nope', body: [{type: 'para', text: 5}, null,
      {type: 'table', rows: 'nope'}], cards: [null, {id: 'c1', title: 't', teach: 'x', question: 'Q?'}],
     examples: [42, 'Worked'], checks: [null, {question: 'Check?'}]}]},
    {add, button, api: async (path, method, body) => { calls.push(body.card_id); return {answer: 'A'}; }, onPractice() {}, onBack() {},
     topics: [null, {id: 't1', label: 7}]});
  assert.match(host2.textContent, /Worked/);
  assert.equal(byClass(host2, 'tn-attempt').length, 2);
  // The valid check was second in the payload; its reveal ID must stay
  // check-1-2 even though the malformed first entry was dropped.
  const inputs = byClass(host2, 'tn-attempt');
  inputs[1].value = 'guess';
  await byClass(host2, 'tn-reveal')[1].onclick();
  assert.deepEqual(calls, ['check-1-2']);
  assert.doesNotMatch(host2.textContent, /undefined/);
});

test('paper-filter IME composition and malformed group shape', () => {
  const src = school('paper-filter.js');
  assert.match(src, /isComposing/);
  assert.match(src, /compositionend/);
  assert.match(src, /Array\.isArray\(g\.fine_codes\)/);
  assert.match(src, /DATA\.chapters\[g\.chapter\]\?\.name/);
  assert.match(src, /let bound = false/);
  assert.match(src, /const rawData = window\.PAPER_FILTER;/);
});

test('focus secondary hands focus to primary before hiding', () => {
  const src = school('focus.js');
  assert.match(src, /document\.activeElement===secondary/);
  assert.match(src, /primary\.focus\(\{preventScroll:true\}\)/);
});

test('homework-editor rejects non-string draft answers', () => {
  const src = school('homework-editor.js');
  assert.match(src, /typeof copy\.answer!=='string'/);
  assert.match(src, /typeof row\.answer!=='string'/);
});

test('revision search IME: arrows and filtering wait for composition', () => {
  const src = school('revision.js');
  assert.match(src, /input\.addEventListener\('compositionend',populate\)/);
  assert.match(src, /if\(ev\.isComposing\|\|ev\.keyCode===229\)return;/);
});

test('search surfaces wait for IME composition before filtering', () => {
  for (const name of ['daily-brief.js', 'exam-badges.js', 'navigation.js', 'study-map.js', 'insights.js']) {
    const src = school(name);
    assert.match(src, /isComposing/, name);
    assert.match(src, /compositionend/, name);
  }
});

test('practice-sets tolerates malformed items', () => {
  const src = school('practice-sets.js');
  assert.match(src, /const itemsOf=model=>/);
  assert.match(src, /Array\.isArray\(items\)\?items:\[\]/);
  assert.match(src, /bar\.max=Math\.max\(1,required\.length\)/);
  assert.match(src, /openSet\(\{\.\.\.set,items:itemsOf\(set\)\},id\)/);
});

test('attempt-history compare survives a missing card view', () => {
  const src = school('attempt-history.js');
  assert.match(src, /else if\(view\?\.comparison\)/);
  assert.match(src, /if\(now&&prior&&view&&/);
});

test('timed-paper normalises items and picker shape', () => {
  const src = school('timed-paper.js');
  assert.match(src, /typeof x\.answer==='string'\?x\.answer:''/);
  assert.match(src, /Array\.isArray\(data\?\.papers\)\?data\.papers:\[\]/);
  assert.match(src, /Array\.isArray\(data\?\.recent\)\?data\.recent:\[\]/);
  assert.match(src, /raw\.some\(x=>!x\|\|typeof x!=='object'\)\?\[\]/);
  assert.match(src, /button\(head,'tp-quiet tp-control','Back',\(\)=>reset\(true\),'arrow-left'\)/);
});

test('lesson-path clamps daily count and progress stations', () => {
  const window = {CSEnglish: {text: s => String(s)}, Daily: {open() {}}};
  const document = {createElement: tag => new El(tag)};
  vm.runInNewContext(school('lesson-path.js'), {window, document});
  const host = new El('div');
  window.LessonPath.mixed(host, {completed: 9, tries: 9});
  assert.match(host.textContent, /3 \/ 3/);
  const host2 = new El('div');
  window.LessonPath.hero(host2,
    {unit: 1, step: 'x', topic: 'T', skill: 'S', progress: Array(40).fill(4)},
    () => {}, () => {}, null, () => {});
  assert.equal(byClass(host2, 'lp-station').length, 7);
  assert.doesNotMatch(host2.textContent, /NaN|undefined/);
});

test('knowledge panel tolerates malformed types and cards', () => {
  const src = web('knowledge.js');
  assert.match(src, /Array\.isArray\(data\.types\)\?data\.types\.filter/);
  assert.match(src, /typeof t\.type_id==='string'/);
});
