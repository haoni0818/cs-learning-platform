'use strict';

const test = require('node:test'), assert = require('node:assert/strict');
const {readFileSync} = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = file => readFileSync(path.join(__dirname,'..',file),'utf8');

// Keep the production offsets for the eighteen injected topics. Use the
// actual exam registry so the topic sizes and unused slots come from the bank.
const early = Array.from({length:18},()=>({cards:Array(4).fill({}),skills:Array(3).fill({})}));
const points = read('bank_data/exam_points_v1.json');
const window = {};
for (const name of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
  'exam-points','networks','recall','week-one','clean-profile','topic-plan','study-resume']) {
  const code = read('deploy/vercel/'+name+'.js');
  vm.runInNewContext(code.replace('/*NETWORK_TOPICS*/[]',()=>JSON.stringify(early))
    .replace('/*EXAM_BANK*/null',()=>points),{window},{filename:name+'.js'});
}
const {GuestNetworks:net,GuestRecall:recall,TopicPlan:plan,StudyResume:resume,CleanProfile} = window;
const topics = Array.from({length:6},()=>({skills:Array(4).fill({})})).concat(net.topics);
const today = 20817;

test('a final exam topic is eligible with its own registered skill count',()=>{
  for (const [topic,unit] of topics.entries()) {
    if (!unit.examChapter) continue;
    const chapter = unit.examChapter;
    const state = {chapter:chapter>=13?3:chapter===2?2:chapter+1,passed:{}};
    for (const id of net.skills) {
      if (net.inChapter(state,Math.floor(id/4)) && Math.floor(id/4)!==topic) state.passed[id]=true;
    }
    const ids = Array.from(unit.skills,(_,j)=>4*topic+j);
    const next = plan.closest(state,topics,today);
    assert.equal(next?.topic,topic,unit.name);
    assert.equal(next.total,ids.length);
    assert.deepEqual([...next.remaining],ids);
    for (const index of [0,1,2]) recall.assess(state,ids[0],index,true,false);
    assert.deepEqual([...plan.closest(state,topics,today).remaining],ids.slice(1));
    for (const id of ids.slice(1)) state.passed[id]=true;
    assert.equal(plan.closest(state,topics,today),null);
  }
});

test('imported G11 and G12 exam sessions retain the draft and final feedback',()=>{
  for (const [chapter,topic,ids] of [[2,68,[272,273,274,275]],[3,84,[336,337]]]) {
    for (const key of ['focus','skills-'+topic]) {
      const run = {day:today-1,ids,item:2,pos:1,results:[true],hintUsed:true};
      const state = CleanProfile.copy({chapter,sessions:{[key]:run},passed:{[ids[0]]:true}});
      assert.equal(state.sessions[key].item,2);
      assert.equal(state.sessions[key].hintUsed,true);
      const next = plan.closest(state,topics,today);
      assert.equal(next?.key,key);
      assert.equal(next?.resume,true);
      assert.equal(resume.topicKey(state,topics,topic,today),key);
      assert.equal(resume.find(state,topics,today)?.note,'Question 2 of '+ids.length);
      state.sessions[key].pos=ids.length-1;
      state.sessions[key].results=ids.map(()=>true);
      for (const id of ids) state.passed[id]=true;
      const saved = CleanProfile.copy(state);
      assert.equal(resume.find(saved,topics,today)?.note,'Feedback for question '+ids.length+' of '+ids.length);
      assert.equal(resume.find({...saved,chapter:chapter===3?2:3},topics,today),null);
    }
  }
});

test('neither extra slots nor a forged exam chapter can expand an ordinary topic',()=>{
  for (const [topic,count] of [[0,2],[6,2],[6,4],[68,3],[84,4]]) {
    const altered = topics.slice();
    altered[topic]={...topics[topic],examChapter:topics[topic].examChapter??2,skills:Array(count).fill({})};
    const focus = {day:today,ids:[4*topic],pos:0,results:[]};
    assert.equal(plan.pending({sessions:{focus}},altered,today),null);
    assert.equal(plan.resumable(focus,altered,topic,today,true),false);
  }
  for (const ids of [[336,338],[336,336],[336,340]]) {
    const focus = {day:today,ids,pos:0,results:[]};
    assert.equal(plan.pending({sessions:{focus}},topics,today),null);
  }
});
