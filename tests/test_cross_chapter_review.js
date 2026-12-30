'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const read=name=>require('node:fs').readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
const study=read('study');
const block=(start,stop)=>{
  const a=study.indexOf(start),b=study.indexOf(stop,a+1);
  assert.ok(a>=0&&b>a,start);
  return study.slice(a,b);
};
const monday=Date.UTC(2027,0,11)/86400000;
function fixture(chapter=2,g12=false){
  const make=i=>({name:'Topic '+i,skills:Array.from({length:i<6?4:3},(_,j)=>({
    name:'Skill '+(4*i+j),items:Array.from({length:4},(_,index)=>({prompt:'Question '+index}))
  })),cards:Array.from({length:4},()=>({}))});
  const extra=JSON.stringify(Array.from({length:18},(_,i)=>make(i+6)));
  const window={ClassCloud:{g12}};
  for(const file of ['as-hardware-bank','as-processor-bank','networks','recall','card-plan','week-one',
    'transfer','follow-up','paper-focus','personal-review','g11-plan','g11-daily','next-review'])
    vm.runInNewContext(read(file).replace('/*NETWORK_TOPICS*/[]',extra),{window});
  const state={chapter,days:[],logs:{},tries:{},sessions:{},cards:{},goalCards:{}};
  const networks=window.GuestNetworks,recall=window.GuestRecall;
  const topics=Array.from({length:6},(_,i)=>make(i)).concat(networks.topics);
  const plannedDay=d=>window.G11Daily.current(state,d,true);
  const inCourse=(scope,id)=>networks.inChapter(scope,Number.isInteger(id)?Math.floor(id/4):0);
  const work=[],launches=[],followSkills=new Map([['transfer',{name:'Homework'}]]);
  const context={window,state,topics,networks,recall,followSkills,plannedDay,inCourse,profiles:{cloud:true},
    currentSkill:id=>inCourse(state,id),day:()=>monday,homePaper:null,
    cardPlan:()=>({ready:[]}),reviewCourse:()=>g12?'g12':'g11',
    skillFor:id=>Number.isInteger(id)?topics[Math.floor(id/4)]?.skills[id%4]:followSkills.get(id),
    reviewRows:()=>recall.queue(state,monday),followRows:()=>work,
    mastered:id=>recall.mastered(state,id),home:()=>null,start:key=>key,returnToBook:()=> 'book',
    rebuildSession:(key,ids,title,due)=>launches.push({key,ids,due}),fromGoalReview:false};
  const api=vm.runInNewContext(block('  function reviewChoice(','  function optionalReview(')+
    block('  const dueNow=','  function trimReviewBatch(')+
    block('  function skillPlan(',study.includes('  function pinDailyItem(')?
      '  function pinDailyItem(':'  function rebuildSession(')+
    '\n({skillPlan,personalDue,reviewName,sameReviewYear,startDueCheck,reviewChoice,reviewBatch})',context);
  const miss=id=>assert.ok(recall.record(state,id,0,monday-3,false,false,false));
  return {...api,state,window,work,miss,recall,launches,due:()=>Array.from(api.personalDue(monday),x=>x.id),
    finish:()=>{state.days.push(monday);state.goalCards[monday]=60;}};
}

test('a Friday miss resurfaces after Monday goals without displacing the new lesson',()=>{
  const f=fixture();
  f.miss(14);f.miss(60);
  const plan=f.skillPlan(monday,false);
  assert.equal(plan.ids.length,3);
  assert.ok(plan.ids.every(id=>id>=24&&id<60));
  assert.deepEqual(f.due(),[]);
  f.state.days.push(monday);
  assert.deepEqual(f.due(),[]);
  f.state.goalCards[monday]=60;
  const snapshot=structuredClone(f.state);
  assert.deepEqual(f.due(),[14]);
  assert.match(f.reviewName(14),/^Ch 1 · /);
  assert.deepEqual([...f.skillPlan(monday,false).due],[]);
  f.startDueCheck(14,monday);
  const [launch]=f.launches;
  assert.equal(launch.key,'single');
  assert.deepEqual([...launch.ids],[14]);
  assert.deepEqual([...launch.due],[14]);
  assert.equal(f.startDueCheck(14,monday-1),null);
  assert.equal(f.startDueCheck(60,monday),null);
  assert.deepEqual(structuredClone(f.state),snapshot);
  const example=f.recall.pick(f.state,14,monday,4);
  assert.notEqual(example,0);
  assert.ok(f.recall.record(f.state,14,example,monday,true,true,false));
  assert.deepEqual(f.due(),[]);
  assert.equal(f.startDueCheck(14,monday),null);
  assert.equal(f.state.reviews[14].due,monday+7);
  assert.equal(f.state.chapter,2);
});

test('older work reuses a paused prompt and cannot overwrite a different retry',()=>{
  const f=fixture();
  f.miss(14);f.finish();
  const run={day:monday,scheduled:[14],ids:[14],pos:0,item:2,hintUsed:true,results:[]};
  f.state.sessions.single=run;
  assert.equal(f.startDueCheck(14,monday),'single');
  assert.equal(run.item,2);assert.equal(run.hintUsed,true);
  f.state.sessions.single={...run,scheduled:[25],ids:[25]};
  assert.equal(f.startDueCheck(14,monday),'book');
  assert.equal(f.state.sessions.single.ids[0],25);
  delete f.state.sessions.single;
  f.state.sessions.scheduled=run;
  assert.equal(f.startDueCheck(14,monday),'scheduled');
  const choice=f.window.NextReview.pick({state:f.state,today:monday,current:()=>false,
    scheduled:f.sameReviewYear,skills:[14],deck:{ready:[]},skillName:f.reviewName});
  assert.equal(choice.type,'scheduled');
  assert.match(choice.name,/^Ch 1 · /);
});

test('a completed plan can expose earlier homework transfers without crossing years',()=>{
  const f=fixture();
  f.work.push({id:'transfer',skill:3,status:'due',due:monday});
  f.miss(14);f.miss(60);f.finish();
  assert.deepEqual(f.due(),['transfer',14]);
  assert.equal(f.reviewName('transfer'),'Ch 1 · Homework');
  f.state.chapter=3;
  assert.deepEqual(f.due(),[60]);
  f.window.ClassCloud.g12=true;
  assert.deepEqual(f.due(),[60]);
  f.state.chapter=2;
  assert.deepEqual(f.due(),[]);
});

test('History and Today resume the same due check ahead of a new set or unrelated extra practice',()=>{
  const f=fixture();
  f.miss(0);f.miss(4);f.miss(60);f.finish();
  const sessions=f.state.sessions;
  sessions.extra={day:monday,ids:[25],pos:0,results:[],item:0,optional:true};
  const fresh=f.reviewChoice(monday);
  assert.equal(fresh.type,'scheduled');
  assert.equal(fresh.label,'Review 2 questions');
  for(const slot of ['skills-1','single','scheduled']){
    const run=sessions[slot]={day:monday,ids:slot==='skills-1'?[4,5,6]:[4],pos:0,
      scheduled:[4],results:[],item:1,hintUsed:true};
    const before=JSON.stringify(sessions);
    const target=f.reviewChoice(monday);
    assert.equal(target.type,'verification');
    assert.equal(target.label,'Resume check');
    assert.equal(target.name,f.reviewName(4));
    assert.equal(target.item.index,run.item);
    assert.deepEqual(f.due(),[4,0]);
    assert.equal(f.startDueCheck(target.item.id,monday),slot);
    assert.equal(JSON.stringify(sessions),before);
    delete sessions[slot];
  }
});

test('a practice-owned item outside the batch cannot inflate its count or supply its title',()=>{
  const f=fixture();
  f.miss(0);f.miss(4);f.finish();
  f.state.sessions['skills-0']={day:monday,ids:[0,1],pos:0,results:[],item:1,scheduled:[]};
  const choice=f.reviewChoice(monday);
  assert.equal(choice.label,'Review 1 question');
  assert.equal(choice.name,f.reviewName(4));
  assert.deepEqual(Array.from(f.reviewBatch(f.personalDue(monday),monday)),[4]);
});
