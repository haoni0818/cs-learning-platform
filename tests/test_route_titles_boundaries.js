'use strict';
// Boundary coverage for route-titles.js (health round 2026-12-31 00:55).
// tests/test_ui_naming.py already covers alias redirect on load, pushState
// retitling and the #view= reservation; these pin the pure helpers at the
// edges: prototype-named and unknown routes, suffix preservation, and the
// reserved-fragment distinction between titleFor() and apply().
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(hash = '#today') {
  const listeners = {};
  const replaced = [];
  const sandbox = {
    document: {title: ''},
    location: {hash, pathname: '/school', search: '?a=1'},
    history: {
      state: {keep: 1},
      pushState(state, title, url) {
        sandbox.location.hash = url.slice(url.indexOf('#'));
      },
      replaceState(state, title, url) {
        replaced.push(url);
        const at = url.indexOf('#');
        sandbox.location.hash = at < 0 ? '' : url.slice(at);
      },
    },
    HashChangeEvent: class { constructor(type) { this.type = type; } },
  };
  sandbox.window = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    dispatchEvent: event => { listeners[event.type]?.(); return true; },
  };
  vm.createContext(sandbox);
  vm.runInContext(
    readFileSync(path.join(__dirname, '../web/school-ui/route-titles.js'), 'utf8'),
    sandbox);
  return {sandbox, listeners, replaced, routes: sandbox.window.RouteTitles};
}

const HOME = 'CS Learning · Cambridge 9618';

test('prototype-named and unknown routes fall back to the home title', () => {
  const {routes} = load();
  for (const hash of ['#constructor', '#toString', '#__proto__', '#hasOwnProperty', '#nope']) {
    assert.equal(routes.canonical(hash), null, hash);
    assert.equal(routes.titleFor(hash), HOME, hash);
  }
});

test('empty and non-string hashes are the home route, never a crash', () => {
  const {routes} = load();
  for (const hash of ['', null, undefined, 123]) {
    assert.equal(routes.canonical(hash), null);
    assert.equal(routes.titleFor(hash), HOME);
  }
});

test('alias canonicalisation preserves the question suffix verbatim', () => {
  const {routes} = load();
  assert.equal(routes.canonical('#feed/extra'), '#community/extra');
  assert.equal(routes.canonical('#homework/'), '#tasks/');
  assert.equal(routes.canonical('mistakes'), '#recall');
  assert.equal(routes.titleFor('#feed/extra'), 'Community · CS Learning');
});

test('known route with a suffix keeps its own title and is not redirected', () => {
  const {routes} = load();
  assert.equal(routes.canonical('#today/extra'), null);
  assert.equal(routes.titleFor('#today/extra'), 'Today · CS Learning');
  assert.equal(routes.titleFor('#daily-review'), 'Daily three · CS Learning');
});

test('apply(route) ignores unknown routes but honours the empty route', () => {
  const {sandbox, routes} = load();
  assert.equal(sandbox.document.title, 'Today · CS Learning');
  routes.apply('unknown');
  assert.equal(sandbox.document.title, 'Today · CS Learning');
  routes.apply('constructor');
  assert.equal(sandbox.document.title, 'Today · CS Learning');
  routes.apply('');
  assert.equal(sandbox.document.title, HOME);
});

test('invite fragment is never rewritten or retitled on load', () => {
  const {sandbox, replaced} = load('#invite=abc123');
  assert.equal(sandbox.location.hash, '#invite=abc123');
  assert.deepEqual(replaced, []);
  assert.equal(sandbox.document.title, '');
});

test('alias on load redirects preserving pathname and search', () => {
  const {sandbox, replaced} = load('#past-papers/q1');
  assert.deepEqual(replaced, ['/school?a=1#papers/q1']);
  assert.equal(sandbox.location.hash, '#papers/q1');
  assert.equal(sandbox.document.title, 'Past papers · CS Learning');
});
