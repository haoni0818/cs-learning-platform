'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const week = require('../deploy/vercel/week-one.js');
const client = readFileSync(path.join(__dirname,'../deploy/vercel/homework.js'),'utf8');
const close = '2026-12-28T23:59:59.999+08:00';

// Only the DOM operations used by the local homework screens. Drive the
// actual event handlers without a browser, storage or network dependency.
class Element {
  children = [];
  dataset = {};
  className = '';
  textContent = '';
  append(child) { this.children.push(child); }
  replaceChildren() { this.children = []; }
  all() { return [this,...this.children.flatMap(child => child.all())]; }
  contains(node) { return this.all().includes(node); }
  setAttribute(key,value) { this[key] = value; }
  removeAttribute(key) { delete this[key]; }
  focus() {}
  scrollIntoView() {}
}

function visit(state = {}) {
  const host = new Element();
  const page = {
    state, deadline:close, time:Date.parse(close), profile:'Badge-12',
    terms:(parent,text) => {parent.textContent = text;},
    home:() => host.replaceChildren(),
    openMistakes() {}, download:() => {page.downloaded = true;},
    save:() => {
      if (page.throw) throw Error('Storage unavailable');
      if (page.fail) return false;
      page.written = JSON.stringify(state);
      return true;
    },
  };
  class Clock extends Date {
    static now() { return page.time; }
    constructor(...args) { super(...(args.length ? args : [page.time])); }
  }
  const window = {WeekOne:week, scrollTo() {}};
  vm.runInNewContext(client, {window, document:{createElement:() => new Element()}, Date:Clock});
  page.reload = () => window.GuestHomework.mount(host,page);
  page.find = cls => host.all().filter(e => e.className.split(' ').includes(cls));
  page.get = cls => {
    const el = page.find(cls)[0];
    assert.ok(el, 'Expected '+cls);
    return el;
  };
  page.type = value => {
    const input = host.all().find(el => el.id === 'hw-answer');
    input.value = value;
    input.oninput();
    return input.value;
  };
  page.next = () => page.get('hw-question').onsubmit({preventDefault() {}});
  page.enterAll = () => {
    for (const item of week.items) {
      page.type(' '+item.answer+' ');
      page.next();
    }
  };
  page.reload();
  return page;
}

test('only valid partial inputs persist, resume returns to the right question and review blocks blanks', () => {
  const p = visit();
  p.type('23');
  assert.equal(p.type('student@example.org'), '23');
  assert.doesNotMatch(p.written, /student|example\.org/);
  p.next();
  p.type('F');
  p.next();
  assert.ok(p.find('hw-error').some(e => e.textContent));
  const copy = visit(JSON.parse(p.written));
  assert.equal(copy.get('hw-prompt').textContent,week.items[1].prompt);
  copy.get('hw-review').onclick();
  assert.equal(copy.find('hw-submit').length,0);
  assert.equal(copy.state.homework.versions.length,0);
  assert.equal(copy.get('hw-count').textContent,'1 of '+week.items.length+' complete');
  copy.get('hw-full').onclick();
  assert.equal(copy.get('hw-prompt').textContent,week.items[1].prompt);
});

test('a failed or repeated submit can never invent an extra version', () => {
  const p = visit({cards:{1:true},days:[2]});
  p.enterAll();
  const submit = p.get('hw-submit');
  const before = p.written;
  p.fail = true;
  submit.onclick();
  assert.equal(JSON.stringify(p.state),before);
  assert.equal(p.find('hw-score').length,0);
  p.fail = false;
  p.throw = true;
  submit.onclick();
  assert.equal(JSON.stringify(p.state),before);
  p.throw = false;
  submit.onclick();
  const committed = p.written;
  submit.onclick();
  assert.equal(p.written,committed);
  const {versions,draft} = p.state.homework;
  assert.equal(versions.length,1);
  assert.equal(draft,null);
  assert.deepEqual(Object.keys(versions[0]).sort(), ['answers','submitted','version']);
  assert.equal(versions[0].submitted,'2026-12-28T15:59:59.999Z');
  assert.match(p.get('hw-time').textContent,/On time/);
  for (const item of week.items) assert.equal(versions[0].answers[item.id],item.answer);
  assert.equal(p.find('hw-mistakes').length,0);
  assert.deepEqual(p.state.days,[2]);
  assert.deepEqual(p.state.cards,{1:true});
  p.get('hw-download').onclick();
  assert.equal(p.downloaded,true);
});

test('edits keep earlier answers private and intact, scores are recomputed and the deadline uses Shanghai time', () => {
  const p = visit();
  p.enterAll();
  p.get('hw-submit').onclick();
  const first = p.state.homework.versions[0];
  Object.freeze(first.answers);
  Object.freeze(first);
  p.get('hw-edit').onclick();
  p.get('hw-review').onclick();
  assert.equal(p.find('hw-submit').length,0);
  p.get('hw-row').onclick();
  p.type('0');
  p.reload();
  p.get('hw-review').onclick();
  const submit = p.get('hw-submit');
  p.fail = true;
  submit.onclick();
  assert.equal(p.state.homework.versions.length,1);
  assert.equal(p.state.homework.draft.answers[week.items[0].id],'0');
  p.fail = false;
  submit.onclick();
  assert.equal(p.state.homework.versions[0],first);
  assert.equal(p.state.homework.versions[1].submitted,'2026-12-28T15:59:59.999Z');
  assert.equal(p.state.homework.versions[1].version,2);
  assert.match(p.get('hw-time').textContent,/On time/);
  assert.equal(p.find('hw-miss').length,1);
  assert.equal(p.get('hw-why').textContent,week.items[0].explanation);
  assert.equal(p.find('hw-mistakes').length,1);
  p.get('hw-history').onclick();
  const rows = p.find('hw-version');
  assert.equal(rows.length,2);
  rows[1].onclick();
  assert.equal(p.get('hw-heading').textContent,'Version 1');
  assert.equal(p.find('hw-edit').length,0);
  assert.equal(p.find('hw-miss').length,0);
  assert.equal(first.answers[week.items[0].id],week.items[0].answer);
  assert.equal(JSON.stringify(p.state),p.written);
});

test('Shanghai midnight locks work and preserves the saved draft', () => {
  const p=visit();
  p.enterAll();
  const before=JSON.stringify(p.state.homework);
  p.time++;
  p.get('hw-submit').onclick();
  assert.equal(JSON.stringify(p.state.homework),before);
  p.reload();
  assert.equal(p.find('hw-submit').length,0);
  assert.equal(p.find('hw-edit').length,0);
  assert.match(p.get('hw-heading').textContent,/Read only/);
});

test('a stale draft never replaces a submission and the version cap preserves access to history', () => {
  const answers = Object.fromEntries(week.items.map(q => [q.id,q.answer]));
  const versions = Array.from({length:100}, (_,n) => ({
    version:n+1, answers, submitted:new Date(Date.parse(close)+n).toISOString(),
  }));
  const work = {id:week.id, versions, draft:null};
  const p = visit({homework:work});
  assert.equal(p.find('hw-edit').length,0);
  p.get('hw-history').onclick();
  assert.equal(p.find('hw-version').length,100);
  assert.equal(p.written,undefined);
  const newer = {...work, versions:versions.slice(0,2), draft:{base:1,answers}};
  const stale = visit({homework:newer});
  assert.equal(stale.find('hw-question').length,0);
  assert.equal(stale.find('hw-submit').length,0);
  assert.equal(stale.written,undefined);
});
