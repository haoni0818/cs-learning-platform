'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
const source=name=>readFileSync(path.join(__dirname,'../web/school-ui/'+name+'.js'),'utf8');
vm.runInNewContext(source('aggregate-stats'),{window});
const {compute,median,weekStart,MIN_SAMPLE}=window.AggregateStats;
const day='2026-12-30';
const members=n=>Array.from({length:n},(_,i)=>({view:'view-'+i,name:'Private name '+i}));
const row=(i,state,last_on=day)=>({view:'view-'+i,state,last_on,label:'Private topic'});
const sample=(queueRows,extra={})=>compute({day,members:members(10),queueRows,...extra});
const byKey=result=>Object.fromEntries(result.cards.map(c=>[c.key,c]));
const hidden=c=>{
  assert.equal(c.display,'Sample too small',c.key);
  assert.equal(c.value,null,c.key);
  assert.equal(c.sample,null,c.key);
  assert.equal(c.suppressed,true,c.key);
};

test('Disabled, unscoped and teacher-only weeks never supply class results',()=>{
  const rows=members(5).map((_,i)=>row(i,'passed'));
  const totals={week:'2026-W52',active_students:15,correction_completion_rate:1,
    delayed_success_rate:0.7,north_star_delayed_wins_per_active_student:0.3,backlog_median:42,
    counts:{correction_start:10,delayed_check_result:50}};
  const teacher={week:'2027-W01',teacher_time:{overall:42}};
  const snapshot=sample(rows);
  for(const enabled of [false,true,undefined]){
    const metrics={enabled,weeks:[totals,teacher]};
    assert.deepEqual(sample(rows,{metrics}),snapshot);
    assert.deepEqual(sample(undefined,{metrics}),sample(undefined));
  }
  assert.doesNotMatch(source('insights'),/\/v1\/teacher\/metrics/);
  assert.deepEqual(Array.from(snapshot.cards,c=>c.display),['1','100%','0','0']);
  assert.doesNotMatch(JSON.stringify(snapshot),/Private|view-|2027-W01|teacher_time|correction/i);
});

test('A missing, invalid, failed or unrelated queue cannot masquerade as zero open checks',()=>{
  for(const result of [compute(),compute(null),sample(undefined),sample(''),sample(null),
    sample([row(99,'passed')]),sample([row(0,'unknown')]),sample([],{queueFailed:true})]){
    assert.equal(result.available,false);
    assert.equal(result.cards.length,4);
    assert.ok(result.cards.every(c=>c.display==='—'&&c.value===null&&!c.available));
  }
  const empty=sample([]);
  assert.ok(empty.available);
  assert.deepEqual(Array.from(empty.cards,c=>c.display),['—','—','0','0']);
  for(const c of sample([],{members:members(4)}).cards.slice(2))hidden(c);
});

test('Five checks from one person cannot clear a five-student floor',()=>{
  assert.equal(MIN_SAMPLE,5);
  for(const state of ['passed','failed']){
    const rows=[...Array(5).fill(row(0,state)),row(99,state)];
    for(const c of sample(rows).cards)hidden(c);
  }
  const duplicated=[...members(4),...members(4)];
  const cards=sample(duplicated.map((_,i)=>row(i%4,'failed')),{members:duplicated}).cards;
  for(const c of cards)hidden(c);
});

test('Small weekly and open groups stay hidden even when the overall class is large',()=>{
  const rows=[...members(5).map((_,i)=>row(i,'passed','2026-12-27')),row(5,'passed'),row(6,'due')];
  const cards=byKey(sample(rows));
  assert.equal(cards.delayedPass.display,'100%');
  hidden(cards.northStar);hidden(cards.openChecks);hidden(cards.backlogMedian);
  rows.push(...Array(7).fill(row(6,'overdue')));
  const next=byKey(sample(rows));
  hidden(next.openChecks);hidden(next.backlogMedian);
});

test('Snapshot counts check states and includes zeroes for the whole-class median',()=>{
  const rows=[...members(5).map((_,i)=>row(i,'failed')),row(0,'passed'),row(0,'passed'),
    row(7,'passed','2026-12-27'),row(1,'overdue'),row(2,'due'),row(3,'scheduled'),row(99,'due')];
  const cards=byKey(sample(rows));
  assert.equal(cards.northStar.display,'0.4');
  assert.equal(cards.delayedPass.display,'38%');
  assert.equal(cards.openChecks.display,'7');
  assert.equal(cards.backlogMedian.display,'0.5');
  const noDate=byKey(sample(rows,{day:null}));
  assert.equal(noDate.northStar.display,'—');
  assert.equal(noDate.delayedPass.display,'38%');
  assert.equal(byKey(sample([...rows,row(8,'passed','2026-12-31')])).northStar.display,'—');
});

test('median and weekStart helpers',()=>{
  assert.equal(median([]),null);
  assert.equal(median([3,1,2]),2);
  assert.equal(median([0,0,1,2]),0.5);
  assert.equal(weekStart('2026-12-30'),'2026-12-28');
  assert.equal(weekStart('2027-01-03'),'2026-12-28');
  assert.equal(weekStart('2027-01-04'),'2027-01-04');
  assert.equal(weekStart('2026-02-30'),null);
  assert.equal(weekStart(null),null);
});
