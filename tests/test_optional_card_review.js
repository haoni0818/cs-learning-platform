'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>readFileSync(path.join(__dirname,'..',file),'utf8');
const source=name=>read('deploy/vercel/'+name+'.js'),study=source('study');
const section=(start,end)=>study.slice(study.indexOf(start),study.indexOf(end,study.indexOf(start)));
const today=Date.UTC(2027,0,11)/86400000; // First Monday of the G11 networks plan.
const unit=i=>({name:'Topic '+i,cards:Array([4,4,3,5,4,4][i]??4).fill({}),
  skills:Array.from({length:i<6?4:3},()=>({items:[{},{}]}))});
const initial=Array.from({length:24},(_,i)=>unit(i));
const window={};
for(const name of ['as-hardware-bank','as-processor-bank','networks','recall','card-plan','week-one',
  'transfer','follow-up','g11-plan','g11-daily','next-review','week-insight','clean-profile']){
  vm.runInNewContext(source(name).replace('/*NETWORK_TOPICS*/[]',JSON.stringify(initial.slice(6))),{window});
}
vm.runInNewContext(read('web/school-ui/today-task.js'),{window});
const {GuestCards:cards,GuestNetworks:networks,GoalCard}=window;
const topics=initial.slice(0,6).concat(networks.topics);
const fresh=()=>({chapter:2,days:[],cards:{},passed:{},tries:{},sessions:{},logs:{}});
function rate(state,id,day,known=false){
  assert.equal(cards.record(state,id,day,known),true);
  state.goalCards=cards.calendar(state,today);
}
function done(){
  const state=fresh();
  rate(state,31,today-1);
  rate(state,60,today,true);
  state.days.push(today);
  return state;
}

// Exercise both real Today launchers and the weekly recommendation. Only
// rendering, navigation and the handoff to the session screen are stubbed.
function fixture(state){
  const actions=[];
  const add=()=>({dataset:{},isConnected:true,setAttribute(){},removeAttribute(){},querySelector(){}});
  const context={lessonFocus:'',window:{...window,ClassCloud:{g12:false},
    TodayTask:{...window.TodayTask,render:add},WeekInsight:{open:window.WeekInsight.next}},
    state,topics,networks,today,profiles:{cloud:true},renderedDay:today,fromGoalReview:false,
    day:()=>today,document:{createElement:add,querySelector(){}},app:{append(){}},add,lineIcon(){},
    button(host,cls,label,run){actions.push({label,run});return add();},
    reviewRows:()=>[],followRows:()=>[],personalDue:()=>[],dueSet:()=>({due:[]}),recapRows:()=>[],
    skillPlan:()=>({ids:[24,28,26]}),sceneProgress:()=>({}),skillFor:id=>({name:'Skill '+id}),
    mastered:()=>false,continuation:()=>null,backToMistakes(){},choosePractice(){},backToDeck(){},home(){},when:String,
    start:key=>state.sessions[key],slot:'cardReview',
    rebuildSession(key,ids,title,scheduled,cards){
      return state.sessions[key]={day:today,ids,title,scheduled,cards,results:[],pos:0};
    }};
  const api=vm.runInNewContext(section('  const currentTopic=','  const savedItems=')+
    section('  function sameReviewYear(','  function personalDue(')+
    section('  const reviewCourse=','  const sceneProgress=')+
    section('  const cardTopic=','  function openTab(')+
    section('  function resumeApplication(','  function topicList(')+
    section('  function personalIssues(','  function lineIcon(')+
    section('  const plannedDay=','  function guideStep(')+
    section('  function corrected(','  function retryDraft(')+
    section('  function pendingCorrection(','  function offerChallenge(')+
    section('  const transfer=new Map(','  function applyingFromMistakes(')+
    'function main(){const done=state.days.includes(today),planToday=skillPlan();\n'+
    section('    let todayPrimary=','    completedLinks(')+
    'completedLinks(today,done,planToday);return todayPrimary;}\n'+
    '({cardPlan,todayCard,main,openWeek,reviewCards,cardFinish,cardToolbar,personalIssues})',context);
  return {...api,actions,context};
}

test('only after both goals do Today and Your week offer the previous AS chapter',()=>{
  for(const entry of ['Today','Your week']){
    const state=fresh(),f=fixture(state);
    rate(state,31,today-1);
    const goal=f.todayCard(today);
    assert.equal(goal.done,false);
    assert.ok(networks.inChapter(state,Math.floor(goal.id/10)));
    assert.deepEqual([...f.cardPlan(today,true).ready],[]);
    rate(state,goal.id,today,true);
    assert.equal(f.main().primary.kind,'daily');
    assert.deepEqual([...f.cardPlan(today,true).ready],[]);
    state.days.push(today);
    const before=JSON.stringify(state);
    const task=f.main().primary,week=f.openWeek();
    assert.equal(task.title,'1 flashcard to review');
    assert.equal(week.label,'Review 1 flashcard');
    assert.deepEqual([...f.cardPlan(today).ready],[]);
    assert.equal(JSON.stringify(state),before);
    if(entry==='Today')task.open();else week.go();
    assert.deepEqual([...state.sessions.cardReview.ids],[31]);
    assert.equal(state.goalCards[today],goal.id);
    assert.equal(state.chapter,2);
  }
});

test('oldest due first across AS, four per round, without importing future or undated cards',()=>{
  const state=done(),f=fixture(state);
  for(const [id,age] of [[40,2],[61,3],[240,4],[0,2],[150,6],[41,0]])rate(state,id,today-age,true);
  state.cards[13]=state.cards[62]=false;
  assert.deepEqual([...f.cardPlan(today).ready],[61,62]);
  assert.deepEqual([...f.cardPlan(today,true).ready],[240,61,0,40,31,62]);
  f.main().primary.open();
  const run=state.sessions.cardReview;
  assert.deepEqual([...run.ids],[240,61,0,40]);
  rate(state,240,today,true);
  run.pos++;run.results.push(true);
  rate(state,61,today);
  const saved=window.CleanProfile.copy(state),next=fixture(saved);
  assert.equal(GoalCard.resume(saved,today,topics,[0,40]),null);
  assert.equal(next.main().primary.cta,'Continue review');
  const week=next.openWeek();
  assert.equal(week.label,'Resume 2 flashcards');
  week.go();
  const paused=saved.sessions.cardReview;
  assert.deepEqual([...paused.ids],[240,0,40]);
  assert.deepEqual([...paused.results],[true]);
  assert.equal(paused.pos,1);
  assert.equal(saved.chapter,2);
});

test('a paused review owns its slot across deck and grade switches until resolved',()=>{
  const state=done(),f=fixture(state);
  rate(state,61,today-1);
  rate(state,150,today-2);
  f.main().primary.open();
  const paused=state.sessions.cardReview;
  assert.deepEqual([...paused.ids],[31,61]);
  f.context.fromGoalReview=false;
  assert.equal(f.cardPlan(today).blocked,true);
  f.reviewCards();
  assert.equal(state.sessions.cardReview,paused);
  state.chapter=3;
  f.context.window.ClassCloud.g12=true;
  assert.deepEqual([...f.cardPlan(today,true).ready],[]);
  f.context.fromGoalReview=true;
  f.reviewCards();
  assert.equal(state.sessions.cardReview,paused);
  rate(state,31,today,true);
  rate(state,61,today,true);
  assert.deepEqual([...f.cardPlan(today,true).ready],[150]);
  f.reviewCards();
  assert.deepEqual([...state.sessions.cardReview.ids],[150]);
});

test('a stale Today action cannot switch levels or start after the Shanghai day changes',()=>{
  for(const change of ['grade','chapter','both','date']){
    const state=done(),f=fixture(state);
    rate(state,61,today-1);
    rate(state,150,today-1);
    const task=f.main().primary;
    if(change==='chapter'||change==='both')state.chapter=3;
    if(change==='grade'||change==='both')f.context.window.ClassCloud.g12=true;
    if(change==='date')f.context.day=()=>today+1;
    task.open();
    assert.equal(state.sessions.cardReview,undefined,change);
    if(change==='grade'||change==='chapter')assert.deepEqual([...f.cardPlan(today,true).ready],[]);
  }
});

test('a same-day Again retry can resume but no review can replace another chapter’s application',()=>{
  const state=done(),f=fixture(state);
  rate(state,31,today);
  const retry=state.sessions.cardReview={day:today,title:'Review',cards:true,ids:[31],pos:0,results:[]};
  assert.equal(f.cardPlan(today,true).paused,retry);
  assert.equal(f.cardPlan(today).paused,null);
  const apply=state.sessions.apply={day:today,ids:[14],pos:0,item:1,results:[false],hintUsed:true};
  f.cardFinish({},[60],[]);
  assert.deepEqual(f.actions.map(a=>a.label),['Back to flashcards']);
  assert.equal(state.sessions.apply,apply);
  delete state.sessions.apply;
  f.actions.length=0;
  f.cardFinish({},[31],[]);
  assert.deepEqual(f.actions.map(a=>a.label),['Back to flashcards']);
  f.actions.length=0;
  f.cardFinish({},[60],[]);
  assert.ok(f.actions.some(a=>a.label==='Try one question'));
});

test('Mistakes and the deck can reopen the one saved question outside the active chapter',()=>{
  for(const [chapter,id,ids,source] of [[2,16,[40,42],1],[3,0,[0],1],[2,60,[150],13]]){
    const state=done();
    state.chapter=chapter;
    for(const k of ids)rate(state,k,today,true);
    const f=fixture(state);
    f.context.window.ClassCloud.g12=chapter===3;
    f.context.slot='cardMistake';
    f.cardFinish({},[ids[0]],[]);
    f.actions.find(a=>a.label==='Try one question').run();
    const apply=state.sessions.apply;
    assert.equal(apply.ids[0],id);
    apply.item=1;
    for(const answered of [false,true]){
      apply.results=answered?[false]:[];
      const before=JSON.stringify(state);
      const label=(answered?'View feedback':'Resume question')+' · Ch. '+source+' · Skill '+id;
      assert.equal(f.cardPlan(today,true).apply,null);
      assert.ok(!f.cardPlan(today,true).otherApply);
      const deck=f.cardPlan(today);
      assert.equal(deck.otherApply,apply);
      for(const show of [()=>f.cardToolbar(deck),()=>f.personalIssues({},[],ids)]){
        f.actions.length=0;show();
        const links=f.actions.filter(a=>a.label===label);
        assert.equal(links.length,1);
        assert.equal(links[0].run(),apply);
      }
      assert.equal(JSON.stringify(state),before);
    }
    apply.item=999;
    assert.equal(f.cardPlan(today).otherApply,null);
    delete state.sessions.apply;
    f.context.start=()=>assert.fail('A stale link must not start another question');
    assert.doesNotThrow(()=>f.actions[0].run());
    assert.equal(state.sessions.apply,undefined);
  }
});
