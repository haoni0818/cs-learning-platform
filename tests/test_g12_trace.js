'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const window={};
for(const file of ['oop-tasks','g12-week','g12-trace']){
  vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8'),{window});
}
const original=window.G12Week.items.find(q=>q.id==='trace').code;
// Substitute a different memory image. Keep homework solutions out of the tests.
const sample=original.replace(/^Start value.*$/m,'Start value    9    0    8    1    3');
const check=raw=>window.G12Trace.check(raw,sample);
const loads='0 | 200 | 9\n1 | 201 | 0\n';

test('derive the number of LDX rows and the total from the printed instructions and memory',()=>{
  assert.equal(check('(a) IX | Address | ACC\n'+loads+'(b) M[210] = 12. The next address is skipped.').status,'pass');
  assert.equal(check('a) 0 200 9\r\n1, 201, 0\r\nb) 12 because of the branch').status,'pass');
  assert.equal(check(loads+'(b) The final value of M[210] is 12.').status,'pass');
  assert.equal(check('IX=0, Address=200, ACC=9\nIX=1, Address=201, ACC=0\nTotal: 12').status,'pass');
  assert.equal(window.G12Trace.check('0 200 9\n(b) 3',sample.replace('CMP #0','CMP #9')).status,'pass');
  assert.equal(window.G12Trace.check(loads+'(b) 12',sample.replace('JPE DONE','JMP DONE')).status,'limited');
});

test('point to the first incorrect entry without filling in a row or evaluating prose',()=>{
  for(const [text,column] of [['3 201 0','IX'],['1 202 0','address'],['1 201 8','ACC']]){
    const result=check('(a)\n0 200 9\n'+text+'\n(b) 0');
    assert.equal(result.status,'review');
    assert.ok(result.title.includes(column));
    assert.equal(result.line,3);
  }
  assert.equal(check('0 200 9\n(b) 12').line,1);
  assert.equal(check(loads+'2 202 8\n(b) 12').line,3);
  assert.equal(check(loads+'(b) 9').line,3);
  assert.equal(check(loads+'(b) M[200] = 12').status,'review');
});

test('partial or ambiguous attempts leave the student free to edit or submit',()=>{
  for(const raw of [null,'',loads,loads+'(b) stops at 201',loads+'(b) 12 + 0',
      loads+'(b) 12\nTotal: 9',loads+'(b) 12.5',loads+'(b) 12 or 13','0, 200\n1, 201, 0', 'x'.repeat(6001)]){
    assert.equal(check(raw).status,'limited');
  }
});
