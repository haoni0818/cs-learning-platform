'use strict';

// Patrol 2026-12-30 18:25 regressions (JS): leading-zero exact question
// search, past-papers filter keyword folding, CardStudio chapter search,
// paper-drill sign toggle, practice-set quick-check cache key, revision
// round-complete restart, chapter-class pick inputs re-enabled.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');
const school = name => source('../web/school-ui/' + name);

test('exact question search accepts q01 for q1', () => {
  const nav = school('navigation.js');
  assert.match(nav, /const exactId = term\.replace\(\/_q0\+\(\\d\+\)\$\/, '_q\$1'\);/);
  assert.match(nav, /exact \? q\.id\.toLowerCase\(\)===exactId/);
  const fold = term => term.replace(/_q0+(\d+)$/, '_q$1');
  assert.equal(fold('9618_s22_13_q01'), '9618_s22_13_q1');
  assert.equal(fold('9618_s22_13_q10'), '9618_s22_13_q10');
  assert.equal(fold('9618_s22_13_q1'), '9618_s22_13_q1');
});

test('past papers filter keyword folds ch / leading zeros / spaces', () => {
  const filter = school('paper-filter.js');
  assert.match(filter, /const normKw = s =>/);
  assert.match(filter, /if \(!normKw\(hay\)\.includes\(normKw\(f\.kw\)\)\) return false;/);
  const normKw = s => String(s ?? '').normalize('NFKC').toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\bch(?:apter)?\.?\s*0*(\d+)/g, 'chapter $1')
    .replace(/第\s*0*(\d+)\s*章/g, 'chapter $1')
    .replace(/(\d+)\.0+(\d+)/g, (_, a, b) => Number(a) + '.' + Number(b))
    .replace(/\bq0+(\d+)\b/g, 'q$1')
    .trim();
  const hay = normKw('9618_s22_13_q1 13.1 Chapter 13');
  for (const kw of ['chapter 13', 'chapter 013', 'chapter  13', 'ch13',
                    '13.1', '13.01', 'q1', 'q01', '第13章']) {
    assert.ok(hay.includes(normKw(kw)), kw);
  }
  assert.ok(!hay.includes(normKw('chapter 14')));
  assert.equal(normKw('13.10'), '13.10'); // not a leading-zero section
});

test('CardStudio search accepts chapter 01 / ch1 / 第1章', () => {
  const window = {};
  const navigation = {chapterTitle: n => 'Title ' + n};
  vm.runInNewContext(school('creator.js'), {window, navigation, console});
  const {normalize, matches} = window.CardStudio;
  const row = {label: 'Binary basics', topic: 'binary', chapter: 1, aliases: []};
  for (const term of ['chapter 1', 'chapter 01', 'chapter01', 'ch1', 'ch.1', '第1章', 'binary']) {
    assert.ok(matches(row, normalize(term)), term);
  }
  assert.ok(!matches(row, normalize('chapter 2')));
  // A topic word starting with "ch" must not fold into a chapter.
  const check = {label: 'Checksum', topic: 'checksum', chapter: 3, aliases: []};
  assert.ok(matches(check, normalize('checksum')));
  assert.equal(normalize('checksum'), 'checksum');
});

test('paper drill sign toggle folds spaces and full-width minus', () => {
  const drill = school('paper-drill.js');
  assert.match(drill, /const value=answer\.value\.trim\(\)\.replace\(\/\^\[－−\]\/,'-'\);/);
  const toggle = raw => {
    const value = raw.trim().replace(/^[－−]/, '-');
    return value.startsWith('-') ? value.slice(1) : '-' + value;
  };
  assert.equal(toggle('5'), '-5');
  assert.equal(toggle('-5'), '5');
  assert.equal(toggle(' -5'), '5');
  assert.equal(toggle('－5'), '5');
  assert.equal(toggle('−5'), '5');
});

test('practice set quick-check follows new check content for same question', () => {
  class El {
    constructor(tag) {
      this.tag = tag; this.children = []; this.dataset = {};
      this.className = ''; this._text = '';
    }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() {
      return this._text + this.children.map(c => c.textContent).join('');
    }
    append(...kids) { kids.forEach(k => { k.parent = this; }); this.children.push(...kids); }
    prepend(kid) { kid.parent = this; this.children.unshift(kid); }
    setAttribute() {}
    addEventListener() {}
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this);
    }
  }
  const editor = new El('div');
  const window = {StudyPlan: {go() {}}};
  const context = {
    window, console, history: {state: null},
    document: {createElement: tag => new El(tag), activeElement: null},
    text: (parent, tag, value) => {
      const n = new El(tag);
      if (value !== undefined) n._text = String(value);
      if (parent) parent.append(n);
      return n;
    },
    el: id => (id === 'editor' ? editor : new El('div')),
    navigation: {describe: () => ({label: ''})},
  };
  vm.runInNewContext(school('practice-sets.js'), context);
  const item = prompt => ({
    question_id: '9618_s22_13_q1', title: 'Q', guide: 'Guide',
    check: {prompt, answers: ['1'], feedback: 'Why.'},
  });
  window.PracticeSets.guide({items: [item('OLD prompt')]}, '9618_s22_13_q1');
  assert.ok(editor.textContent.includes('OLD prompt'));
  // A new set reusing the question with a different check shows the new one.
  window.PracticeSets.guide({items: [item('NEW prompt')]}, '9618_s22_13_q1');
  assert.ok(editor.textContent.includes('NEW prompt'));
  assert.ok(!editor.textContent.includes('OLD prompt'));
});

test('revision round-complete button restarts from the first exercise', () => {
  const revision = school('revision.js');
  assert.match(revision, /let restart=false;/);
  assert.match(revision, /exercise\(restart\?0:\(i\+1\)%data\.exercises\.length\)/);
  assert.match(revision, /restart=counts\(\)===data\.exercises\.length;/);
  assert.doesNotMatch(revision, /next\.onclick=null/);
});

test('chapter class re-enables student pick inputs after a failed send', () => {
  const cc = school('chapter-class.js');
  const disable = cc.match(/querySelectorAll\('([^']+)'\)\)b\.disabled=true/)[1];
  const enable = cc.match(/querySelectorAll\('([^']+)'\)\)b\.disabled=false/)[1];
  assert.equal(enable, disable);
  assert.ok(enable.includes('.cc-pick input'));
});
