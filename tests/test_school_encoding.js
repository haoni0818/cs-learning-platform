'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {selectEncoding} = require('../deploy/school_origin/encoding.cjs');

const assets = Object.freeze(['br', 'gzip', 'identity']);
const plain = Object.freeze(['identity']);

test('missing, empty and unsupported encodings fall back to an uncompressed asset', () => {
  for (const header of [undefined, '', '   ', ', ,', 'deflate, zstd', 'gzip;q=0, br;q=0']) {
    assert.equal(selectEncoding(header, assets), 'identity');
  }
  assert.equal(selectEncoding('br, gzip', plain), 'identity');
  assert.equal(selectEncoding('gzip, br', []), null);
});

test('client weights win and equal weights follow the available order', () => {
  assert.equal(selectEncoding('gzip, deflate, br, zstd', assets), 'br');
  assert.equal(selectEncoding('br, gzip', ['gzip', 'br', 'identity']), 'gzip');
  assert.equal(selectEncoding(' Br ; Q=0.300, GZIP ; q = 0.8 ', assets), 'gzip');
  assert.equal(selectEncoding('br;q=0.001', assets), 'br');
  assert.equal(selectEncoding('gzip;q=1.000, br;q=.9', assets), 'gzip');
  assert.equal(selectEncoding('br;q=0.2, identity;q=0.9', assets), 'identity');
});

test('an explicit weight overrides the wildcard for that representation', () => {
  assert.equal(selectEncoding('*', assets), 'br');
  assert.equal(selectEncoding('BR;q=0, *', assets), 'gzip');
  assert.equal(selectEncoding('*;q=0.5, br;q=0.2', assets), 'gzip');
  assert.equal(selectEncoding('gzip;q=0.1, *;q=0', assets), 'gzip');
  assert.equal(selectEncoding('IDENTITY;q=0.5, *;q=0', plain), 'identity');
  assert.equal(selectEncoding('*;q=0.2', plain), 'identity');
});

test('no representation is selected when every available one is refused', () => {
  for (const header of ['*;q=0', 'identity;q=0', 'br;q=0, gzip;q=0, identity;q=0']) {
    assert.equal(selectEncoding(header, assets), null);
  }
  assert.equal(selectEncoding('br, identity;q=0', plain), null);
  assert.equal(selectEncoding('*, identity;q=0', plain), null);
  assert.equal(selectEncoding('br, *;q=0', ['gzip', 'identity']), null);
});

test('malformed or repeated weights cannot override an explicit refusal', () => {
  for (const header of ['br;q=0, br, gzip', 'br, BR;q=0, *', 'br;q=2, gzip',
    'br;q=oops, *', 'br;q=0;q=1, gzip']) {
    assert.equal(selectEncoding(header, assets), 'gzip');
  }
});
