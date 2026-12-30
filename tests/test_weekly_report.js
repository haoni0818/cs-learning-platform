'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({window:{}});
for(const name of ['weekly','oop-tasks','weekly-python','weekly-bank','weekly-variants','weekly-process','weekly-report','weekly-brief'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),ctx);
const {WeeklyReport:R,WeeklyProcess:P,WeeklyPython:Python}=ctx.window;
const clone=o=>JSON.parse(JSON.stringify(o));
const queue=Python.tasks.find(t=>t.id==='queue');
const s={course:'g12',year:2026,week:2,title:'=HIDDEN',questions:[queue.prompt,'Do not export me'],maxima:[5,2]};
const empty=P.collector(1).snapshot()[0];
const signal=(change={})=>P.encode({...P.decode(empty),...change});
const passed={runs:2,checks:2,first:'11101',last:'11111',retry:1};
const at=day=>new Date(Date.UTC(2026,9,3)+day*86400000).toISOString();
const c=(outcome,day=0,extra={})=>({outcome,received:at(day),question:0,...extra});
const row=(...versions)=>({versions,code:'CS-FEED1000'});
const grade=(a,b)=>({marks:[a,b],comment:'my private comment'});
const version=(flag,checks={},other={})=>({version:1,received:at(-1),answers:['do not export','more text'],
  checks,help:['debug','none'],...(flag?{process:[signal(flag),empty]}:{}),...other});

test('timing counts only short same-question gaps, quantises, caps and never stores input events',()=>{
  let clock=0;
  const a=P.collector(2,()=>clock);
  for(const [q,advance] of [[0,0],[0,14999],[0,1],[0,60001],[1,20000],[1,60000],[0,40000],[0,-50000]]){
    clock+=advance;a.event(q,'edit','SECRET');
  }
  const times=()=>clone(a.snapshot().map(P.decode).map(r=>r.time));
  assert.deepEqual(times(),[1,4]);
  for(let i=0;i<250;i++){clock+=60000;a.touch(1);a.event(1,'result','error');}
  assert.deepEqual(times(),[1,240]);
  assert.equal(P.decode(a.snapshot()[1]).errors,99);
  assert.equal(P.decode(a.snapshot()[1]).runs,99);
  assert.ok(a.snapshot().every(x=>x.length<=48&&!x.includes('SECRET')));
});
test('first and current checks stay distinct. Errors, invalid rows, re-running and editing cannot claim a repair',()=>{
  const a=P.collector(1),send=(type,value)=>a.event(0,type,value);
  const read=()=>P.decode(a.snapshot()[0]);
  send('result','run');send('result','error');send('result','oops');
  assert.equal(read().checks,0);assert.equal(read().errors,1);
  send('result','11101');send('result','11101');
  assert.equal(read().retry,0);
  send('edit');send('result','error');
  assert.equal(read().last,'-');assert.equal(read().first,'11101');
  send('result','11111');assert.equal(read().last,'11111');assert.equal(read().retry,1);
  send('edit');assert.equal(read().last,'-');
  const o=R.summarise(s,[row(version(read()))]).out;
  assert.equal(o.failed,1);assert.equal(o.stale,1);assert.equal(o.retry,0);assert.equal(o.fixed,0);
});
test('prediction retries, reveals and reflection have separate, bounded states',()=>{
  const a=P.collector(4);
  ['correct','wrong','wrong','wrong'].forEach((v,i)=>a.event(i,'trace',v));
  a.event(1,'trace','correct');a.event(2,'trace','reveal');a.event(2,'trace','correct');
  a.event(3,'trace','wrong');a.event(3,'ready',2);a.event(3,'ready',2);a.event(3,'hard',1);
  a.event(3,'review');a.event(3,'edit');
  const list=a.snapshot().map(P.decode);
  assert.deepEqual(clone(list.map(x=>x.trace)),[1,2,3,4]);
  assert.equal(list[3].ready,0);assert.equal(list[3].hard,1);assert.equal(list[3].review,2);
});
test('bounded summary schema rejects arbitrary strings, invalid combinations and programming events on written answers',()=>{
  const d=signal(passed);
  assert.ok(P.valid(s,[d,empty]));
  for(const value of [null,[],[d],[d,empty,empty],[d,d],[d,'private note'],[d,{}],[d,empty+'\n'],
    [signal({time:241}),empty],[signal({checks:1}),empty],[signal({...passed,retry:2}),empty],
    [signal({...passed,checks:1}),empty],[signal({...passed,errors:1}),empty],
    [signal({first:'11111'}),empty],[empty,signal({hint:1})],[empty,signal({trace:2})]]){
    assert.equal(P.valid(s,value),false);
  }
  assert.ok(!P.valid({...s,course:'g11'},[d,empty]));
  assert.ok(P.valid({...s,questions:['Python · Print hello','Other']},[signal({runs:1}),empty]));
});
test('one latest version per learner. Missing, stale and unmatched outcomes are never mistakes or independent passes',()=>{
  const fail={...passed,last:'11101'},stale={...passed,last:'-'};
  const support=c('support',0,{focus:'keep1'}),shown=c('shown');
  const cohort=[
    row(version(passed,{now:shown},{feedback:grade(2,2)}),version({...passed,time:5,ready:1,trace:2},
      {now:support,day2:c('shown',2,{variant:'keep1'}),day7:c('shown',7,{variant:'keep1'})},{version:2,feedback:grade(5,2)})),
    row(version(fail,{now:support,day7:c('support',7,{variant:'keep1'})})),
    row(version(stale,{now:support,day7:c('shown',9,{first:at(6),variant:'keep1'})})),
    row(version({...passed,time:9,hard:1},{now:c('support',0,{question:1}),day7:c('shown',7)})),
    row(version({time:7},{now:shown,day7:c('shown',9)})),
    row(version(null,{now:shown,day7:c('support',7)})),
    row(version(null,{now:shown,day7:c('shown',7,{variant:'keep1'})})),
    row(version(null,{now:support,day7:c('shown',10,{variant:'limits1'})})),row()];
  const r=R.summarise(s,cohort),o=r.out;
  const expect={submitted:8,places:9,shared:5,sharedCode:5,answers:16,observed:8,shown:3,paired:1,improved:1,
    fullObserved:1,fullGap:1,readyGap:1,passObserved:1,passGap:1,checked:4,failed:4,stale:1,retry:3,fixed:2,
    base2:5,match2:1,gain2:1,base7:5,match7:2,gain7:1,keepBase:3,keptMatch:2,kept:1};
  for(const [k,n] of Object.entries(expect))assert.equal(o[k],n,k);
  assert.deepEqual(clone(R.median(o)),{n:3,value:7});
  assert.deepEqual(clone(R.hotspots(o)),[{name:'Circular queue · Reuse the first slot',miss:4,paired:3,fixed:2}]);
  assert.equal(o.help[0],8);assert.equal(o.help[2],8);
  assert.equal(o.aidedObserved,7);assert.equal(o.aidedShown,3);
  assert.match(R.narrative(o,true,true),/SIMULATED DATA ONLY/);
  assert.match(R.narrative(o,false,false),/其中 1 人次能独立讲清/);
});
test('period totals recompute denominators and the median. No duplicate weeks, cross-grade joins, or private text in CSV',()=>{
  const a=R.summarise(s,[row(version({...passed,time:4},{now:c('support')},{feedback:grade(5,1)}))]);
  const b=R.summarise({...s,week:4},[row(),row(version({time:9})),row(version()),row(version({time:11})),row(version({time:4}))]);
  const totals=R.combine([a,b]);
  assert.equal(totals.places,6);assert.equal(totals.shared,4);
  assert.deepEqual(clone(R.median(totals)),{n:4,value:6.5});
  assert.throws(()=>R.combine([a,a]));assert.throws(()=>R.combine([a,{...b,course:'g11'}]));
  const file=R.csv([a,b],true);
  assert.ok(file.startsWith('\ufeff'));assert.match(file,/All selected weeks","Shared learning summaries","4","5","80%"/);
  assert.match(file,/DEMO/);assert.match(file,/Explained after 7\+ days","0","0",""/);
  assert.doesNotMatch(JSON.stringify({a,b,file}),/HIDDEN|export me|CS-FEED|do not export|private comment|more text|PrintQueue|NaN|Infinity/);
  assert.doesNotMatch(R.csv([a,b],false),/模拟|DEMO/);
});
test('late follow-ups describe minimum intervals from the in-class check, not a deadline',()=>{
  const report=R.summarise(s,[
    row(version(null,{now:c('support'),day2:c('shown',5),day7:c('shown',20)})),
    row(version(null,{now:c('shown'),day7:c('shown',21)}))
  ]);
  const file=R.csv([report],false);
  for(const label of ['Explained after 2+ days','Explained after 7+ days','Still explained after 7+ days'])
    assert.ok(file.includes('"'+label+'","1","1","100%"'),label);
  assert.doesNotMatch(file,/explained (by|on) day/i);
});
test('review actions prioritise explicit help and only eligible unassessed questions. Neither time nor disclosure triggers one',()=>{
  const a=version({...passed,trace:3},{},{process:[signal({...passed,trace:3}),signal({ready:3})]});
  const list=[row(a),row(version({...passed,trace:4})),row(version({...passed,trace:2})),
    row(version({...passed,last:'-'})),row(version({...passed,trace:4},{now:c('shown')})),
    row(version({time:2},{},{help:['generated','debug']})),row()];
  const suggestions=clone(R.followUps(list,['x','y']));
  assert.deepEqual(suggestions.map(r=>[r.index,r.q]),[[0,1],[1,0],[3,0]]);
  assert.equal(R.followUps(list,['x',''])[0].q,0);
});

function rendered(reports){
  const lines=[];
  const node=()=>({append(){},setAttribute(){},replaceChildren(){},set textContent(value){lines.push(value);}});
  ctx.document={createElement:node};
  ctx.window.ClassCloud={demo:true};
  try{R.render(node(),reports);return lines.join('\n');}
  finally{delete ctx.document;delete ctx.window.ClassCloud;}
}
test('lesson planning uses submitted misses, including regressions after a clean run',()=>{
  const regression={...passed,first:P.full,last:'11101'};
  const a=R.summarise(s,[row(version(regression))]);
  assert.equal(a.out.firstPass,1);assert.equal(a.out.pass,0);
  assert.equal(a.out.failed,0);assert.equal(a.out.retry,0);
  assert.deepEqual(clone(R.hotspots(a.out)),[]);
  assert.deepEqual(clone(R.hotspots(a.out,true)),[{name:'Circular queue · Reuse the first slot',current:1}]);
  const b=R.summarise({...s,week:3},[row(version(passed)),row(version(passed))]);
  assert.match(rendered([a,b]),/Demonstrate next lesson · Circular queue · Reuse the first slot/);
  assert.match(R.csv([a,b],true),/All selected weeks","Missed on submitted code · Circular queue · Reuse the first slot","1"/);
  assert.doesNotMatch(rendered([b]),/Demonstrate next lesson/);
  assert.doesNotMatch(ctx.window.WeeklyBrief.pdf([b],false),/Draw a full queue/);
  assert.match(R.csv([b],true),/Failed first check · Circular queue · Reuse the first slot","2"/);
  assert.deepEqual(clone(R.hotspots(R.combine([a,b]),true)),clone(R.hotspots(a.out,true)));
  const moved=R.summarise({...s,week:4},[row(version({...passed,first:'11011',last:'11101'}))]);
  assert.equal(R.hotspots(R.combine([a,b,moved]),true)[0].current,2);
  assert.equal(R.hotspots(moved.out)[0].fixed,1);
});
test('unchecked answers, stale edits and superseded versions never contribute a current outcome',()=>{
  const failed={runs:1,checks:1,first:'11101',last:'11101'};
  const rows=[row(version(failed),version(null,{},{version:2})),row(version({...failed,last:'-'})),
    row(version({time:1})),row()];
  const a=R.summarise(s,rows);
  assert.equal(a.out.checked,1);assert.equal(a.out.stale,1);assert.equal(a.out.pass,0);
  assert.equal(R.hotspots(a.out,true).length,0);
  assert.doesNotMatch(rendered([a]),/Demonstrate next lesson/);
  assert.match(R.csv([a],true),/Passed all checks on submitted code","0","0",""/);
  assert.match(ctx.window.WeeklyBrief.pdf([a],true),/no confirmed result/);
  assert.equal(R.followUps([row(version(failed))],['x',''])[0].q,0);
});
test('two checked answers in the same submission stay two answers on the report',()=>{
  const sheet={...s,questions:[queue.prompt,queue.prompt]};
  const v=version(passed,{},{process:[signal(passed),signal(passed)]});
  assert.ok(P.valid(sheet,v.process));
  const report=R.summarise(sheet,[row(v)]);
  assert.equal(report.out.submitted,1);assert.equal(report.out.pass,2);
  const text=rendered([report]);
  assert.match(text,/Passing answers · 2/);
  assert.doesNotMatch(text,/appeared in 2 submissions/);
});
test('one-page English PDF has valid byte offsets, labels simulated data and excludes private or active content',()=>{
  const a=R.summarise(s,[row(version({...passed,last:'11101'},{now:c('support')},{feedback:grade(5,2)}))]);
  const b=R.summarise({...s,course:'g11'},[]);
  for(const [r,demo] of [[a,true],[a,false],[b,false]]){
    const pdf=ctx.window.WeeklyBrief.pdf([r],demo);
    assert.ok(pdf.includes('(2+ days)')&&pdf.includes('(7+ days)'));
    assert.match(pdf,/^%PDF-1\.4/);assert.ok(pdf.endsWith('%%EOF\n'));
    assert.equal(Buffer.byteLength(pdf),pdf.length);
    assert.match(pdf,/\/Type \/Pages \/Count 1/);
    const start=+pdf.match(/startxref\n(\d+)\n/)[1];
    assert.equal(pdf.slice(start,start+4),'xref');
    const lines=pdf.slice(start).split('\n');
    for(let i=1;i<=6;i++)assert.ok(pdf.slice(+lines[i+2].slice(0,10)).startsWith(i+' 0 obj'));
    assert.equal(pdf.includes('SIMULATED DATA'),demo);
    assert.doesNotMatch(pdf,/HIDDEN|export me|CS-FEED|do not export|private comment|more text|PrintQueue|JavaScript|OpenAction|NaN|Infinity/);
    if(r===a)assert.match(pdf,/Draw a full queue/);
    else assert.match(pdf,/Revision and feedback/);
  }
});
