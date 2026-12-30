'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function editor(answer_format) {
  const el = () => ({dataset:{},setAttribute() {}});
  const context = {el, add() {}, field:()=>[el(), el()]};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../web/editors.js'),'utf8'), context);
  return context.answerEditor({answer_format});
}

test('reopening a draft preserves a written answer and clears invalid fields separately', () => {
  const e = editor({kind:'working'});
  const saved = {kind:'working',working:'1 - 1\n= 0',result:'0'};
  e.restore({structured:saved});
  assert.deepEqual({...e.payload()}, saved);
  assert.ok(e.valid());
  e.restore({structured:{working:{},result:'0010'}});
  assert.equal(e.payload().working, '');
  assert.equal(e.payload().result, '0010');
  e.restore({structured:{working:'new working',result:['1']}});
  assert.equal(e.payload().working, 'new working');
  assert.equal(e.payload().result, '');
  assert.equal(e.valid(), false);
  e.restore({answer:'an older layout'});
  assert.equal(e.payload().working, '');
});

test('a malformed plain answer cannot become visible object text or a valid answer', () => {
  const e = editor();
  for (const answer of [{},null,[],1]) {
    e.restore({answer:'0010'});
    assert.equal(e.draft.value, '0010');
    e.restore({answer});
    assert.equal(e.draft.value, '');
    assert.equal(e.valid(), false);
  }
});
