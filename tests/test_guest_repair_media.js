'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const window = {};
vm.runInNewContext(readFileSync(path.join(__dirname, '../deploy/vercel/repair-media.js'), 'utf8'), {window});
const rows = window.RepairMedia;

test('each media skill has an immutable two-choice repair question', () => {
  assert.ok(Array.isArray(rows) && Object.isFrozen(rows));
  assert.equal(rows.length, 12);
  assert.equal(new Set(rows.map(q => q.prompt)).size, rows.length);
  for (const row of rows) {
    assert.ok(Object.isFrozen(row) && Object.isFrozen(row.options));
    assert.ok(row.prompt.trim() && row.why.trim());
    assert.equal(row.options.length, 2);
    assert.ok(row.options.every(option => typeof option === 'string' && option.trim()));
    assert.notEqual(row.options[0], row.options[1]);
    assert.ok(row.key === 0 || row.key === 1);
  }
});

test('answers follow the Chapter 1 skill order from colour depth through space saved', () => {
  const expected = [
    `${Math.ceil(Math.log2(4 + 1))} bits`,
    `${4 + 2 * 3} bytes`,
    `${1 + 4 * 4 / 8} bytes`,
    `${(6 - 2) * 8 / 16} bits per pixel`,
    `${2 ** 3} levels`,
    `${3 * 2} samples`,
    `${2 * 3 * 16 / 8} bytes`,
    `${8000 / (4000 * 16 / 8)} second`,
    `${'AABBBA'.match(/(.)\1*/g).length} pairs`,
    `${Math.ceil(9 / 4)} bytes`,
    `${4 * 1 + 3} bytes`,
    `${(12 - 3) / 12 * 100}%`
  ];
  expected.forEach((answer, i) => {
    const row = rows[i];
    assert.equal(row.options[row.key], answer, `Skill ${12 + i}: ${row.prompt}`);
  });
});

test('sound prompts give the channel count directly', () => {
  [1, 2, 2, 1].forEach((count, i) => {
    const {prompt} = rows[i + 4];
    assert.ok(prompt.includes(count === 1 ? '1 channel' : '2 channels'), prompt);
    assert.doesNotMatch(prompt, /\b(?:mono|stereo|PCM)\b/i);
  });
});
