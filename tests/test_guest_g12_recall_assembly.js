'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/g12-recall-assembly.js','utf8'),{window});
const {trace,program}=window.G12RecallAssembly;

function result(item,input,ok,why){
  const verdict=item.check(input);
  assert.equal(verdict.ok,ok,item.title);
  assert.equal(typeof verdict.message,'string');
  assert.ok(verdict.message.trim());
  if(why)assert.match(verdict.message,why);
}

test('Eight self-contained examples accept their worked answers and reject ambiguous input',()=>{
  assert.equal(trace.length,4);
  assert.equal(program.length,4);
  const all=[...trace,...program];
  assert.equal(new Set(all.map(item=>item.title)).size,8);
  for(const item of all){
    for(const field of ['title','code','prompt','hint','placeholder','answer','explain'])
      assert.ok(item[field].trim(),field);
    result(item,item.answer,true);
    for(const bad of [null,{},undefined,' ',item.answer+'\n',item.answer+' or 2',item.answer+' '.repeat(160)]){
      result(item,bad,false);
    }
    const probe='DO_NOT_ECHO';
    assert.equal(item.check(probe).message.includes(probe),false);
  }
});

test('Trace feedback distinguishes address, contents, final load and running total',()=>{
  result(trace[0],'  038 | 06 ',true);
  result(trace[0],'38 6',true);
  result(trace[0],'6, 38',false,/address/i);
  result(trace[0],'37, 8',false,/INC IX/);
  result(trace[0],'38, 38',false,/below/i);
  result(trace[0],'38,,6',false);
  result(trace[1],'8,3,99',true);
  result(trace[1],'8 3',false,/include/i);
  result(trace[1],'8,3,99,7',false,/END/);
  result(trace[1],'54 55 56',false,/address/i);
  result(trace[2],' 06 ',true);
  result(trace[2],'5',false,/first stored/i);
  result(trace[2],'4',false,/start/i);
  result(trace[2],'3',false,/new score/i);
  result(trace[2],'6.0',false,/whole/i);
  result(trace[3],'ldx  048',true);
  result(trace[3],'LDX 51',false,/subtract/i);
  result(trace[3],'LDD 51',false,/indexed/i);
});

test('Program checks distinguish immediate, direct, branch, destination and unchanged state',()=>{
  result(program[0],'  ldd\t081',true);
  result(program[0],'LDM #81',false,/immediate/i);
  result(program[0],'LDD #81',false,/address/i);
  result(program[0],'LDD 82',false,/sensor/i);
  result(program[1],' jpe Finish ',true);
  result(program[1],'JMP FINISH',false,/unconditional/i);
  result(program[1],'JPE FINISH:',false,/colon/i);
  result(program[1],'JPE EXIT',false,/label/i);
  result(program[2],'sto 065',true);
  result(program[2],'STO 64',false,/original/i);
  result(program[2],'STO #65',false,/address/i);
  result(program[2],'STO 65 END',false);
  result(program[3],'01 | 9',true);
  result(program[3],'1, 1',false,/store/i);
  result(program[3],'6,6',false,/jump/i);
});
