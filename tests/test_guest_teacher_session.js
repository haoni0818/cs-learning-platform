'use strict';

// Exercise the teacher page with a synthetic adapter. No credentials or network.
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../deploy/vercel/teacher.js'), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
const snapshot = {roster: [], homework: [], feedback: [], received: {}};

function mount(adapter = {}, origin = 'https://class-site.web.app') {
  const events = {}, fields = {}, calls = [];
  const el = id => fields[id] ??= {value:'', focus(){}, reset(){}, replaceChildren(){this.textContent='';}};
  el('dashboard').hidden = true;
  el('teacher-class-site').hidden = true;
  const window = {
    addEventListener(name, fn) { events[name] = fn; },
    location: {origin, href:origin + '/teacher.html?includeTest=1#example', reload() { calls.push('reload'); }},
    ClassCloud: {
      async restore(role) { calls.push('restore ' + role); return ''; },
      async teacherLogin() { calls.push('login'); },
      persist() { calls.push('persist'); return true; },
      async readClass() { calls.push('read'); return snapshot; },
      logout(role) { calls.push('logout ' + role); },
      suspend() { calls.push('suspend'); },
      ...adapter,
    },
  };
  window.self = window.top = window;
  vm.runInNewContext(source, {window, URL, document:{getElementById:el},
    Review:{draw(){},reset(){}}, Reader:{clear(){},records:new Map(),time:()=>'12:00'},
    setTimeout(){},clearTimeout(){}});
  async function signIn() {
    el('teacher-code').value = 'test';
    el('teacher-password').value = 'synthetic';
    await el('signin-form').onsubmit({preventDefault(){}});
  }
  return {calls, events, el, cloud:window.ClassCloud, signIn};
}

test('only verified logins persist and back navigation rechecks access before redisplaying the class', async () => {
  const {el, calls, events, cloud, signIn} = mount();
  await tick();
  await signIn();
  assert.deepEqual(calls, ['restore teacher','login','persist','read']);
  assert.equal(el('teacher-password').value, '');
  assert.equal(el('dashboard').hidden, false);
  events.pagehide();
  assert.equal(el('dashboard').hidden, true);
  assert.equal(el('submitted-count').textContent, '');
  assert.equal(calls.at(-1),'suspend');
  cloud.restore = async role => { calls.push('restore ' + role); return 'test'; };
  events.pageshow({persisted:false});
  assert.equal(calls.at(-1),'suspend');
  await events.pageshow({persisted:true});
  assert.deepEqual(calls.slice(5),['restore teacher','read']);
  assert.equal(el('dashboard').hidden,false);
  el('sign-out').onclick();
  assert.equal(calls.at(-1),'logout teacher');
  assert.equal(el('dashboard').hidden,true);
  assert.equal(el('teacher-fields').hidden,false);
});

test('retries an interrupted session check and an interrupted initial read without another password', async () => {
  let restores = 0, reads = 0;
  const {el, calls} = mount({
    async restore() { if (!restores++) throw Error('offline'); return 'test'; },
    async readClass() { if (!reads++) throw Error('offline'); return snapshot; },
  });
  await tick();
  for (const expected of [[1,0],[2,1]]) {
    assert.deepEqual([restores,reads],expected);
    assert.equal(el('dashboard').hidden,true);
    assert.equal(el('teacher-fields').hidden,true);
    assert.equal(el('teacher-retry').hidden,false);
    assert.equal(el('sign-out').hidden,false);
    assert.match(el('signin-status').textContent,/connection/);
    await el('teacher-retry').onclick();
  }
  assert.deepEqual([restores,reads],[2,2]);
  assert.deepEqual(calls,[]);
  assert.equal(el('dashboard').hidden,false);
});

test('teacher expiry clears the UI before reloading and rejects late restore responses', async () => {
  let resume;
  const {events, el, calls} = mount({restore:()=>new Promise(resolve => {resume = resolve;})});
  events['cs-session-ended']({detail:{role:'student'}});
  assert.deepEqual(calls,[]);
  events['cs-session-ended']({detail:{role:'teacher'}});
  resume('test');
  await tick();
  assert.deepEqual(calls,['reload']);
  assert.equal(el('dashboard').hidden,true);
  assert.equal(el('teacher-fields').hidden,false);
});

test('blocked storage allows in-memory review while loss of access requires sign-in', async () => {
  const {el, calls, cloud, signIn} = mount({persist(){throw Error('blocked');}});
  await tick();
  await signIn();
  assert.equal(el('dashboard').hidden,false);
  assert.match(el('class-status').textContent,/after reloading/);
  cloud.readClass = async () => { throw {status:403}; };
  el('refresh-class').onclick();
  await tick();
  assert.equal(calls.at(-1),'logout teacher');
  assert.equal(el('dashboard').hidden,true);
  assert.equal(el('teacher-retry').hidden,true);
});

test('only the dedicated site offers optional long sign-in and a failed request explains the fallback', async () => {
  const chosen = [];
  const classSite = 'https://class-site.web.app/';
  const persist = async value => { chosen.push(value); return !value; };
  const teacher = mount({canRemember:true, persist, classSite});
  await tick();
  assert.equal(teacher.el('teacher-remember-option').hidden,false);
  assert.equal(teacher.el('teacher-remember').checked,false);
  assert.equal(teacher.el('teacher-class-site').hidden,true);
  await teacher.signIn();
  teacher.el('sign-out').onclick();
  teacher.el('teacher-remember').checked = true;
  await teacher.signIn();
  assert.match(teacher.el('class-status').textContent,/up to 12 hours/);
  teacher.el('sign-out').onclick();
  assert.equal(teacher.el('teacher-remember').checked,false);
  const pages = mount({canRemember:false, persist, classSite}, 'https://haoni0818.github.io');
  await tick();
  assert.equal(pages.el('teacher-remember-option').hidden,true);
  assert.equal(pages.el('teacher-class-site').hidden,false);
  assert.equal(pages.el('teacher-class-site').href,classSite + 'teacher.html');
  pages.el('teacher-remember').checked = true;
  await pages.signIn();
  assert.deepEqual(chosen,[false,true,false]);
});
