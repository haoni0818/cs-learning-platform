'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const week = require('../deploy/vercel/week-one.js');

class Element {
  constructor(tag) { this.tag=tag; this.children=[]; }
  append(node) { this.children.push(node); }
  replaceChildren() { this.children=[]; }
  setAttribute(key,value) { this[key]=value; }
  all() { return [this,...this.children.flatMap(n=>n.all())]; }
}
const window={WeekOne:week}, document={createElement:tag=>new Element(tag)};
for (const name of ['answer-patterns','class-focus']) {
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),{window,document});
}
const {render,attach}=window.ClassFocus;
const version=answer=>({answers:[answer],points:[Number(week.check(week.items[0].id,answer))]});
const node=(host,cls)=>host.all().find(n=>n.className===cls);

test('only distinct latest misses can support a teaching question, with no account data on the board link',()=>{
  const host=new Element('section');
  const row={index:0,total:3,first:0,latest:1,corrected:1,missed:2};
  const records=new Map([
    ['learner-a',['3000','3,000'].map(version)],
    ['learner-b',['3000','3072'].map(version)],
    ['learner-c',['24576'].map(version)]
  ]);
  const reader={records,questions:()=>[row]};
  render(host,reader);
  assert.equal(node(host,'focus-match'),undefined);
  records.get('learner-c').push(version('３０００'));
  render(host,reader);
  assert.match(node(host,'focus-match').textContent,/2 latest answers.*Decimal kilobytes/);
  assert.match(node(host,'focus-ask').textContent,/kB and one KiB/);
  assert.equal(node(host,'focus-score').textContent,'Correct · First 0/3 · Latest 1/3');
  const link=node(host,'focus-board');
  assert.equal(link.href,'./board.html#warmup/1/1/1');
  assert.equal(link.target,'_blank');
  assert.equal(link.rel,'noopener noreferrer');
  assert.doesNotMatch(JSON.stringify(host),/learner-|3000|３０００|3,000|3072|24576/);
});

test('resolved work highlights the most corrected item and a reset clears the card',()=>{
  const host=new Element('section'), detail=new Element('div');
  const rows=[{index:0,missed:0,first:3,latest:4,total:4,corrected:1},
    {index:7,missed:0,first:1,latest:4,total:4,corrected:3}];
  const reader={records:new Map(),questions:()=>rows};
  render(host,reader);
  assert.equal(host.hidden,false);
  assert.equal(node(host,'focus-board').href,'./board.html#warmup/1/8/1');
  assert.equal(node(host,'focus-match'),undefined);
  attach(detail,reader,rows[0]);
  assert.equal(node(detail,'focus-board').href,'./board.html#warmup/1/1/1');
  rows.length=0;
  render(host,reader);
  assert.equal(host.hidden,true);
  assert.equal(host.children.length,0);
});
