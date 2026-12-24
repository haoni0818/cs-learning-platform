'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx={window:{}};
for(const asset of ['weekly','answer-editors']){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+asset+'.js'),'utf8'),ctx);
}
const {answerKind}=ctx.window.Weekly,{indentation}=ctx.window.AnswerEditors;
const step='    ';
test('writing code and reading code use different answer fields',()=>{
  for(const q of ['Write an algorithm using pseudocode.','Write pseudo-code to read and output a value.',
    '编写伪代码，求十个数字之和。','[伪代码] 输入数字','[pseudocode] Explain your choices.'])
    assert.equal(answerKind(q).kind,'code',q);
  for(const q of ['Explain this pseudocode.','Trace the pseudo-code.','Write down the output of this pseudocode.',
    '说明这段伪代码的输出结果。','[文字] Write pseudocode','Convert 11 to binary.'])
    assert.equal(answerKind(q).kind,'text',q);
});
test('structured matches and inline gaps require complete, bounded layouts',()=>{
  const m=answerKind('Match these items\nQueue | LIFO\nStack | FIFO');
  assert.equal(m.kind,'match');assert.equal(m.pairs[1][0],'Stack');
  assert.equal(answerKind('Match\nX | Y\nZ | ').kind,'text');
  assert.equal(answerKind('Match\nX | Y\n'.repeat(13)).kind,'text');
  assert.equal(answerKind('___ in ___').pieces.length,3);
  assert.equal(answerKind('[text] a ___ b').kind,'text');
  assert.equal(answerKind('___ '.repeat(33)).kind,'text');
});
test('nested branches, loops, comments, lowercase keywords and string literals',()=>{
  const lines=['for i ← 1 TO 5','    if i > 2 then // then','        OUTPUT "ELSE"','        else',
    '        OUTPUT "ENDIF"','        endif','    next i'];
  const expected=[[0,1],[1,2],[2,2],[1,2],[2,2],[1,1],[0,0]];
  lines.forEach((_,i)=>{
    const {current,next}=indentation(lines.slice(0,i+1).join('\n'));
    assert.equal(current,step.repeat(expected[i][0]));assert.equal(next,step.repeat(expected[i][1]));
  });
  assert.equal(indentation('IF ok\nTHEN').next,step);
  assert.equal(indentation('OUTPUT "IF x THEN"').next,'');
  assert.equal(indentation('// WHILE True').next,'');
});
test('CIE procedure, function, CASE, repeat and while closures',()=>{
  for(const [start,end] of [['PROCEDURE Example()','ENDPROCEDURE'],['FUNCTION f() RETURNS INTEGER','ENDFUNCTION'],
    ['REPEAT','UNTIL done'],['WHILE running DO','ENDWHILE'],['CASE OF day','ENDCASE'],['TYPE Record','ENDTYPE'],['CLASS A','ENDCLASS']]){
    assert.equal(indentation(start).next,step);
    assert.equal(indentation(start+'\n    '+end).next,'');
  }
  assert.equal(indentation('CASE OF n\n    1:\n        OUTPUT "x"\n        OTHERWISE').next,step+step);
  assert.equal(indentation('TYPE Colour = (Black,White)').next,'');
});
