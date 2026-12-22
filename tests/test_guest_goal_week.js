'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Node {
  children = [];
  constructor(tag) { this.tag = tag; }
  append(child) { this.children.push(child); }
  setAttribute(name,value) { this[name] = value; }
}
const window = {}, document = {
  createElement:tag=>new Node(tag),
  createElementNS:(_,tag)=>new Node(tag),
};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/goal-week.js'),'utf8'),{window,document});
const {render,streak} = window.GoalWeek;

test('a run counts either goal once per day and stays alive through an unfinished today',() => {
  assert.equal(streak(12,[],[]),0);
  assert.equal(streak(12,[12,12,13,11,9],[12,10,9,7]),4);
  assert.equal(streak(13,[12,11,9],[12,10,9]),4);
  assert.equal(streak(14,[12,11,9],[12,10,9]),0);
  assert.equal(streak(14,[],[14,12,11]),1);
  assert.equal(streak(14,[14,13],[]),2);
  assert.equal(streak(90,Array.from({length:90},(_,i)=>i+1),[]),90);
});

test('the seven Shanghai dates distinguish partial and full records and open the selected day',() => {
  const today = Date.UTC(2027,0,3)/86400000;
  const root = new Node('main'),opened = [];
  render(root,{today,days:[today-7,today-3,today-1],cardDays:[today-2,today-1],openDay:d=>opened.push(d)});
  const [,strip] = root.children[0].children;
  assert.equal(strip.children.length,7);
  const [first,,,daily,card,both,current] = strip.children;
  assert.match(first['aria-label'],/Monday,? 28 December/);
  assert.match(current['aria-label'],/Today, Sunday,? 3 January/);
  assert.equal(current['aria-current'],'date');
  assert.match(daily['aria-label'],/Daily three complete, 1 of 2/);
  assert.match(card['aria-label'],/One flashcard complete, 1 of 2/);
  assert.match(both['aria-label'],/Both goals complete/);
  for (const day of strip.children.filter(el=>el.tag==='button')) day.onclick();
  assert.deepEqual(opened,[today-3,today-2,today-1]);
});
