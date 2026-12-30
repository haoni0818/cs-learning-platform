'use strict';
// P0-6 boundary cases: hinted != independent, redo != new, same-day != delayed.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/evidence-signal.js'),'utf8'),{window});
const {classify,fromState,STATES}=window.EvidenceSignal;

test('independent needs first attempt, no hint, new question',()=>{
  assert.equal(classify({correct:true,firstAttempt:true,hintUsed:false,newQuestion:true}),'independent');
});
test('hint then correct is corrected, never independent',()=>{
  assert.equal(classify({correct:true,firstAttempt:true,hintUsed:true,newQuestion:true}),'corrected');
});
test('retry of the original is corrected, not a new-question pass',()=>{
  assert.equal(classify({correct:true,firstAttempt:false,hintUsed:false,newQuestion:false}),'corrected');
});
test('same-day retry is not delayed; later-day new question is',()=>{
  const base={correct:true,firstAttempt:true,hintUsed:false,newQuestion:true};
  assert.equal(classify({...base,gapDays:0}),'independent');
  assert.equal(classify({...base,gapDays:1}),'delayed');
  assert.equal(classify({...base,gapDays:7}),'delayed');
});
test('unknown hint/variant (historical data) stays Completed',()=>{
  assert.equal(classify({correct:true,firstAttempt:true,hintUsed:null,newQuestion:null}),'completed');
  assert.equal(classify({correct:true}),'completed');
  assert.equal(classify({correct:false,firstAttempt:true,hintUsed:false,newQuestion:true}),'completed');
});
test('existing vocabularies map onto the four signals',()=>{
  assert.equal(fromState('first'),'independent');
  assert.equal(fromState('retry'),'corrected');
  assert.equal(fromState('retained'),'delayed');
  assert.equal(fromState('whatever'),'completed');
  assert.deepEqual(Object.keys(STATES),['completed','corrected','independent','delayed']);
});
const {dailyBadges}=window.EvidenceSignal;
test('Today reports the actual Daily length and hints without inferring fresh independent wins',()=>{
  const hinted={correct:true,hintUsed:true},right={correct:true,hintUsed:false};
  const short=dailyBadges({attempts:[hinted,right]});
  assert.deepEqual(Array.from(short,r=>r.label),['Daily practice · 2/2 correct','1 correct with a hint']);
  assert.deepEqual(Array.from(short,r=>r.state),['completed','corrected']);
  const three=dailyBadges({attempts:[{correct:true},right,{correct:false,hintUsed:true}],corrected:1});
  assert.deepEqual(Array.from(three,r=>r.label),['Daily three · 2/3 correct','1 corrected — new question later']);
  assert.equal(dailyBadges({attempts:[right]})[0].label,'Daily practice · 1/1 correct');
  for(const attempts of [undefined,null,[],[null],Array(3)]){
    assert.deepEqual(Array.from(dailyBadges({attempts}),r=>r.label),['Daily practice done']);
  }
});
test('daily summary badges: finishing is Completed, counts add signals',()=>{
  assert.deepEqual(Array.from(dailyBadges({firstTry:1,corrected:0}),r=>r.state),
    ['completed','independent']);
  assert.deepEqual(Array.from(dailyBadges({firstTry:0,corrected:0}),r=>r.state),['completed']);
  assert.deepEqual(Array.from(dailyBadges({firstTry:2,corrected:1}),r=>r.label),
    ['Daily three done','2 correct first try','1 corrected — new question later']);
});
