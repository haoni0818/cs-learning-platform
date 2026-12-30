'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({window:{}});
for(const name of ['weekly','weekly-examples','weekly-bank','weekly-variants','weekly-process','verification-priority','weekly-review']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),ctx);
}
const {WeeklyReview:R}=ctx.window,clone=x=>JSON.parse(JSON.stringify(x));
const day=86400000,start=Date.parse('2026-11-09T08:00:00.000Z'),at=n=>new Date(start+n*day).toISOString();
const check=(stage,outcome,dt,extra={})=>({stage,outcome,question:0,received:at(dt),...extra});
const initial=focus=>check('now','support',0,focus?{focus}:{});
const version=(checks,tasks={})=>({checks,tasks,received:at(0),version:1});
const pupil=(...versions)=>({code:'CS-FABCD123',versions});
const analyse=(list,n=8)=>clone(R.analyse('g11',list,start+n*day));

test('one current observation per latest submission, including written prompts and changed next topics',()=>{
  const a=version({now:initial('bits1')});
  const list=[
    pupil(a,{...version({}),version:2}),pupil(),pupil(a),pupil(version({now:initial('bits1'),
      day2:check('day2','support',2,{variant:'bits1',focus:'pixels1'})})),
    pupil(version({now:initial('bits1'),day2:check('day2','shown',3,{variant:'bits1'})})),
    pupil(version({now:initial('bits1'),day7:check('day7','support',7,{variant:'bits1'})})),
    pupil(version({now:initial()})),
    pupil(version({now:{...initial(),question:1}}))
  ];
  const out=analyse(list);
  assert.equal(out.submitted,7);assert.equal(out.checked,6);assert.equal(out.practice,5);
  assert.deepEqual(out.missing,[1]);
  assert.deepEqual(out.groups.map(g=>[g.key,g.members.map(p=>p.index)]),[
    ['bits1',[2,5]],['pixels1',[3]],['written-0',[6]],['written-1',[7]]]);
  assert.equal(out.groups.flatMap(g=>g.members).length,out.practice);
  assert.equal(out.queue.some(p=>p.index===5),false);
  assert.equal(out.queue.find(p=>p.index===2).stage,'day7');
  assert.equal(out.queue.find(p=>p.index===0).stage,'now');
  assert.equal(out.day2.shown,1);
  assert.equal(out.day7.support,1);
});
test('a late in-class observation starts the clock and corrected or different checks cannot inflate the result',()=>{
  const initialLate=check('now','support',2,{focus:'fifo1'});
  const v=version({now:initialLate});
  const before=analyse([pupil(v)],4-1/day);
  assert.equal(before.queue.length,0);assert.equal(before.day2.later,1);
  assert.equal(analyse([pupil(v)],4).queue[0].stage,'day2');
  const result=extra=>pupil(version({now:initialLate,day7:check('day7','shown',9,{variant:'fifo1',...extra})}));
  const list=[pupil(v),result({}),result({outcome:'support'}),result({first:at(8)}),result({variant:'kib1'}),
    result({question:1}),pupil(version({now:check('now','support',3,{focus:'fifo1'})}))];
  const out=analyse(list,9);
  assert.deepEqual(out.day7,{base:7,shown:1,support:1,pending:1,later:1,excluded:3});
  for(const r of [out.day2,out.day7])
    assert.equal(r.base,r.shown+r.support+r.pending+r.later+r.excluded);
});
test('a different successful follow-up keeps the original question visible without changing any grade or action',()=>{
  const now={...initial('bits1'),question:1};
  const day2=check('day2','support',2,{question:1,variant:'bits1',focus:'pixels1'});
  const v=version({now,day2});
  const variant=ctx.window.WeeklyVariants.planned(v,1,'day7');
  assert.equal(variant,'pixels1');
  v.checks.day7=check('day7','shown',7,{question:1,variant});
  v.answers=['private answer','private work'];
  const out=analyse([pupil(),pupil(v)]);
  assert.deepEqual(out.unconfirmed,[{index:1,question:1,title:'Bits to bytes',reason:'Day 7 checked a different skill'}]);
  assert.equal(out.practice,0);
  assert.deepEqual(out.groups,[]);
  assert.deepEqual(out.queue,[]);
  assert.equal(out.day2.support,1);
  assert.equal(out.day7.excluded,1);
  assert.doesNotMatch(JSON.stringify(out),/CS-|private/);
  assert.ok(Object.values(v.checks).every(c=>ctx.window.Weekly.check({course:'g11',questions:['a','b']},c)));
});
test('unconfirmed skills require a real unmatched observation and disappear on comparable evidence or a new version',()=>{
  const now=initial('kib1'),day2=check('day2','shown',2,{variant:'kib1'});
  const mismatch=check('day7','shown',7,{variant:'pixels1'});
  const early=check('day2','shown',5,{variant:'kib1',first:at(1)});
  const rows=[
    pupil(version({now})),
    pupil(version({now,day2:{...early,outcome:'unchecked'}},{day2:{state:'sent'}})),
    pupil(version({now,day2,day7:mismatch})),
    pupil(version({now,day2:early,day7:{...mismatch,variant:'kib1'}})),
    pupil(version({now,day2:early,day7:{...mismatch,variant:'kib1',outcome:'support'}})),
    pupil(version({now,day2:early}),{...version({}),version:2}),
    pupil(version({now:{...now,outcome:'shown',focus:undefined},day7:mismatch})),
    pupil(version({now,day2:early})),
    pupil(version({now:initial(),day7:check('day7','shown',7,{question:1})}))
  ];
  assert.deepEqual(analyse(rows).unconfirmed,[
    {index:7,question:0,title:'Bytes to KiB',reason:'Day 2 was too early'},
    {index:8,question:0,title:'Written prompt',reason:'Day 7 covered Q2'}
  ]);
});
test('a Day 7 prompt pinned before Day 2 review cannot hide a new target or inflate action counts',()=>{
  const sheet={course:'g11',questions:['One','Two'],maxima:[5,4]};
  for(const now of [initial('bits1'),check('now','shown',0)]){
    const v=version({now});
    const variant=ctx.window.WeeklyVariants.planned(v,0,'day7');
    const pinned=variant?{variant}:{};
    v.checks.day7=check('day7','shown',8,pinned);
    v.checks.day2=check('day2','support',7,{first:at(2),...pinned,focus:'pixels1'});
    assert.ok(Object.values(v.checks).every(c=>ctx.window.Weekly.check(sheet,c)));
    const out=clone(R.analyse('g11',[pupil(v)],start+8*day,sheet));
    assert.deepEqual(out.unconfirmed,[{index:0,stage:'day2',question:0,title:'Pixels and colour depth',
      reason:'Day 7 checked a different skill'}]);
    assert.equal(out.day7.shown,now.outcome==='support'?1:0);
    assert.equal(out.checked,1);assert.equal(out.practice,0);
    assert.deepEqual(out.groups,[]);assert.deepEqual(out.queue,[]);
    assert.deepEqual(analyse([pupil(v,{...version({}),version:2})]).unconfirmed,[]);
    v.checks.day7=check('day7','shown',8,{variant:'pixels1'});
    assert.equal(analyse([pupil(v)]).unconfirmed.some(r=>r.stage==='day2'),false);
    assert.equal(ctx.window.VerificationPriority.assess('g11',sheet,v),null);
  }
});
test('check the recorded interval, deduplicate identical targets and keep different questions distinct',()=>{
  const now=initial('bits1'),day2=check('day2','support',2,{variant:'bits1',focus:'bits1'});
  const day7=check('day7','shown',8,{variant:'bits1'});
  const other={...day2,question:1};
  const result=(second,last)=>analyse([pupil(version({now,day2:second,day7:last}))]).unconfirmed;
  assert.deepEqual(result(day2,{...day7,question:1}),[
    {index:0,question:0,title:'Bits to bytes',reason:'Day 7 covered Q2'}]);
  assert.deepEqual(result(other,day7),[
    {index:0,question:1,stage:'day2',title:'Bits to bytes',reason:'Day 7 covered Q1'}]);
  assert.deepEqual(result(other,{...day7,question:1,first:at(6)}).map(r=>r.reason),
    ['Day 7 covered Q2','Day 7 was too early']);
  assert.equal(result(other,{...day7,question:1,received:undefined})[1].reason,'Day 7 timing is unconfirmed');
  assert.deepEqual(result(other,{...day7,question:1,outcome:'support'}).map(r=>r.reason),['Day 7 covered Q2']);
});
test('after initial success the private link opens the precise Day 2 check and question',t=>{
  const nodes=[];
  function createElement(tag){
    const node={tag,append(){},replaceChildren(){},setAttribute(){}};
    nodes.push(node);return node;
  }
  ctx.document={createElement};
  t.after(()=>{delete ctx.document;});
  const v=version({now:check('now','shown',0),day2:check('day2','support',2,{question:1}),
    day7:check('day7','shown',7)});
  let opened;
  R.render(createElement('div'),'g11',[pupil(v)],{},(...args)=>{opened=args;});
  assert.ok(nodes.some(n=>n.tag==='summary'&&n.textContent==='Day 2 focus unconfirmed · 1'));
  nodes.find(n=>n.tag==='button'&&n.textContent.startsWith('Open Q2 · Written prompt')).onclick();
  assert.deepEqual(opened,[0,'day2',1]);
});
test('prioritise help requests and unreviewed replies without mistaking delivery or private practice for learning',()=>{
  const make=task=>pupil(version({now:initial('kib1'),day2:check('day2','unchecked',2,{variant:'kib1'})},{day2:task}));
  const list=[make({state:'sent'}),make({state:'answered',reply:{stuck:false}}),make({state:'closed'}),
    make({state:'answered',reply:{stuck:true}}),pupil(version({}))];
  const out=analyse(list,3);
  assert.deepEqual(out.queue.map(x=>x.type),['help','review','first','due','waiting']);
  assert.equal(out.practice,4);assert.equal(out.day2.shown,0);assert.equal(out.day2.pending,4);
  for(const row of list)for(const v of row.versions){
    v.help=['generated'];v.answers=['secret answer'];v.feedback={marks:[0],comment:'private'};
    for(const task of Object.values(v.tasks)){
      task.practice='pixels1';task.solution='private';
      if(task.reply)Object.assign(task.reply,{answer:'0000',working:'secret',help:'generated'});
    }
  }
  assert.deepEqual(analyse(list,3),out);
  assert.doesNotMatch(JSON.stringify(out),/CS-|secret|private|generated|0000/);
});
test('a missing class and an unobserved class never produce an invented priority',()=>{
  assert.equal(analyse([]).groups.length,0);
  const plan=analyse([pupil(),pupil(version({}))]);
  assert.equal(plan.checked,0);assert.equal(plan.practice,0);
  assert.deepEqual(plan.groups,[]);assert.equal(plan.day7.base,0);
  assert.deepEqual(plan.queue,[{index:1,type:'first',stage:'now'}]);
});

test('Only latest, actionable questions get a reason. Existing action groups and outcomes stay intact',()=>{
  const sheet={course:'g11',questions:['One','Two'],maxima:[4,3],checkable:[true,true]};
  const collector=ctx.window.WeeklyProcess.collector(2);
  collector.event(1,'ready',3);
  const asks={...version({}),process:collector.snapshot()};
  const plain=version({now:initial('bits1')});
  const full={...plain,feedback:{marks:[4,1]}};
  const waiting=version({now:initial('bits1'),day2:check('day2','unchecked',2)},{day2:{state:'sent'}});
  const reviewed=version({now:initial('bits1'),day2:check('day2','shown',2,{variant:'bits1'})});
  const rows=[pupil(asks,{...version({}),version:2}),pupil(plain),pupil(asks),pupil(full),
    pupil(waiting),pupil(reviewed),pupil()];
  const planned=s=>clone(R.analyse('g11',rows,start+3*day,s));
  const {queue,...totals}=planned(sheet),{queue:before,...baseline}=planned();
  assert.deepEqual(totals,baseline);
  assert.deepEqual(queue.map(x=>x.type),before.map(x=>x.type));
  assert.deepEqual(queue.map(x=>x.index),[2,0,3,1,4]);
  assert.deepEqual(queue.map(x=>x.priority),[1,undefined,2,3,undefined]);
  assert.equal(queue[0].question,1);
  assert.equal(queue[2].question,0);
  assert.match(queue[2].reason,/Full marks/);
  assert.deepEqual(planned({...sheet,checkable:[true,false]}).queue[1],{index:2,type:'first',stage:'now'});
});
