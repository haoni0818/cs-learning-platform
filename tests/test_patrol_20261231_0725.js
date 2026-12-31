'use strict';

// Patrol 2026-12-31 07:25 (JS): malformed success responses degrade instead
// of blanking/crashing (workspace view, catalog detail/mapping, knowledge
// mining, pilot session, live start, voice ticket), stale/missing voice
// context cannot deadlock the dialog, paper layout runs are bounded,
// server ids are encoded, and draft/queue state stays bounded. No rule,
// privacy, or switch changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const web = name => fs.readFileSync(path.join(__dirname, '../web/', name), 'utf8');
const ui = name => web('school-ui/' + name);

test('workspace view validates before clearing the current screen', () => {
  const src = web('app.js');
  const validate = src.indexOf("throw Error('Could not load your workspace. Please refresh.')");
  const clear = src.indexOf('clearDrafts();clearInterval(activityTimer);');
  assert.ok(validate >= 0 && clear > validate);
  assert.match(src, /data\.attempts=rows\(data\.attempts\);data\.questions=rows\(data\.questions\);/);
  assert.match(src, /data\.topics=rows\(data\.topics\)\.map\(t=>\(\{\.\.\.t,types:rows\(t\.types\)\}\)\);/);
  assert.match(src, /data\?\.preferences&&typeof data\.preferences==='object'/);
  assert.match(src, /roster:\(Array\.isArray\(data\.roster\)\?data\.roster:\[\]\)\.filter\(x=>typeof x==='string'\)/);
  assert.match(src, /Number\.isFinite\(data\.progress\.goal\)&&data\.progress\.goal>0/);
  assert.match(src, /Number\.isFinite\(t\.retention\?\.due_at\)/);
});

test('voice start/recognition/speech guards cannot deadlock or stall', () => {
  const src = web('app.js');
  assert.match(src, /const t0=tutorInstances\.get\(select\.value\);if\(!t0\)\{state\.textContent='Choose a question first\.';controls\(\);return;\}/);
  assert.match(src, /const message=e\.results\?\.\[0\]\?\.\[0\]\?\.transcript;if\(typeof message!=='string'\|\|!message\.trim\(\)\)return;heard=true;/);
  assert.match(src, /function speak\(text,lang,owner,done\)\{if\(!synth\|\|typeof text!=='string'\|\|!text\.trim\(\)\)\{done\(\);return;\}/);
});

test('tutor turns and shared helpers degrade on malformed values', () => {
  const src = web('app.js');
  assert.match(src, /\(Array\.isArray\(data\?\.turns\)\?data\.turns:\[\]\)\.filter\(t=>t&&typeof t==='object'\)/);
  assert.match(src, /const turns=Array\.isArray\(result\?\.turns\)\?result\.turns:\[\];/);
  assert.match(src, /notice\(typeof e\?\.message==='string'&&e\.message\?e\.message:'Something went wrong\. Please try again\.'\)/);
  assert.match(src, /i\.value=typeof value==='string'\|\|Number\.isFinite\(value\)\?value:'';/);
  assert.match(src, /throw Error\(typeof v\?\.error==='string'&&v\.error\?v\.error:/);
});

test('school api renders array error details and malformed JSON safely', () => {
  const src = web('school.js');
  assert.match(src, /Array\.isArray\(raw\) \? raw\.map\(x=>typeof x\?\.msg==='string'\?x\.msg:''\)/);
  assert.match(src, /return response\.json\(\)\.catch\(\(\) => \{ const error=new Error\('Request failed\. Please try again\.'\);/);
  assert.match(src, /inform\(typeof e\?\.message==='string'&&e\.message\?e\.message:/);
});

test('paper layout validates pages and bounds dot runs', () => {
  const src = web('school.js');
  assert.match(src, /!Array\.isArray\(pages\)\|\|!pages\.length\|\|pages\.length>8/);
  assert.match(src, /page\.runs\.length>2000/);
  assert.match(src, /'\.'\.repeat\(Math\.min\(1024,Math\.max\(0,Math\.floor\(word\)\)\)\)/);
  assert.match(src, /!\[x,y,width,size\]\.every\(Number\.isFinite\)/);
});

test('school tutor encodes attempt id and validates reply before clearing', () => {
  const src = web('school.js');
  assert.match(src, /api\('\/v1\/attempts\/'\+encodeURIComponent\(attemptId\)\+'\/tutor'/);
  const validate = src.indexOf("typeof reply.reply !== 'string'");
  const clear = src.indexOf("input.value = '';", validate);
  assert.ok(validate >= 0 && clear > validate);
});

test('school rows/question/list degrade on malformed payloads', () => {
  const src = web('school.js');
  assert.match(src, /rows=\(Array\.isArray\(rows\)\?rows:\[\]\)\.filter\(row=>row&&typeof row==='object'&&row\.id!=null\);/);
  assert.match(src, /if \(!q \|\| typeof q !== 'object' \|\| q\.id !== id\)/);
  assert.match(src, /all\.push\(\.\.\.page\.items\.slice\(0,Math\.max\(0,10000-all\.length\)\)\);/);
  assert.match(src, /if \(!el\('viewer'\)\.open\) el\('viewer'\)\.showModal\(\);/);
  assert.match(src, /typeof saved\?\.attempt_id==='string'&&saved\.attempt_id\|\|Number\.isInteger\(saved\?\.attempt_id\)/);
});

test('catalog validates detail and mapping revisions before mutating', () => {
  const src = web('school-catalog.js');
  const validate = src.indexOf("throw Error('Malformed question detail')");
  const selected = src.indexOf('selected = q.id;', validate);
  assert.ok(validate >= 0 && selected > validate);
  assert.equal((src.match(/Number\.isInteger\(saved\.revision\)/g) || []).length, 2);
  assert.match(src, /message\('This mapping has changed\. Reload before editing\.'\);\n          return;/);
  assert.match(src, /count\(stats\?\.paired_papers\)/);
});

test('knowledge mining and coverage degrade on malformed payloads', () => {
  const src = web('knowledge.js');
  assert.match(src, /coverage:\{published:count\(data\.coverage\.published\)/);
  assert.match(src, /rows=\(Array\.isArray\(rows\)\?rows:\[\]\)\.filter/);
  assert.match(src, /if\(!d\|\|typeof d!=='object'\|\|!Array\.isArray\(d\.candidates\)\)throw Error\('Scan unavailable\./);
  assert.match(src, /d\.candidates\.filter\(c=>c&&typeof c==='object'\)/);
  assert.match(src, /if\(!x\|\|typeof x!=='object'\)throw Error\('Staging unavailable\./);
  assert.match(src, /candidates\.find\(x=>String\(x\.id\)===a\.value\)/);
});

test('diagram preview clamps coordinates; worked example is bounded', () => {
  const makeNode = (tag) => ({
    tag, children: [], textContent: '', className: '', attrs: {}, hidden: false,
    setAttribute(k, v) { this.attrs[k] = v; },
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = kids; },
    focus() {},
  });
  const el = (tag, text) => { const n = makeNode(tag); n.textContent = text ?? ''; return n; };
  const ctx = {
    document: {
      createElementNS: (ns, tag) => makeNode(tag),
      activeElement: makeNode('body'), body: makeNode('body'),
    },
    el, add: (parent, ...kids) => { parent.append(...kids); return parent; },
    field: () => [makeNode('label'), makeNode('textarea')],
    choiceField: () => [makeNode('label'), makeNode('select')],
    action: () => makeNode('button'),
    matchMedia: () => ({ matches: true }),
    console,
  };
  vm.runInNewContext(web('editors.js'), ctx);
  const canvas = ctx.diagramPreview(
    { nodes: [{ id: 1, type: 'PC', label: '', x: 99, y: -5 }], edges: [] }, false);
  const rect = canvas.children.find(n => n.tag === 'rect');
  assert.equal(rect.attrs.x, 40 + 520 - 34);
  assert.equal(rect.attrs.y, 30 - 16);
  const short = ctx.workedExamplePanel({
    title: 'x', steps: ['only'], bits: ['1'], place_values: [1], contributions: [1], result: 1,
  });
  assert.equal(short.textContent, 'No worked example available.');
  const huge = ctx.workedExamplePanel({
    title: 'x', steps: ['a', 'b', 'c'],
    bits: Array(5000).fill('1'), place_values: Array(5000).fill(1),
    contributions: Array(5000).fill(1), result: 1,
  });
  assert.equal(huge.textContent, 'No worked example available.');
  const good = ctx.workedExamplePanel({
    title: 'Example', steps: ['a', 'b', 'c'], bits: ['1', '0'],
    place_values: [2, 1], contributions: [2, 0], result: 2,
  });
  assert.notEqual(good.textContent, 'No worked example available.');
});

test('pilot session degrades when account fields are malformed', () => {
  const src = web('pilot.js');
  assert.match(src, /const authed=session\?\.authenticated===true;/);
  assert.match(src, /typeof a\.username==='string'&&a\.username/);
  assert.doesNotMatch(src, /session\.account\.username/);
});

test('review drafts and due queue stay bounded without spread overflow', () => {
  assert.match(web('workspace.js'),
    /while\(teacherReviewDrafts\.size>200\)teacherReviewDrafts\.delete\(teacherReviewDrafts\.keys\(\)\.next\(\)\.value\);/);
  const src = ui('due-queue.js');
  assert.doesNotMatch(src, /Math\.min\(\.\.\.deferred/);
  const ctx = { window: {}, console };
  vm.runInNewContext(src, ctx);
  const items = Array.from({ length: 5 }, (_, i) =>
    ({ kind: 'card', due: 19990, skill: 'same', id: i }));
  const plan = ctx.window.DueQueue.plan(items, 20000);
  assert.equal(plan.today.length, 1);
  assert.equal(plan.deferredCount, 4);
  assert.equal(plan.nextOn, 20001);
});

test('live and school voice validate start/ticket replies', () => {
  const live = web('live.js');
  assert.match(live, /typeof r\?\.session\?\.id==='string'&&r\.session\.id/);
  assert.match(live, /typeof r\?\.transport\?\.sdp!=='string'\|\|!r\.transport\.sdp/);
  assert.match(live, /if\(!this\.ready&&!this\.closed\)this\.timer=setTimeout/);
  const voice = web('school-voice.js');
  assert.match(voice, /value\?\.protocol !== 'cs\.voice\.v2' \|\| typeof value\.ticket !== 'string'/);
  assert.match(voice, /try \{ call\.socket\.send\('stop'\); \} catch \{ return finish\(call, 'Call ended locally\.'\); \}/);
  assert.match(web('school.js'), /voiceTicketPending/);
});
