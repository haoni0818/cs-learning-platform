'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const browser = {};
function load(name) {
  const js = readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8');
  vm.runInNewContext(js,{window:browser});
}

// The projector loads without class, homework or student account modules.
load('warmup');
const {items,parse,url} = browser.Warmup;
load('week-one');
load('transfer');
const base = 'https://haoni0818.github.io/cs-learning-platform/';
const week = browser.WeekOne;

test('every warm-up matches its public skill and avoids the homework and scheduled variants',()=>{
  assert.equal(items.length,8);
  const prompts = new Set();
  for (const [q,group] of items.entries()) {
    const field = week.items[q];
    const existing = browser.GuestTransfer.items[field.id];
    const seen = new Set([field,...existing].map(item=>item.answer));
    assert.equal(group.length,4);
    for (const item of group) {
      assert.equal(item.format,existing[0].format);
      assert.equal(item.unit,existing[0].unit);
      assert.equal(week.validate(field.id,item.answer),'');
      assert.equal(seen.has(item.answer),false);
      seen.add(item.answer);
      assert.ok(item.hint && item.explanation);
      assert.ok(item.steps.length>=2 && item.steps.length<=3);
      assert.ok(item.steps.every(s=>typeof s==='string' && s.trim().length>0));
      prompts.add(item.prompt);
    }
  }
  assert.equal(prompts.size,32);
});

test('the text of every projected question leads to the expected answer, with exact widths',()=>{
  for (const {prompt,answer} of items[0]) {
    const kib = Number(prompt.match(/([\d.]+) KiB/)[1]);
    assert.equal(kib*2**10,Number(answer));
  }
  for (const {prompt,answer} of items[1]) {
    const [high,low] = prompt.match(/[01]{4}/g);
    assert.match(answer,/^[0-9A-F]{2}$/);
    assert.equal(parseInt(answer,16),parseInt(high,2)*16+parseInt(low,2));
  }
  for (const {prompt,answer} of items[2]) {
    const digits = prompt.match(/[01]{4}/g).map(word=>parseInt(word,2));
    assert.ok(digits.every(n=>n<=9));
    assert.equal(100*digits[0]+10*digits[1]+digits[2],Number(answer));
  }
  for (const {prompt,answer} of items[3]) {
    assert.match(answer,/^[01]{12}$/);
    assert.equal(parseInt(answer,2),Number(prompt.match(/denary (\d+)/)[1]));
  }
  for (const q of [4,5]) {
    for (const {prompt,answer} of items[q]) {
      assert.match(prompt,q===4?/two’s complement/:/one’s complement/);
      assert.match(answer,/^1[01]{7}$/);
      const magnitude = Number(prompt.match(/−(\d+)/)[1]);
      const decoded = parseInt(answer,2) - (q===4?256:255);
      assert.equal(decoded,-magnitude);
    }
  }
  for (const q of [6,7]) {
    for (const {prompt,answer} of items[q]) {
      const word = prompt.match(/[01]{4}/g).join('');
      assert.equal(word.length,12);
      assert.equal(word[0],q===6?'0':'1');
      assert.equal(Number(answer),parseInt(word.slice(1),2)-2048*Number(word[0]));
    }
  }
});

test('only canonical public links select an existing variant',()=>{
  for (const [q,group] of items.entries()) {
    for (const variant of group.keys()) {
      const fragment = '#warmup/1/'+(q+1)+'/'+(variant+1);
      assert.equal(url(q,variant),base+fragment);
      assert.deepEqual({...parse(fragment)},{q,variant});
    }
  }
  for (const [q,variant] of [[-1,0],[8,0],[0,4],[0,-1],[0,'1'],['0',1],[true,2],
    [1.5,0],[1,NaN],[1,0.01],[undefined,1],[1,{}]]) assert.equal(url(q,variant),null);
  for (const hash of ['#warmup/1/0/1','#warmup/1/1/0','#warmup/1/9/1','#warmup/1/8/5',
    '#warmup/2/1/1','#warmup/1/01/1','#warmup/1/2/04','#warmup/1/2/%31',
    '#warmup/1/2/3?note=private','#warmup/1/2/3/','#warmup/1/2/3\n',
    base+'#warmup/1/1/2',null,{},1,['#warmup/1/1/1']]) assert.equal(parse(hash),null);
});
