'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const window = {};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/lab-lessons.js'),'utf8'),{window});
const {topics,settings,measure,number,slug,parse,variant} = window.LabLessons;

test('all bitmap and mono settings report uncompressed payload bytes and representable levels',()=>{
  for (const sound of [false,true]) {
    const offset = sound ? 2 : 0;
    for (const x of settings[offset]) {
      for (const bits of settings[offset+1]) {
        const info = measure(sound,[x,bits]);
        const expected = sound ? x*2 : x*(x/1.6);
        assert.equal(info.count,expected);
        assert.equal(info.bytes,expected*bits/8);
        assert.ok(Number.isSafeInteger(info.bytes));
        assert.ok(info.detail.includes(number(expected)+(sound?' samples':' pixels')));
        assert.ok(info.detail.includes(number(2**bits)+(sound?' levels':' possible colours')));
      }
      assert.equal(measure(sound,[x,0]),null);
    }
    assert.equal(measure(sound,[0,settings[offset+1][0]]),null);
  }
});

test('the lab menu, both free labs and individual lessons have distinct, exact links',()=>{
  const ids = [null,'images','sound',...topics.keys()];
  const links = ids.map(slug);
  assert.equal(new Set(links).size,ids.length);
  for (const id of ids) {
    assert.equal(parse(slug(id)),id);
    assert.equal(parse(slug(id)+'/extra'),undefined);
  }
  for (const invalid of ['#practice','#labs','#lab/','#lab/unknown','#lab/01']) {
    assert.equal(parse(invalid),undefined);
  }
});

test('a free play link can carry exactly two valid public settings',()=>{
  const {preset,decode}=window.LabLessons;
  for (const [kind,base] of [['images',0],['sound',2]]) {
    for (const a of settings[base])for (const b of settings[base+1]){
      const hash=preset(kind,[a,b]);
      assert.equal(parse(hash),kind);
      assert.deepEqual([...decode(hash)],[a,b]);
      for(const extra of ['/extra','?q=1',' ','#']){
        assert.equal(parse(hash+extra),undefined);
      }
    }
  }
  assert.equal(preset('images',[80,4,1]),null);
  assert.equal(decode('#lab/sound/80/4'),undefined);
  assert.equal(decode('#lab/images/080/4'),undefined);
});

test('each lesson isolates one setting and has a distinct check for each attempt path',()=>{
  const variants = [{},{correct:false},{correct:true}].map(variant);
  assert.equal(new Set(variants).size,3);
  assert.equal(topics.length,4);
  const prompts = new Set();
  function question(prompt,choices,answer,why) {
    assert.ok(prompt.trim() && why.trim());
    assert.ok(!prompts.has(prompt));
    prompts.add(prompt);
    assert.equal(choices.length,3);
    assert.equal(new Set(choices.map(s=>s.trim().toLowerCase())).size,choices.length);
    assert.ok(choices.every(s=>s.trim()));
    assert.ok(Number.isInteger(answer) && answer>=0 && answer<choices.length);
  }
  topics.forEach((item,id)=>{
    assert.ok(item.title.trim() && item.action.trim() && item.discovery.trim());
    const field = id%2;
    assert.notEqual(item.start[field],item.end[field]);
    assert.equal(item.start[1-field],item.end[1-field]);
    assert.ok(measure(id>=2,item.start) && measure(id>=2,item.end));
    question(item.prompt,item.choices,item.answer,item.why);
    assert.equal(item.checks.length,variants.length);
    for (const index of variants) question(...item.checks[index]);
  });
});
