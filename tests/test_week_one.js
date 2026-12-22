'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const week = require('../deploy/vercel/week-one.js');
const {items, validate, check, safeDraft} = week;
const ids = items.map(i => i.id);

test('the web module exposes only the eight reviewed short fields', () => {
  const browser = {};
  vm.runInNewContext(readFileSync(path.join(__dirname, '../deploy/vercel/week-one.js'), 'utf8'),
    {window:browser});
  assert.equal(browser.WeekOne.id, 'ch1-week-01');
  assert.equal(JSON.stringify(browser.WeekOne.items), JSON.stringify(items));
  assert.equal(new Set(ids).size, 8);
  const source = readFileSync(path.join(__dirname, '../paper_drills.py'), 'utf8');
  const rows = [...source.matchAll(/_item\("[^"]+", "([^"]+)", "([^"]+)", [\d.]+, [\d.]+, "\w+", "([^"]+)"/g)];
  assert.equal(items.length, 8);
  for (const [n, item] of items.entries()) {
    const [, qid, part, answer] = rows[n];
    const [, season, year, paper, q] = qid.match(/^([sw])(\d\d)_(\d\d)_q(\d+)$/);
    const series = season === 's' ? 'May/June' : 'October/November';
    const field = [' · Second blank', '', '', ' · Binary column', ' · Final value', ' · Final value', '', ' · Final value'][n];
    assert.equal(item.source, '9618/' + paper + ' · ' + series + ' 20' + year + ' · Q' + q + part + field);
    assert.equal(item.id, qid + part.replaceAll('(', '_').replaceAll(')', ''));
    assert.equal(item.answer, answer);
    assert.equal(check(item.id, answer), true);
    assert.equal(validate(item.id, answer), '');
    assert.equal(safeDraft(item.id, answer), true);
  }
});

test('derive values independently from the published operands', () => {
  const number = i => Number(items[i].prompt.match(/\d+/)[0]);
  const bits = i => items[i].prompt.match(/[01]{4}(?: ?[01]{4})+/)[0].replaceAll(' ', '');
  const magnitude = i => Number(items[i].prompt.match(/−(\d+)/)[1]);
  const signed = i => parseInt(bits(i), 2) - (bits(i).startsWith('1') ? 4096 : 0);
  assert.deepEqual(items.map(i => i.answer), [
    String(number(0) * 1024), parseInt(bits(1), 2).toString(16),
    bits(2).match(/..../g).map(n => parseInt(n, 2)).join(''),
    number(3).toString(2).padStart(12, '0'), (256 - magnitude(4)).toString(2),
    (255 - magnitude(5)).toString(2), String(signed(6)), String(signed(7)),
  ]);
});

test('keyboard variants are valid and a well-formed wrong answer can be submitted', () => {
  ['3,072 bytes', '０ｘ９３', '0865', '0010 0010 1110', '0b10011100', '１０００ ０１１１',
    '+1\u202f713', '− ６８'].forEach((value, i) => {
    assert.equal(validate(ids[i], value), '');
    assert.ok(check(ids[i], value));
    assert.ok(safeDraft(ids[i], value));
  });
  ['3000', 'A3', '888', '100000000000', '10011011', '10001000', '-1713', '68'].forEach((value, i) => {
    assert.equal(validate(ids[i], value), '');
    assert.equal(check(ids[i], value), false);
  });
});

test('reject malformed answers, unknown fields, excessive length and unrelated text', () => {
  for (const id of ids) {
    assert.equal(safeDraft(id, ''), true);
    for (const bad of [undefined, {}, 93, null, '\n', '0'.repeat(65), 'a@b.test', '=2+2', '⑨③', '²', '2/3']) {
      assert.equal(safeDraft(id, bad), false);
      assert.ok(validate(id, bad));
      assert.equal(check(id, bad), false);
    }
    for (const bad of ['', '  ', '\u3000']) assert.ok(validate(id, bad));
  }
  for (const bad of ['__proto__', 'constructor', 'missing', 0]) {
    assert.equal(safeDraft(bad, '0'), false);
    assert.ok(validate(bad, '0'));
    assert.equal(check(bad, '0'), false);
  }
  ['3,07', '0x', '-', '0010', '0b1', '1000 0', '1,71', '−'].forEach((partial, i) => {
    assert.ok(safeDraft(ids[i], partial));
    assert.ok(validate(ids[i], partial));
  });
  ['3072 bits', '0xG3', '865.0', '1000101110', '1001110X', '0x10000111',
    '1,7,13', '68-'].forEach((value, i) => assert.ok(validate(ids[i], value)));
});
