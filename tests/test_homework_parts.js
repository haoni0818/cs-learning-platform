'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const window={};
for(const file of ['oop-tasks','g12-week','g12-logic','g12-trace','homework-parts']){
  vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel',file+'.js'),'utf8'),{window});
}
const {encode,decode,missing}=window.HomeworkParts;
const {items,validate}=window.G12Week;
const normal=value=>JSON.parse(JSON.stringify(value));

test('structured editors preserve punctuation, indentation, blank lines and partial answers',()=>{
  for(const id of ['clauses','rules']){
    const values=['Working\n\n    step two.  ','','  free(B).\nsecond line'];
    const encoded=encode(id,values);
    assert.equal(encoded,'(a) Working\n\n    step two.  \n(c)   free(B).\nsecond line');
    assert.deepEqual(normal(decode(id,encoded)),values);
    assert.deepEqual(normal(missing(id,encoded)),['(b)']);
    const empty=encode(id,['','','  ']);
    assert.equal(empty,'');
    assert.ok(validate(id,empty));
  }
});
test('only reversible plain text can reopen as fields',()=>{
  for(const raw of ['prose\n  free(X).','(c) x\n(a) first','(a) a\n(a) b','(b)\nText','a. Answer']){
    assert.equal(decode('rules',raw),null);
  }
  for(const raw of ['1,2,3','(a) 1 | 2','(a) 1 | 2 | 3 | 4','(b) 10 because ...']){
    assert.equal(decode('trace',raw),null);
  }
  for(const key of ['book','log','program','__proto__','foreign'])assert.equal(decode(key,''),null);
});
test('trace rows round-trip with empty cells, zero, or a missing total or reason',()=>{
  const rows=[['0','200','0'],['','201','8']];
  for(const [total,reason] of [['','because...'],['0',''],['10','A\n  B']]){
    const values=[rows,total,reason],raw=encode('trace',values);
    assert.equal(validate('trace',raw),'');
    assert.deepEqual(normal(decode('trace',raw)),values);
    assert.deepEqual(normal(missing('trace',raw)),total&&reason?['(a)']:['(a)','(b)']);
  }
  const empty=encode('trace',[[['','',''],['','','']],'','']);
  assert.equal(empty,'');
  assert.deepEqual(normal(missing('trace',empty)),['(a)','(b)']);
});
test('feedback uses the matching line in the plain text answer',()=>{
  const trace=items.find(q=>q.id==='trace');
  const row=window.G12Trace.check(encode('trace',[[['6','209','3']],'1','note']),trace.code);
  assert.equal(row.status,'review');
  assert.equal(row.line,1);
  const facts=window.G12Logic.check('clauses',encode('clauses',['one\ntwo','name','open(Blue).']));
  assert.equal(facts.status,'review');
  assert.equal(facts.line,4);
});
test('earlier Python starters with different comments remain unattempted',()=>{
  for(const q of items.filter(item=>item.task)){
    const old=q.starter.replace(/#.*/g,'# legacy wording');
    assert.ok(validate(q.id,old));
    assert.equal(validate(q.id,old.replace('pass','return None')),'');
  }
});
