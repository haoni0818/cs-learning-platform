'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = readFileSync(path.join(__dirname,'../deploy/vercel/rating.js'),'utf8');
class Node {
  children = [];
  dataset = {};
  classList = {toggle() {}};
  isConnected = true;
  append(child) { child.parent = this; this.children.push(child); }
  replaceChildren(...nodes) { this.children = nodes; }
  remove() { this.parent.children = this.parent.children.filter(c => c !== this); }
  all() { return [this,...this.children.flatMap(c => c.all())]; }
  setAttribute(name,value) { this[name] = value; }
  focus() { this.onfocus?.(); }
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose(); }
}

function visit(cloud) {
  const window = {}, document = {createElement:() => new Node(), createElementNS:() => new Node()};
  vm.runInNewContext(code,{window,document});
  const root = new Node();
  const calls = [];
  const p = {calls, all:(cls,el = root) => el.all().filter(c => c.className?.split(' ').includes(cls))};
  p.one = cls => p.all(cls)[0];
  p.rate = n => p.all('rating-star',p.one('rating-dialog'))[n-1].onclick();
  window.RoundRating.mount(root,{activity:cloud?'daily':'practice',cloud,submit:async (...args) => {
    calls.push(args);
    if (p.fail) throw Error('arbitrary server error');
  }});
  return p;
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('one direct five-star submission, destination visible and no comment',async () => {
  const p = visit(true);
  assert.match(p.one('rating-destination').textContent,/teacher/);
  assert.equal(p.all('rating-star').filter(b => b.tabIndex === 0).length,1);
  p.rate(5);
  p.rate(5);
  assert.equal(p.one('rating-dialog'),undefined);
  await tick();
  assert.deepEqual(p.calls,[[5,'']]);
  assert.match(p.one('rating-receipt').textContent,/teacher/);
});

test('lower ratings allow a blank comment, a change, or cancellation',async () => {
  const p = visit(false);
  p.rate(2);
  assert.equal(p.one('rating-comment').maxLength,300);
  p.one('rating-comment').value = 'discard me';
  p.one('rating-cancel').onclick();
  assert.deepEqual(p.calls,[]);
  p.rate(3);
  p.rate(4);
  p.one('rating-submit').onclick();
  await tick();
  assert.deepEqual(p.calls,[[4,'']]);
  assert.match(p.one('rating-receipt').textContent,/this device/);
});

test('errors keep comments editable, suppress backend messages and permit retry',async () => {
  const p = visit(true);
  p.fail = true;
  p.rate(1);
  p.one('rating-comment').value = '  Shorter numbers  ';
  p.one('rating-submit').onclick();
  await tick();
  assert.doesNotMatch(p.one('rating-error').textContent,/arbitrary/);
  assert.equal(p.one('rating-submit').textContent,'Try again');
  p.fail = false;
  p.one('rating-submit').onclick();
  await tick();
  assert.deepEqual(p.calls,[[1,'Shorter numbers'],[1,'Shorter numbers']]);
});

test('changing to five stars excludes any draft even on retry',async () => {
  const p = visit(false);
  p.fail = true;
  p.rate(2);
  p.one('rating-comment').value = 'draft';
  p.rate(5);
  await tick();
  p.fail = false;
  p.one('rating-submit').onclick();
  await tick();
  assert.deepEqual(p.calls,[[5,''],[5,'']]);
});
