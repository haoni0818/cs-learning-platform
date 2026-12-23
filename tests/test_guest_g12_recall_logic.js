'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/g12-recall-logic.js','utf8'),{window});
const {clauses,rules}=window.G12RecallLogic;
const [count,line,predicate,fact]=clauses;
const [join,rule,goal,trace]=rules;
function accepts(item,...values){
  for(const value of values)assert.equal(item.check(value).ok,true,item.title+' · '+value);
}
function rejects(item,value,reason){
  const result=item.check(value);
  assert.equal(result.ok,false,item.title+' · '+value);
  assert.match(result.message,reason);
}

test('All eight single-line examples work in a bare VM and keep input out of feedback',()=>{
  assert.equal(clauses.length,4);
  assert.equal(rules.length,4);
  const items=[...clauses,...rules];
  assert.equal(new Set(items.map(item=>item.title)).size,8);
  for(const item of items){
    for(const field of ['title','code','prompt','placeholder','answer','hint','explain'])
      assert.ok(item[field]?.trim(),field);
    const correct=item.check(item.answer);
    assert.ok(correct.ok&&correct.message);
    accepts(item,'  '+item.answer+'  ');
    for(const value of [undefined,null,0,{},'', ' ',item.answer+'\n',item.answer+'\u2028',' '.repeat(161)+item.answer,
      item.answer+'\0','private_marker',item.answer+' private_marker']){
      const result=item.check(value);
      assert.equal(result.ok,false,item.title);
      assert.ok(result.message);
      assert.doesNotMatch(result.message,/private_marker/);
    }
  }
});

test('Clause counting distinguishes complete rules from physical lines and individual conditions',()=>{
  accepts(count,'four clauses','4.');
  rejects(count,'3',/rule/);
  rejects(count,'5',/AND/);
  accepts(line,'line 2','Two.');
  rejects(line,'1, 3',/IF/);
  accepts(predicate,'route / 3','route, 3 arguments','route 3');
  rejects(predicate,'tram/3',/lowercase/);
  rejects(predicate,'route/2',/values/);
});

test('A single fact has ordered, lowercase constants and no body or query marker',()=>{
  accepts(fact,'plays (echo,pier)','plays( echo , pier ) .');
  rejects(fact,'plays(Echo, pier).',/lowercase/);
  rejects(fact,'plays(pier, echo).',/second/);
  rejects(fact,'plays(echo).',/two/);
  rejects(fact,'?- plays(echo, pier).',/fact/);
  rejects(fact,'plays(echo, pier) IF valid(pier).',/fact/);
  rejects(fact,'plays(echo,pier). plays(echo,pier).',/plays/);
});

test('A shared variable binds the same entity, including renamed variables and reordered conditions',()=>{
  rejects(join,'via',/capitalisation/);
  rejects(join,'B',/endpoints/);
  accepts(rule,'race(Person) if helmet(Person) and entered(Person,h2)',
    'race( A ) IF entered(A, h2) AND helmet( A ) .',
    'race(X) IF (entered(X, h2) AND helmet(X)).',
    'race(Y) IF (helmet(Y)) AND (entered(Y, h2)).');
  rejects(rule,'race(X) IF (entered(X, h2) AND helmet(X).',/AND/);
  rejects(rule,'race(jo) IF entered(jo,h2) AND helmet(jo).',/any rider/);
  rejects(rule,'race(X) IF entered(X,h2) AND helmet(Y).',/same rider/);
  rejects(rule,'race(X) IF entered(X,H2) AND helmet(X).',/heat/);
  rejects(rule,'race(X) IF entered(X,h2) OR helmet(X).',/AND/);
  rejects(rule,'race(X) IF entered(X,h2) AND helmet(X) AND ready(X).',/AND/);
});

test('A goal leaves the farm variable unbound and tracing follows the first condition in order',()=>{
  accepts(goal,'?- grows(Plot,mint).','grows(Farm, mint)?','? grows(X, mint)');
  rejects(goal,'grows(mint, X).',/second/);
  rejects(goal,'grows(X, Mint).',/lowercase/);
  rejects(goal,'grows(hill, mint).',/uppercase/);
  rejects(goal,'grows(X, mint). grows(X, peas).',/grows/);
  accepts(trace,'fern,elm','[fern, elm]','fern elm');
  rejects(trace,'elm, fern',/order/);
  rejects(trace,'fern',/remaining/);
  rejects(trace,'fern, ash, elm',/location/);
  rejects(trace,'fern, oak, elm',/ready/);
});
