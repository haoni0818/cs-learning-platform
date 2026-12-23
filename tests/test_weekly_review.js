'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({window:{}});
for(const name of ['weekly','weekly-examples','weekly-bank','weekly-variants','weekly-review']){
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
