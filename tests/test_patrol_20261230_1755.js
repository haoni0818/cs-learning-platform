'use strict';

// Patrol 2026-12-30 17:55 regressions: leading-zero search (past papers,
// Ctrl-K, insights compose, study map), demo workspace search NFKC,
// notes reveal focus, damaged editor draft restore, Shanghai attempt
// stamps, weekly default week clamp, today-focus select, feedback hint
// guard, rating aria-pressed init, paper-card chapter label.

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');

const source = file => readFileSync(path.join(__dirname, file), 'utf8');
const guest = name => source('../deploy/vercel/' + name);
const school = name => source('../web/school-ui/' + name);

test('past papers search accepts leading zeros and section 13.01', () => {
  const papers = guest('past-papers.js');
  assert.match(papers, /replace\(\/\\b\(p\|q\|ch\)0\+\(\\d\+\)\\b\/g,'\$1\$2'\)/);
  assert.match(papers, /codes\.push\(code\.split\('\.'\)\.map\(Number\)\.join\('\.'\)\)/);
  const words = value => value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bch(?:apter)? +(\d+)/g, 'ch$1').replace(/\b(p|q|ch)0+(\d+)\b/g, '$1$2').trim();
  assert.equal(words('Q01'), 'q1');
  assert.equal(words('chapter 01'), 'ch1');
  assert.equal(words('P01'), 'p1');
  assert.equal('13.01'.split('.').map(Number).join('.'), '13.1');
});

test('Ctrl-K search normalises both sides and leading zeros', () => {
  const revision = school('revision.js');
  assert.match(revision, /const norm=s=>s\.normalize\('NFKC'\)\.toLowerCase\(\)/);
  assert.match(revision, /const line=norm\(\[q\.id/);
  const norm = s => s.normalize('NFKC').toLowerCase()
    .replace(/第\s*0*(\d+)\s*章/g, '第$1章')
    .replace(/\bch(?:apter)?\.?\s*0*(\d+)\b/g, 'chapter$1')
    .replace(/\bq0+(\d+)\b/g, 'q$1');
  const line = norm('9618_s25_11_q1 Chapter 1 第1章 Paper 1');
  for (const query of ['chapter 01', '第01章', 'q01', 'ch1']) {
    assert.ok(norm(query).split(/\s+/).every(w => line.includes(w)), query);
  }
});

test('insights compose search accepts q01', () => {
  const insights = school('insights.js');
  assert.match(insights, /raw\.replace\(\/\^\(\(\?:\(\?:9618_\)\?\[sw\]\\d\\d_\\d\\d_\)\?q\)0\+\(\\d\+\)\$\/,'\$1\$2'\)/);
  const term = 'q01'.replace(/^((?:(?:9618_)?[sw]\d\d_\d\d_)?q)0+(\d+)$/, '$1$2');
  assert.equal(term, 'q1');
  assert.ok('9618_s25_11_q1'.endsWith('_' + term));
});

test('demo workspace searches fold full-width and double spaces', () => {
  const workspace = source('../web/workspace.js');
  assert.equal((workspace.match(/normSearch\(/g) || []).length, 6); // 3 search pairs
  const normSearch = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  assert.ok(normSearch('Binary search').includes(normSearch('ｂｉｎａｒｙ  search')));
});

test('notes reveal moves focus to the answer instead of dropping it', () => {
  const notes = school('notes.js');
  assert.match(notes, /const focused=reveal\.ownerDocument\?\.activeElement===reveal;/);
  assert.match(notes, /const shown=add\(item,'p','tn-answer',answer\);\s+reveal\.remove\(\);\s+if\(focused\)\{\s+shown\.tabIndex=-1;shown\.focus\(\{preventScroll:true\}\);/);
});

test('damaged editor drafts are sanitised on restore', () => {
  const editors = source('../web/editors.js');
  assert.match(editors, /cfg\.node_types\.includes\(n\.type\)/);
  assert.match(editors, /Number\.isFinite\(n\.x\)&&Number\.isFinite\(n\.y\)/);
  assert.match(editors, /label:typeof n\.label==='string'\?n\.label\.slice\(0,40\):''/);
  assert.match(editors, /ids\.has\(e\[0\]\)&&ids\.has\(e\[1\]\)&&e\[0\]!==e\[1\]/);
  assert.match(editors, /a\.value=typeof d\.answer==='string'\?d\.answer:''/);
  assert.match(editors, /w\.value=typeof d\.structured\?\.working==='string'/);
});

test('attempt stamps use Shanghai time and hide invalid dates', () => {
  const schoolJs = source('../web/school.js');
  assert.match(schoolJs, /valid\?date\.toLocaleString\('en-GB',\{[^}]*timeZone:'Asia\/Shanghai'\}\):''/);
  const drafts = school('card-drafts.js');
  assert.match(drafts, /Number\.isNaN\(Date\.parse\(d\.updated_at\)\)\?'—':fmt\.format/);
});

test('weekly default week never exceeds 53 and follows the year', () => {
  const weekly = guest('weekly-teacher.js');
  assert.match(weekly, /const nextWeek=y=>String\(Math\.min\(53,1\+Math\.max\(1,/);
  assert.match(weekly, /year\.onchange=\(\)=>\{week\.value=nextWeek\(Number\(year\.value\)\);\};/);
  const nextWeek = (all, y) => String(Math.min(53, 1 + Math.max(1, ...all.filter(s => s.year === y).map(s => s.week))));
  assert.equal(nextWeek([{year: 2026, week: 53}], 2026), '53');
  assert.equal(nextWeek([{year: 2026, week: 53}], 2027), '2');
});

test('today focus select keeps the current topic even off-catalogue', () => {
  assert.match(school('today-focus.js'),
    /if\(!\[\.\.\.select\.options\]\.some\(o=>o\.value===t\.topic\)\)select\.add\(new Option\(label\(t\.topic\),t\.topic\)\);/);
});

test('feedback check never shows Hint undefined after re-choosing', () => {
  const feedback = school('feedback-check.js');
  assert.match(feedback, /data\.tries\?\(data\.hint\?'Hint · '\+data\.hint:'Try another answer\.'\):'';/);
  assert.doesNotMatch(feedback, /data\.tries\?'Hint · '\+data\.hint:'';/);
});

test('study map search accepts chapter 1, ch01 and double spaces', () => {
  const map = school('study-map.js');
  assert.ok(map.includes(".replace(/\\bch(?:apter)?\\.?\\s*0*(\\d+)\\b/g,'chapter $1')"));
  assert.match(map, /' chapter '\+row\.chapter\+' ch'\+row\.chapter/);
});

test('rating stars expose aria-pressed from the start', () => {
  const rating = guest('rating.js');
  assert.match(rating, /\n    select\(selected\);\n    return \{buttons,select,paint\};/);
  assert.doesNotMatch(rating, /if \(selected\) select\(selected\);/);
});

test('paper card chapter labels drop the leading zero, values keep it', () => {
  const shelf = guest('paper-card-shelf.js');
  assert.match(shelf, /'Ch\. '\+Number\(chapterOf\(card\)\)/);
  assert.match(shelf, /'Chapter '\+Number\(c\)\)\.value=c;/);
});
