'use strict';

// Patrol 2026-12-31 08:55 (JS): chapter-run / network-run validate the
// deeper payload shape before replacing the screen, malformed check
// replies are not read as wrong answers, and recap rendering is bounded.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = name => fs.readFileSync(path.join(__dirname, '../web/', name), 'utf8');
const ui = name => web('school-ui/' + name);

test('chapter-run validates current/steps before replacing the screen', () => {
  const src = ui('chapter-run.js');
  const validate = src.indexOf('const cur=data.current;');
  const replace = src.indexOf('root.replaceChildren();', validate);
  assert.ok(validate >= 0 && replace > validate);
  assert.match(src, /cur\.unit>data\.units\.length/);
  assert.match(src, /typeof cur\.prompt!=='string'/);
  assert.match(src, /!data\.steps\.every\(x=>x&&typeof x==='object'\)/);
  assert.match(src, /data\.recommended>data\.units\.length/);
  assert.match(src, /data\.units\.length>20/);
});

test('chapter-run malformed check reply keeps pending for retry', () => {
  const src = ui('chapter-run.js');
  const validate = src.indexOf("typeof r.correct!=='boolean'");
  const apply = src.indexOf('attempt=r.tries;pending=null;');
  assert.ok(validate >= 0 && apply > validate);
  assert.match(src, /throw Error\('Check your connection and try again\.'\)/);
});

test('chapter-run info tolerates non-Error rejections', () => {
  const src = ui('chapter-run.js');
  assert.match(src, /const message=typeof e\?\.message==='string'\?e\.message:'';/);
});

test('chapter-run recap bounded and focus sort tolerates bad steps', () => {
  const src = ui('chapter-run.js');
  assert.match(src, /const steps=allSteps\.slice\(0,50\);/);
  assert.match(src, /data\.units\[b\.step\]\?\.mistakes/);
  assert.match(src, /!Number\.isFinite\(d\.last28\)/);
});

test('network-run validates payload before replacing the screen', () => {
  const src = ui('network-run.js');
  const validate = src.indexOf("throw Error('Chapter unavailable')");
  const replace = src.indexOf('pane.replaceChildren();', validate);
  assert.ok(validate >= 0 && replace > validate);
  assert.match(src, /d\.units\.length>20/);
  assert.match(src, /cur\.options\.length<2\|\|cur\.options\.length>6/);
  assert.match(src, /!cur\.options\.every\(o=>typeof o==='string'\)/);
  assert.match(src, /!d\.steps\.every\(x=>x&&typeof x==='object'\)/);
});

test('network-run malformed check reply keeps pending for retry', () => {
  const src = ui('network-run.js');
  const validate = src.indexOf("typeof r.correct!=='boolean'");
  const apply = src.indexOf('tries=r.tries;pending=null;');
  assert.ok(validate >= 0 && apply > validate);
  assert.match(src, /throw Error\('Malformed check reply'\)/);
});

test('network-run finish degrades malformed steps and bounds rows', () => {
  const src = ui('network-run.js');
  assert.match(src, /\.filter\(s=>s&&typeof s==='object'\)\.slice\(0,50\)/);
  assert.match(src, /Array\.isArray\(s\.options\)&&typeof s\.options\[s\.choice\]==='string'/);
});

test('homework draft version is the server 64-hex token', () => {
  const src = ui('homework-editor.js');
  assert.equal((src.match(/\^\[0-9a-f\]\{64\}\$/g) || []).length, 2);
  assert.doesNotMatch(src, /Number\.isInteger\(copy\.version\)/);
});

test('timed-paper compact save validates before accept poisons model', () => {
  const src = ui('timed-paper.js');
  const validate = src.indexOf('reply.id!==model.id');
  const accept = src.indexOf('accept(reply);return true;');
  assert.ok(validate >= 0 && accept > validate);
  assert.match(src, /reply\.item\?\.question_id!==body\.question_id/);
});

test('review publish requires a revision confirmation', () => {
  assert.match(ui('review.js'), /Number\.isInteger\(published\.revision\)&&published\.revision<1|!Number\.isInteger\(published\.revision\)\|\|published\.revision<1/);
});

test('attempt-history malformed synchronize keeps loaded history', () => {
  const src = ui('attempt-history.js');
  const validate = src.indexOf("throw Error('Malformed attempt history')");
  const assign = src.indexOf('recent=fresh.filter');
  assert.ok(validate >= 0 && assign > validate);
});

test('revision check reply and home payload cannot poison progress', () => {
  const src = ui('revision.js');
  assert.match(src, /typeof result\.correct!=='boolean'/);
  assert.match(src, /progress:info\.progress&&typeof info\.progress==='object'/);
  assert.match(src, /if\(data\.exercises\.length\)\s*\n\s*exercise\(/);
});

test('materials validates detail before clearing reader and compose id', () => {
  const src = ui('materials.js');
  const validate = src.indexOf("typeof row.title!=='string'");
  const clear = src.indexOf('reader.replaceChildren();', validate);
  assert.ok(validate >= 0 && clear > validate);
  assert.match(src, /result\.id==null/);
});

test('knowledge refresh keeps editor on malformed payload, mining rows filtered', () => {
  const src = web('knowledge.js');
  assert.match(src, /!Array\.isArray\(updated\.types\)\)throw Error\('Malformed knowledge'\)/);
  assert.match(src, /rows=\(Array\.isArray\(rows\)\?rows:\[\]\)\.filter/);
});

test('chapter-class deep-validates and rolls back a failed paint', () => {
  const src = ui('chapter-class.js');
  assert.match(src, /Array\.isArray\(m\.basics\)&&Array\.isArray\(m\.mixed\)/);
  assert.match(src, /i<report\.skills\.length/);
  assert.match(src, /data=previousData;last=previousLast;/);
});

test('insights validates tracking/send/compose/student snapshot', () => {
  const src = ui('insights.js');
  assert.match(src, /d\.tracking\.every\(t=>t&&typeof t==='object'&&Array\.isArray\(t\.rows\)\)/);
  assert.match(src, /sent\.id==null\|\|!Number\.isFinite\(sent\.count\)/);
  assert.match(src, /encodeURIComponent\(group\.id\)/);
  assert.match(src, /bank=catalog\.items\.filter/);
  assert.match(src, /throw Error\('Malformed homework list'\)/);
});

test('daily validPath rejects overflow dates and malformed steps', () => {
  const src = ui('daily.js');
  assert.match(src, /v\.steps\.length===3/);
  assert.match(src, /toISOString\(\)\.slice\(0,10\)===v\.day/);
  assert.match(src, /step\.options\.every\(o=>typeof o==='string'\)/);
});

test('study-plan validates combined/partial path and checkin week', () => {
  const src = ui('study-plan.js');
  assert.match(src, /Array\.isArray\(result\.value\.items\)&&Array\.isArray\(result\.value\.waiting\)/);
  assert.match(src, /Array\.isArray\(p\.value\.items\)/);
  assert.match(src, /d\.week\.every\(day=>day&&typeof day==='object'/);
});

test('community creator/readThread signatures commit only after render', () => {
  const src = ui('community.js');
  const clearSig = src.indexOf("last='';\n        pane.replaceChildren();");
  assert.ok(clearSig >= 0);
  const feedClear = src.indexOf('t.feed.replaceChildren();');
  const commit = src.indexOf('t.signature=signature;', feedClear);
  assert.ok(feedClear >= 0 && commit > feedClear);
  assert.match(src, /encodeURIComponent\(item\.draft_id\)/);
});

test('app draft save/submit validate revision before marking saved', () => {
  const src = web('app.js');
  assert.match(src, /!Number\.isInteger\(res\.revision\)\|\|res\.revision<0\)throw Error\('Save not confirmed'\)/);
  assert.match(src, /Number\.isInteger\(result\?\.draft_revision\)/);
});
