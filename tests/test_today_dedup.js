'use strict';
// Aaron 2026-12-30: homepage repeated Daily three (main card, then goals
// rows again). Goals are compact progress status; the main card is the
// one action entry, completed goals keep a small secondary link.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const guest=readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
const school=readFileSync(path.join(__dirname,'../web/school-ui/study-plan.js'),'utf8');

test('guest goals rows are status, not duplicate action buttons',()=>{
  assert.match(guest,/const actionable=complete\|\|link\|\|!window\.TodayTask;/);
  assert.match(guest,/const row=add\(copy,'div','goal-row'/);
  assert.doesNotMatch(guest,/const row=button\(copy,'goal-row'/);
  // Completed goals keep View answers / Retry / View card reachable.
  assert.match(guest,/button\(row,'goal-link'/);
  assert.match(guest,/primary\?\.kind!=='daily'/);
  assert.match(guest,/primary\?\.id!=='goal-card'/);
});
test('school goals rows are status, not duplicate action buttons',()=>{
  assert.match(school,/if\(done\|\|!window\.TodayTask\|\|primary\?\.kind!==id\)\{/);
  assert.match(school,/const row=div\(panel,'sp-mission'\)/);
  assert.doesNotMatch(school,/button\(panel,'','sp-mission'/);
  assert.match(school,/sp-goal-action sp-goal-link/);
});
