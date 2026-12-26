'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const file=name=>readFileSync(join(__dirname,'..',name),'utf8');
const context=vm.createContext({window:{}});
for(const name of ['p3-pairs','p3-insights']){
  vm.runInContext(file('deploy/vercel/'+name+'.js'),context);
}
const {P3Pairs:p,P3Insights:i}=context.window;
const plain=x=>JSON.parse(JSON.stringify(x));
const task='d15-70_1',another='d16-22_2';
const card=(key,last='known')=>({item:{key},last});
const linked=()=>[card('f15-79_1'),card('f15-66_1'),card('f15-46_1','again')];
const obs=(person=0,outcome='miss',rating='known',key=task,day=20813)=>({person,outcome,rating,task:key,day});
const data=rows=>({rows,today:20813,week:[{size:7,submitted:1},{size:4,submitted:2}]});

test('each report topic has a pinned task, a linked card and the same rules allowlist',()=>{
  const keys=Object.keys(JSON.parse(file('scripts/p3_round_digests.json')));
  const rules=file('deploy/firebase/firestore.rules').split('match /p3RoundChecks/')[1].split('allow create:')[0];
  assert.equal(p.tasks.length,28);
  assert.deepEqual(plain(p.tasks),Object.keys(i.topics));
  assert.deepEqual([...rules.matchAll(/'(d[0-9-]+_\d+)'/g)].map(m=>m[1]),plain(p.tasks));
  for(const key of p.tasks){
    assert.ok(keys.includes(key));
    assert.ok(keys.some(k=>k.startsWith('f')&&p.matches(key,k)),key);
    assert.ok(i.topics[key].every(x=>x.length>0));
  }
  assert.ok(p.matches('d16-22_1','f16-20_1'));
  assert.ok(!p.matches('d16-22_2','f16-20_1'));
});

test('only linked ratings shown before the new task determine the group',()=>{
  for(const [k,c,old] of [[task,[],false],[task,[card('f15-46_1')],false],
    [task,linked(),true],['d13-34_1',linked(),false],[task,[card('f15-79_1','self')],false]]){
    assert.equal(p.track(k,c,old),null);
  }
  const cards=linked(),first=p.track(task,cards,false);
  assert.equal(first.result(),null);
  cards[0].last='again';
  first.see('first');
  assert.deepEqual(plain(first.result()),{task,rating:'known',outcome:'first'});
  const next=p.track(task,cards,false);
  next.see('miss');
  assert.equal(next.result().rating,'again');
});

test('retries preserve the initial miss and corrections require no intervening solution',()=>{
  for(const [marks,want] of [
    [['miss','miss','corrected','again'],'fixed'],
    [['shown','corrected'],'help'],[['miss','shown','corrected'],'miss'],
    [['first','miss','corrected'],'first'],[['miss','again'],'miss']
  ]){
    const record=p.track(task,linked(),false);
    for(const m of marks)record.see(m);
    assert.deepEqual(plain(record.result()),{task,rating:'known',outcome:want});
  }
  const failed=p.track(task,linked(),false);
  failed.see('miss',false);failed.see('corrected');
  assert.equal(failed.result(),null);
});

test('first-check counts distinguish participants, linked tasks, help and corrections',()=>{
  const report=data([obs(),obs(),obs(1,'fixed'),obs(2,'help'),obs(3,'miss','again'),
    obs(0,'first','known',another,20807),obs(1,'first','again',another,20806)]);
  const s=i.summarise(report);
  assert.deepEqual(plain(s.total),{known:3,wrong:2,fixed:1,again:2,againWrong:1,help:1});
  assert.equal(s.shared,4);assert.equal(s.paired,3);
  assert.equal(s.list[0].task,task);
  assert.equal(i.dayLabel(s.today),'2026-12-26');
  const last=i.summarise(report,{days:7,unit:'16.1'});
  assert.equal(last.shared,1);assert.equal(last.total.known,1);assert.equal(last.total.again,0);
  assert.equal(i.dayLabel(last.start),'2026-12-20');
  const empty=i.summarise(report,{unit:'13.3'});
  assert.equal(empty.list.length,0);assert.equal(empty.paired,0);
  const assisted=i.summarise(data([obs(0,'help')]));
  assert.equal(assisted.shared,1);assert.equal(assisted.paired,0);
  assert.equal(assisted.total.known,0);
});

test('reject conflicting, out-of-range and missing observations instead of reporting misleading zeros',()=>{
  for(const rows of [[obs(),obs(0,'fixed')],[obs(4)],[obs(-1)],[obs(0,'invalid')],
    [obs(0,'first','self')],[{...obs(),day:20814}],[{...obs(),task:'unknown'}],null]){
    assert.throws(()=>i.summarise(data(rows)));
  }
  const broken=data([]);broken.week[1].submitted=5;
  assert.throws(()=>i.summarise(broken));
  assert.equal(i.summarise(data([])).total.wrong,0);
});

test('CSV contains the source, dates and counts but no participant identifiers or raw input',()=>{
  const s=i.summarise(data([{...obs(),uid:'private_uid',answer:'private_answer'},obs(1,'fixed')]),{days:7});
  const text=i.csv(s,true,'SIMULATED');
  assert.match(text,/"SIMULATED","2026-12-20","2026-12-26","15.2","K-map · one group","2","2","1","0","0","0"/);
  assert.doesNotMatch(text,/private|uid|person|d15-70_1/);
  assert.match(i.csv(s,false,'模拟'),/卡诺图/);
});

test('bank chart uses the revision manifest and counts all three item types separately',()=>{
  const bank=i.coverage(Object.keys(JSON.parse(file('scripts/p3_round_digests.json'))));
  assert.deepEqual(plain(bank.map(r=>[r.chapter,r.cards,r.checks,r.open])),[
    ['13',94,4,7],['14',54,2,2],['15',63,7,4],['16',60,13,6],['17',34,2,8]
  ]);
});
