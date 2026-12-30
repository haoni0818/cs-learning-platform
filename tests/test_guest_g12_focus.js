'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const items=['book','log','clauses','rules','trace','program'].map(id=>({id,marks:5}));
const window={G12Week:{items},GuestNetworks:{topics:Array(18),links:new Map([[232,94]])}};
for(const file of ['recall','paper-focus','g12-focus']){
  vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8'),{window});
}
const {pick,resume,recent}=window.G12Focus;
const grade=(gaps={program:0})=>({version:1,graded:1,returnedDay:100,
  marks:{...Object.fromEntries(items.map(q=>[q.id,5])),...gaps}});
const progress=()=>({chapter:3,sessions:{},days:[],logs:{},tries:{94:10}});
const plan=[60,84,64];
function log(s,day,index,correct=true,hintUsed=false){
  s.days.push(day);
  s.logs[day]=[60,94,64].map(id=>({id,index,correct,hintUsed}));
}

test('one related programming example for each question without changing progress or the original plan',()=>{
  for(const [i,ids] of [[84,85],[86],[88],[89,90],[93,92],[94]].entries()){
    const s=progress(),g=grade({[items[i].id]:0}),copy=JSON.stringify([g,s,plan]);
    const match=pick(g,s,101,plan);
    assert.equal(match.number,i+1);
    assert.ok(ids.includes(match.id));
    assert.equal(match.slot,1);
    assert.equal(JSON.stringify([g,s,plan]),copy);
  }
  assert.equal(pick(grade({log:4,program:0}),progress(),107,plan).id,94);
  assert.equal(window.PaperFocus.name(94),'');
  assert.equal(pick(grade(),{...progress(),chapter:2},101,plan),null);
});

test('only a current complete grade on the following seven Shanghai dates is eligible',()=>{
  for(const g of [null,grade({}),grade({log:6}),grade({trace:-1}),grade({program:2.5}),
      {...grade(),returnedDay:NaN},{...grade(),version:2},{...grade(),marks:{program:0}}]){
    assert.equal(pick(g,progress(),101,plan),null);
  }
  for(const day of [99,100,108])assert.equal(pick(grade(),progress(),day,plan),null);
  assert.equal(pick(grade(),{...progress(),days:[101]},101,plan),null);
  assert.equal(pick(grade(),{...progress(),sessions:{daily:{day:101}}},101,plan),null);
});

test('leave scheduled reviews, flashcard transfers and an existing lesson intact',()=>{
  const g=grade(),s=progress();
  assert.equal(pick(g,s,101,[60,64,68],[60,64]).slot,2);
  assert.equal(pick(g,s,101,[84,88,60],[84,88]),null);
  assert.equal(pick(g,s,101,[60,94,64],[94]),null);
  assert.equal(pick(g,s,101,[60,92,64],[92]),null);
  assert.equal(pick(g,s,101,[1,2,3]),null);
  assert.equal(pick(g,{...s,reviews:{94:{due:103}}},101,plan),null);
  assert.equal(pick(g,{...s,goalCards:{101:232}},101,plan),null);
  const paused={day:101,ids:[60,94,64],variants:{94:2}};
  assert.equal(resume(g,paused,101).number,6);
  assert.equal(resume({...g,version:2},paused,101),null);
  assert.equal(resume(g,{...paused,variants:{}},101),null);
  assert.equal(resume(g,{...paused,scheduled:[94]},101),null);
  assert.equal(resume(g,paused,102),null);
});

test('separate daily evidence from a mark and retire only after different unaided examples',()=>{
  const g=grade(),s=progress(),question=items.at(-1);
  log(s,100,1);
  assert.equal(recent(g,question,s,100),null);
  assert.equal(pick(g,s,101,plan),null);
  log(s,101,1);
  assert.equal(recent(g,question,s,101),94);
  assert.equal(pick(g,s,103,plan),null);
  assert.equal(pick(g,s,104,plan).id,94);
  assert.notEqual(window.PaperFocus.example(s,94,104,4),1);
  for(const [index,hint] of [[2,true],[1,false],[2,false]]){
    const copy=structuredClone(s);
    log(copy,104,index,true,hint);
    assert.equal(pick(g,copy,107,plan)===null,index===2&&!hint);
  }
  assert.equal(g.marks.program,0);
});

test('Week 1 feedback survives the real mixed G12 rotation and a saved Daily round',()=>{
  const root=join(__dirname,'..'),window={};
  const early=execFileSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
    ['-B','-X','utf8','-c','import json;from scripts.build_vercel import public_topics;print(json.dumps(public_topics()))'],
    {cwd:root,encoding:'utf8'});
  const exams=readFileSync(join(root,'bank_data/exam_points_v1.json'),'utf8');
  for(const file of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
    'exam-points','networks','recall','paper-focus','oop-tasks','g12-week','g12-focus','week-one','clean-profile']){
    const source=readFileSync(join(root,'deploy/vercel',file+'.js'),'utf8')
      .replace('/*NETWORK_TOPICS*/[]',()=>early).replace('/*EXAM_BANK*/null',()=>exams);
    vm.runInNewContext(source,{window},{filename:file+'.js'});
  }
  const {GuestNetworks:net,G12Focus:focus,PaperFocus,CleanProfile}=window;
  const s=progress(),day=20812,g={...grade({book:0}),returnedDay:day-1};
  const ids=net.mixG12(s,net.cycle(s,day),day,[]);
  assert.deepEqual([...ids],[68,92,332]);
  const chosen=focus.pick(g,s,day,ids);
  assert.deepEqual({...chosen},{id:84,slot:1,number:1});
  const variant=PaperFocus.example(s,chosen.id,day,net.variantCount(chosen.id));
  const round={day,ids:[68,84,332],variants:{84:variant},pos:0,results:[],scheduled:[]};
  const saved=CleanProfile.copy({...s,sessions:{daily:round}}).sessions.daily;
  assert.equal(saved.variants[84],variant);
  assert.deepEqual({...focus.resume(g,saved,day)},{id:84,number:1,returnedDay:day-1});
  // One programming review is due. Prefer the spare legacy theory slot,
  // keeping the added exam topic. Don't replace the only theory question.
  assert.equal(focus.pick(g,s,day,[92,332,68],[92]).slot,2);
  assert.equal(focus.pick(g,s,day,[92,332,68],[92,68]),null);
  assert.equal(focus.pick(g,s,day,[92,348,68],[92]),null);
  assert.equal(focus.pick(g,s,day,[92,332,348],[92]).slot,2);
  assert.equal(focus.pick(g,s,day,[92,332,348],[92,348]),null);
  assert.equal(focus.pick(g,s,day,[68,92,272]),null);
  for(let d=day;d<day+30;d++){
    const mixed=net.mixG12(s,net.cycle(s,d),d,[]);
    const target=focus.pick({...g,returnedDay:d-1},s,d,mixed);
    assert.equal(target?.id,84);
    assert.ok(net.isProgramming(Math.floor(mixed[target.slot]/4)));
    assert.ok(mixed[target.slot]<96);
  }
  for(const bad of [{ids:null},{ids:[68,84]},{ids:[68,84,84]},{ids:[68,84,272]},
    {ids:[68,84,87]},{ids:[68,84,999]},{scheduled:[84]},{scheduled:42},
    {variants:{84:-1}},{variants:{84:net.variantCount(84)}},{weeklySkill:84},{cards:true},{optional:true}]){
    assert.equal(focus.resume(g,{...round,...bad},day),null,JSON.stringify(bad));
  }
});
