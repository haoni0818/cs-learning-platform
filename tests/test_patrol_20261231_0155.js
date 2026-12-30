'use strict';

// Patrol 2026-12-31 01:55 (JS): focus-loss cluster (revision Continue,
// zoom boundaries, timed feedback, relay lesson, writer impact, paper
// filter, homework editor, navigation flags, insights, network/chapter
// run error recovery), overflow-date guards, and malformed-data guards.
// No rule, privacy or switch changes; collection stays off by default.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');

const ui = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');

test('revision correct answer moves focus to Continue', () => {
  assert.match(ui('revision.js'),
    /else if\(!next\.hidden&&document\.activeElement===document\.body\)next\.focus/);
});

test('zoom buttons hand focus over at the scale boundary', () => {
  assert.match(ui('timed-paper.js'),
    /document\.activeElement===document\.body&&\(down\.disabled\|\|up\.disabled\)\)fit\.focus/);
  assert.match(ui('paper-drill.js'),
    /\(minus\.disabled\?plus:minus\)\.focus\(\{preventScroll:true\}\)/);
});

test('overflow dates are rejected in remaining date helpers', () => {
  for (const name of ['peer-checkpoint.js', 'today-focus.js', 'recall.js',
                      'study-plan.js', 'daily.js']) {
    assert.match(ui(name), /toISOString\(\)\.slice\(0,10\)===|toISOString\(\)\.slice\(0,10\)!==/,
      name + ' must round-trip-check the date');
  }
  // The round-trip check itself: 2026-02-31 must not validate.
  const real = s => {
    const d = new Date(s + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  };
  assert.equal(real('2026-02-31'), false);
  assert.equal(real('2026-02-28'), true);
});

test('timed-feedback failure focuses Check status / fallback choice', () => {
  const src = ui('timed-feedback.js');
  assert.match(src, /const hadFocus=!!mode&&v\.body\.contains\(document\.activeElement\)/);
  assert.match(src, /const check=button\(v\.status,'Check status',refresh\);\s*\n\s*if\(hadFocus&&document\.activeElement===document\.body\)check\.focus/);
  assert.match(src, /v\.body\.querySelector\('button:not\(\[disabled\]\)'\)\?\.focus/);
});

test('relay-lesson publish and reload failures return focus', () => {
  const src = ui('relay-lesson.js');
  assert.match(src, /const wasFocused=form\.contains\(document\.activeElement\)/);
  assert.match(src, /!wasFocused\.disabled&&!wasFocused\.hidden\)wasFocused\.focus/);
  assert.match(src, /reload\.disabled=false;\s*\n\s*if\(document\.activeElement===document\.body&&reload\.isConnected\)reload\.focus/);
});

test('writer-impact poll failure keeps focus on the panel', () => {
  assert.match(ui('writer-impact.js'),
    /if\(keep\?\.focus&&document\.activeElement===document\.body\)\{\s*\n\s*host\.tabIndex=-1;host\.focus/);
});

test('paper-filter View question returns focus after load or failure', () => {
  const src = ui('paper-filter.js');
  assert.match(src, /const hadFocus=document\.activeElement===viewBtn;/);
  assert.equal((src.match(/hadFocus&&document\.activeElement===document\.body\)viewBtn\.focus/g) || []).length, 2);
});

test('homework-editor hiding the focused draft button moves focus to answer', () => {
  const src = ui('homework-editor.js');
  assert.match(src, /\['hw-retry','hw-load','hw-keep'\]\.includes\(document\.activeElement\?\.id\)/);
  assert.match(src, /if\(stranded\?\.hidden&&document\.activeElement===document\.body\)\s*\n\s*el\('answer'\)\.focus/);
});

test('navigation flag controls regain focus after saving', () => {
  const src = ui('navigation.js');
  assert.match(src, /let strandedFlag=null(,strandedNav=null)?;/);
  assert.match(src, /strandedFlag=document\.activeElement\.id;/);
  assert.match(src, /if\(target&&!target\.disabled&&!target\.hidden\)\{\s*\n\s*target\.focus\(\{preventScroll:true\}\);strandedFlag=null;/);
});

test('insights Show more and send failure keep focus', () => {
  const src = ui('insights.js');
  assert.match(src, /results\.querySelector\('\.ix-more'\)/);
  assert.match(src, /const wasFocused=dialog\.contains\(document\.activeElement\)/);
  assert.match(src, /wasFocused\.isConnected&&!wasFocused\.disabled\)wasFocused\.focus/);
});

test('network-run and chapter-run error recovery focuses the way back', () => {
  const nr = ui('network-run.js');
  assert.match(nr, /button\(fail,'cr-btn','Reload',\(\)=>load\(unit\),'refresh'\)\.focus/);
  assert.match(nr, /button\(foot,'cr-btn','View progress',\(\)=>load\(q\.unit\),'refresh'\)\.focus/);
  assert.match(nr, /if\(document\.activeElement===document\.body\)submit\.focus/);
  const cr = ui('chapter-run.js');
  assert.match(cr, /button\(foot,'cr-btn cr-sync','View progress',\(\)=>load\(q\.unit,'play'\),'refresh'\)\s*\n\s*\.focus/);
  assert.match(cr, /if\(e\.status===422\)pending=null;\s*\n\s*if\(document\.activeElement===document\.body\)\{answer\.focus/);
});

test('malformed data guards: daily path bound, papers, error text', () => {
  assert.match(ui('daily.js'), /v\.completed>=0&&v\.completed<=v\.steps\.length/);
  assert.match(ui('daily.js'), /e\.message\.includes\('object Object'\)\?\s*\n\s*'Daily three is unavailable/);
  const cc = ui('chapter-class.js');
  assert.match(cc, /\(Array\.isArray\(member\.papers\)\?member\.papers:\[\]\)\.filter/);
  assert.match(cc, /if\(m\.papers\?\.some\(p=>p\.unit===paperUnit\)\)/);
  assert.match(cc, /const hadFocus=body\.contains\(document\.activeElement\);\s*\n\s*paint\(\);/);
  const cd = ui('card-drafts.js');
  assert.equal((cd.match(/includes\('object Object'\)/g) || []).length, 2);
});
