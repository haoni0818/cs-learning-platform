'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=['goal-week','teacher-attendance'].map(name=>require('node:fs').readFileSync(
  require('node:path').join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8')).join('\n');
const week=20815; // Mon 28 Dec 2026, Shanghai
const learner=(days=[],extra={})=>({course:'g11',code:'CS-AAAAAAAA',days,...extra});
const day=(target,done=target)=>({day:week+target,completedDay:week+done,kind:done===target?'normal':'makeup'});
const report=(rows,today=4)=>({week,today:week+today,startsAt:week,rows});
function client(overrides={}){
  const window={TeacherMetrics:{today:()=>week+6},ClassCloud:overrides};
  vm.runInNewContext(source,{window,document:{createElement:()=>({})}});
  return window.TeacherAttendance;
}
const A=client();

test('historical targets follow the selected week, including voluntary activity with no goal',()=>{
  for(const [start,target] of [[20850,2],[20857,0],[20864,5]]){
    const rows=[learner([{day:start,kind:'makeup',completedDay:start+1},
      {day:start+1,kind:'normal',completedDay:start+1}]),learner([],{code:'CS-TESTBETA'})];
    const r=A.summary({rows,week:start,today:20873,startsAt:week},'g11',start);
    assert.deepEqual([r.target,r.met,r.makes],[target,target===0?null:target===2?1:0,1]);
    assert.deepEqual(Array.from(r.rows,x=>x.remaining),target?[target-2,target]:[null,null]);
    assert.deepEqual(Array.from(r.rows,x=>x.count),[2,0]);
    const cells=[];
    A.compact({append:el=>cells.push(el)},r.rows[0]);
    assert.equal(cells[0].textContent,target?'2 / '+target:'2 recorded · No goal');
    assert.equal(cells[0].className,'td-'+(target===2?'done':'num'));
    assert.equal(cells[1].textContent,'1 made up');
  }
});

test('check-in history keeps the original day, completion day and real-day count separate',()=>{
  const r=report([learner([day(0),day(1,3),day(2,3),day(3),day(4)]),
    learner([],{course:'g12'}),learner([],{preview:true})]);
  const before=JSON.stringify(r);
  const result=A.summary(r,'g11',week);
  const student=result.rows[0];
  assert.deepEqual([result.met,result.makes,result.rows.length],[1,2,1]);
  assert.deepEqual([student.count,student.remaining,student.onTime,student.madeUp,student.eligible.length],[5,0,3,2,0]);
  assert.deepEqual(Array.from(student.dates,d=>d.kind),['normal','makeup','makeup','normal','normal','future','future']);
  assert.equal(student.dates[1].completedDay,week+3);
  assert.equal(JSON.stringify(r),before);
});

test('a make-up can cover only yesterday or the preceding day within the tracking week',()=>{
  const current=days=>A.summary(report([learner(days)]),'g11',week).rows[0];
  const waiting=current([]);
  assert.deepEqual(Array.from(waiting.eligible),[week+2,week+3]);
  assert.equal(waiting.doneToday,false);
  assert.equal(current([day(4)]).doneToday,true);
  assert.deepEqual(Array.from(current([day(3,4),day(4)]).eligible),[week+2]);
  assert.equal(current([day(0,2),day(1,2),day(2),day(4)]).eligible.length,0);
  const partial=A.summary({...report([learner([])]),startsAt:week+3},'g11',week).rows[0];
  assert.deepEqual(Array.from(partial.dates,d=>d.kind),['inactive','inactive','inactive','empty','today','future','future']);
  assert.deepEqual(Array.from(partial.eligible),[week+3]);
  assert.equal(A.summary(report([learner([])],0),'g11',week).rows[0].eligible.length,0);
  assert.equal(A.summary(report([learner([])],7),'g11',week).rows[0].eligible.length,0);
  assert.equal(A.monday(week+6),week);
  assert.equal(A.monday(week+7),week+7);
});

test('ambiguous or inconsistent receipts cannot inflate attendance',()=>{
  for(const days of [
    [day(1),day(1)], [day(0,1)], [day(0,3),day(3)], [day(-1,1),day(1)],
    [day(2,3),day(3),day(1,3),day(0,1)], [day(5)], [day(0,2),day(1,2),day(2),day(3,4),day(4)]
  ])assert.throws(()=>A.summary(report([learner(days)]),'g11',week));
  assert.throws(()=>A.summary(report([learner([]),learner([])]),'g11',week));
  assert.throws(()=>A.summary(report([]),'g11',week+7));
});

test('class and historical reports use a single class-only read and propagate missing data',async()=>{
  const calls=[];
  const api=client({readAttendance:async args=>{calls.push(args);return report([learner([day(0)])]);}});
  const result=await api.read('g11');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)),[{course:'g11',week,classOnly:true}]);
  assert.equal(result.byCode.get('CS-AAAAAAAA').count,1);
  await assert.rejects(client({readAttendance:async()=>{throw Error('Unavailable');}}).read('g11'));
});
