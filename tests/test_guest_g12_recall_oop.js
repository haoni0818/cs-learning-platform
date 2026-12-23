'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/g12-recall-oop.js','utf8'),{window});
const {book,log}=window.G12RecallOOP;

test('The eight examples work independently and check only short single-line responses',()=>{
  assert.equal(book.length,4);
  assert.equal(log.length,4);
  for(const item of [...book,...log]){
    for(const key of ['title','prompt','code','answer','placeholder','hint','explain'])assert.ok(item[key].length);
    assert.ok(item.code.includes('\n'));
    const answer=item.check(item.answer);
    assert.equal(answer.ok,true,item.title);
    assert.ok(answer.message);
    for(const input of ['',undefined,42,item.answer+'\npass',' '.repeat(161)+item.answer,'<svg id="fixture">']){
      const result=item.check(input);
      assert.equal(result.ok,false,item.title);
      assert.ok(result.message&&!result.message.includes('fixture'));
    }
  }
});

test('Constructors and getters require the correct object and respect Python case',()=>{
  const [store,read,pair,label]=book;
  assert.ok(store.check(' self . __gear= (gear) ').ok);
  assert.match(store.check('gear=self.__gear').message,/swap/i);
  assert.match(store.check('self.__gear == gear').message,/compares/i);
  assert.match(store.check('Bike.__gear = gear').message,/shared/i);
  assert.equal(store.check('self.__g ear = gear').ok,false);
  assert.equal(store.check('self.__gear = Gear').ok,false);
  assert.ok(read.check('return(self.__seconds)').ok);
  assert.equal(read.check('returnself.__seconds').ok,false);
  assert.match(read.check('print(self.__seconds)').message,/caller/);
  assert.match(read.check('return seconds').message,/scope/);
  assert.match(read.check('return int(self.__seconds)').message,/directly/);
  assert.ok(pair.check('9\t 4').ok);
  assert.equal(pair.check('94').ok,false);
  assert.match(pair.check('9 9').message,/instance/);
  assert.match(pair.check('4 9').message,/first/);
  assert.ok(label.check('str ( self.__bib )').ok);
  assert.match(label.check('str(bib)').message,/local/);
  assert.match(label.check('self.__bib').message,/integer/);
});

test('The range check accepts both directions and both orders of explicit conjunctions',()=>{
  const {check}=log[1];
  for(const condition of ['self.__limit >= level >= 0','(0<=level<=self.__limit)',
    '(0 <= level and level <= self.__limit)','(0<=level)and(level<=self.__limit)',
    '((0 <= level) and (level <= self.__limit))','(level) >= (0) and (self.__limit) >= (level)',
    'level>=0 and level<=self.__limit','(level <= self.__limit) and (0 <= level)'])
    assert.ok(check(condition).ok,condition);
  for(const condition of ['0<level<=self.__limit','0 < = level <= self.__limit',
    'level>=0 or level<=self.__limit','level >= 0 and level >= 0',
    '(0<=level)and(level<=self.__limit','0<=level)and(level<=self.__limit)',
    '(0<=level and level<=self.__limit))','0<=levelandlevel<=self.__limit',
    '0 <= self.__level <= self.__limit','0 <= level <= self.__limit or True'])
    assert.equal(check(condition).ok,false,condition);
});

test('A single trailing semicolon is legal on a complete statement',()=>{
  for(const item of [book[0],book[1],log[0],log[3]]){
    assert.ok(item.check(item.answer+' ; ').ok,item.title);
    assert.equal(item.check(item.answer+';;').ok,false);
    assert.equal(item.check(item.answer+'; pass').ok,false);
  }
  for(const item of [book[2],book[3],log[1],log[2]])
    assert.equal(item.check(item.answer+';').ok,false);
});

test('The current value differs from the limit and persists across a rejected change',()=>{
  const [start,,reject,remaining]=log;
  assert.ok(start.check('self.__count=0').ok);
  assert.match(start.check('self.__count = capacity').message,/empty/);
  assert.match(start.check('self.__count = "0"').message,/integer/);
  assert.ok(reject.check('  False   4  ').ok);
  assert.match(reject.check('False 0').message,/most recent/);
  assert.match(reject.check('False 7').message,/before/);
  assert.equal(reject.check('false 4').ok,false);
  assert.ok(remaining.check('return ( self.__seats-self.__taken )').ok);
  assert.match(remaining.check('return self.__taken - self.__seats').message,/10 seats/);
  assert.equal(remaining.check('return __seats - __taken').ok,false);
});
