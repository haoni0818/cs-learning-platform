'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const [a,b,c,d,e]=Array.from({length:5},(_,i)=>'CS-'+String(i+1).padStart(8,'0'));
const week=20815,today=week+5; // Saturday 2 January 2027 in Shanghai
const course='g11',codes=[a,b,c,d];
const day=(n,m=n)=>({day:week+n,kind:n===m?'normal':'makeup',completedDay:week+m});
const row=(code,days=[])=>({code,course,days});
const goals=codes.map(code=>({course,code,daily:false,card:false,dailyDay:null,cardDay:null}));
const attendance={week,today,startsAt:week,rows:[row(a),row(b),row(c),row(d)]};
const scope={course,codes,today,goals,attendance};
const report={course,year:2026,week:2,open:true,startsAt:'2026-12-28',due:'2027-01-02',
  byCode:{[a]:{submitted:false},[b]:{submitted:true},[c]:{submitted:null}}};
const plain=v=>JSON.parse(JSON.stringify(v));
function setup(){
  const window={};
  for(const name of ['goal-week','teacher-attendance','week-one-receipts','teacher-homework-series','reminder-audience'])
    vm.runInNewContext(readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),{window});
  return window;
}

test('holiday and zero-goal weeks skip daily reminders only, including on the free Sunday',()=>{
  const {TeacherAttendance:A,ReminderAudience:R}=setup();
  for(const day of [20853,20854,20856,20857,20862,20863,20866]){
    const week=A.monday(day);
    const firstTwo=[week,week+1].filter(d=>d<=day).map(d=>({day:d,kind:'normal',completedDay:d}));
    const input={...scope,today:day,codes:[a,b],attendance:{...attendance,today:day,week,rows:[row(a),row(b,firstTwo)]},
      reports:[{...report,due:new Date(day*86400000).toISOString().slice(0,10)}]};
    for(const register of [input.attendance,A.summary(input.attendance,course,week)]){
      const current={...input,attendance:register};
      const expected=day===20853?[a]:day===20866?[a,b]:[];
      assert.deepEqual(plain(R.daily(current).eligible),expected);
      const drafts=R.drafts(current);
      assert.deepEqual(Array.from(drafts.filter(r=>r.message.includes('#today')),r=>r.code),expected);
      assert.deepEqual(Array.from(drafts.filter(r=>r.message.includes('#homework')),r=>r.code),[a]);
    }
  }
});

test('a current receipt, equivalent goal reports and a week complete with make-ups all suppress a reminder',()=>{
  const {ReminderAudience:R,TeacherAttendance:A}=setup();
  const raw={...attendance,rows:[row(a),row(b,[day(5)]),row(c),
    row(d,[day(0,2),day(1,2),day(2),day(3),day(4)])]};
  const latest=goals.map(g=>g.code===c?{...g,daily:true,card:true,dailyDay:today,cardDay:today}:
    g.code===a?{...g,card:true,cardDay:today,steps:{day:today,answered:2,total:3}}:g);
  for(const register of [raw,A.summary(raw,course,week)]){
    const result=R.daily({...scope,attendance:register,goals:latest});
    assert.deepEqual(plain(result),{status:'ready',eligible:[a],unknown:[]});
  }
});

test('failed, conflicting, stale and pre-start check-ins do not imply absence',()=>{
  const R=setup().ReminderAudience;
  for(const entry of [{attendance:null},{goals:null},{today:today+1},
    {attendance:{...attendance,week:week-7}},{attendance:{...attendance,rows:[row(a,[day(0,2)])]}}]){
    const result=R.daily({...scope,...entry});
    assert.equal(result.status,'unavailable');
    assert.equal(result.eligible.length,0);
  }
  assert.equal(R.daily({...scope,attendance:{...attendance,startsAt:today+1}}).status,'not-started');
  const result=R.daily({...scope,goals:[goals[0],goals[0],{...goals[1],dailyDay:today},
    {...goals[2],course:'g12'},{...goals[3],preview:true}]});
  assert.deepEqual(plain(result),{status:'ready',eligible:[],unknown:codes});
});

test('an explicit active scope is mandatory, deduplicated and restricted to the selected class',()=>{
  const R=setup().ReminderAudience;
  for(const invalid of [{codes:[]},{codes:undefined},{codes:[a,'invalid']},{course:'all'}]){
    for(const fn of [R.daily,R.homework])
      assert.deepEqual(plain(fn({...scope,report,...invalid})),{status:'no-scope',eligible:[],unknown:[]});
  }
  assert.deepEqual(plain(R.daily({...scope,codes:[b,b,e]})),{status:'ready',eligible:[b],unknown:[e]});
  assert.equal(R.homework({...scope,report,course:'g12'}).status,'unavailable');
  assert.deepEqual(plain(R.homework({...scope,report})),{status:'ready',eligible:[a],unknown:[c,d]});
});

test('only open, verified assignments with valid Shanghai deadlines qualify',()=>{
  const R=setup().ReminderAudience;
  for(const [change,status] of [[{open:false},'closed'],[{due:'2027-01-01'},'expired'],
    [{due:'2027-01-05',startsAt:'2027-01-03'},'not-started'],[{due:''},'unavailable'],
    [{due:'2027-02-29'},'unavailable'],[{open:null},'unavailable'],[{unavailable:true},'unavailable']]){
    const result=R.homework({...scope,report:{...report,...change}});
    assert.equal(result.status,status);
    assert.equal(result.eligible.length,0);
  }
  assert.equal(R.homework({...scope,report,today:today+1}).status,'expired');
});

test('both original homework rosters and weekly reports count receipts, never grading state or later drafts',async()=>{
  const w=setup(),R=w.ReminderAudience;
  const trend=()=>[{code:a,version:0,draft:true},{code:b,version:2,draft:true}];
  const sheet={year:2026,week:2,title:'Practice',open:true,startsAt:report.startsAt,due:report.due,total:8,
    received:[{code:a,version:1,mark:null}],checksUnavailable:true};
  const weekly=()=>({scoreSeries:async()=>({codes:[a,b],weeks:[sheet]})});
  w.PaperTeacher=w.G12Teacher={trend};
  w.G12Week={items:[{id:'task',marks:8}]};
  w.ClassCloud={weekly,paperMaxima:{task:8}};
  for(const grade of ['g11','g12']){
    const [original,task]=await w.TeacherHomeworkSeries.load({course:grade});
    const args={course:grade,codes:[a,b],today:week+2};
    assert.equal(original.due,'2026-12-30');
    assert.deepEqual(plain(R.homework({...args,report:original}).eligible),[a]);
    const raw={...sheet,course:grade,codes:args.codes};
    assert.deepEqual(plain(R.homework({...args,report:raw}).eligible),[b]);
    assert.deepEqual(plain(R.homework({...args,report:task}).eligible),[b]);
    assert.equal(R.homework({...args,report:{...raw,codes:null}}).status,'unavailable');
    assert.equal(R.homework({...args,report:{...raw,received:[{code:a,version:0}]}}).status,'unavailable');
  }
  w.PaperTeacher.trend=()=>null;
  const [failed]=await w.TeacherHomeworkSeries.load({course});
  assert.equal(R.homework({...scope,today:week+2,report:failed}).status,'unavailable');
});

test('private Teams drafts combine both tasks once and never copy an identifier or a roster',()=>{
  const R=setup().ReminderAudience;
  const updated=goals.map(g=>g.code===a?g:{...g,card:true,daily:true,cardDay:today,dailyDay:today});
  const extra={...report,due:'2027-01-03',title:'Do not include',byCode:{[a]:{submitted:false},[b]:{submitted:false}}};
  const reports=[report,extra,report,{...extra,due:'2027-01-04',byCode:{[c]:{submitted:false}}}];
  const drafts=R.drafts({...scope,codes:[a,b,c,a,d],goals:updated,reports});
  assert.deepEqual(plain(drafts.map(x=>x.code)),[a,b]);
  const [both,homework]=drafts.map(x=>x.message);
  assert.equal(both.match(/#homework/g).length,1);
  assert.match(both,/#today/);
  assert.match(both,/Daily practice and one flashcard/);
  assert.match(both,/due today and tomorrow/);
  assert.doesNotMatch(homework,/#today/);
  assert.match(homework,/due tomorrow/);
  assert.doesNotMatch(both+homework,/CS-|Do not include|@/);
  const partial=[{...updated[0],daily:true,dailyDay:today},...updated.slice(1)];
  const [card]=R.drafts({...scope,goals:partial});
  assert.match(card.message,/one flashcard/);
  assert.doesNotMatch(card.message,/Daily/);
  const [round]=R.drafts({...scope,goals:[{...updated[0],card:true,cardDay:today},...updated.slice(1)]});
  assert.match(round.message,/Daily practice/);
  assert.doesNotMatch(round.message,/flashcard|Daily 3/);
  assert.deepEqual(plain(R.drafts({...scope,goals:updated,attendance:null,reports:[null,{...extra,course:'g12'}]})),[]);
  assert.deepEqual(plain(R.drafts({...scope,goals:updated,course:'g12',reports})),[]);
});

test('a teacher bundle without the G11 calendar keeps charts but excludes uncertain future work',async()=>{
  const w=setup();
  const sheet={year:2026,week:2,title:'Practice',open:true,due:'2027-01-07',total:8,received:[]};
  w.ClassCloud={weekly:()=>({scoreSeries:async()=>({codes,weeks:[sheet]})})};
  const read=async()=> (await w.TeacherHomeworkSeries.load({course}))[1];
  const task=await read();
  assert.equal(task.expected,codes.length);
  assert.equal(task.submitted,0);
  const audience=report=>w.ReminderAudience.homework({...scope,report});
  assert.deepEqual(plain(audience(task)),{status:'unavailable',eligible:[],unknown:codes});
  assert.equal(audience({...task,open:false}).status,'closed');
  assert.equal(audience({...task,due:'2027-01-01'}).status,'expired');
  w.G11Plan={weeks:[null,{title:sheet.title,due:sheet.due,start:today+2}],
    iso:n=>new Date(n*86400000).toISOString().slice(0,10)};
  assert.equal(audience(await read()).status,'not-started');
});
