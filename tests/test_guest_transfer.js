'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const week = require('../deploy/vercel/week-one.js');

// Run with no assignment, browser storage, network or DOM.
const browser = {};
vm.runInNewContext(readFileSync(path.join(__dirname, '../deploy/vercel/transfer.js'), 'utf8'), {window:browser});
const {items} = browser.GuestTransfer;

test('each Week 1 field has distinct, self-contained tasks in the same input format', () => {
  assert.deepEqual(Object.keys(items).sort(), week.items.map(q => q.id).sort());
  const seen = new Set(week.items.map(q => q.prompt));
  const original = new Set(week.items.map(q => q.answer));
  for (const q of week.items) {
    const list = items[q.id];
    assert.ok(list.length >= 4);
    assert.equal(new Set(list.map(item => item.answer)).size, list.length);
    for (const item of list) {
      assert.deepEqual(Object.keys(item).sort(), ['answer','explanation','format','hint','prompt','unit']);
      for (const text of Object.values(item)) assert.ok(typeof text === 'string' && text.trim());
      assert.ok(!seen.has(item.prompt));
      seen.add(item.prompt);
      assert.ok(!original.has(item.answer));
      assert.equal(week.validate(q.id, item.answer), '');
      const unit = q.format.includes('integer') ? 'denary' : q.format.toLowerCase();
      assert.equal(item.unit, unit);
      assert.equal(item.format, unit.endsWith(' bits') ? 'binary' : unit === '2 hex digits' ? 'hex' : 'denary');
    }
  }
});

test('recover storage, hexadecimal and BCD answers directly from the displayed operands', () => {
  for (const q of items.s24_13_q1_a) {
    const size = Number(q.prompt.match(/([\d.]+) KiB/)[1]);
    assert.equal(Number(q.answer) / (2 ** 10), size);
    assert.ok(size > 0 && size <= 4);
  }
  for (const q of items.w22_13_q9_a_i) {
    const byte = q.prompt.match(/\b[01]{8}\b/)[0];
    const digits = byte.match(/..../g).map(bits => '0123456789ABCDEF'[parseInt(bits, 2)]);
    assert.equal(q.answer, digits.join(''));
  }
  for (const q of items.w23_12_q3_b_ii) {
    const groups = q.prompt.match(/\b[01]{4}\b/g);
    assert.equal(groups.length, 3);
    const digits = groups.map(d => parseInt(d, 2));
    assert.ok(digits.every(d => d <= 9));
    assert.equal(q.answer, String(100 * digits[0] + 10 * digits[1] + digits[2]));
  }
});

test('read back fixed-width unsigned, one’s complement and two’s complement encodings', () => {
  for (const q of items.s25_12_q2_a) {
    const value = Number(q.prompt.match(/denary (\d+)/)[1]);
    assert.match(q.answer, /^0[01]{11}$/);
    assert.equal(parseInt(q.answer, 2), value);
    assert.ok(q.answer.match(/1/g).length <= 3);
  }
  for (const id of ['s22_11_q1_b', 's23_12_q4_b']) {
    const twos = id === 's22_11_q1_b';
    for (const q of items[id]) {
      assert.ok(q.prompt.includes(twos ? 'two’s complement' : 'one’s complement'));
      const magnitude = Number(q.prompt.match(/−(\d+)/)[1]);
      assert.match(q.answer, /^1[01]{7}$/);
      assert.equal(parseInt(q.answer, 2) - (twos ? 256 : 255), -magnitude);
      assert.ok(magnitude <= 32);
    }
  }
});

test('signed 12-bit reading preserves the requested sign and uses small magnitudes', () => {
  for (const id of ['s26_13_q6_c', 'w25_11_q1_a_iii']) {
    const negative = id === 'w25_11_q1_a_iii';
    for (const q of items[id]) {
      assert.ok(q.prompt.includes('12-bit two’s complement'));
      const word = q.prompt.match(/[01]{4} [01]{4} [01]{4}/)[0].replaceAll(' ', '');
      assert.equal(word[0], negative ? '1' : '0');
      const sum = Number(word[0]) * -2048 + parseInt(word.slice(1), 2);
      assert.equal(q.answer, String(sum));
      assert.ok(Math.abs(sum) <= 80);
    }
  }
});
