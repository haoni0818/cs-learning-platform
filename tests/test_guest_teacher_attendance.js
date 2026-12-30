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

// Read the actual teacher feeds with a screen showing Friday's two goals
// while the corresponding weekly write has yet to arrive.
async function dashboard(){
  const code=learner().code,teacher='CS-'+'F'.repeat(8),course='g12',calls=[];
  const state={now:Date.parse('2027-01-01T15:59:00Z'),receipt:false,failed:null};
  class Clock extends Date{static now(){return state.now;}}
  const str=stringValue=>({stringValue}),num=n=>({integerValue:String(n)});
  const fetch=async(url,options)=>{
    const response=data=>({ok:true,json:async()=>data});
    if(url.includes('signInWithPassword'))return response({localId:'fixture',idToken:'session'});
    const key=new URL(url).pathname.split('/').at(-1);
    assert.equal(options.method,'GET');
    if(key==='fixture')return response({fields:{role:str('teacher'),code:str(teacher)}});
    calls.push(key);
    if(key===state.failed)throw Error('Unavailable '+key);
    const days={};
    for(let i=0;i<(state.receipt?5:4);i++)days['d'+(week+i)]=num(week+i);
    const fields={members:{role:str('student'),code:str(code),course:str(course)},
      dailyStatus:{daily:num(week+4),card:num(week+4)},records:{days:{mapValue:{fields:days}}}}[key];
    assert.ok(fields);
    return response({documents:[{name:key+'/student',fields}]});
  };
  const window={};
  const context={window,fetch,Date:Clock,URL,location:new URL('https://test.invalid/'),AbortController,
    setTimeout,clearTimeout,sessionStorage:{removeItem(){}},document:{createElement:()=>({})}};
  for(const name of ['goal-week','teacher-metrics','teacher-attendance','cloud','reminder-audience'])
    vm.runInNewContext(require('node:fs').readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),context);
  await window.ClassCloud.teacherLogin(teacher,'fixture');
  return {window,state,calls,code,course,daily:()=>window.ClassCloud.readGoals({classOnly:true,dates:true}),
    weekly:()=>window.TeacherAttendance.read(course)};
}

test('two goals suppress reminders but only a receipt can finish the week',async()=>{
  const {window,state,calls,code,course,daily,weekly}=await dashboard();
  const [goals,attendance]=await Promise.all([daily(),weekly()]);
  assert.deepEqual(calls.sort(),['dailyStatus','members','records']);
  const row=attendance.byCode.get(code);
  assert.deepEqual([row.pending,row.doneToday,row.dates[4].kind,row.count,attendance.met],[true,false,'pending',4,0]);
  const cells=[];
  window.TeacherAttendance.compact({append:el=>cells.push(el)},row);
  assert.deepEqual(cells.map(x=>x.textContent),['4 / 5','Check-in pending']);
  const audience=window.ReminderAudience.daily({today:week+4,course,codes:[code],goals,attendance});
  assert.deepEqual([audience.status,audience.eligible.length,audience.unknown.length],['ready',0,0]);
  const earlier=[{code,course,daily:true,card:false}];
  const old=window.ReminderAudience.daily({today:week+4,course,codes:[code],goals:earlier,attendance});
  assert.deepEqual([old.status,old.eligible.length,old.unknown.length],['ready',0,0]);
  state.now+=120000;
  const next=(await weekly()).byCode.get(code);
  assert.deepEqual([next.pending,next.dates[4].kind,next.count],[false,'empty',4]);
  state.receipt=true;
  const confirmed=await weekly();
  assert.deepEqual([confirmed.rows[0].dates[4].kind,confirmed.rows[0].count,confirmed.met],['normal',5,1]);
});

test('a daily outage does not hide weekly records or turn a failed class read into an empty class',async()=>{
  const {state,calls,daily,weekly}=await dashboard();
  state.receipt=true;
  state.failed='dailyStatus';
  const [,register]=await Promise.all([assert.rejects(daily(),/Unavailable dailyStatus/),weekly()]);
  assert.deepEqual(calls.sort(),['dailyStatus','members','records']);
  assert.deepEqual([register.goalsUnavailable,register.rows[0].doneToday,register.met],[true,true,1]);
  for(const source of ['members','records']){
    state.failed=source;
    await assert.rejects(weekly(),new RegExp('Unavailable '+source));
  }
});
