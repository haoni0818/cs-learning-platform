'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const week = require('../deploy/vercel/week-one.js');
const source = readFileSync(path.join(__dirname,'../deploy/vercel/answer-patterns.js'),'utf8');

function load(items=week.items) {
  const window = {WeekOne:{...week,items}};
  vm.runInNewContext(source,{window});
  return window.AnswerPatterns.diagnose;
}
const diagnose = load();
const ids = week.items.map(q=>q.id);
const examples = [
  [['3000','decimal-kb'],['24576','bit-count']],
  [['39','swapped-groups'],['C9','reversed-byte']],
  [['2149','whole-word'],['568','reversed-bcd']],
  [['010101011000','packed-bcd'],['011101000100','reversed-register'],['100010111000','right-padding']],
  [['01100100','positive-word'],['11100100','sign-magnitude'],['10011011','ones-word']],
  [['01111000','positive-word'],['11111000','sign-magnitude'],['10001000','twos-word']],
  [['-1713','negative-sign'],['177','low-byte']],
  [['4028','unsigned-word'],['68','magnitude-only'],['-67','ones-reading']],
];

test('exact answer patterns give fixed advice and leave every mark alone',()=>{
  assert.equal(examples.length,ids.length);
  examples.forEach((pairs,i)=>{
    for (const [value,key] of pairs) {
      const id=ids[i];
      assert.equal(week.validate(id,value),'');
      assert.equal(week.check(id,value),false);
      const hint=diagnose(id,value);
      assert.equal(hint?.key,key);
      assert.deepEqual(Object.keys(hint).sort(),['key','label','student','teacher']);
      assert.ok(Object.isFrozen(hint));
      assert.ok(hint.label.length>0 && hint.student.length>0);
      assert.match(hint.teacher,/\?$/);
      assert.equal(week.check(id,value),false);
    }
  });
});

test('keyboard variants map to the same static guidance, without echoing input',()=>{
  ['３，０００ bytes','０ｘｃ９','２\u202f１４９','０ｂ０１０１ ０１０１ １０００','0B1001 1011',
    '１０００　１０００','−1,713','﹣６７'].forEach((text,i)=>{
    const id=ids[i];
    const value=week.normalise(id,text);
    const hint=diagnose(id,text);
    assert.ok(hint);
    assert.equal(hint,diagnose(id,value));
    assert.equal(JSON.stringify(hint).includes(text),false);
  });
});

test('correct, unrelated, partial, malformed and unknown answers give no diagnosis',()=>{
  const correct=['3,072 B','０ｘ９３','0865','0010 0010 1110','0b10011100','１０００ ０１１１','+1 713','− ６８'];
  const other=['3001','AB','864','000000000000','10011010','11111111','1712','67'];
  const partial=['3,00','C','+','0101 0101','1001','0b1','−','-6,'];
  for (const [i,id] of ids.entries()) {
    assert.equal(week.normalise(id,correct[i]),week.items[i].answer);
    assert.equal(diagnose(id,correct[i]),null);
    assert.equal(week.validate(id,other[i]),'');
    assert.equal(diagnose(id,other[i]),null);
    for (const raw of [partial[i],'',undefined,42,null,{},'X'.repeat(65),'a@b.test','−67\n','<img>']) {
      assert.equal(week.normalise(id,raw),null);
      assert.equal(diagnose(id,raw),null);
    }
  }
  for (const id of ['__proto__','constructor','missing',null,0]) assert.equal(diagnose(id,'3000'),null);
});

test('a matching result shared by two explanations stays unclassified',()=>{
  // For 1001 0110, swapping nibbles and reversing all eight bits both yield 0110 1001.
  const ambiguous=load([{...week.items[1],answer:'96'}]);
  assert.equal(ambiguous(ids[1],'69'),null);
});
