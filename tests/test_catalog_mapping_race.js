'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = readFileSync(path.join(__dirname, '../web/school-catalog.js'), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

// Run the actual catalogue listeners, controlling only when the API calls settle.
// Dispatching even to disabled controls also tests queued double-clicks and submits.
function fixture() {
  const window = {}, controls = new Map(), calls = [];
  function el(id) {
    if (!controls.has(id)) controls.set(id, {
      dataset:{}, parentElement:{}, children:[], disabled:false,
      addEventListener(name, handler) { this[name] = handler; },
      focus() {},
      removeAttribute() {},
    });
    return controls.get(id);
  }
  function api(url, method='GET', body) {
    const [,id,mapping] = url.match(/^\/v1\/teacher\/catalog\/([^/]+)(\/topics)?$/);
    if (!mapping) return Promise.resolve({id,task_types:[],provenance:{qp:{},ms:{}}});
    return new Promise((resolve,reject) => calls.push({
      id,method,body,
      reply(revision, ...refs) { resolve({revision,topic_refs:refs}); },
      fail(status) { reject({status}); },
    }));
  }
  vm.runInNewContext(source, {window,document:{getElementById:el}});
  window.SchoolCatalog.mount(api);
  const field = el('bank-topics');
  const choose = id => {
    el('bank-choice').value = id;
    return el('bank-choice').change();
  };
  const submit = () => el('bank-map').submit({preventDefault() {}});
  const reload = () => el('bank-reload-map').click();
  const state = () => el('bank-map-state').textContent;
  const message = () => el('bank-message').textContent;
  function locked(busy, canPublish=!busy) {
    assert.equal(field.disabled,busy,'topic editor');
    assert.equal(el('bank-reload-map').disabled,busy,'reload');
    assert.equal(el('bank-publish').disabled,!canPublish,'publish');
  }
  async function open(id, revision, code) {
    const pending = choose(id);
    await tick();
    const read = calls.at(-1);
    assert.equal(read.id,id);
    assert.equal(read.method,'GET');
    read.reply(revision,code);
    await pending;
    locked(false);
  }
  return {calls,field,choose,open,submit,reload,locked,state,message};
}

test('a double reload cannot leave a second GET to overwrite a later publish',async () => {
  const f = fixture();
  await f.open('A',1,'9618/1.1');
  const loading = f.reload();
  f.locked(true);
  f.reload();
  f.submit();
  assert.equal(f.calls.length,2);
  f.calls[1].reply(2,'9618/1.2');
  await loading;
  f.locked(false);
  f.field.value = '9618/1.3';
  const saving = f.submit();
  f.locked(true);
  f.reload();
  f.submit();
  assert.equal(f.calls.length,3);
  assert.equal(f.calls[2].method,'PUT');
  assert.equal(f.calls[2].body.expected_revision,2);
  assert.deepEqual(Array.from(f.calls[2].body.topic_refs),['9618/1.3']);
  f.calls[2].reply(3,'9618/1.3');
  await saving;
  assert.match(f.state(),/Revision 3/);
  assert.equal(f.field.value,'9618/1.3');
  f.locked(false);
});

test('late completion of A cannot unlock an active publish for B or replace its input',async () => {
  const f = fixture();
  await f.open('A',1,'9618/1.1');
  f.field.value = '9618/1.2';
  const saveA = f.submit();
  await f.open('B',7,'9618/2.1');
  f.field.value = '9618/2.2';
  const saveB = f.submit();
  f.calls[1].reply(2,'9618/1.2');
  await saveA;
  f.locked(true);
  assert.equal(f.field.value,'9618/2.2');
  assert.match(f.state(),/Revision 7/);
  assert.equal(f.calls[3].id,'B');
  assert.equal(f.calls[3].body.expected_revision,7);
  f.calls[3].reply(8,'9618/2.2');
  await saveB;
  f.locked(false);
  assert.match(f.state(),/Revision 8/);
});

test('returning to a question waits for its pending write before reading the authoritative revision',async () => {
  const f = fixture();
  await f.open('A',1,'9618/1.1');
  f.field.value = '9618/1.2';
  const saving = f.submit();
  await f.open('B',7,'9618/2.1');
  const returning = f.choose('A');
  await tick();
  f.locked(true);
  assert.equal(f.calls.length,3,'no read of A before its PUT settles');
  f.calls[1].reply(2,'9618/1.2');
  await saving;
  await tick();
  f.locked(true);
  assert.equal(f.calls[3].method,'GET');
  assert.equal(f.calls[3].id,'A');
  f.calls[3].reply(2,'9618/1.2');
  await returning;
  f.locked(false);
  assert.equal(f.field.value,'9618/1.2');
  assert.match(f.state(),/Revision 2/);
});

test('a stale read failure leaves the newly selected question and its unsaved edits alone',async () => {
  const f = fixture();
  await f.open('A',1,'9618/1.1');
  const loading = f.reload();
  await f.open('B',4,'9618/2.1');
  f.field.value = '9618/2.2';
  f.calls[1].fail(503);
  await loading;
  f.locked(false);
  assert.equal(f.message(),'');
  assert.equal(f.field.value,'9618/2.2');
  assert.match(f.state(),/Revision 4/);
});

test('errors preserve typed codes and leave a usable path to reload after a revision conflict',async () => {
  const f = fixture();
  await f.open('A',1,'9618/1.1');
  f.field.value = '9618/1.2';
  const first = f.submit();
  f.calls[1].fail(503);
  await first;
  f.locked(false);
  assert.equal(f.field.value,'9618/1.2');
  const retry = f.submit();
  f.calls[2].fail(409);
  await retry;
  f.locked(false,false);
  assert.equal(f.field.value,'9618/1.2');
  assert.match(f.message(),/Reload/);
  const failed = f.reload();
  f.calls[3].fail(503);
  await failed;
  f.locked(false,false);
  assert.equal(f.field.value,'9618/1.2');
  assert.match(f.state(),/unavailable/);
  const fresh = f.reload();
  f.calls[4].reply(3,'9618/1.3');
  await fresh;
  f.locked(false);
  assert.equal(f.field.value,'9618/1.3');
  assert.equal(f.message(),'');
});
