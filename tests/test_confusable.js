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

test('pairs follow the AS chapters and keep the right text across balanced options',() => {
  const keys = {
    'bcd-vs-binary':[1,'0100 0111'],
    'stack-vs-queue':[10,'Stack — last visited'],
    'compiler-vs-interpreter':[5,'Compiled as a whole'],
    'ram-vs-rom':[3,'ROM keeps its contents'],
    'lossy-vs-lossless':[1,'Lossless, because'],
    'bitmap-vs-vector':[1,'Vector graphic'],
    'switch-vs-router':[2,'Router, using IP'],
    'validation-vs-verification':[6,'Validation'],
    'ascii-vs-unicode':[1,'ASCII has only 128'],
    'syntax-vs-logic-error':[12,'Logic error']
  };
  const counts = [0,0,0,0];
  for (const [id,[chapter,prefix]] of Object.entries(keys)) {
    const pair = byId(id);
    assert.ok(pair.chapter.startsWith('Ch.'+chapter+' · '),id);
    const index = pair.question.options.findIndex(value=>value.startsWith(prefix));
    assert.equal(pair.question.answer,index,id);
    counts[index]++;
  }
  assert.ok(Math.max(...counts)-Math.min(...counts)<=1,counts);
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

test('leaving the pairs route dismisses the dialog without taking over Back',() => {
  const window = new EventTarget(), location = {hash:'#confusable'};
  const document = {
    body:{append(){}}, querySelector:()=>null,
    createElement:()=>Object.assign(new EventTarget(),{
      append(){}, replaceChildren(){}, remove(){},
      showModal(){this.open=true;},
      close(){this.open=false;this.dispatchEvent(new Event('close'));}
    })
  };
  vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/confusable.js'),'utf8'),
    {window,document,location});
  let exits=0;
  const open=()=>window.Confusable.open({onClose:()=>exits++});
  const dialog=open();
  location.hash='#today';
  window.dispatchEvent(new Event('hashchange'));
  assert.equal(dialog.open,false);
  assert.equal(exits,0);
  location.hash='#confusable';
  open().close();
  assert.equal(exits,1);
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
