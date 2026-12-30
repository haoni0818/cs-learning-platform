'use strict';

// Patrol 2026-12-31 04:25 (JS): empty voice frames and repeated ready,
// stale flashcard chapter, creator empty-chapter stale topic, malformed
// member rows, class-quest poll failure keeping the quest, mastery-map
// chapter validation, relay cancel focus, recall failure focus recovery.
// No rule, privacy or switch changes; collection stays off by default.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const ui = name => fs.readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');
const web = name => fs.readFileSync(path.join(__dirname, '../web/', name), 'utf8');

test('empty or truncated voice frames are dropped, not fatal', () => {
  const src = web('school-voice.js');
  const guard = src.indexOf('if (!pcm.length) return;');
  assert.ok(guard > 0 && guard < src.indexOf('context.createBuffer'),
    'zero-length guard runs before createBuffer');
});

test('repeated ready cannot start a second microphone capture', () => {
  const src = web('school-voice.js');
  const capture = src.slice(src.indexOf('async function capture'));
  assert.ok(capture.indexOf('if (call.captureStarted) return;') <
    capture.indexOf('getUserMedia'), 'guard is synchronous, before any await');
  assert.match(src, /call\.encoder\?\.disconnect\(\)/);
});

test('a remembered flashcard chapter that vanished falls back', () => {
  const src = ui('card-trail.js');
  assert.match(src, /if\(chapters\.length&&!chapters\.includes\(params\.chapter\)\)\{\s+params\.chapter=chapters\[0\];redraw\?\.\(\);\s+\}/);
  const draw = src.slice(src.indexOf('function draw'));
  assert.ok(draw.indexOf('chapters.includes(params.chapter)') <
    draw.indexOf('render();\n  }'), 'fallback happens before first render');
});

test('creator empty chapter clears the stale topic everywhere', () => {
  assert.match(ui('creator.js'), /field\.disabled=true;onChange\(null\);return;/);
  const community = ui('community.js');
  assert.match(community, /preferred=t\?\.topic;/);
  assert.match(community, /submit\.disabled=!t;editor\.toggle\(!!t\);/);
  const drafts = ui('card-drafts.js');
  assert.match(drafts, /topic=t\?\.topic\|\|null;/);
  assert.match(drafts, /if\(topic\)guide\(target,topic\);/);
  assert.match(drafts, /if\(busy\|\|!active\|\|!topic\)return false;/);
});

test('malformed member rows do not blank student results', () => {
  assert.match(ui('daily-brief.js'),
    /rows\.filter\(m=>m&&typeof m==='object'\)\.map\(m=>\[m\.view,m\.name\]\)/);
});

test('class quest poll failure keeps the rendered quest', () => {
  const src = ui('class-quest.js');
  assert.match(src, /if\(view===current&&view\.last==null\)view\.host\.replaceChildren\(\);/);
  assert.doesNotMatch(src, /view\.last=null;\}/);
});

test('mastery map rejects chapters outside 1-20 from every source', () => {
  const window = {};
  vm.runInNewContext(ui('evidence-signal.js'), {window});
  vm.runInNewContext(ui('mastery-map.js'), {window});
  const model = window.MasteryMap.buildSchool(
    {topics: [
      {topic: 'Binary', chapter: 1, stage: 'retry', chain: []},
      {topic: 'Future', chapter: 99, stage: 'retry', chain: []},
      {topic: 'Texty', chapter: 'x', stage: 'retry', chain: []},
      {topic: 'Zero', chapter: 0, stage: 'retry', chain: []},
    ]},
    {chapters: {'99': {sections: [{code: '99.1'}]},
      'x': {sections: [{code: 'x.1'}]},
      '13': {sections: [{code: '13.1'}]}}},
    {Logic: [{chapter: 3}], Beyond: [{chapter: 21}]});
  assert.equal(JSON.stringify(model.chapters.map(c => c.chapter)),
    JSON.stringify(Array.from({length: 20}, (_, i) => i + 1)));
  assert.equal(JSON.stringify(model.nodes.map(n => n.name)),
    JSON.stringify(['Binary', 'Logic', '13.1']));
});

test('relay withdraw cancel returns focus to a visible button', () => {
  assert.match(ui('relay-lesson.js'),
    /'Cancel',\(\)=>\{reset\(\);\(withdraw\.hidden\?submit:withdraw\)\.focus\(\{preventScroll:true\}\);}/);
});

test('recall submit failures restore keyboard focus', () => {
  const src = ui('recall.js');
  const submit = src.slice(src.indexOf('form.onsubmit'));
  assert.match(submit, /const view=button\(panel,'rc-btn','View progress'/);
  assert.match(submit, /if\(document\.activeElement===document\.body\)view\.focus/);
  assert.match(submit, /choices\.find\(c=>c\.getAttribute\('aria-pressed'\)==='true'\)/);
  assert.match(submit, /send\.textContent='Retry';\s+if\(document\.activeElement===document\.body\)send\.focus/);
});
