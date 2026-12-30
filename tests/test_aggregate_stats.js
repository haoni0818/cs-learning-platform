'use strict';
// Phase 1 aggregate dashboard: four whole-class cards, small-sample
// suppression below 5, snapshot fallback while metrics collection is
// off, and graceful empty-data degradation. No per-student output.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/aggregate-stats.js'),'utf8'),{window});
const {compute,median,weekStart,MIN_SAMPLE}=window.AggregateStats;
const members=n=>Array.from({length:n},(_,i)=>({view:'s'+i,name:'Student '+i}));
const row=(view,state,last_on=null)=>({view,state,label:'Topic',due_on:'2026-12-28',last_on,stage:0});
const byKey=result=>Object.fromEntries(result.cards.map(c=>[c.key,c]));

test('weekly counters drive all four cards when present',()=>{
  const result=compute({day:'2026-12-30',members:members(20),queueRows:[],
    metrics:{enabled:true,weeks:[
      {week:'2026-W52',active_students:18,north_star_delayed_wins_per_active_student:0.1,
        correction_completion_rate:0.5,delayed_success_rate:0.4,backlog_median:3,
        counts:{correction_start:10,delayed_check_result:10}},
      {week:'2027-W01',active_students:16,north_star_delayed_wins_per_active_student:0.42,
        correction_completion_rate:0.75,delayed_success_rate:0.8,backlog_median:1.5,
        counts:{correction_start:12,delayed_check_result:20}}]}});
  const cards=byKey(result);
  assert.equal(result.week,'2027-W01');
  assert.deepEqual(Array.from(result.cards,c=>c.display),['0.42','75%','80%','1.5']);
  assert.ok(result.cards.every(c=>c.available&&!c.suppressed));
  assert.match(cards.northStar.source,/2027-W01/);
  assert.equal(cards.correction.sample,12);
});

test('snapshot fallback while collection is off; correction stays honest',()=>{
  // 2026-12-30 is a Wednesday; its Mon-Sun week starts 2026-12-28.
  const rows=[
    ...members(6).map((m,i)=>row(m.view,'passed','2026-12-29')),
    row('s6','passed','2026-12-20'),          // earlier week: not a win this week
    row('s7','failed'),row('s8','overdue'),row('s9','due'),
    row('s9','scheduled'),row('ghost','passed','2026-12-29'),row('s0','mystery')];
  const result=compute({day:'2026-12-30',members:members(10),queueRows:rows,
    metrics:{enabled:false,weeks:[]}});
  const cards=byKey(result);
  assert.equal(cards.northStar.display,'0.6');       // 6 wins / 10 engaged
  assert.equal(cards.northStar.source,'Verification snapshot');
  assert.equal(cards.delayedPass.display,'88%');     // 7 passed / 8 with a result
  assert.equal(cards.backlogMedian.display,'0');     // open counts: seven 0s, three 1s
  assert.equal(cards.correction.display,'—');
  assert.match(cards.correction.detail,/privacy review/);
  assert.equal(result.collectionEnabled,false);
  assert.equal(result.queueRows,11);                 // ghost + unknown state dropped
});

test('samples below five are suppressed and the value is dropped',()=>{
  const rows=[row('s0','passed','2026-12-29'),row('s1','passed','2026-12-29'),
    row('s2','failed'),row('s3','due')];
  const cards=byKey(compute({day:'2026-12-30',members:members(4),queueRows:rows,
    metrics:{enabled:false,weeks:[]}}));
  for(const key of ['northStar','delayedPass','backlogMedian']){
    assert.equal(cards[key].display,'Sample too small',key);
    assert.equal(cards[key].value,null,key);
    assert.equal(cards[key].suppressed,true,key);
  }
  assert.equal(MIN_SAMPLE,5);
  // Exactly five is shown.
  const five=byKey(compute({day:'2026-12-30',members:members(5),
    queueRows:members(5).map(m=>row(m.view,'passed','2026-12-29')),
    metrics:{enabled:false,weeks:[]}}));
  assert.equal(five.northStar.display,'1');
  assert.equal(five.delayedPass.display,'100%');
});

test('a small weekly sample is not circumvented by the snapshot',()=>{
  const cards=byKey(compute({day:'2026-12-30',members:members(10),
    queueRows:members(10).map(m=>row(m.view,'passed','2026-12-29')),
    metrics:{enabled:true,weeks:[{week:'2027-W01',active_students:4,
      north_star_delayed_wins_per_active_student:0.5,correction_completion_rate:1,
      delayed_success_rate:1,backlog_median:2,
      counts:{correction_start:3,delayed_check_result:4}}]}}));
  for(const card of Object.values(cards)){
    assert.equal(card.display,'Sample too small',card.key);
    assert.equal(card.value,null,card.key);
  }
});

test('empty and malformed inputs degrade to dashes, never throw',()=>{
  for(const input of [undefined,{},null,{members:null,queueRows:'x',metrics:42}]){
    const result=compute(input);
    assert.equal(result.cards.length,4);
    assert.ok(result.cards.every(c=>!c.available&&c.value===null));
  }
  const noDay=byKey(compute({members:members(9),
    queueRows:members(9).map(m=>row(m.view,'passed','2026-12-29'))}));
  assert.equal(noDay.northStar.display,'—');   // no anchor day, no invented week
  assert.equal(noDay.delayedPass.display,'100%');
});

test('median and weekStart helpers',()=>{
  assert.equal(median([]),null);
  assert.equal(median([3,1,2]),2);
  assert.equal(median([0,0,1,2]),0.5);
  assert.equal(weekStart('2026-12-30'),'2026-12-28');
  assert.equal(weekStart('2027-01-03'),'2026-12-28');  // Sunday, same week
  assert.equal(weekStart('2027-01-04'),'2027-01-04');  // Monday
  assert.equal(weekStart('2026-02-30'),null);
  assert.equal(weekStart(null),null);
});

test('backlog median counts the whole roster, zeros included',()=>{
  // Open per student: 3,2,1,0,0,0 -> median 0.5, not the median of the busy.
  const rows=[row('s0','failed'),row('s0','overdue'),row('s0','due'),
    row('s1','failed'),row('s1','due'),row('s2','due'),
    row('s3','scheduled'),row('s4','passed'),row('s5','passed')];
  const cards=byKey(compute({day:'2026-12-30',members:members(6),queueRows:rows}));
  assert.equal(cards.backlogMedian.display,'0.5');
  assert.equal(cards.backlogMedian.sample,6);
});
