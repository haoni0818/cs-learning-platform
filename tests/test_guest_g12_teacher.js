'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../deploy/vercel/g12-teacher.js'), 'utf8');

function fixture() {
  const all = node => node.children.flatMap(child => [child, ...all(child)]);
  const element = tag => ({
    tag, children:[], append(child){ this.children.push(child); },
    set value(v){ this.textValue = String(v); }, get value(){ return this.textValue || ''; },
    replaceChildren(...children){ this.children = children; },
    setAttribute(name, value){ this[name] = value; },
    contains(child){ return all(this).includes(child); },
    querySelectorAll(tags){ return all(this).filter(child => tags.split(',').includes(child.tag)); },
    querySelector(name){
      if (name.startsWith('[aria-pressed=true]')) {
        const active = all(this).find(n => n['aria-pressed'] === 'true');
        return name.includes(' ') ? active.querySelector(name.split(' ')[1]) : active;
      }
      return all(this).find(n => n.tag === name ||
        (name.startsWith('.') && n.className?.split(' ').includes(name.slice(1))));
    },
    addEventListener(){}, focus(){},
  });
  const panel = element('section');
  const document = {createElement:element, getElementById:id => id === 'g12-teacher' ? panel : element('button')};
  const week = {total:10, items:[{id:'book', title:'Book', marks:5}, {id:'log', title:'Log', marks:5}]};
  const previous = {version:1, received:'2026-12-21T10:00:00Z', answers:{book:'  pass', log:'none'},
    feedback:{stamp:'first', marks:{book:0, log:3}, comment:'First return', notes:{book:'Use private fields.'}}};
  const latest = {version:2, received:'2026-12-22T10:00:00Z', answers:{book:'    pass', log:'none'},
    feedback:{stamp:'old', marks:{book:1, log:3}, comment:'Overall'}};
  const calls = [];
  const cloud = {
    async g12Roster(){ return structuredClone([{code:'CS-AAAAAAAA', versions:[previous, latest]}]); },
    async g12Mark(code, version, marks, comment, stamp, notes) {
      calls.push(structuredClone({code, version, marks, comment, stamp, notes}));
      return {marks, comment, stamp:'new', notes};
    },
  };
  const window = {G12Week:week, ClassCloud:cloud, addEventListener(){}};
  vm.runInNewContext(source, {document, window});
  const get = name => panel.querySelector(name);
  const open = async () => { await window.G12Teacher.refresh(); get('.g12-roster').querySelector('button').onclick(); };
  const send = () => all(panel).find(n => ['Update feedback', 'Return feedback'].includes(n.textContent));
  const write = text => {
    const note = get('.g12-question-note');
    note.value = text;
    note.oninput();
  };
  const marks = () => all(panel).filter(n => n['aria-label']?.startsWith('Mark for Q'));
  const reuse = () => get('.g12-reuse')?.querySelector('button');
  return {get, open, send, write, previous, latest, calls, marks, reuse, api:window.G12Teacher};
}

test('a note-only edit on a legacy return preserves scores and clears as a sparse map', async () => {
  const {get, open, send, write, calls} = fixture();
  await open();
  assert.equal(get('.g12-field').hidden, true);
  assert.equal(get('.g12-question-note').maxLength, 300);
  assert.equal(send().disabled, true);
  assert.equal(get('.g12-reuse'), undefined);
  write('Use self.');
  assert.equal(send().disabled, false);
  await send().onclick();
  assert.deepEqual(calls[0], {code:'CS-AAAAAAAA', version:2, marks:{book:1, log:3},
    comment:'Overall', stamp:'old', notes:{book:'Use self.'}});
  assert.equal(get('.g12-question-note').value, 'Use self.');
  write('  ');
  await send().onclick();
  assert.deepEqual(calls[1].notes, {});
  assert.equal(calls[1].stamp, 'new');
});

test('previous evidence stays separate, and a newer return locks the local note without losing it', async () => {
  const {get, open, send, write, latest, api} = fixture();
  await open();
  const compare = get('.g12-tools').querySelector('button');
  assert.match(compare.textContent, /^Changed/);
  compare.onclick();
  assert.equal(get('.g12-past').hidden, false);
  assert.equal(get('.g12-past').querySelector('pre').textContent, '  pass');
  assert.match(get('.g12-past').querySelector('strong').textContent, /0 \/ 5/);
  assert.match(get('.g12-past').querySelector('p').textContent, /private fields/);
  write('My edit');
  latest.feedback.stamp = 'remote';
  latest.feedback.notes = {book:'Other edit'};
  await api.refresh();
  assert.equal(get('.g12-question-note').value, 'My edit');
  assert.equal(get('.g12-question-note').readOnly, true);
  assert.equal(send().hidden, true);
  api.reset();
  assert.equal(get('.g12-question-note'), undefined);
});

test('explicit reuse skips changed indentation and carries a zero with its question note only', async () => {
  const {get, open, latest, previous, calls, send, marks, reuse, write} = fixture();
  latest.feedback = null;
  previous.feedback.marks.log = 0;
  previous.feedback.notes.log = 'Keep the old page.';
  await open();
  assert.equal(reuse().textContent, 'Reuse 1 unchanged mark');
  assert.deepEqual(marks().map(m => m.value), ['', '']);
  write('Unsaved decision for Q1');
  reuse().onclick();
  assert.deepEqual(marks().map(m => m.value), ['', '0']);
  assert.equal(get('.g12-overall').value, '');
  assert.equal(get('.g12-question-note').value, 'Unsaved decision for Q1');
  assert.equal(get('.g12-reuse').hidden, true);
  assert.match(get('.g12-reused').textContent, /V1 · Q2 0\/5 \+ note/);
  assert.equal(send().disabled, true);
  assert.equal(calls.length, 0);
  marks()[0].value = '4';
  marks()[0].onchange();
  marks()[1].value = '2';
  marks()[1].onchange();
  assert.match(get('.g12-reused').textContent, /V1 · Q2 note/);
  await send().onclick();
  assert.deepEqual(calls, [{code:'CS-AAAAAAAA', version:2, marks:{book:4, log:2},
    comment:'', stamp:null, notes:{book:'Unsaved decision for Q1', log:'Keep the old page.'}}]);
});

test('reuse protects existing marks, pending comments, prior versions and stale controls', async () => {
  const {get, open, latest, previous, write, marks, reuse} = fixture();
  latest.feedback = null;
  latest.answers.book = previous.answers.book;
  await open();
  const action = reuse();
  assert.equal(action.textContent, 'Reuse 2 unchanged marks');
  write('Teacher has started Q1');
  assert.equal(action.textContent, 'Reuse 1 unchanged mark');
  marks()[1].value = '0';
  marks()[1].onchange();
  assert.equal(get('.g12-reuse').hidden, true);
  action.onclick();
  assert.deepEqual(marks().map(m => m.value), ['', '0']);
  assert.equal(get('.g12-question-note').value, 'Teacher has started Q1');
  write('');
  const history = get('.g12-receipt').querySelector('select');
  history.value = 1;
  history.onchange();
  assert.equal(reuse(), undefined);
  action.onclick();
  const next = get('.g12-receipt').querySelector('select');
  next.value = 2;
  next.onchange();
  assert.deepEqual(marks().map(m => m.value), ['', '0']);
  assert.equal(get('.g12-question-note').value, '');
});
