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

test('rolling consistency counts 28 Shanghai days, this week, and make-up days',() => {
  const {consistency} = window.GoalWeek;
  const day = (y,m,d)=>Date.UTC(y,m,d)/86400000;
  // Cross-month + leap February: 2028-03-01 back 27 days reaches 2028-02-03.
  const today = day(2028,2,1); // Wednesday
  const r = consistency(today,[today,day(2028,1,29),day(2028,1,3),day(2028,1,2)],[day(2028,1,29),today+3]);
  assert.equal(r.last28,3); // 1 Mar, 29 Feb, 3 Feb; 2 Feb is day 29 back, future ignored
  assert.equal(r.weekDone,2); // Monday 28 Feb..today: 29 Feb and today
  assert.equal(r.totalDays,4);
  assert.equal(r.doneToday,true);
  // Cross-year week: Sunday 2027-01-03, week starts Monday 2026-12-28.
  const sun = day(2027,0,3);
  assert.equal(consistency(sun,[day(2026,11,28),day(2026,11,27),sun],[]).weekDone,2);
  // A make-up day recorded for yesterday counts like any study day.
  const after = consistency(sun,[day(2026,11,30)],[day(2027,0,2)]);
  assert.deepEqual([after.last28,after.weekDone,after.daysSinceLast,after.run],[2,2,1,1]);
  // Returning after a gap keeps history instead of reporting a reset.
  const back = consistency(sun+20,[sun-5,sun-3],[]);
  assert.deepEqual([back.last28,back.run,back.daysSinceLast],[2,0,23]);
});

test('the headline is rolling consistency and a gap return never says zero',() => {
  const today = Date.UTC(2027,0,20)/86400000;
  const root = new Node('main');
  render(root,{today,days:[today-10,today-8,today-6],cardDays:[],openDay(){}});
  const texts = [];
  (function walk(n){ if(n.textContent)texts.push(n.textContent); n.children.forEach(walk); })(root);
  assert.ok(texts.some(t=>/This week 0\/5 · 3 of last 28 days/.test(t)),texts.join('|'));
  assert.ok(texts.some(t=>/history is kept/.test(t)),texts.join('|'));
  assert.ok(!texts.some(t=>/0-day|streak/.test(t)),texts.join('|'));
});

test('Spring Festival holiday shrinks the weekly goal and a break week has none',() => {
  const {consistency} = window.GoalWeek;
  // Holiday 20854..20862 (Fri 2027-02-05 .. Sat 2027-02-13).
  // Week of Monday 20850 loses Fri-Sun to the break: goal 5-3=2.
  assert.equal(consistency(20850,[],[]).weekGoal,2);
  assert.equal(consistency(20856,[20850,20851],[]).weekGoal,2);
  assert.equal(consistency(20856,[20850,20851],[]).weekDone,2);
  // Week of Monday 20857 is holiday Mon-Sat: no goal at all.
  assert.equal(consistency(20857,[],[]).weekGoal,0);
  assert.equal(consistency(20863,[],[]).weekGoal,0);
  // The following week is back to the normal goal.
  assert.equal(consistency(20864,[],[]).weekGoal,5);
  for (const days of [[],[20850]]) {
    const root = new Node('main');
    render(root,{today:20860,days,cardDays:[],openDay(){}});
    const texts = [];
    (function walk(n){ if(n.textContent)texts.push(n.textContent); n.children.forEach(walk); })(root);
    assert.ok(texts.some(t=>/Holiday week — no goal/.test(t)),texts.join('|'));
  }
});
