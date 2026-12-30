'use strict';

// Patrol 2026-12-30 20:25 regressions (JS): full-width teacher search,
// missed-answer rewrite guard, invalid-date guards, empty/malformed
// relay/parts/daily/card-trail data, paper-filter fallback, mastery-map
// aria-expanded, invite close focus restore, quick-search focus ring,
// dead CSS removal.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');

const school = name => readFileSync(path.join(__dirname, '../web/school-ui/' + name), 'utf8');
const extract = (src, start, end) => {
  const i = src.indexOf(start); assert.ok(i >= 0, start);
  const j = src.indexOf(end, i); assert.ok(j > i, end);
  return src.slice(i, j + end.length);
};

test('teacher skill search folds full-width queries instead of matching everything', () => {
  const src = school('daily-brief.js');
  const words = eval(extract(src, 'function words(value){', '\n  }') + ';words');
  assert.deepEqual(words('ＦＩＦＯ'), ['fifo']);
  assert.deepEqual(words('ｃｈａｐｔｅｒ １'), ['chapter1']);
  assert.deepEqual(words('FIFO'), ['fifo']);
});

test('missed-answer guard folds rewrites the server would judge identically', () => {
  const src = school('chapter-run.js');
  const key = eval(extract(src, 'function retryKey(value,q){', '\n  }') + ';retryKey');
  for (const [format, a, b, unit_label] of [
    ['hex', 'FF', 'ff'], ['hex', 'FF', 'ＦＦ'], ['hex', '0xFF', 'ff'], ['hex', '0B', '０ｘ０ｂ'],
    ['binary', '00001010', '0b0000 1010'], ['letter', 'b', 'ｂ'], ['letter', 'B', 'Ｂ'],
    ['denary', '42', '+042'], ['denary', '42', '42.0'], ['denary', '-7', '−07'],
    ['denary', '0', '-0'], ['denary', '1,000', '1000'], ['denary', '1 000', '1000'],
    ['denary', '25', '＋０２５.０ ％', '%']
  ]) {
    const q = {format, unit_label};
    assert.equal(key(a, q), key(b, q), a + ' vs ' + b);
  }
  assert.notEqual(key('FF', {format:'hex'}), key('FE', {format:'hex'}));
  assert.notEqual(key('25%', {format:'denary'}), key('25', {format:'denary'}));
  assert.notEqual(key('²', {format:'denary'}), key('2', {format:'denary'}));
  assert.match(src, /retryKey\(answer\.value,q\)===missed/);
  assert.match(src, /missed=retryKey\(value,q\)/);
});

test('Chapter 1 keeps the correct letter case and the hexadecimal answer 0B available', () => {
  const src = school('chapter-run.js');
  const key = eval(extract(src, 'function retryKey(value,q){', '\n  }') + ';retryKey');
  assert.equal(key('0B', {format:'hex'}), '0B');
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    const q = {format:'letter'};
    assert.notEqual(key(letter.toUpperCase(), q), key(letter, q));
  }
});

test('progress date label survives missing or malformed next_on', () => {
  const src = school('progress.js');
  const calendar = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});
  const date = eval(extract(src, 'const date=d=>{', "};") + ';date');
  assert.equal(date(null), '—');
  assert.equal(date('2026-13-40'), '—');
  assert.equal(date('2026-12-30'), '30 Dec');
});

test('class relay guards empty topics, cardless lesson and unknown catalogue topic', () => {
  const src = school('class-relay.js');
  assert.match(src, /Array\.isArray\(lesson\?\.cards\)/); // 00:55: stronger guard
  assert.match(src, /topics\.length\?\['warm',topics\[pick%topics\.length\]\.topic\]:\['warm',null\]/);
  assert.match(src, /if\(topic\) \{ const b=button/);
  assert.match(src, /item\?\.label\|\|window\.CardStudio\.label\(x\.topic\)/);
  assert.match(src, /if\(item\?\.prompt\)/);
});

test('parts cards survive missing focus and zero max_marks', () => {
  const parts = school('parts.js');
  assert.match(parts, /\(typeof p\.focus==='string'\?p\.focus:''\)\.split/);
  assert.match(parts, /Math\.max\(1,a\.max_marks\)/);
  assert.match(parts, /Math\.min\(Math\.max\(0,p\.max_marks\|\|0\),16\)/);
  assert.match(school('study-map.js'), /\(p\.focus\|\|''\)\.split/);
});

test('daily card survives completed past the last step and missing stem', () => {
  const src = school('daily.js');
  assert.match(src, /const done=path\.finished\|\|!now;/);
  assert.match(src, /const stem=step\.stem\|\|step\.prompt\|\|'';/);
});

test('invite expiry and recall dates never print Invalid Date; close restores focus', () => {
  const accounts = school('accounts.js');
  assert.match(accounts, /Number\.isNaN\(expiry\.getTime\(\)\)\?'Expiry unavailable':/);
  assert.match(accounts, /panel\.remove\(\);trigger\?\.focus\(\{preventScroll:true\}\)/);
  assert.match(accounts, /invitation\(container,result,command\)/);
  assert.match(school('recall.js'), /if\(Number\.isNaN\(diff\)\)return '—';/);
});

test('card trail hero survives missing next track and unknown kind', () => {
  const src = school('card-trail.js');
  assert.match(src, /\|\|\{kind:'done',count:0,reason:''\}/);
  assert.match(src, /tags\[n\.kind\]\|\|'Next set'/);
  assert.match(src, /verbs\[n\.kind\]\|\|'Start'/);
  assert.match(src, /const next=!!preferred&&/);
});

test('paper filter section label fallback can actually trigger', () => {
  assert.match(school('paper-filter.js'),
    /label: s\.code \+ ' · ' \+ \(sectionName\(s\.code\) \|\| s\.name\)/);
});

test('mastery map chapter toggle exposes aria-expanded and aria-controls', () => {
  const src = school('mastery-map.js');
  assert.match(src, /label\?\.setAttribute\('aria-expanded','false'\)/);
  assert.match(src, /topics\.id='mm-topics-'\+entry\.chapter;/);
  assert.match(src, /label\?\.setAttribute\('aria-expanded','true'\);\n\s+label\?\.setAttribute\('aria-controls',topics\.id\);/);
});

test('quick search field shows a keyboard focus indicator', () => {
  assert.match(school('studio.css'), /\.quick-field:focus-within\{box-shadow:inset 0 -2px #0b6e4f\}/);
});

test('dead CSS selectors stay removed', () => {
  for (const [file, dead] of [['chapter-run.css', /\.cr-road\{/], ['community.css', /cs-wide/],
      ['creator.css', /cs-wide/], ['class-relay.css', /cs-wide/], ['peer-checkpoint.css', /cs-wide/],
      ['study-map.css', /sm-full|sm-english/], ['study-plan.css', /sp-passed/],
      ['studio.css', /\.bank-row/]])
    assert.doesNotMatch(school(file), dead, file);
});
