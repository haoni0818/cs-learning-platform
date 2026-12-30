'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const window = {GuestNetworks:{notesChapter:()=>1}};
for (const name of ['recall','week-one','transfer','goal-week','clean-profile','topic-plan','study-resume']) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),{window});
}
const {GuestRecall:recall, TopicPlan:plan, StudyResume:resume} = window;
const today = 21000, key = 'skills-0';

test('a resumed network topic keeps its explanation and returns to the correct place',()=>{
  const study = fs.readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
  const source = ['topicResults','roundActions'].map(name=>
    study.match(new RegExp('^  function '+name+'\\(end,missed\\)\\{[\\s\\S]*?^  \\}', 'm'))[0]).join('\n');
  for(const inCourse of [true,false]){
    const actions=[],offers=[];
    let destination;
    vm.runInNewContext(source+'\nroundActions({},[])',{
      state:{},session:{ids:[24,25,26]},slot:'skills-6',topics:[],fromGoalReview:false,save(){},day:()=>today,
      add(){},button:(_,kind,label,go)=>actions.push({kind,label,go}),currentTopic:t=>t===6&&inCourse,
      window:{ChapterReview:{similar:()=>({})},NetworkExplain:{offer:(_,env,topic)=>offers.push(topic)}},
      choosePractice:t=>destination=t,backToToday:()=>destination='today'
    });
    assert.deepEqual(offers,[6]);
    assert.equal(actions.length,1);
    assert.equal(actions[0].label,inCourse?'Back to practice':'Back to today');
    actions[0].go();
    assert.equal(destination,inCourse?6:'today');
  }
});
const topics = [{name:'Number systems',skills:Array.from({length:4},(_,id)=>({
  items:Array.from({length:9},(_,i)=>({prompt:'Question '+id+'-'+i}))
}))}];
const copy = state => JSON.parse(JSON.stringify(window.CleanProfile.copy(state)));

function paused() {
  const state = {days:[],passed:{0:true,1:true},sessions:{},tries:{0:3,1:1}};
  for (const i of [0,1,2]) recall.assess(state,0,i,true,false);
  const {ids,due} = plan.practice(state,topics,0,today);
  assert.deepEqual(Array.from(ids),[1,2,3]);
  state.sessions[key] = {day:today,ids,scheduled:due,title:topics[0].name,cards:false,optional:false,
    results:[true],variants:{1:3},pos:1,item:4,hintUsed:true};
  return state;
}

function miss(state,day) {
  recall.remember(state,0,5,false,2,undefined,day);
  recall.assess(state,0,5,false,false);
  state.tries[0]++;
  assert.ok(recall.record(state,0,5,day,false,false,false));
  assert.equal(recall.mastered(state,0),false);
}

test('a later miss from Mastered skills leaves the paused topic and its feedback resumable',()=>{
  for (const day of [today,today+1]) {
    const state = paused();
    assert.equal(resume.find(state,topics,today).key,key);
    miss(state,day);
    const saved = copy(state), before = JSON.stringify(saved);
    assert.equal(resume.find(saved,topics,day)?.note,'Question 2 of 3');
    assert.equal(plan.closest(saved,topics,day).key,key);
    assert.equal(JSON.stringify(saved),before);
    assert.equal(saved.sessions[key].hintUsed,true);
    assert.equal(saved.sessions[key].item,4);
    assert.equal(plan.practice(saved,topics,0,day).pending.has(0),true);
    saved.sessions[key].results.push(false);
    saved.sessions[key].variants[2] = 4;
    assert.equal(resume.find(copy(saved),topics,day)?.note,'Feedback for question 2 of 3');
  }
});

test('unrelated history and incomplete or invalid topic slots cannot justify a missing skill',()=>{
  const rejected = state => assert.equal(plan.resumable(state.sessions[key],topics,0,today,false,state),false);
  for (const day of [today-1,today+1]) {
    const state = paused();
    miss(state,day);
    rejected(state);
  }
  const state = paused();
  miss(state,today);
  const run = state.sessions[key];
  for (const change of [{optional:true},{title:'Review'},{title:'Retry'},{cards:true},{catchUp:{}},
    {optional:undefined},{item:undefined},{item:99},{variants:{}},{variants:{1:99}},
    {variants:{1:3,2:5}},{ids:[1,2]},{ids:[1,2,2]},{ids:[1,2,4]},{scheduled:[0]},
    {ids:[1,2,3,,]},{results:new Array(1)}]) {
    rejected({...state,sessions:{[key]:{...run,...change}}});
  }
  rejected({...state,passed:{}});
  rejected({...state,reviews:{}});
  rejected({...state,reviews:{0:{...state.reviews[0],due:0}}});
});
