'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

function load(python = true) {
  const window = {};
  const script = file => vm.runInNewContext(
    readFileSync(join(__dirname, '../deploy/vercel', file), 'utf8'), {window});
  if (python) script('oop-tasks.js');
  script('g12-week.js');
  return window;
}

const {OOPTasks, G12Week:week} = load();
test('G12 library systems has stable submission keys and three equal sections', () => {
  assert.equal(load(false).G12Week, undefined);
  assert.equal(week.id, 'g12-week-1');
  assert.deepEqual(Array.from(week.items, q => q.id),
    ['book','log','clauses','rules','trace','program']);
  const marks = {};
  for (const q of week.items) {
    marks[q.topic] = (marks[q.topic] || 0) + q.marks;
    assert.ok(q.title && q.prompt && q.code);
    assert.equal(q.answer, undefined);
    if (!q.task) {
      // Ignore memory references such as M[210] within an assembly question.
      const parts = Array.from(q.prompt.matchAll(/ \[(\d+)\]$/gm), x => Number(x[1]));
      assert.equal(parts.reduce((a,b) => a+b, 0), q.marks);
    }
  }
  assert.deepEqual(marks, {'Python OOP':10,'Declarative programming':10,'Assembly language':10});
  assert.equal(week.total, 30);
});

test('Python prompts match the checker and unedited starters remain drafts', () => {
  assert.deepEqual(Array.from(week.items.slice(0,2), q => q.task), ['constructor','setter']);
  for (const q of week.items.filter(q => q.task)) {
    const spec = OOPTasks.find(t => t.id === q.task);
    assert.equal(q.starter, spec.starter);
    assert.equal(q.code, spec.example);
    for (const line of spec.requirements) assert.ok(q.prompt.includes(line));
    assert.equal(week.safeDraft(q.id, q.starter), true);
    assert.ok(week.validate(q.id, q.starter));
    assert.ok(week.validate(q.id, q.starter.replaceAll('\n','\r\n') + '# comment'));
    assert.equal(week.validate(q.id, q.starter.replace('pass','return None')), '');
  }
});

test('blank, oversize and foreign data never qualify as a complete response', () => {
  assert.equal(week.limit, 6000);
  for (const q of week.items) {
    for (const value of ['', ' \n\t']) {
      assert.equal(week.safeDraft(q.id, value), true);
      assert.ok(week.validate(q.id, value));
    }
    for (const value of [null, 2, {}, 'a\0b', 'x'.repeat(6001)]) {
      assert.equal(week.safeDraft(q.id, value), false);
      assert.ok(week.validate(q.id, value));
    }
    assert.equal(week.validate(q.id, 'x'.repeat(6000)), '');
  }
  assert.equal(week.safeDraft('other', 'text'), false);
  assert.ok(week.validate('__proto__', 'text'));
});
