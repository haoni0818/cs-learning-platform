'use strict';

// Patrol 2026-12-31 09:25 (JS): app.js must not blank the whole screen
// when a follow-up request fails or payloads are malformed, reused
// dialogs must not throw on a second showModal, and long lists stay
// bounded.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('web/app.js');

test('render fetches learning plan before clearing the screen', () => {
  const fetchAt = app.indexOf("learning=await api('/api/learning-plan')");
  const clearAt = app.indexOf('content.replaceChildren()');
  assert.ok(fetchAt >= 0 && clearAt > fetchAt);
  assert.match(app, /if\(!data\.activity\|\|typeof data\.activity!=='object'\|\|Array\.isArray\(data\.activity\)\)data\.activity=null;/);
});

test('renderActivity normalises malformed activity questions', () => {
  assert.match(app, /a\.questions=\(Array\.isArray\(a\.questions\)\?a\.questions:\[\]\)\.filter\(q=>q&&typeof q==='object'\);/);
});

test('classOverview filters malformed types, roster, cells and plan rows', () => {
  assert.match(app, /data=data&&typeof data==='object'\?data:\{\};const p=el\('section',undefined,'panel'\);p\.append\(el\('h2','Class question-type map'\)/);
  assert.match(app, /filter\(t=>t&&typeof t==='object'\),roster=\(Array\.isArray\(data\?\.roster\)\?data\.roster:\[\]\)\.filter\(x=>typeof x==='string'\)/);
  assert.match(app, /Array\.isArray\(t\.students\)\?t\.students:\[\]\)\.filter\(c=>c&&typeof c==='object'\)/);
  assert.match(app, /plan\.diagnostic_candidates\.filter\(f=>f&&typeof f==='object'\)/);
  assert.match(app, /plan\.spaced_review_candidates\.filter\(f=>f&&typeof f==='object'\)/);
});

test('drawStudy guards session/current and bounds trace and focus options', () => {
  assert.match(app, /const session=data\.session&&typeof data\.session==='object'\?data\.session:null,current=data\.current&&typeof data\.current==='object'\?data\.current:null;/);
  assert.match(app, /for\(const step of data\.steps\.slice\(0,50\)\)/);
  assert.match(app, /learning\.types\.slice\(0,100\)\.map/);
});

test('drawPlan guards non-finite counters and out-of-range due dates', () => {
  assert.match(app, /Number\.isFinite\(g\.goal_streak_days\)\?g\.goal_streak_days:0/);
  assert.match(app, /Number\.isFinite\(data\.due_count\)\?data\.due_count:0/);
  assert.match(app, /Number\.isFinite\(data\.inventory_gaps\)&&data\.inventory_gaps>0/);
  assert.match(app, /Math\.abs\(t\.retention\.due_at\)<8\.64e12/);
});

test('drawHistory bounds rendered answers', () => {
  assert.match(app, /data\.attempts\.slice\(0,100\)/);
  assert.match(app, /Showing the latest 100 answers\./);
});

test('bindDraft validates saved draft shape, revision and help report', () => {
  assert.match(app, /if\(!saved\|\|typeof saved!=='object'\|\|Array\.isArray\(saved\)\)saved=null;/);
  assert.match(app, /Number\.isInteger\(saved\?\.revision\)&&saved\.revision>=0\?saved\.revision:0/);
  assert.match(app, /try\{ed\.restore\(saved\);\}catch\{\}/);
  assert.match(app, /\['unknown','none_reported','used_help'\]\.includes\(saved\.help_report\)/);
});

test('questionCard tolerates malformed attempts and activity questions', () => {
  assert.match(app, /\(Array\.isArray\(data\.attempts\)\?data\.attempts:\[\]\)\.find\(a=>a&&a\.question_id===q\.id\)/);
  assert.match(app, /\(Array\.isArray\(activity\?\.questions\)\?activity\.questions:\[\]\)\.find\(x=>x&&x\.question_id===q\.id\)/);
});

test('mountVoice filters malformed questions before building options', () => {
  assert.match(app, /questions=\(Array\.isArray\(questions\)\?questions:\[\]\)\.filter\(q=>q&&typeof q==='object'\);/);
});

test('teacher summary panels degrade on malformed payloads', () => {
  assert.match(app, /const sessions=data\.sessions&&typeof data\.sessions==='object'\?data\.sessions:\{\};/);
  assert.match(app, /Object\.entries\(r\.lanes&&typeof r\.lanes==='object'\?r\.lanes:\{\}\)/);
  assert.match(app, /Object\.values\(m\.rejected&&typeof m\.rejected==='object'\?m\.rejected:\{\}\)\.reduce\(\(a,b\)=>a\+\(Number\.isFinite\(b\)\?b:0\),0\)/);
  assert.match(app, /r\.memory=r\.memory&&typeof r\.memory==='object'\?r\.memory:\{\};/);
  assert.match(app, /\(Array\.isArray\(r\.notes\)\?r\.notes:\[\]\)\.slice\(0,50\)/);
});

test('tutor turns are bounded and string-checked', () => {
  assert.equal((app.match(/\.slice\(-100\)/g) || []).length, 2);
  assert.match(app, /typeof t\.question==='string'\?t\.question:''/);
});

test('refreshStudy only auto-advances with object session and current', () => {
  assert.match(app, /data\?\.ready_to_advance&&data\.current&&typeof data\.current==='object'&&data\.session&&typeof data\.session==='object'/);
});

test('reused dialogs guard showModal against double-open', () => {
  assert.match(read('deploy/vercel/student-login.js'), /if \(!panel\.open\) panel\.showModal\(\)/);
  assert.match(read('deploy/vercel/study.js'), /if\(!confirm\.open\)confirm\.showModal\(\)/);
  assert.match(read('web/school-ui/mobile-nav.js'), /if\(!sheet\.open\)sheet\.showModal\(\)/);
  assert.match(read('web/school-ui/revision.js'), /if\(!dialog\.open\)dialog\.showModal\(\);input\.focus\(\);populate\(\)/);
  assert.match(read('deploy/vercel/profiles.js'), /if\(!panel\.open\)panel\.showModal\(\)/);
});
