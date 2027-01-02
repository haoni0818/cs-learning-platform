'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const window = {};
vm.runInNewContext(
  readFileSync(path.join(__dirname,'../web/school-ui/confusable.js'),'utf8'),
  {window});
const {PAIRS,byId,validate,judge} = window.Confusable;

test('first batch has 8-12 structurally complete pairs',() => {
  assert.ok(PAIRS.length >= 8 && PAIRS.length <= 12, PAIRS.length);
  assert.deepEqual([...validate()],[]);
  assert.equal(new Set(PAIRS.map(p=>p.id)).size,PAIRS.length);
  for (const pair of PAIRS) {
    assert.ok(pair.chapter, pair.id);
    assert.notEqual(pair.a.name,pair.b.name);
    assert.ok(pair.question.options.length >= 3, pair.id);
  }
});

test('headline AS confusions are present',() => {
  for (const id of ['bcd-vs-binary','stack-vs-queue','compiler-vs-interpreter',
                    'ram-vs-rom','lossy-vs-lossless','bitmap-vs-vector',
                    'switch-vs-router','validation-vs-verification'])
    assert.ok(byId(id), id);
  assert.equal(byId('no-such-pair'),null);
});

test('BCD question really separates BCD from pure binary',() => {
  const pair = byId('bcd-vs-binary');
  assert.equal(pair.question.options[pair.question.answer],'0100 0111');
  // 47 as one pure binary number is a distractor, not the answer.
  assert.ok(pair.question.options.includes('0010 1111'));
});

test('judge marks the key correct and explains the split',() => {
  for (const pair of PAIRS) {
    const result = judge(pair.id,pair.question.answer);
    assert.equal(result.correct,true,pair.id);
    assert.match(result.detail,/\S/);
    assert.equal(result.difference,pair.difference);
  }
});

test('judge names the trap on a wrong pick',() => {
  for (const pair of PAIRS) {
    const wrong = (pair.question.answer + 1) % pair.question.options.length;
    const result = judge(pair.id,wrong);
    assert.equal(result.correct,false,pair.id);
    assert.ok(result.detail.includes(pair.trap), pair.id);
    assert.ok(result.detail.includes(pair.question.why), pair.id);
  }
});

test('judge rejects unknown pairs and out-of-range choices',() => {
  assert.equal(judge('nope',0),null);
  assert.equal(judge(PAIRS[0].id,-1),null);
  assert.equal(judge(PAIRS[0].id,PAIRS[0].question.options.length),null);
  assert.equal(judge(PAIRS[0].id,1.5),null);
});

test('validate catches broken pair data',() => {
  const broken = [{id:'x',chapter:'Ch.1',
    a:{name:'Same',idea:'i',example:'e'},b:{name:'Same',idea:'i',example:'e'},
    difference:'',trap:'',
    question:{prompt:'p',options:['a','a'],answer:5,why:''}}];
  const problems = validate(broken);
  assert.ok(problems.length >= 4, problems.join('; '));
});

test('module is wired into guest bundle and school page',() => {
  const root = path.join(__dirname,'..');
  const build = readFileSync(path.join(root,'scripts/build_vercel.py'),'utf8');
  assert.match(build,/web\/school-ui\/confusable\.js/);
  assert.match(build,/web\/school-ui\/confusable\.css/);
  const school = readFileSync(path.join(root,'web/school.html'),'utf8');
  assert.match(school,/\/ui\/confusable\.js/);
  assert.match(school,/\/ui\/confusable\.css/);
  const api = readFileSync(path.join(root,'production_api.py'),'utf8');
  assert.match(api,/'confusable\.js':'text\/javascript'/);
  const study = readFileSync(path.join(root,'deploy/vercel/study.js'),'utf8');
  assert.match(study,/#confusable/);
  assert.match(study,/Confusable\?\.entry/);
});
