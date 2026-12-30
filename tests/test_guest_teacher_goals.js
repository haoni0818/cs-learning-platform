'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../deploy/vercel/teacher-goals.js'), 'utf8');
const metrics = fs.readFileSync(path.join(__dirname, '../deploy/vercel/teacher-metrics.js'), 'utf8');
const roster = [
  {code:'CS-CCCCCCCC', course:'g12', card:false, daily:true},
  {code:'CS-BBBBBBBB', course:'g11', card:true, daily:false},
  {code:'CS-AAAAAAAA', course:'g11', card:true, daily:true},
  {code:'CS-DDDDDDDD', course:'g12', card:false, daily:false},
];
function fixture() {
  const element = tag => ({
    tag, children:[], listeners:{}, value:'',
    append(node) { this.children.push(node); },
    replaceChildren(...nodes) { this.children = nodes; },
    setAttribute(name, value) { this[name] = value; },
    set textContent(text) { this.value = text; },
    get textContent() { return [this.value, ...this.children.map(node => node.textContent)].join(' ').trim(); },
    addEventListener(event, handler) { this.listeners[event] = handler; },
  });
  const panel = element('details'), document = element('document');
  document.getElementById = id => id === 'teacher-goals' ? panel : null;
  document.createElement = element;
  const calls = [], timers = new Map();
  const cloud = {readGoals(opts) { calls.push(opts?.classOnly); return cloud.next(opts); }, next:() => roster};
  const window = {ClassCloud:cloud};
  let now = Date.parse('2026-12-26T16:01:00Z');
  class Clock extends Date { static now() { return now; } }
  vm.runInNewContext(source, {window, document, Date:Clock,
    setTimeout(fn, delay) { timers.set(fn, delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  // The teacher bundle defines the metrics module after the panel.
  vm.runInNewContext(metrics, {window, Date:Clock});
  const api = window.TeacherGoals;
  const toggle = open => { panel.open = open; panel.listeners.toggle(); };
  const hide = hidden => { document.hidden = hidden; return document.listeners.visibilitychange(); };
  const tick = delay => {
    assert.deepEqual([...timers.values()], [delay]);
    now += delay;
    return [...timers.keys()][0]();
  };
  const tables = () => panel.children.find(n => n.className === 'goals-grid').children;
  return {api, panel, calls, timers, cloud, toggle, hide, tick, tables,
    setTime:iso => { now = Date.parse(iso); }};
}

test('only an open signed-in panel reads the report and keeps grade totals separate', async () => {
  const {api, panel, toggle, tables, calls, timers, tick, cloud} = fixture();
  toggle(true);
  await api.refresh();
  toggle(false);
  await api.start();
  await api.refresh();
  assert.equal(calls.length, 0);
  toggle(true);
  await api.refresh();
  assert.equal(calls.length, 1);
  assert.match(panel.textContent, /27 Dec 2026 .*00:01 Shanghai/);
  assert.match(panel.textContent, /Signed-in progress may arrive late/);
  assert.deepEqual(calls,[true]);
  assert.equal(tables().length,1);
  const [g11] = tables();
  assert.match(g11.textContent, /G11 1 of 2 completed both Student Flashcard 2 of 2 Daily three 1 of 2/);
  assert.match(g11.textContent, /CS-AAAAAAAA Done Done CS-BBBBBBBB Done No report/);
  assert.doesNotMatch(panel.textContent, /G12|CS-CCCCCCCC/);
  cloud.next = () => [...roster].reverse();
  await tick(90000);
  assert.equal(tables()[0], g11);
  assert.equal(calls.length, 2);
  toggle(false);
  assert.equal(timers.size, 0);
  await api.refresh();
  assert.equal(calls.length, 2);
});

test('switching class clears the previous check-ins and ignores a late response without polling', async () => {
  const {api,panel,cloud,toggle,tables,timers,calls}=fixture();
  api.start();toggle(true);await api.refresh();
  let finish;
  cloud.next=()=>new Promise(resolve=>{finish=resolve;});
  const previous=api.refresh();
  api.setCourse('g12');
  assert.equal(panel.open,false);
  assert.equal(timers.size,0);
  assert.equal(tables().length,0);
  assert.deepEqual(calls,[true,true]);
  cloud.next=()=>roster;toggle(true);await api.refresh();
  finish([roster[1]]);await previous;
  assert.equal(tables().length,1);
  assert.match(panel.textContent,/G12 0 of 2 completed both Student Flashcard 0 of 2 Daily three 1 of 2/);
  assert.match(panel.textContent,/CS-CCCCCCCC No report Done CS-DDDDDDDD No report No report/);
  assert.doesNotMatch(panel.textContent,/G11|CS-AAAA/);
  assert.deepEqual(calls,[true,true,true]);
});

test('hidden pages stop checks and a late reply cannot overwrite a new login', async () => {
  const {api, panel, calls, cloud, toggle, timers, hide} = fixture();
  api.start();
  toggle(true);
  await api.refresh();
  hide(true);
  assert.equal(timers.size, 0);
  await api.refresh();
  assert.equal(calls.length, 1);
  let finish;
  cloud.next = () => new Promise(resolve => { finish = resolve; });
  const old = hide(false);
  assert.equal(calls.length, 2);
  api.reset();
  assert.equal(panel.open, false);
  assert.doesNotMatch(panel.textContent, /CS-/);
  cloud.next = () => [roster[0]];
  api.setCourse('g12');
  api.start();
  toggle(true);
  await api.refresh();
  finish(roster);
  await old;
  assert.doesNotMatch(panel.textContent, /CS-AAAA/);
  assert.match(panel.textContent, /G12 0 of 1/);
  assert.equal(timers.size, 1);
});

test('a failed check distinguishes stale data from no report and clears on access loss', async () => {
  const {api, panel, cloud, toggle, timers} = fixture();
  api.start();
  toggle(true);
  await api.refresh();
  cloud.next = () => { throw Error('private backend detail'); };
  await api.refresh();
  assert.match(panel.textContent, /Showing the last check.*Refresh class.*CS-AAAA/);
  assert.doesNotMatch(panel.textContent, /private backend/);
  cloud.next = () => { throw {status:403}; };
  await api.refresh();
  assert.match(panel.textContent, /Sign in again/);
  assert.doesNotMatch(panel.textContent, /CS-/);
  assert.equal(timers.size, 0);
});

test('Shanghai midnight discards yesterday even when a refresh crosses the boundary', async () => {
  const {api, panel, cloud, toggle, tick, setTime} = fixture();
  setTime('2026-12-27T15:59:50Z');
  api.start();
  toggle(true);
  await api.refresh();
  assert.match(panel.textContent, /27 Dec 2026/);
  cloud.next = () => [];
  await tick(10000);
  assert.match(panel.textContent, /28 Dec 2026 .*No student accounts/);
  assert.doesNotMatch(panel.textContent, /CS-/);
  cloud.next = () => { setTime('2026-12-28T16:00:01Z'); return roster; };
  await api.refresh();
  assert.doesNotMatch(panel.textContent, /CS-/);
  cloud.next = () => [roster[1]];
  await tick(0);
  assert.match(panel.textContent, /29 Dec 2026 .*CS-BBBB/);
});

test('Daily progress updates in place without adding credit to either goal until completion', async () => {
  const {api, cloud, toggle, tables, tick} = fixture();
  const day = Date.parse('2026-12-27T00:00:00Z') / 86400000;
  const partial = {...roster[1], cardDay:day, dailyDay:null, steps:{day, answered:1, total:3}};
  const other = {...roster[3], steps:{day, answered:1, total:2}};
  let options;
  cloud.next = opts => { options = {...opts}; return [partial, other]; };
  api.start(); toggle(true); await api.refresh();
  assert.deepEqual(options, {classOnly:true, dates:true, steps:true});
  const g11 = () => tables()[0].textContent;
  assert.match(g11(), /G11 0 of 1 completed both Student Flashcard 1 of 1 Daily three 0 of 1/);
  assert.ok(g11().endsWith(partial.code+' Done 1 / 3 · In progress'));
  assert.ok(!g11().includes(other.code));
  assert.doesNotMatch(g11(), /1 \/ 2/);
  cloud.next = () => [{...partial, steps:undefined, progressUnavailable:true}];
  await tick(90000);
  assert.ok(g11().endsWith(partial.code+' Done Progress unavailable'));
  cloud.next = () => [partial, other];
  partial.steps.answered = 2;
  await tick(90000);
  assert.ok(g11().includes('Daily three 0 of 1 '+partial.code+' Done 2 / 3 · In progress'));
  partial.daily = true; partial.dailyDay = day;
  await tick(90000);
  assert.match(g11(), /G11 1 of 1 completed both .*Daily three 1 of 1/);
  assert.ok(g11().endsWith(partial.code+' Done Done'));
  assert.doesNotMatch(g11(), /In progress/);
});

test('only valid same-day partial counts appear and midnight clears yesterday’s reports', async () => {
  const {api, cloud, toggle, tables, tick, setTime} = fixture();
  setTime('2026-12-27T15:59:50Z');
  const day = Date.parse('2026-12-27T00:00:00Z') / 86400000;
  const row = {...roster[1], cardDay:day, dailyDay:day-1, steps:{day, answered:1, total:2}};
  cloud.next = () => [row];
  api.start(); toggle(true); await api.refresh();
  assert.match(tables()[0].textContent, /Done 1 \/ 2 · In progress/);
  await tick(10000);
  assert.ok(tables()[0].textContent.includes('Flashcard 0 of 1 Daily three 0 of 1 '+row.code+' No report No report'));
  for (const [answered,total] of [[0,3],[2,2],[1,4],['1',3]]) {
    row.steps = {day:day+1, answered, total};
    await api.refresh();
    assert.match(tables()[0].textContent, /No report No report/);
  }
});
