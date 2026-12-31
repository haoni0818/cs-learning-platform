'use strict';

// Patrol 2026-12-31 02:25 (JS): focus-loss cluster (card drafts save/shelf
// refresh, community flashcard actions, attempt-history and navigation
// pagination boundaries, daily-brief Try again, peer-checkpoint, today
// focus, progress start, practice-sets restore, homework submission edit)
// and display guards (insights missing/overflow dates, lesson-path missing
// titles, card-trail chapters beyond the title table).
// No rule, privacy or switch changes; collection stays off by default.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');

const ui = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');

test('card-drafts save returns focus and shelf refresh restores draft button', () => {
  const src = ui('card-drafts.js');
  assert.match(src, /slot\.dataset\.draft=d\.id;/);
  assert.match(src, /const focusOrigin=form\.contains\(document\.activeElement\)\?document\.activeElement:null;/);
  assert.match(src, /const target=\[focusOrigin,copy,submit,title\]\.find\(n=>n\.isConnected&&!n\.disabled&&!n\.hidden\);/);
  const community = ui('community.js');
  assert.match(community, /const draftKey=draftFocus&&pane\.contains\(draftFocus\)\?/);
  assert.match(community, /pane\.querySelector\('\.df-resume,\.cs-search input'\)/);
});

test('community flashcard helpful/save/rating failures return focus', () => {
  const src = ui('community.js');
  assert.match(src, /const hadFocus=document\.activeElement===helpful;/);
  assert.match(src, /helpful\.focus\(\{preventScroll:true\}\);/);
  assert.match(src, /const hadFocus=document\.activeElement===save;/);
  assert.match(src, /save\.focus\(\{preventScroll:true\}\);/);
  assert.match(src, /const origin=actions\.contains\(document\.activeElement\)\?document\.activeElement:null;/);
  assert.match(src, /origin\.isConnected&&!origin\.disabled\)\s*\n\s*origin\.focus/);
});

test('attempt-history pagination boundary hands focus to opposite pager', () => {
  const src = ui('attempt-history.js');
  assert.match(src, /const stranded=pageIds\.includes\(document\.activeElement\?\.id\)/);
  assert.match(src, /\['journal-older','journal-back','journal-new'\]:\['answer-older','answer-new'\]/);
  assert.match(src, /target\?\.focus\(\{preventScroll:true\}\);/);
});

test('daily-brief Try again buttons regain focus after another failure', () => {
  const src = ui('daily-brief.js');
  assert.match(src, /let request=0,retryFocus=false;/);
  assert.match(src, /if\(retryFocus\)\{retryFocus=false;retry\.focus\(\{preventScroll:true\}\);}/);
  assert.match(src, /const hadFocus=host\.contains\(document\.activeElement\);/);
  assert.match(src, /if\(hadFocus&&document\.activeElement===document\.body\)retry\.focus/);
});

test('peer-checkpoint feedback and start failures return focus', () => {
  const src = ui('peer-checkpoint.js');
  assert.equal((src.match(/const hadFocus=document\.activeElement===b;/g) || []).length, 2);
  assert.match(src, /\(note\.querySelector\('button'\)\|\|b\)\.focus\(\{preventScroll:true\}\);/);
  assert.match(src, /b\.getClientRects\(\)\.length&&!document\.querySelector\('dialog\[open\]'\)\)\s*\n\s*b\.focus/);
});

test('today-focus launch failure returns focus to the launch button', () => {
  const src = ui('today-focus.js');
  assert.match(src, /const hadFocus=document\.activeElement===b;/);
  assert.match(src, /modal\?modal\.open:!document\.querySelector\('dialog\[open\]'\)\)\)\s*\n\s*b\.focus/);
});

test('progress start failure returns focus to the start button', () => {
  const src = ui('progress.js');
  assert.match(src, /const hadFocus=document\.activeElement===b;/);
  assert.match(src, /hadFocus&&document\.activeElement===document\.body&&b\.isConnected&&visible\(\)\)\s*\n\s*b\.focus/);
});

test('practice-sets restore falls back when the restored row is disabled', () => {
  const src = ui('practice-sets.js');
  assert.match(src, /buttons\.find\(b=>b\.dataset\.task===restore&&!b\.disabled\)\|\|\s*\n\s*buttons\.find\(b=>!b\.disabled\);/);
});

test('navigation pagination boundaries hand focus over', () => {
  const src = ui('navigation.js');
  assert.match(src, /const stranded=\['catalog-prev','catalog-next'\]\.includes\(document\.activeElement\?\.id\);/);
  assert.match(src, /\(target\|\|el\('search-questions'\)\)\.focus\(\{preventScroll:true\}\);/);
  assert.match(src, /let strandedFlag=null,strandedNav=null;/);
  assert.match(src, /strandedNav=document\.activeElement\.id;/);
  assert.match(src, /if\(target\)\{target\.focus\(\{preventScroll:true\}\);strandedNav=null;}/);
});

test('homework submission edit failure returns focus to Save or Cancel', () => {
  const src = ui('homework-editor.js');
  assert.match(src, /const hadFocus=form\.contains\(document\.activeElement\);/);
  assert.match(src, /const target=\[live\.edit\.save,live\.edit\.cancel,live\.edit\.field\]/);
});

test('insights fmt renders missing and overflow dates as a dash, not 1 Jan', () => {
  const src = ui('insights.js');
  const match = src.match(/const fmt=iso=>\{[\s\S]*?\n  \};/);
  assert.ok(match, 'fmt helper found');
  const fmt = eval('(' + match[0].replace('const fmt=', '').replace(/;\s*$/, '') + ')');
  assert.equal(fmt(null), '—');
  assert.equal(fmt(undefined), '—');
  assert.equal(fmt(''), '—');
  assert.equal(fmt(0), '—');
  assert.equal(fmt('2026-02-31'), '—');
  assert.equal(fmt('2026-02-28'), '28 Feb');
  assert.equal(fmt('not-a-date'), '—');
});

test('lesson-path missing title, label and skill never print undefined', () => {
  const src = ui('lesson-path.js');
  assert.match(src, /const str=v=>typeof v==='string'&&v\.trim\(\)\?v:'';/);
  assert.match(src, /str\(item\.title\)\|\|\(correction\?'Paper practice':'Daily warm-up'\)/);
  assert.match(src, /str\(network\?j\.title:j\.topic\)\|\|'Next lesson'/);
  assert.match(src, /review&&!j\.finished&&headingTitle\?/);
  assert.doesNotMatch(src, /' · '\+\(network\?j\.title:j\.topic\)/);
});

test('card-trail chapters beyond the title table omit the undefined title', () => {
  assert.match(ui('navigation.js'), /chapterTitle:number=>Number\.isInteger\(number\)&&number>=1&&number<chapters\.length\?chapters\[number\]:''/);
  const src = ui('card-trail.js');
  assert.match(src, /const chapter=n=>\{const title=navigation\.chapterTitle\(n\);/);
  assert.match(src, /return 'Chapter '\+n\+\(title\?' · '\+title:''\);/);
  // The table covers chapters 1-20; 21+ must take the no-title branch.
  const chapters = ui('navigation.js').match(/const chapters = \[([\s\S]*?)\];/)[1];
  assert.equal((chapters.match(/'/g) || []).length / 2, 21);
});
