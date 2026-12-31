'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

function render(counts) {
  const nodes = [];
  function createElement() {
    const node = {
      children: [], style: {}, dataset: {}, isConnected: true,
      append(el) { this.children.push(el); el.parentElement = this; },
      replaceChildren() { this.children = []; },
      setAttribute() {}, addEventListener() {},
      contains() { return true; }, closest() { return null; },
    };
    nodes.push(node);
    return node;
  }
  let togglePeople;
  class MutationObserver {
    constructor(fn) { this.fn = fn; }
    observe(el) { togglePeople = open => { el.open = open; this.fn(); }; }
  }
  const window = { CSEnglish: { text: s => s }, StudyPlan: { topicName: t => t } };
  const document = { createElement, activeElement: null, body: {} };
  runInNewContext(readFileSync(join(__dirname, '../web/school-ui/daily-brief.js'), 'utf8'),
    { window, document, MutationObserver });
  const today = '2026-12-30';
  const rows = Object.entries(counts).flatMap(([state, count]) =>
    Array.from({ length: count }, (_, i) => ({ view: state + i, day: today, state })));
  const skill = { topic: 'Stack', skill: 4, label: 'Stack', rows, ...counts };
  window.DailyBrief.render(createElement(), {
    today, from_day: '2026-12-24', total: rows.length, started: rows.length, completed: 1, skills: [skill],
  }, [{ view: 'replacement0', name: 'Example learner' }]);
  return {
    find: cls => nodes.find(n => n.className === cls),
    has: text => nodes.some(n => String(n.textContent).includes(text)),
    togglePeople,
  };
}

test('a replacement is counted once and shown separately in private student results', () => {
  const { find, has, togglePeople } = render({ first: 1, replacement: 2, corrected: 1, unresolved: 1 });
  assert.ok(has('5 students tried this skill'));
  assert.deepEqual(find('dbf-band').children.map(el => el.style.flex), ['1', '2', '1', '1']);
  assert.equal(find('dbf-counts dbf-four').children.length, 4);
  assert.ok(!has('Example learner'));
  togglePeople(true);
  assert.ok(has('Example learner'));
  assert.equal(find('dbf-result dbf-replacement').textContent, 'Replacement passed');
  togglePeople(false);
  assert.equal(find('dbf-names').children.length, 0);
});

test('a malformed replacement count cannot stretch the band or open a fourth column', () => {
  const { find, has } = render({ first: 1, replacement: '2', corrected: 0, unresolved: 0 });
  assert.ok(has('1 student tried this skill'));
  assert.deepEqual(find('dbf-band').children.map(el => el.style.flex), ['1']);
  assert.equal(find('dbf-counts').children.length, 3);
});

test('older reports keep their three categories and explain their counts', () => {
  const { find, has } = render({ first: 0, corrected: 1, unresolved: 0 });
  assert.ok(has('1 student tried this skill'));
  assert.ok(has('groups retries and replacements'));
  assert.equal(find('dbf-counts').children.length, 3);
  assert.ok(!has('Replacement passed'));
});
