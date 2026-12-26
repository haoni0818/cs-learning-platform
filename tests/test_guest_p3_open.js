'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const source=name=>readFileSync(join(__dirname,'..',name),'utf8');
const ctx=vm.createContext({window:{P3Practice:{}}});
for(const n of ['p3-pairs','p3-insights','p3-open','p3-open-view'])vm.runInContext(source('deploy/vercel/'+n+'.js'),ctx);
const {P3Open:p,P3OpenView:view,P3Pairs:pairs}=ctx.window;
const task=p.tasks[0],visit='f'.repeat(24);
const plain=o=>JSON.parse(JSON.stringify(o));

test('the free responses exactly cover the 27 other pinned exercises and match the database allowlist',()=>{
  const ids=Object.keys(JSON.parse(source('scripts/p3_round_digests.json')));
  const rules=source('deploy/firebase/firestore.rules').split('match /p3OpenWork/')[1].split('allow create:')[0];
  assert.equal(p.tasks.length,27);
  assert.deepEqual(ids.filter(k=>k[0]==='d'&&!pairs.tasks.includes(k)),plain(p.tasks));
  assert.deepEqual(Object.keys(view.labels),plain(p.tasks));
  assert.deepEqual([...rules.matchAll(/'(d[0-9-]+_\d+)'/g)].map(m=>m[1]),plain(p.tasks));
});

test('idle time stops at 60 seconds and background time does not count even on repeated focus changes',()=>{
  let now=0;
  const c=p.clock(task,visit,()=>now,true);
  now=84000;c.act('write');
  now+=2200;c.act('pause');
  now+=190000;c.act('pause');
  now+=60000;c.act('resume');
  now+=2100;c.act('view');
  now+=8100;c.act('view');
  now+=3000;c.act('write');
  assert.deepEqual(plain(c.snapshot()),{task,visit,phase:'wroteFirst',seconds:75,before:64});
  now+=300000;
  assert.equal(c.snapshot().seconds,135);
  assert.equal(c.snapshot().before,64);
});

test('first reveal survives editing, opening the answer twice and long idle gaps',()=>{
  let now=0;
  const c=p.clock(task,visit,()=>now,false);
  now+=999999;c.act('resume');
  now+=1000;c.act('view');
  now+=2000;c.act('write');
  now+=2000;c.act('view');
  assert.deepEqual(plain(c.snapshot()),{task,visit,phase:'viewedFirst',seconds:5,before:1});
  for(let i=0;i<300;i++){now+=60000;c.act('active')}
  assert.equal(c.snapshot().seconds,14400);
  assert.equal(p.clean(c.snapshot()).before,1);
});

test('a summary never includes the text, typed code, client clock, or out-of-range values',()=>{
  const row={task,visit,phase:'wrote',seconds:42,before:42};
  assert.deepEqual(plain(p.clean({...row,answer:'PRIVATE',account:'PRIVATE',at:8})),row);
  for(const bad of [{visit:'no'},{task:pairs.tasks[0]},{phase:'guess'},{seconds:-1},{before:-1},{before:40},
    {before:43},{before:4.4},{seconds:14401},{seconds:4.2},{seconds:NaN},{phase:'viewed',before:43}]){
    assert.equal(p.clean({...row,...bad}),null);
  }
});

test('visits merge by student and problem with first-reveal order, median times and anonymous exports',()=>{
  const codes=['PRIVATE1','PRIVATE2','PRIVATE3'];
  const row=(i,phase,seconds,before=seconds,day=101,code=codes[0],key=task)=>({
    task:key,code,visit:i.toString(16).padStart(24,'0'),created:i,phase,seconds,before,day
  });
  const a=row(1,'viewed',40,10,80);
  const data={today:101,codes,rows:[row(3,'wrote',20),a,a,row(4,'wrote',60,60,100,codes[1]),
    row(6,'wroteFirst',80,10,101,codes[1],p.tasks[1]),row(5,'viewed',45,25,101,codes[1]),
    row(2,'open',20,20,101,codes[2])]};
  const s=view.summary(data);
  assert.deepEqual([s.opened,s.written,s.viewed,s.learners,s.time,s.before],[4,3,3,2,80,10]);
  assert.deepEqual(plain(s.counts),[0,2,1,0,1]);
  assert.equal(s.pairs.get(codes[0]+'/'+task).visits,2);
  assert.equal(s.pairs.get(codes[0]+'/'+task).before,10);
  assert.equal(s.pairs.get(codes[1]+'/'+task).before,85);
  const week=view.summary(data,7,task);
  assert.deepEqual([week.written,week.viewed,week.byTask.length,week.before,week.time],[2,1,1,53,63]);
  assert.equal(week.pairs.get(codes[0]+'/'+task).phase,'wrote');
  assert.doesNotMatch(view.csv(s,true),/PRIVATE|visit|d13-25_1/);
  assert.match(view.csv(week,false),/记录类型定义/);
  assert.equal(view.summary({...data,rows:[]}).time,null);
});
