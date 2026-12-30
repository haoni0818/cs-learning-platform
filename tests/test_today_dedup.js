'use strict';
// Aaron 2026-12-30: homepage repeated Daily three (main card, then goals
// rows again). Goals merge into the main card: one small status line,
// only the non-primary goal keeps a secondary row, completed goals a
// small link. No separate goals banner when the main card renders.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const guest=readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
const school=readFileSync(path.join(__dirname,'../web/school-ui/study-plan.js'),'utf8');

test('guest goals merge into the main card, no repeated primary row',()=>{
  assert.match(guest,/copy=add\(cardEl,'div','tt-goals'\)/);
  assert.match(guest,/tt-goals-status/);
  assert.match(guest,/GoalWeek\?\.consistency/);
  // A goal named by the card (primary or After that) is not listed again.
  assert.match(guest,/if\(inCard\(key\)&&!complete\)return null;/);
  assert.match(guest,/secondary\.some\(i=>i\.kind==='daily'\)/);
  assert.doesNotMatch(guest,/const row=button\(copy,'goal-row'/);
  // Completed goals keep View answers / Retry / View card reachable.
  assert.match(guest,/button\(row,'goal-link'/);
  assert.match(guest,/is-compact/);
});
test('school goals merge into the main card, no repeated primary row',()=>{
  assert.match(school,/panel=div\(cardEl,'tt-goals sp-goals-merged'\)/);
  assert.match(school,/tt-goals-status/);
  assert.match(school,/if\(inCard\(id\)&&!done\)return;/);
  assert.doesNotMatch(school,/button\(panel,'','sp-mission'/);
  assert.match(school,/sp-goal-action sp-goal-link/);
});
