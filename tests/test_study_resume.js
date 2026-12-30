'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const today=21000;
const topics=Array.from({length:7},(_,i)=>({name:'Topic '+i,skills:Array.from({length:i<6?4:3},(_,j)=>({
  items:[{prompt:'First '+i+j},{prompt:'Next '+i+j}]
}))}));
const window={GuestNetworks:{notesChapter:(key,i)=>Number.isInteger(i)?(i===6?13:1):key===3?13:1}};
for(const name of ['topic-plan','chapter-round','study-resume','week-insight']){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8'),{window});
}
const {StudyResume:resume,ChapterRound:check}=window;
const find=state=>resume.find(state,topics,today);
const session=()=>({day:today,ids:[0,1,2,3],item:1,pos:1,results:[true],hintUsed:true});
const review=()=>({day:today,ids:[3,1],item:0,pos:0,results:[],title:'Review',scheduled:[],cards:false,optional:true});
const round=(base=0)=>({day:today,seq:2,first:{items:[{skill:base,variant:0},{skill:base+1,variant:0}],
  results:[true],feedback:false}});

test('the same paused topic wins across entry points, including an empty duplicate',()=>{
  const state={sessions:{focus:session(),'skills-0':{...session(),pos:0,results:[],hintUsed:false}}};
  const before=JSON.stringify(state);
  assert.equal(resume.topicKey(state,topics,0,today),'focus');
  assert.equal(resume.topicKey(state,topics,1,today),'skills-1');
  assert.equal(find(state).key,'focus');
  assert.equal(find(state).note,'Question 2 of 4');
  assert.equal(JSON.stringify(state),before);
  state.sessions['skills-0']=session();
  assert.equal(find(state).key,'skills-0');
  state.sessions['skills-0'].results.push(false);
  assert.equal(find(state).note,'Feedback for question 2 of 4');
  state.chapter=3;
  assert.equal(find(state),null);
});

test('similar questions resume the exact topic slot from a displayed draft through final feedback',()=>{
  const s=review(),state={sessions:{'skills-0':s}};
  const before=JSON.stringify(state);
  const row=find(state);
  assert.equal(row.kind,'practice');
  assert.equal(row.key,'skills-0');
  assert.equal(row.topic,0);
  assert.equal(row.label,'Continue Topic 0 review');
  assert.equal(row.note,'Question 1 of 2');
  assert.equal(JSON.stringify(state),before);
  assert.equal(window.TopicPlan.resumable(s,topics,0,today,false,state),false);
  s.variants={3:0,1:1};delete s.item;
  assert.equal(find(state).note,'Question 1 of 2');
  assert.equal(s.item,undefined);
  s.item=0;
  s.results.push(false);assert.equal(find(state).note,'Feedback for question 1 of 2');
  s.pos=1;s.item=1;assert.equal(find(state).note,'Question 2 of 2');
  s.results.push(true);assert.equal(find(state).note,'Feedback for question 2 of 2');
  s.pos=2;assert.equal(find(state),null);
});

test('only an unscheduled, visible and valid review in the matching topic and level is eligible',()=>{
  for(const key of ['focus','daily','review','extra','cards-0','single','skills-1','skills-00'])
    assert.equal(find({sessions:{[key]:review()}}),null,key);
  for(const invalid of [{cards:true},{catchUp:{}},{optional:false},{title:'Retry'},{scheduled:[1]},
    {scheduled:'bad'},{day:-1},{day:today+1},{day:1.1},{ids:[]},{ids:[0,4]},{ids:[0,0]},
    {ids:[0,'1']},{ids:[-1]},{pos:-1},{pos:1},{pos:0.5},{item:-1},{item:undefined},{item:2},
    {item:'1'},{results:[0]},{results:[true,false]},{results:null},{variants:{1:5}},{variants:{3:1}},
    {item:undefined,results:[true],variants:{3:0}}])
    assert.equal(find({sessions:{'skills-0':{...review(),...invalid}}}),null,JSON.stringify(invalid));
  const state={sessions:{'skills-6':{...review(),day:today-1,ids:[24,26]}}};
  assert.equal(find(state),null);
  state.chapter=3;assert.equal(find(state).name,'Topic 6 review');
  state.sessions['skills-6'].ids=[24,27];assert.equal(find(state),null);
});

test('a competing focus stays intact and a real review wins over placeholders or a finished check',()=>{
  const check=round();check.first.results.push(true);check.first.feedback=true;
  const s=review(),state={sessions:{'skills-0':s},chapterChecks:{1:check}};
  assert.equal(find(state).key,'skills-0');
  s.day=today-1;
  state.sessions['skills-1']={...session(),ids:[4,5,6,7],results:[],pos:0,item:undefined,hintUsed:false};
  assert.equal(find(state).key,'skills-0');
  const focus=state.sessions.focus=session();
  assert.equal(find(state).key,'focus');
  s.day=today;assert.equal(find(state).key,'focus');
  s.results=[false];s.item=999;assert.equal(find(state).key,'focus');
  focus.pos=0;focus.results=[];focus.hintUsed=false;s.item=0;
  const before=JSON.stringify(state);
  assert.equal(find(state).key,'skills-0');
  assert.equal(JSON.stringify(state),before);
});

test('offer only a real paused check at this level, never a completed score or broken link',()=>{
  const state={sessions:{},chapterChecks:{1:round(),13:round(24)}};
  assert.equal(find(state).chapter,1);
  state.chapter=3;
  assert.equal(find(state).chapter,13);
  const run=state.chapterChecks[13].first;
  run.results.push(false);
  assert.equal(find(state),null);
  run.feedback=true;
  assert.equal(find(state).note,'Feedback for question 2 of 2');
  run.feedback=false;
  const retry=state.chapterChecks[13].retry={items:[{skill:25,variant:1}],results:[]};
  assert.equal(find(state).name,'Ch 13 follow-up');
  retry.items[0].variant=42;
  assert.equal(find(state),null);
  delete state.chapterChecks[13];
  assert.equal(find(state),null);
  state.chapterChecks[13]=round(0);
  assert.equal(find(state),null);
});

test('a new reservation can replace a future prompt but never a displayed draft',()=>{
  const row=(skill,key)=>({skill,key});
  const run={items:[row(0,'a'),row(1,'b')],results:[],feedback:false};
  const bank={items:[...run.items,row(0,'c'),row(1,'d')],exclude:['a','b']};
  assert.ok(check.refresh(run,bank));
  assert.deepEqual(run.items.map(q=>q.key),['a','d']);
});

test('Progress favours required work and ready reviews, then resumes before future checks',()=>{
  const resume={label:'Continue',go:()=>{}};
  const args={today,topics,state:{days:[]},daily:()=>{},card:()=>{},review:()=>{},resume};
  const choose=()=>window.WeekInsight.next(args);
  assert.equal(choose().go,args.daily);
  args.state.days=[today];
  assert.equal(choose().go,args.card);
  args.card=null;
  args.upcoming=[{due:today,name:'Binary'}];
  assert.equal(choose().go,args.review);
  args.upcoming[0].due++;
  assert.equal(choose(),resume);
});
