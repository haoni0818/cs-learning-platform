'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = readFileSync(path.join(__dirname, '../web/school-ui/accounts.js'), 'utf8');
class Element {
  constructor(tag) { this.tag = tag; }
  children = [];
  value = '';
  textContent = '';
  append(...nodes) { this.children.push(...nodes); }
  all() { return [this, ...this.children.flatMap(node => node.all())]; }
  addEventListener(type, handle) { this['on' + type] = handle; }
  setAttribute(name, value) { this[name] = value; }
  showModal() { this.modal = true; }
  close() { this.modal = false; this.onclose?.(); }
  focus() {}
}

for (const manual of [false, true]) for (const hidden of [false, true]) {
  test(`${manual ? 'Sign-in' : 'Session restore'} failure with login ${hidden ? 'hidden' : 'visible'}`, async () => {
    const body = new Element('body');
    const document = {body, createElement: tag => new Element(tag),
      getElementById: id => body.all().find(node => node.id === id)};
    const el = document.getElementById;
    for (const id of ['student-login', 'account-submit', 'login-error', 'username', 'password',
      'invite', 'credential', 'register-tab', 'legacy-access', 'login-title', 'invite-field',
      'username-help', 'password-help', 'tabs', 'caption']) {
      body.append(Object.assign(new Element('input'), {id}));
    }
    const form = el('student-login'), submit = el('account-submit');
    form.querySelector = () => el('tabs');
    submit.querySelector = () => el('caption');
    let reloads = 0;
    const location = {hash: '', search: '?login=1', reload() { reloads++; }};
    const window = {location, addEventListener() {}};
    const calls = [], entered = [];
    const api = async (url, method = 'GET') => {
      calls.push(method + ' ' + url);
      if (manual && calls.length === 1) throw Object.assign(Error(), {status: 401});
      return {role: 'student', session_tag: 'fixture', verified: url === '/v1/session'};
    };
    vm.runInNewContext(source, {window, location, document, URLSearchParams, el, api});
    await window.Accounts.mount(async who => {
      entered.push(who.verified);
      form.hidden = hidden;
      throw Error('internal-detail test-password');
    });
    if (manual) {
      el('username').value = 'demo';
      el('password').value = 'test-password';
      await form.onsubmit({preventDefault() {}});
    }
    const session = 'GET /v1/session';
    assert.deepEqual(calls, manual ? [session, 'POST /v1/auth/login', session] : [session]);
    assert.deepEqual(entered, [true]);
    assert.equal(el('password').value, '');
    assert.doesNotMatch(body.all().map(n => n.textContent).join(' '), /internal-detail|test-password/);
    assert.equal(reloads, 0);
    const dialog = document.getElementById('workspace-retry');
    if (hidden) {
      assert.equal(dialog?.tag, 'dialog');
      assert.equal(dialog.modal, true);
      const reload = dialog.all().find(node => node.tag === 'button' && node.textContent === 'Reload');
      assert.ok(reload);
      reload.onclick();
      assert.equal(reloads, 1);
    } else {
      assert.equal(dialog, undefined);
      assert.equal(form.inert, false);
      assert.equal(submit.disabled, false);
      assert.match(el('login-error').textContent, /workspace did not load.*try again/i);
    }
  });
}
