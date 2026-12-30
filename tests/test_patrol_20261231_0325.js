'use strict';

// Patrol 2026-12-31 03:25 (JS): pilot login double-submit and IME, insights
// soft-poll failure keeping the loaded report/brief, shared action() focus
// restore, workspace pager boundary focus, review confirm focus, editors
// remove/worked-example focus, daily-history scroll boundary focus,
// knowledge lock covering text fields + scan/prepare locking + refresh and
// remove-misconception focus, study-session concurrent advance and stale
// refresh, attempt-history Retry focus, voice Start/Stop focus, strategy
// review serial saves, study-plan stamp focus, materials background poll
// overlap, IME guards for accounts/bank forms, chapter-run meter clamp,
// drawHistory missing-question guard, feedback-check retry focus.
// No rule, privacy or switch changes; collection stays off by default.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');

const ui = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');
const web = name => readFileSync(path.join(__dirname, '../web/', name), 'utf8');

test('pilot login cannot double-submit and restores focus on failure', () => {
  const src = web('pilot.js');
  assert.match(src, /let loginBusy=false;/);
  assert.match(src, /if\(loginBusy\)return;loginBusy=true;/);
  assert.match(src, /form\.elements\.password\.focus\(\{preventScroll:true\}\)/);
  assert.match(src, /form\.addEventListener\('keydown',e=>\{if\(e\.key==='Enter'&&\(e\.isComposing\|\|e\.keyCode===229\)\)e\.preventDefault\(\);\}\);/);
});

test('insights soft poll failure keeps the loaded report and brief', () => {
  const src = ui('insights.js');
  assert.match(src, /if\(soft&&report\)\{/);
  assert.match(src, /Refresh failed — showing the last loaded records\./);
  assert.match(src, /if\(briefSignature\)\{/);
  assert.match(src, /Refresh failed — showing the last loaded practice\./);
  assert.match(src, /const retry=btn\(body,'Retry'/);
  assert.match(src, /retry\.focus\(\{preventScroll:true\}\)/);
});

test('shared action button restores focus after failure or success', () => {
  const src = web('app.js');
  assert.match(src, /const hadFocus=document\.activeElement===b;b\.disabled=true;/);
  // 05:25 patrol: focus restore skips buttons kept disabled (stale).
  assert.match(src, /if\(hadFocus&&b\.isConnected&&document\.activeElement===document\.body&&!b\.disabled\)b\.focus\(\{preventScroll:true\}\);/);
});

test('workspace practice pager boundary hands focus to the opposite side', () => {
  const src = web('workspace.js');
  assert.match(src, /const stranded=\[prev,next,jump\]\.includes\(document\.activeElement\)/);
  assert.match(src, /const landing=\[stranded===next\?prev:next,jump\]\.find\(n=>!n\.disabled\);/);
});

test('review confirm lands focus on Publish after hiding the notice', () => {
  const src = ui('review.js');
  assert.match(src, /const hadFocus=notice\.contains\(document\.activeElement\);/);
  assert.match(src, /notice\.contains\(document\.activeElement\)\)\)button\.focus\(\{preventScroll:true\}\);/);
});

test('editors remove and worked-example last step keep focus in place', () => {
  const src = web('editors.js');
  assert.equal((src.match(/hadFocus=list\.contains\(document\.activeElement\)\|\|document\.activeElement===document\.body/g) || []).length, 2);
  assert.match(src, /button\.hidden=step===2;if\(button\.hidden&&\(document\.activeElement===document\.body\|\|document\.activeElement===button\)\)summary\.focus/);
  assert.match(src, /summary\.focus\(\{preventScroll:true\}\)/);
});

test('daily-history scroll boundary hands focus to the opposite button', () => {
  const src = ui('daily-history.js');
  assert.match(src, /const stranded=\[prev,next\]\.includes\(document\.activeElement\)/);
  assert.match(src, /stranded===prev\?next:prev/);
});

test('knowledge lock covers text fields and scan/prepare share the lock', () => {
  const src = web('knowledge.js');
  assert.match(src, /panel\.querySelectorAll\('button,select,input,textarea'\)\.forEach\(n=>\{n\.disabled=true;\}\);/);
  assert.match(src, /action\('Scan reviewed answers',lock\(async\(\)=>\{/);
  assert.match(src, /action\('Prepare local packet',lock\(async\(\)=>\{/);
  assert.match(src, /if\(hadFocus&&document\.activeElement===document\.body\)sel\.focus\(\{preventScroll:true\}\);/);
  assert.match(src, /const hadFocus=wrap\.contains\(document\.activeElement\)\|\|document\.activeElement===document\.body;entries\.splice/);
});

test('study-session advance is serial and stale refreshes are dropped', () => {
  const src = web('app.js');
  assert.match(src, /let advancing=false;/);
  assert.match(src, /if\(advancing\)throw Error\('Already updating this task\.'\);/);
  assert.match(src, /let studyGen=0;/);
  assert.match(src, /const gen=\+\+studyGen;/);
  assert.match(src, /if\(gen===studyGen&&panel===\$\('study-session'\)\)drawStudy/);
});

test('attempt-history load failure focuses Retry', () => {
  const src = ui('attempt-history.js');
  assert.match(src, /document\.activeElement\.hidden\)el\('answer-new'\)\.focus/);
});

test('voice controls hand focus between Start and Stop', () => {
  const src = web('app.js');
  assert.equal((src.match(/\(running\?stop:start\)\.focus\(\{preventScroll:true\}\)/g) || []).length, 2);
});

test('strategy review saves are serialised per panel', () => {
  const src = web('app.js');
  assert.match(src, /if\(p\.dataset\.saving\)throw Error\('Another strategy review is still saving\.'\);/);
  assert.match(src, /delete p\.dataset\.saving;/);
});

test('study-plan checkin redraw restores the focused day stamp', () => {
  const src = ui('study-plan.js');
  assert.match(src, /const focusedDay=attendance\.contains\(document\.activeElement\)\?/);
  assert.match(src, /button\.sp-stamp\[data-day="/);
});

test('materials background polls never overlap', () => {
  const src = ui('materials.js');
  assert.match(src, /let backgroundBusy=false;/);
  assert.match(src, /if\(background&&backgroundBusy\)return;/);
  assert.match(src, /if \(background\) backgroundBusy=false;/);
});

test('IME composition Enter does not submit accounts or bank forms', () => {
  assert.match(ui('accounts.js'),
    /form\.addEventListener\('keydown',e=>\{if\(e\.key==='Enter'&&\(e\.isComposing\|\|e\.keyCode===229\)\)e\.preventDefault\(\);\}\);/);
  const catalog = web('school-catalog.js');
  assert.match(catalog, /el\('bank-find'\)\.addEventListener\('keydown'/);
  assert.match(catalog, /el\('bank-map'\)\.addEventListener\('keydown'/);
});

test('chapter-run meter clamps malformed counts', () => {
  const src = ui('chapter-run.js');
  assert.match(src, /const max=Number\.isFinite\(total\)&&total>0\?total:1;/);
  assert.match(src, /const now=Number\.isFinite\(num\)\?Math\.min\(max,Math\.max\(0,num\)\):0;/);
  assert.match(src, /Math\.min\(1,Math\.max\(0,\(q\.step\+1\)\/Math\.max\(1,g\.count\|\|1\)\)\)/);
});

test('drawHistory survives an attempt whose question is missing', () => {
  const src = web('app.js');
  assert.match(src, /if\(a\.score!=null\)add\(p,el\('strong',q\?`\$\{a\.score\}\/\$\{q\.max_marks\} marks`:`\$\{a\.score\} marks`\)/);
});

test('feedback-check load failure focuses the retry summary', () => {
  const src = ui('feedback-check.js');
  assert.match(src, /const hadFocus=s\.box\.contains\(document\.activeElement\);/);
  assert.match(src, /if\(hadFocus&&document\.activeElement===document\.body\)retry\.focus\(\{preventScroll:true\}\);/);
});
