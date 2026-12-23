'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const window={};
vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/g12-assembly.js'),'utf8'),{window});
const {run,check}=window.G12Assembly;

test('report one syntax issue on the original line without executing the text',()=>{
  for(const [source,part] of [['LDD #220','address'],['STO M[220]','address'],['ADD #3','instruction'],
    ['LDM 1','immediate'],['SUB #1.0','immediate'],['CMP #','immediate'],['JPE MISS','unknown jump'],
    ['JMP X:','destination'],['END 3','operand'],['BAD END','label']]){
    const r=check('; comment\r\n\r\n'+source+'\r\nEND');
    assert.equal(r.status,'review',source);
    assert.equal(r.line,3,source);
    assert.ok(r.title.toLowerCase().includes(part),source);
    assert.equal(r.steps,undefined);
    assert.equal(r.example,undefined);
  }
  assert.equal(check('A: END\na: END').line,2);
  assert.equal(check('JMP STOP\nSTOP:').line,2);
  assert.equal(check('END\nJMP missing').line,2);
  assert.equal(check('END ; note\n// another note').example.stock,1);
  for(const raw of [null,'','; comments only','\0','A'.repeat(6001)])assert.equal(check(raw).status,'limited');
});

test('the trace shows state after each instruction and resets on the next request',()=>{
  const partial='jmp Read\nLDM #99\nread:\nldd 220\nCMP #8\njpe save\nSUB #1\nSAVE: STO 307\nLDD 307\nEND';
  const a=run(partial,8,1);
  assert.deepEqual(Array.from(a.steps,s=>s.line),[1,4,5,6,8,9,10]);
  assert.deepEqual(Array.from(a.steps,s=>s.acc),[null,8,8,8,8,8,8]);
  assert.equal(a.steps.at(-1).op,'END');
  assert.equal(a.steps[2].comparison,true);
  assert.equal(a.steps[3].jump,8);
  assert.equal(a.steps.at(-1).result,1);
  assert.equal(a.example.actualStock,8);
  assert.equal(a.example.expectedStock,7);
  const b=run(partial,7,0);
  assert.equal(b.steps[2].comparison,false);
  assert.equal(b.steps[3].jump,null);
  assert.equal(b.steps.at(-1).acc,6);
  assert.equal(b.steps.at(-1).result,0);
  assert.equal(run('LDD 307\nEND',7,0).line,1);
  assert.equal(run('LDM #2\nSUB #3\nEND',2,0).steps.at(-1).acc,-1);
});

test('a single successful input never stands for all 200 cases',()=>{
  assert.equal(run('END',0,0).status,'pass');
  assert.equal(check('END').status,'review');
  const onlyOne='LDM #0\nSTO 220\nLDM #1\nSTO 221\nEND';
  assert.equal(run(onlyOne,1,0).status,'pass');
  const failed=check(onlyOne);
  assert.equal(failed.status,'review');
  assert.equal(failed.line,4);
  assert.deepEqual({...failed.example},{stock:0,previous:1,expectedStock:0,actualStock:0,expectedResult:0,actualResult:1});
  assert.equal(failed.steps[0].stock,0);
  assert.equal(failed.steps.at(-1).result,1);
  for(const [n,v] of [[-1,0],[100,1],[0,2],[1.5,0],[null,1],[1,false]]){
    assert.equal(run('END',n,v).status,'limited');
  }
});

test('unknown starting values, missing stops and oversized numbers never produce a final result',()=>{
  for(const source of ['LDD 222\nEND','CMP #1\nEND','SUB #0\nEND','STO 220\nEND',
    'JPE x\nx: END','LDM #1','JMP x\nCMP #1\nx: JPE a\na: END']){
    const r=run(source,0,0);
    assert.equal(r.status,'review');
    assert.equal(r.example,undefined);
    assert.match(r.detail,/Starting stock 0/);
  }
  assert.equal(run('LDM #9007199254740991\nSUB #-1\nEND',0,0).status,'limited');
  assert.equal(check('LDD 9007199254740992\nEND').status,'limited');
});

test('a jump loop is bounded and a long finite trace retains the final state',()=>{
  assert.equal(check('loop: JMP loop').status,'review');
  const endless=check('top: LDM #1\nJMP top');
  assert.equal(endless.status,'limited');
  assert.equal(endless.example,undefined);
  assert.equal(endless.steps.length,40);
  assert.match(endless.detail,/4096/);
  const countdown='LDD 220\nagain: SUB #1\nCMP #0\nJPE stop\nJMP again\nstop: END';
  const r=run(countdown,99,0);
  assert.equal(r.steps.length,40);
  assert.match(r.detail,/last 40/);
  assert.equal(r.steps.at(-1).line,6);
  assert.equal(r.steps.at(-1).acc,0);
  assert.equal(r.steps.at(-1).stock,r.example.actualStock);
});
