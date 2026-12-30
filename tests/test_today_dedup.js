'use strict';
// Aaron 2026-12-30 (clarified): keep the main card as the one current
// task; below it an "Up next" queue lists only different follow-up
// recommendations. No Today's goals banner relisting Daily/flashcard.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const guest=readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
const school=readFileSync(path.join(__dirname,'../web/school-ui/study-plan.js'),'utf8');
const engine=readFileSync(path.join(__dirname,'../web/school-ui/today-task.js'),'utf8');

test('no goals banner relisting on either surface',()=>{
  assert.doesNotMatch(guest,/banner day-goals|goal-row/);
  assert.doesNotMatch(school,/sp-goals|sp-mission/);
  // Completed-work links stay reachable as small links.
  assert.match(guest,/today-done-links/);
  assert.match(guest,/'View card'/);
  assert.match(school,/sp-done-links/);
  assert.match(school,/'Review Daily three'/);
  // Flashcard goal queues behind the card on both surfaces.
  assert.match(guest,/id:'goal-card',title:'One flashcard'/);
  assert.match(school,/id:'goal-card',title:'One flashcard'/);
  // Progress x/2 rides in the main-card kicker.
  assert.match(guest,/progress:'Today’s goals '/);
  assert.match(school,/progress:'Today’s goals '/);
});

test('queue never repeats the main card',()=>{
  const window={};vm.runInNewContext(engine,{window});
  const {plan}=window.TodayTask;
  const r=plan({candidates:[
    {kind:'cards',title:'One flashcard',id:'goal-card'},
    {kind:'verification',title:'BCD',id:'v1',lagDays:7},
    {kind:'homework',title:'Homework Q1',id:'h1'},
    {kind:'daily',title:'Daily three',id:'daily'},
    {kind:'daily',title:'Daily three again',id:'daily2'},
    {kind:'cards',title:'9 flashcards due',id:'cards'}]});
  assert.equal(r.primary.kind,'daily'); // Daily goal first (Aaron)
  assert.deepEqual(r.secondary.map(x=>x.kind),
    ['homework','verification','cards']);
  assert.equal(r.secondary.filter(x=>x.title.includes('Daily')).length,0);
  // Daily settled: homework is the card, flashcard queues behind it.
  const r2=plan({candidates:[
    {kind:'cards',title:'One flashcard',id:'goal-card'},
    {kind:'homework',title:'Homework Q1',id:'h1'}]});
  assert.equal(r2.primary.kind,'homework');
  assert.deepEqual(r2.secondary.map(x=>x.kind),['cards']);
});

test('a recommended topic and additional cards are optional, including after both goals',()=>{
  const window={};vm.runInNewContext(engine,{window});
  const el=()=>({children:[],dataset:{},attrs:{},textContent:'',
    append(...k){this.children.push(...k);},setAttribute(k,v){this.attrs[k]=v;}});
  const host=el();host.ownerDocument={createElement:el};
  const render=candidates=>window.TodayTask.render(host,window.TodayTask.plan({candidates}),()=>{});
  const text=n=>[n.textContent,...n.children.map(text)].join(' ');
  const topic={kind:'explore',title:'Number systems',id:'path-1',reason:'Continue'};
  const deck={kind:'cards',title:'Review cards',id:'cards',reason:'Optional review · Your daily card is complete.'};
  const card=render([topic,{kind:'cards',id:'goal-card',title:'One flashcard'},{kind:'homework',title:'Week 2'}]);
  assert.match(text(card),/Week 2.*Up next.*One flashcard.*Optional · Number systems/);
  assert.doesNotMatch(text(card),/Optional · (Week 2|One flashcard)/);
  const last=n=>n.children.at(-1);
  const queued=card.children.find(n=>n.className==='tt-next');
  assert.match(last(last(queued)).attrs['aria-label'],/^Optional · Number systems/);
  const completed=render([topic,deck]);
  assert.match(text(completed),/Optional.*Review cards.*Your daily card is complete.*More practice/);
  assert.doesNotMatch(text(completed),/Now|Up next/);
  assert.match(text(render([{kind:'daily',title:'Daily three'},topic])),/Optional practice/);
});

test('render shows Up next with reasons, not After that',()=>{
  const window={};vm.runInNewContext(engine,{window});
  const el=()=>({children:[],dataset:{},className:'',textContent:'',
    append(...k){this.children.push(...k);},setAttribute(){}});
  const host=el();host.ownerDocument={createElement:()=>el()};
  const result=window.TodayTask.plan({candidates:[
    {kind:'daily',title:'Daily three',id:'daily'},
    {kind:'cards',title:'One flashcard',id:'goal-card'}],
    context:{progress:'Today’s goals 0 / 2'}});
  const card=window.TodayTask.render(host,result,()=>{});
  const text=n=>[n.textContent,...n.children.map(text)].join(' ');
  assert.match(text(card),/Today’s goals 0 \/ 2/);
  assert.match(text(card),/Up next/);
  assert.doesNotMatch(text(card),/After that/);
  assert.equal(text(card).match(/Daily three/g).length,2); // title + CTA only
});

test('parity: school verification carries lag, guest homework joins planner',()=>{
  const planner=readFileSync(path.join(__dirname,'../student_path.py'),'utf8');
  // Server supplies lag_days for due spaced checks and delayed transfer.
  assert.match(planner,/self\.items\[-1\]\["lag_days"\]=elapsed/);
  assert.match(planner,/\["lag_days"\]=\(self\.today-day\)\.days/);
  // School candidate wires lagDays and omits reason so the shared
  // delayed-check copy shows, matching the guest surface.
  assert.match(school,/lagDays:Number\.isInteger\(q\.lag_days\)\?q\.lag_days:undefined/);
  assert.match(school,/reason:q\.lag_days>=1\?undefined:/);
  // Guest homework reports candidates into the planner by source and
  // the main card re-plans in place; no null refreshPlan stub remains.
  assert.doesNotMatch(guest,/const refreshPlan=null/);
  assert.match(guest,/refreshPlan\?\.\('week1',summary&&\(!summary\.version\|\|summary\.editing\)/);
  assert.match(guest,/kind:'homework',id:'g11-week1'/);
  assert.match(guest,/c=>refreshPlan\?\.\('weekly',c\)/);
  const weekly=readFileSync(path.join(__dirname,'../deploy/vercel/weekly-student.js'),'utf8');
  assert.match(weekly,/function today\(host,open,onCandidate\)/);
  assert.match(weekly,/kind:'homework',id:'weekly-'/);
});

test('Today gives current weekly work priority in both response orders and keeps Week 1 reachable',()=>{
  const start=guest.indexOf('let todayPrimary=');
  const end=guest.indexOf('completedLinks(',start);
  assert.ok(start>=0&&end>start,'Today planner must run before the completed-work links');
  const main=guest.slice(start,end);
  for(const order of [['week1','weekly'],['weekly','week1']]){
    const window={};vm.runInNewContext(engine,{window});
    window.TodayTask.render=()=>({dataset:{},isConnected:true,querySelector:()=>null,contains:()=>false,replaceWith(){}});
    const context={window,done:true,today:10,planToday:null,state:{days:[10],sessions:{},tries:{}},
      personalDue:()=>[],nextReviewCheck:()=>null,recapRows:()=>[],plannedDay:()=>null,todayCard:()=>({done:true}),
      cardPlan:()=>({ready:[]}),sceneProgress:()=>({}),document:{createElement(){}},app:{append(){}}};
    const planner=vm.runInNewContext(main+'\n({refreshPlan,plan:()=>todayPrimary})',context);
    const opened=[];
    for(const id of order)planner.refreshPlan(id,{kind:'homework',title:id,id,open:()=>opened.push(id)});
    assert.equal(planner.plan().primary.id,'weekly');
    planner.plan().secondary[0].open();
    assert.deepEqual(opened,['week1']);
    const next={kind:'homework',id:'another',title:'another'};
    const check={kind:'followup',id:'weekly-check',title:'Check'};
    const lead={kind:'homework',id:'weekly',title:'weekly'};
    assert.equal(planner.refreshPlan('weekly',{...lead,upNext:[next,check]}),true);
    assert.equal(planner.plan().primary.id,'weekly');
    assert.deepEqual(Array.from(planner.plan().secondary,c=>c.id),['another','week1','weekly-check']);
    planner.refreshPlan('weekly',{...lead,upNext:[check]});
    assert.deepEqual(Array.from(planner.plan().secondary,c=>c.id),['week1','weekly-check']);
    planner.refreshPlan('weekly',null);
    assert.equal(planner.plan().primary.id,'week1');
    assert.equal(planner.plan().secondary.length,0);
    planner.refreshPlan('week1',null);
    assert.equal(planner.plan().state,'done');
  }
});

test('G11 conflicting drafts and archived Week 1 stay accessible outside the recommendation',async()=>{
  const entry=guest.slice(guest.indexOf('function homeworkEntry('),guest.indexOf('// Keep lesson evidence'));
  for(const week of [1,2]){
    let version=0,candidate,review;
    const window={G11Plan:{current:()=>({week})},WeeklyStudent:{today(){}},
      PaperPack:{draftInfo:()=>({base:0,question:1,answered:1})},
      ClassCloud:{paperMaxima:{},paperStatus:async()=>({version})}};
    const el=()=>({isConnected:true,classList:{toggle(){}},querySelector:()=>({})});
    const context={window,add:el,button:()=>review=el(),profiles:{cloud:true},app:{},day:()=>10,
      profileKey:()=>'',openWeekly(){},paperDraftFor:()=>null};
    const mount=vm.runInNewContext(entry+'\nhomeworkEntry',context);
    mount((source,item)=>{if(source==='week1')candidate=item;});
    await new Promise(resolve=>setImmediate(resolve));
    if(week===1)assert.equal(candidate.id,'g11-week1');
    else assert.equal(candidate,null);
    assert.match(review.textContent,/Continue/);
    version=1;
    await context.refreshPapers(true);
    assert.equal(candidate,null);
    assert.match(review.textContent,/Review draft/);
  }
});
