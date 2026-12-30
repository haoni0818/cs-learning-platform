'use strict';

// Patrol 2026-12-31 02:55 (JS): practice-sets whole-group focus landing,
// community per-post action lock and pager focus, IME composition Enter in
// answer forms, focus-loss cluster (submit, materials pager, flag review,
// chapter-run reload, teacher catalog, timed paper start, image zoom,
// revision mark-reviewed, daily reload/reconnect) and display guards
// (review 0/0, exam-badges date/percent, study-map dates, study-plan
// next_on/progress, chapter-run/paper-drill counts, community rating,
// revision percent text, timed-paper facts).
// No rule, privacy or switch changes; collection stays off by default.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');

const ui = name => readFileSync(path.join(__dirname, '../web/school-ui/', name), 'utf8');
const web = name => readFileSync(path.join(__dirname, '../web/', name), 'utf8');

test('practice-sets disappearing under focus lands on the next control', () => {
  const src = ui('practice-sets.js');
  assert.match(src, /function landFocus\(\)\{/);
  assert.match(src, /Node\.DOCUMENT_POSITION_FOLLOWING/);
  assert.match(src, /if\(home\.hidden\)\{if\(stranded\)landFocus\(\);return;\}/);
  assert.match(src, /if\(stranded&&home\.hidden\)landFocus\(\);/);
});

test('community locks one in-flight action per post, redraws included', () => {
  const src = ui('community.js');
  assert.match(src, /const busyPosts=new Set\(\);/);
  assert.match(src, /if\(busyPosts\.has\(String\(item\.id\)\)\)return;\n    busyPosts\.add\(String\(item\.id\)\);/);
  assert.match(src, /if\(busyPosts\.has\(post\.dataset\.post\)\)/);
  assert.match(src, /busyPosts\.delete\(String\(item\.id\)\);/);
  assert.match(src, /post\.dataset\.post===String\(item\.id\)/);
  assert.match(src, /That post is still updating/);
});

test('community feed and thread pagers restore focus after redraw', () => {
  const src = ui('community.js');
  assert.match(src, /function change\(next,filter='',start=0,focusPager=null\)\{/);
  assert.match(src, /change\(view,kind,offset-size,'Previous'\)/);
  assert.match(src, /change\(view,kind,offset\+size,'Next'\)/);
  assert.match(src, /const pagerLabel=focused\.closest\?\.\('\.co-pager'\)/);
  assert.match(src, /if\(moved&&pagerLabel&&document\.activeElement===document\.body\)/);
});

test('IME composition Enter does not implicitly submit answer forms', () => {
  for (const name of ['quick-check.js', 'chapter-run.js', 'daily.js', 'recall.js',
                      'paper-drill.js', 'revision.js', 'practice-sets.js', 'materials.js']) {
    assert.match(ui(name),
      /form\.addEventListener\('keydown',e=>\{if\(e\.key==='Enter'&&\(e\.isComposing\|\|e\.keyCode===229\)\)e\.preventDefault\(\);\}\);/,
      name);
  }
});

test('answer submit success lands on feedback tab, failure returns to button', () => {
  const src = web('school.js');
  assert.match(src, /const hadFocus=\[origin,el\('answer'\)\]\.includes\(document\.activeElement\);/);
  assert.match(src, /submitted=true;/);
  assert.match(src, /const target=submitted&&!el\('history-section'\)\.hidden\?el\('feedback-tab'\):/);
});

test('image zoom boundary hands focus to the opposite zoom button', () => {
  const src = web('school.js');
  assert.match(src, /el\('zoom-in'\)\.disabled&&\[document\.body,el\('zoom-in'\)\]\.includes\(document\.activeElement\)/);
  assert.match(src, /el\('zoom-out'\)\.focus\(\{preventScroll:true\}\);/);
  assert.match(src, /el\('zoom-in'\)\.focus\(\{preventScroll:true\}\);/);
});

test('materials pager restores focus, failure lands on chapter filter', () => {
  const src = ui('materials.js');
  assert.match(src, /let pagerFocus=null;/);
  assert.match(src, /pagerFocus='prev';load\(\);/);
  assert.match(src, /pagerFocus='next';load\(\);/);
  assert.match(src, /if\(pagerFocus&&document\.activeElement===document\.body&&!pager\.hidden\)/);
  assert.match(src, /selector\.focus\(\{preventScroll:true\}\);/);
});

test('flag review failures return focus to Compare, Continue or Remove', () => {
  const src = ui('flag-review.js');
  assert.match(src, /if\(document\.activeElement===document\.body\)retry\.focus/);
  assert.match(src, /if\(document\.activeElement===document\.body\)cont\.focus/);
  assert.match(src, /if\(document\.activeElement===document\.body\)compare\.focus/);
  assert.match(src, /const removeBtn=buttons\.find\(b=>b\.textContent\.includes\('Remove'\)\);/);
});

test('chapter-run reload regains focus and entry counts are clamped', () => {
  const src = ui('chapter-run.js');
  assert.match(src, /const hadFocus=root\.contains\(document\.activeElement\);/);
  assert.match(src, /if\(hadFocus&&document\.activeElement===document\.body\)reload\.focus/);
  const clamp = eval('(' + src.match(/const clamp=\(v,max\)=>[^;]+;/)[0]
    .replace('const clamp=', '').replace(/;$/, '') + ')');
  assert.equal(clamp(99, 30), 30);
  assert.equal(clamp(-2, 4), 0);
  assert.equal(clamp('x', 4), 0);
  assert.equal(clamp(undefined, 6), 0);
  assert.equal(clamp(3.9, 4), 3);
});

test('teacher catalog pager, image and mapping controls restore focus', () => {
  const src = web('school-catalog.js');
  assert.match(src, /async function list\(at, originId = null\)/);
  assert.match(src, /list\(Math\.max\(0,offset-pageSize\),'bank-back'\)/);
  assert.match(src, /list\(offset\+pageSize,'bank-next'\)/);
  assert.equal((src.match(/if \(originId && document\.activeElement === document\.body\)/g) || []).length, 2);
  assert.match(src, /let mappingFocus = null;/);
  assert.match(src, /mappingFocus = 'bank-publish';/);
  assert.match(src, /mappingFocus = 'bank-reload-map';/);
});

test('timed paper start failure refocuses and facts never print undefined', () => {
  const src = ui('timed-paper.js');
  assert.match(src, /if\(start\.isConnected&&document\.activeElement===document\.body\)\s*\n\s*start\.focus/);
  assert.match(src, /num\(p\.minutes\)\?num\(p\.minutes\)\+' min':'— min'/);
  assert.match(src, /const answered=Number\.isFinite\(r\.answered\)\?Math\.min\(total,Math\.max\(0,Math\.trunc\(r\.answered\)\)\):0;/);
  assert.doesNotMatch(src, /r\.answered\+' of '\+r\.count/);
});

test('revision mark-reviewed and percent text use clamped values', () => {
  const src = ui('revision.js');
  assert.match(src, /const target=mark\.isConnected\?mark:rows\.querySelector\('\.rv-muted-btn:not\(\[disabled\]\)'\);/);
  assert.match(src, /node\(label,'span',percent\(u\?\.percent\)\+'%'\);/);
  assert.match(src, /node\(item,'span',percent\(c\.percent\)\+'%'\);/);
  assert.doesNotMatch(src, /\(u\?\.percent\|\|0\)\+'%'/);
});

test('daily reload and reconnect buttons regain focus', () => {
  const src = ui('daily.js');
  assert.match(src, /const hadFocus=!!home\?\.contains\(document\.activeElement\);/);
  assert.match(src, /home\.querySelector\('\.dy-go'\)\?\.focus/);
  assert.match(src, /if\(hadFocus&&document\.activeElement===document\.body\)reloadBtn\.focus/);
  assert.match(src, /if\(hadFocus&&document\.activeElement===document\.body\)reconnect\.focus/);
});

test('empty marking queue does not display 0 / 0', () => {
  assert.match(ui('review.js'),
    /el\('review-position'\)\.textContent = order\.length \? \(index\+1\)\+' \/ '\+order\.length : '';/);
});

test('exam-badges date rejects overflow and percent text is guarded', () => {
  const src = ui('exam-badges.js');
  const match = src.match(/const date=day=>\{[\s\S]*?\n  \};/);
  assert.ok(match, 'date helper found');
  const date = eval('(' + match[0].replace('const date=', '').replace(/;\s*$/, '') + ')');
  assert.equal(date('2026-02-31'), '—');
  assert.equal(date('not-a-date'), '—');
  assert.equal(date(null), '—');
  assert.equal(date('2026-02-28'), '2026.02.28');
  assert.match(src, /Below '\+percentOf\(d\)\+'%, start again\./);
});

test('study-map invalid due dates never read as Today or 02/31', () => {
  const src = ui('study-map.js');
  const helpers = src.match(/const realDay=d=>\{[\s\S]*?const until=d=>\{[\s\S]*?\n  \};/);
  assert.ok(helpers, 'date helpers found');
  const until = eval('(()=>{const data={day:"2026-12-31"};' + helpers[0] + 'return until;})()');
  assert.equal(until('2026-12-31'), 'Today');
  assert.equal(until('2027-01-01'), 'Tomorrow');
  assert.equal(until('2026-12-30'), 'Overdue');
  assert.equal(until('2026-02-31'), '—');
  assert.equal(until('garbage'), '—');
  assert.equal(until(null), '—');
});

test('study-plan next_on is validated and journey progress is clamped', () => {
  const src = ui('study-plan.js');
  assert.match(src, /const realDay=d=>\{/);
  assert.match(src, /realDay\(info\.next_on\)\?'Next review '\+info\.next_on\.slice\(5\)/);
  assert.doesNotMatch(src, /info\.next_on\?'Next review '/);
  assert.match(src, /const journeyTotal=j\?\(Array\.isArray\(j\.progress\)\?j\.progress:\[\]\)/);
  assert.doesNotMatch(src, /j\.progress\.reduce/);
});

test('paper-drill tallies clamp malformed counts', () => {
  const src = ui('paper-drill.js');
  const tally = eval('(' + src.match(/const tally=\(done,total\)=>\{[\s\S]*?\n  \};/)[0]
    .replace('const tally=', '').replace(/;\s*$/, '') + ')');
  assert.deepEqual(tally(undefined, 10), [0, 10]);
  assert.deepEqual(tally(-1, 10), [0, 10]);
  assert.deepEqual(tally(15, 10), [10, 10]);
  assert.deepEqual(tally(3, undefined), [0, 0]);
  assert.deepEqual(tally({}, {}), [0, 0]);
  assert.match(src, /tally\(lead\.passed,lead\.total\)\.join\(' \/ '\)/);
  assert.match(src, /tally\(g\.passed,g\.total\)\.join\(' \/ '\)/);
});

test('community rating summary rejects out-of-range averages and counts', () => {
  const src = ui('community.js');
  assert.match(src, /Number\.isInteger\(count\)&&count>0&&Number\.isFinite\(average\)&&average>=0&&average<=5/);
});
