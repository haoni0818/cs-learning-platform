'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../deploy/vercel/teacher-attendance.js'),'utf8');
const week=20815; // Mon 28 Dec 2026, Shanghai
const learner=(days=[],extra={})=>({course:'g11',code:'CS-AAAAAAAA',days,...extra});
const day=(target,done=target)=>({day:week+target,completedDay:week+done,kind:done===target?'normal':'makeup'});
const report=(rows,today=4)=>({week,today:week+today,startsAt:week,rows});
function client(overrides={},document){
  const window={TeacherMetrics:{today:()=>week+6},ClassCloud:overrides};
  vm.runInNewContext(source,{window,document});
  return window.TeacherAttendance;
}
const A=client();

function register(cloud={}){
  function node(tag){
    return {tag,children:[],dataset:{},isConnected:true,setAttribute(){},
      append(child){if(typeof child==='string')return;this.children.push(child);child.parent=this;},
      remove(){this.parent.children=this.parent.children.filter(n=>n!==this);},
      replaceChildren(){this.children=[];},
      all(){return [this,...this.children.flatMap(n=>n.all())];}
    };
  }
  const host=node('main'),view={};
  const api=client(cloud,{createElement:node,createElementNS:(_,tag)=>node(tag)});
  function mount(raw,code=null){
    host.replaceChildren();
    api.mount(host,{report:api.summary(raw,'g11',week),course:'g11',view,code});
  }
  return {mount,find:tag=>host.all().find(n=>n.tag===tag),
    texts:()=>host.all().map(n=>n.textContent).filter(Boolean)};
}

test('make-up filter keeps class totals and distinguishes open and conditional options',()=>{
  const {mount,find,texts}=register();
  const raw=report([learner([day(4)]),learner([],{code:'CS-BBBBBBBB'}),
    learner([day(2),day(3)],{code:'CS-CCCCCCCC'})]);
  mount(raw);
  const box=find('input');
  box.checked=true;
  box.onchange();
  assert.ok(texts().includes('0 / 3 reached 5 days'));
  assert.ok(texts().includes('Open · Wed, Thu'));
  assert.ok(texts().includes('After today’s goals · Wed, Thu'));
  assert.ok(!texts().includes('CS-CCCCCCCC'));
  mount(raw,'CS-CCCCCCCC');
  assert.equal(find('input'),undefined);
  assert.ok(texts().includes('CS-CCCCCCCC'));
  mount(report([raw.rows[2]]));
  assert.ok(texts().includes('No make-up options today.'));
  find('input').checked=false;
  find('input').onchange();
  assert.ok(texts().includes('CS-CCCCCCCC'));
});

test('refresh reloads the selected historical week after a late sync',async()=>{
  let reads=0;
  const {mount,find,texts}=register({readAttendance:async()=>({
    week:week-7,startsAt:week-7,today:week+4,
    rows:[learner(++reads===1?[]:[day(-7)])]
  })});
  const raw={...report([learner()]),startsAt:week-7};
  mount(raw);
  await find('button').onclick();
  assert.ok(texts().includes('0 on time'));
  mount(raw);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(find('input'),undefined);
  assert.ok(texts().includes('1 on time'));
  mount(report([learner()]));
  assert.ok(find('input'));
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
