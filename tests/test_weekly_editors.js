'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx={window:{}};
for(const asset of ['weekly','answer-editors','week-one-receipts']){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+asset+'.js'),'utf8'),ctx);
}
const {answerKind}=ctx.window.Weekly,{indentation}=ctx.window.AnswerEditors;
const step='    ';
test('existing answers stay as plain text unless every character fits in the editor',()=>{
  const {readBlanks,matchable}=ctx.window.AnswerEditors;
  assert.deepEqual([...readBlanks('[1] x \n[3]  y',3)],['x ','',' y']);
  for(const text of ['[1] a\n[1] b','[3] x','[1]  ','[0] x','[2] y\n[1] x','[01] a','[2] y\n']){
    assert.equal(readBlanks(text,2),null);
  }
  assert.equal(readBlanks('one\ntwo',1),null);
  assert.equal(readBlanks('one',0),null);
  assert.ok(matchable('A → 2\nB → 1',2,2));
  for(const text of ['A → 1\nA → 2','C → 1','A → 9','A → 0','A → 01','A → 1\n','B → 1\nA → 2']){
    assert.equal(matchable(text,2,2),false);
  }
});
for(const course of ['g11','g12']){
  test(course+' uses server receipts through 23:59 Shanghai and retains the last on-time revision',()=>{
    const before={version:1,received:'2026-12-30T15:59:59.999Z'};
    const after={version:2,received:'2026-12-30T16:00:00.000Z',submitted:before.received};
    const counts=ctx.window.WeekOneReceipts.summary(course,[
      {code:'first',versions:[before,after]}, {code:'second',versions:[{...after,version:1}]},
      {code:'third',versions:[]},{code:'fourth',versions:[{version:1}]},
      {code:'fifth',versions:null},
      {code:'extended',versions:[{version:1,received:'2026-12-29T16:00:00.000Z'}]},
    ]);
    assert.equal(counts.onTime.length,2);
    assert.match(counts.onTime[1],/^extended · V1 .*30 Dec.*00:00:00$/);
    assert.match(counts.onTime[0],/^first · V1 .*23:59:59 · Later revision V2 .*00:00:00$/);
    assert.equal(counts.late.length,1);
    assert.match(counts.late[0],/^second · V1 /);
    assert.deepEqual([...counts.missing],['third']);
    assert.deepEqual([...counts.check],['fourth','fifth']);
  });
}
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
