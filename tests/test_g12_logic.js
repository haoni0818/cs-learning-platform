'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/g12-logic.js'),'utf8'),{window});
const {check}=window.G12Logic;

// Partial and deliberately incorrect examples only. The public repository
// does not need a completed submission to test the feedback contract.
function issue(id,source,line,hint){
  const row=check(id,source);
  assert.equal(row.status,'review');
  assert.equal(row.line,line);
  assert.match(row.hint,hint);
}
test('facts use the original editor lines and ignore the prose parts',()=>{
  const prose='(a) Several clauses.\r\n(b) Example on(B, S).\r\n(c)\r\n';
  issue('clauses',prose+'1) open(Blue). // comment',4,/uppercase/i);
  issue('clauses',prose+'1) on(gold, dunes).',4,/book/i);
  issue('clauses',prose+'open(blue, green).',4,/arguments/i);
  issue('clauses','(c) on(\n  Atlas,\n  blue).',2,/uppercase/i);
  issue('clauses','3(c) Fact 1: open(blue). % reminder',1,/bay/i);
  issue('clauses','(c) open(blue) AND open(red).',1,/own clause/i);
  assert.equal(check('clauses',prose).status,'limited');
});

test('named roles matter across lines and predicate order',()=>{
  issue('rules','4(a) offer(Person,Item) IF\nfree(Item) AND\nabout(Item,Group) AND\nwants(Person,Other).',4,/share/i);
  issue('rules','a. offer(A,B) IF\nwants(A,Z)\nAND free(C).',3,/book variable/i);
  issue('rules','(a) offer(A,B) IF\nabout(B, sea).',2,/topic variable/i);
  issue('rules','Rule: offer(X,X) IF free(X).',1,/distinct/i);
  issue('rules','offer(A,B) IF about(B,Topic) AND wants(A,Topic).',1,/availability/i);
  issue('rules','offer(A,B) IF free(B) OR wants(A,T).',1,/AND/);
  issue('rules','offer(A,B) IF free(B) AND\nabout(B T).',2,/comma/i);
});

test('ambiguous formats, empty text and long fragments do not produce a pass or copy raw text',()=>{
  for(const input of [null,{},'', 'x'.repeat(6001),' '.repeat(6000),'\n'.repeat(6000),
    '('.repeat(6000),'unparsed_value(x).'.repeat(308),'(a) prose with a private phrase', 'bad\0line']){
    for(const id of ['clauses','rules']){
      const result=check(id,input);
      assert.ok(['review','limited'].includes(result.status));
      assert.doesNotMatch(JSON.stringify(result),/private phrase|unparsed_value/);
    }
  }
  assert.equal(check('rules','(b) ?- offer(Member,Title).').status,'limited');
  assert.equal(check('rules','(c) free(tides) is missing.').status,'limited');
  assert.equal(check('__proto__','offer(X,Y)').status,'limited');
});
