'use strict';

// Patrol 2026-12-31 09:55 (JS): prototype-key labels must not print
// native functions, reused dialogs must not throw on a second
// showModal, deeper malformed payloads degrade instead of blanking
// teacher/student screens, and counters stay bounded and finite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('app.js labels ignore prototype keys', () => {
  const app = read('web/app.js');
  assert.match(app, /Object\.hasOwn\(studyReasons,current\.reason\)\?studyReasons\[current\.reason\]:''/);
  assert.match(app, /Object\.hasOwn\(studyOutcomes,key\)\?studyOutcomes\[key\]:key/);
  assert.match(app, /Object\.hasOwn\(studyStops,key\)\?studyStops\[key\]:key/);
  assert.match(app, /Object\.hasOwn\(labels,a\.state\)\?labels\[a\.state\]:'Submitted'/);
  assert.match(app, /Object\.hasOwn\(practiceStates,cell\.state\)\?practiceStates\[cell\.state\]:'Not assessed'/);
  assert.match(read('web/workspace.js'),
    /Object\.hasOwn\(practiceStates,t\.state\)\?practiceStates\[t\.state\]/);
});

test('strategyPanel tolerates malformed payloads and bounds episodes', () => {
  const app = read('web/app.js');
  assert.match(app, /summaries:\(Array\.isArray\(data\.summaries\)\?data\.summaries:\[\]\)\.filter\(g=>g&&typeof g==='object'\)\.slice\(0,50\)/);
  assert.match(app, /episodes:\(Array\.isArray\(data\.episodes\)\?data\.episodes:\[\]\)\.filter\(e=>e&&typeof e==='object'&&e\.outcome&&typeof e\.outcome==='object'\)\.slice\(0,100\)/);
  assert.match(app, /Number\.isFinite\(s\.mean_gain\)\?\(s\.mean_gain\*100\)\.toFixed\(1\)/);
  assert.match(app, /!Number\.isFinite\(e\.outcome\.gain\)\?'':/);
  assert.match(app, /Math\.abs\(e\.started\)<8\.64e9\?new Date\(e\.started\*1000\)\.toLocaleString\(\):'Date unavailable'/);
});

test('reused community/insights dialogs guard showModal', () => {
  assert.match(read('web/school-ui/community.js'), /if\(!dialog\.open\)dialog\.showModal\(\);/);
  assert.match(read('web/school-ui/insights.js'), /if\(!dialog\.open\)dialog\.showModal\(\);dialog\.scrollTop=0;/);
});

test('community post labels ignore prototype kinds and statuses', () => {
  const src = read('web/school-ui/community.js');
  assert.match(src, /Object\.hasOwn\(kinds,item\.kind\)\?kinds\[item\.kind\]:'Post'/);
  assert.match(src, /Object\.hasOwn\(statuses,item\.status\)\?statuses\[item\.status\]:'Pending'/);
});

test('chapter-class validates deeper roster shape before committing', () => {
  const src = read('web/school-ui/chapter-class.js');
  assert.match(src, /m\.papers==null\|\|\(Array\.isArray\(m\.papers\)&&m\.papers\.every\(x=>x&&typeof x==='object'\)\)/);
  assert.match(src, /m\.checks==null\|\|\(Array\.isArray\(m\.checks\)&&m\.checks\.every\(x=>x&&typeof x==='object'\)\)/);
  assert.match(src, /Array\.isArray\(m\.networks\.needs\)/);
  assert.match(src, /!Array\.isArray\(report\.networks\.focus\)/);
  assert.match(src, /!Array\.isArray\(report\.networks\.units\)/);
  assert.match(src, /!\(Array\.isArray\(m\.checks\)\?m\.checks:\[\]\)\.some/);
});

test('chapter-class state/check labels fall back instead of printing undefined', () => {
  const src = read('web/school-ui/chapter-class.js');
  assert.match(src, /const stateName=state=>Object\.hasOwn\(states,state\)\?states\[state\]:states\.unseen;/);
  assert.match(src, /const checkName=status=>Object\.hasOwn\(checkNames,status\)\?checkNames\[status\]:checkNames\.pending;/);
  assert.match(src, /data\.skills\[\(p\.unit-1\)\*4\]\?\.topic/);
  assert.match(src, /data\.skills\[c\.index\]\?\.label/);
});

test('insights transfer validation rejects rows that would crash draw', () => {
  const src = read('web/school-ui/insights.js');
  assert.match(src, /t\.rows\.every\(r=>r&&typeof r==='object'&&/);
  assert.match(src, /r\.next_on==null\|\|typeof r\.next_on==='string'/);
  assert.match(src, /!r\.due\|\|!\['building','verified'\]\.includes\(r\.stage\)\|\|Array\.isArray\(r\.options\)/);
  assert.match(src, /String\(a\.name\?\?''\)\.localeCompare\(String\(b\.name\?\?''\)/);
});

test('school voice rejects an empty ticket from the opener too', () => {
  assert.match(read('web/school-voice.js'),
    /typeof message\.value\.ticket === 'string' && message\.value\.ticket/);
});

test('feedback check bounds options and normalises tries', () => {
  const src = read('web/school-ui/feedback-check.js');
  assert.match(src, /data\.options\.length>20/);
  assert.match(src, /const tries=Number\.isInteger\(data\.tries\)&&data\.tries>=0\?Math\.min\(3,data\.tries\):0;/);
  assert.match(src, /typeof data\.correct_answer==='string'\?data\.correct_answer:''/);
});

test('lesson path sanitises progress, unit, step and completed counts', () => {
  const src = read('web/school-ui/lesson-path.js');
  assert.match(src, /Math\.min\(cap,Math\.max\(0,Math\.trunc\(b\)\)\)/);
  assert.match(src, /Number\.isInteger\(j\.unit\)&&j\.unit>=1&&j\.unit<=last\?j\.unit:1/);
  assert.match(src, /Number\.isInteger\(j\.step\)&&j\.step>=0&&j\.step<100/);
  assert.match(src, /const doneToday=Number\.isInteger\(j\.completed_today\)&&j\.completed_today>0\?j\.completed_today:0;/);
});

test('class screen requires string lesson copy and bounds options', () => {
  const src = read('web/school-ui/class-screen.js');
  assert.match(src, /typeof lesson\?\.prompt!=='string'\|\|!lesson\.prompt\|\|typeof lesson\.solution!=='string'/);
  assert.match(src, /lesson\.options\.slice\(0,10\)/);
});

test('resubmit banner and compare guard malformed counts and items', () => {
  const src = read('web/school-ui/resubmit.js');
  assert.match(src, /if\(!Number\.isInteger\(count\)\|\|count<1\)return;/);
  assert.match(src, /count\+\(count===1\?' post':' posts'\)\+' to revise'/);
  assert.match(src, /!item\|\|typeof item!=='object'\|\|!item\.previous\|\|typeof item\.previous!=='object'/);
});

test('image actual-size never reports 0% before the scan loads', () => {
  assert.match(read('web/school.js'),
    /img\.naturalWidth>0\?img\.naturalWidth\/Math\.max\(area\.clientWidth,1\):1/);
});

test('peer checkpoint tolerates null payloads and bounds lists', () => {
  const src = read('web/school-ui/peer-checkpoint.js');
  assert.match(src, /Array\.isArray\(data\?\.topics\)\?data\.topics:\[\]/);
  assert.match(src, /\.slice\(0,100\)/);
  assert.match(src, /point\.parts\.slice\(0,20\)/);
});

test('attempt history bounds part-score rows', () => {
  assert.match(read('web/school-ui/attempt-history.js'),
    /!Array\.isArray\(points\)\|\|!points\.length\|\|points\.length>100/);
});
