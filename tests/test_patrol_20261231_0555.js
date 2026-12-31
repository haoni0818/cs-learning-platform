'use strict';

// Patrol 2026-12-31 05:55 (JS): live voice save must not hang the finish
// path, community/daily-brief/study-map polls must not break IME
// composition, background refreshes preserve focus/expanded folds/consent,
// malformed teacher queue and SSE buffer are bounded, metrics fetch times
// out (collection stays default-off). No rule/privacy/switch changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const web = name => fs.readFileSync(path.join(__dirname, '../web/', name), 'utf8');
const ui = name => web('school-ui/' + name);

test('live save times out instead of locking finish, and dedupes in-flight', async () => {
  const timers = [];
  const Transport = vm.runInNewContext(web('live.js') + '\nLiveTutorTransport', {
    navigator: {}, RTCPeerConnection: class {}, performance,
    setTimeout: (fn, ms) => { timers.push({fn, ms}); return timers.length; },
    clearTimeout: () => {},
  });
  let calls = 0;
  const transport = new Transport({
    request: () => { calls++; return new Promise(() => {}); }, // hung save
    onState() {}, onCaption() {}, onFinish() {},
  });
  transport.id = 'fixture';
  const first = transport.save();
  const second = transport.save();
  assert.equal(calls, 1, 'concurrent saves share one request');
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 15000);
  const rejection = assert.rejects(first, /timed out/);
  timers[0].fn(); // fire the watchdog
  await rejection;
  await assert.rejects(second, /timed out/);
  // Still in flight underneath: a retry shares it rather than duplicating.
  const third = transport.save();
  assert.equal(calls, 1);
  await assert.rejects(third, /timed out/);
});

test('live finish reports save failure after timeout instead of hanging', async () => {
  const timers = [];
  let finished = null;
  const Transport = vm.runInNewContext(web('live.js') + '\nLiveTutorTransport', {
    navigator: {}, RTCPeerConnection: class {}, performance,
    setTimeout: (fn, ms) => { timers.push({fn, ms}); return timers.length; },
    clearTimeout: () => {},
  });
  const transport = new Transport({
    request: () => new Promise(() => {}),
    onState() {}, onCaption() {}, onFinish: message => { finished = message; },
  });
  transport.id = 'fixture';
  const done = transport.finish('Voice session ended');
  timers[0].fn();
  await done;
  assert.match(finished, /transcript save failed/);
});

test('community poll does not re-render during IME composition', () => {
  const src = ui('community.js');
  assert.match(src, /document\.addEventListener\('compositionstart'/);
  assert.match(src, /postReview\?\.saving\|\|composing\)return;/);
  // In-flight silent loads re-check before replacing the pane.
  assert.ok((src.match(/silent&&composing/g) || []).length >= 4);
});

test('daily-brief and study-map defer background render during composition', () => {
  const brief = ui('daily-brief.js');
  assert.match(brief, /compositionstart/);
  assert.match(brief, /pendingRender=\(\)=>render\(host,data,members,present,loadLibrary\)/);
  const map = ui('study-map.js');
  assert.match(map, /compositionstart/);
  assert.match(map, /if\(keepSearch&&composing&&root\.contains\(document\.activeElement\)\)\{renderPending=true;return;\}/);
  assert.match(map, /if\(renderPending\)\{renderPending=false;render\(true\);\}/);
});

test('materials background load preserves pager focus', () => {
  const src = ui('materials.js');
  assert.match(src, /if\(background&&!pagerFocus\)\s*\n\s*pagerFocus=document\.activeElement===prev/);
  assert.match(src, /const landing=!pager\.hidden&&!target\.disabled\?target/);
});

test('insights redraw preserves expanded and closed folds', () => {
  const src = ui('insights.js');
  assert.match(src, /const openFolds=new Set/);
  assert.match(src, /const closedFolds=new Set/);
  assert.ok(src.indexOf('openFolds') < src.indexOf('drawView();'));
  assert.match(src, /if\(openFolds\.has\(foldKey\(d\)\)\)d\.open=true;/);
});

test('timed feedback background refresh preserves step and consent', () => {
  const src = ui('timed-feedback.js');
  assert.match(src, /v\.choosing=mode\|\|null;/);
  assert.match(src, /consent\.checked=!!v\.consent;/);
  assert.match(src, /choose\(v,v\.choosing\|\|undefined\);return;/);
  assert.match(src, /if\(mode==='ai'&&!v\.ai\)mode='choose';/);
});

test('school click helper restores focus and queue/SSE are bounded', () => {
  const src = web('school.js');
  assert.match(src, /const hadFocus = document\.activeElement === button;/);
  assert.match(src, /button\.focus\(\{preventScroll:true\}\)/);
  const guard = src.indexOf("if(!Array.isArray(rows))throw Error('Malformed teacher queue');");
  assert.ok(guard > 0 && guard < src.indexOf('renderRows(rows,meta.total)'));
  assert.match(src, /if \(buffer\.length > 65536\) \{ abortStream\(\); break; \}/);
});

test('attempt history compare replacement restores focus', () => {
  const src = ui('attempt-history.js');
  assert.match(src, /const hadFocus=!!view\.comparison\?\.panel\.contains\(document\.activeElement\);/);
  assert.match(src, /if\(hadFocus&&document\.activeElement===document\.body\)link\.focus/);
  assert.match(src, /view\.card\.querySelector\('summary,button'\)\?\.focus/);
});

test('metrics fetch has a timeout so in-flight quota is released', () => {
  const src = ui('metrics.js');
  assert.match(src, /AbortSignal\.timeout\(10000\)/);
});

test('mobile nav restores focus after the inert interlock lifts', () => {
  const src = ui('mobile-nav.js');
  assert.match(src, /strandedFocus=\{key,tab:!!buttons\[key\]&&b===buttons\[key\]\}/); // 07:55: remember tab vs sheet
  assert.match(src, /if\(strandedFocus&&!\$\('navigator'\)\.inert\)\{/);
});

test('homework draft echo mismatch stops instead of looping PUTs', () => {
  const src = ui('homework-editor.js');
  assert.match(src, /if\(copy\.answer!==body\.answer&&s\.local===body\.answer\)\{s\.other=copy;return;\}/);
});

test('speech synthesis has a watchdog so a voice turn cannot stall', () => {
  const src = web('app.js');
  assert.match(src, /speechTimer=setTimeout/);
  assert.match(src, /u\.onend=u\.onerror=finish;/);
  assert.match(src, /function stopSpeech\(\)\{clearTimeout\(speechTimer\)/);
});
