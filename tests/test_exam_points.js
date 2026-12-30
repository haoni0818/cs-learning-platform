'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

// The production builder injects eighteen pre-existing network and G12
// topics. Their contents do not affect the append-only IDs under test.
function topic(i){
  return {name:'Topic '+i,cards:Array(4).fill({}),
    skills:Array.from({length:i<6?4:3},()=>({items:Array(4).fill({})}))};
}
const early=JSON.stringify(Array.from({length:18},(_,i)=>topic(i+6)));
const pointData=fs.readFileSync(path.join(__dirname,'../bank_data/exam_points_v1.json'),'utf8');
const window={ClassCloud:{g12:false}};
for(const file of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
  'exam-points','networks','recall','card-plan','week-one','transfer','follow-up','paper-focus',
  'personal-review','weekly-goal','g11-plan','g11-daily']){
  const text=fs.readFileSync(path.join(__dirname,'../deploy/vercel',file+'.js'),'utf8');
  vm.runInNewContext(text.replace('/*NETWORK_TOPICS*/[]',early).replace('/*EXAM_BANK*/null',()=>pointData),
    {window},{filename:file+'.js'});
}
const {GuestNetworks:net,GuestRecall:recall,GoalCard:cards,GuestCards:deck,G11Daily:daily}=window;
const topics=Array.from({length:6},(_,i)=>topic(i)).concat(net.topics);
const fresh=()=>({days:[],goalCards:{},logs:{},tries:{},sessions:{},cards:{},passed:{}});
const examSkills=net.skills.filter(id=>id>=272);
const byId=(a,b)=>a-b;

test('the update warning accepts every installed topic, variant and card including old partial rounds',()=>{
  const state=fresh();
  state.recent={};
  for(const id of recall.networks.skills){
    state.tries[id]=1;
    state.recent[id]=net.variantCount(id)-1;
  }
  for(const id of recall.networks.cards)state.cards[id]=id%2===0;
  assert.equal(recall.needsBank(state),false);
  for(const id of examSkills){
    const first={day:20816,ids:[1,id,2],results:[true],pos:1,item:net.variantCount(id)-1};
    assert.equal(recall.needsBank({...fresh(),sessions:{daily:first}}),false);
    first.item++;
    assert.equal(recall.needsBank({...fresh(),sessions:{daily:first}}),true);
  }
});

test('reviewed marks require the correct paper, part, total and cap',()=>{
  const {match,permits}=window.ExamPractice;
  const {links,conditional}=JSON.parse(pointData);
  let checked=0;
  for(const [id,[total,parts]] of Object.entries(links)){
    for(const [part,[skill,max]] of Object.entries(parts)){
      const gap={part:id.split('_').at(-1).toUpperCase()+part,max,score:max-1};
      assert.equal(match(id,total,gap),skill);
      assert.equal(match(id,total+1,gap),null);
      assert.equal(match(id,total,{...gap,max:max+1}),null);
      assert.equal(match(id,total,{...gap,score:max}),null);
      assert.equal(match(id,total,{...gap,part:'Q99'+part}),null);
      assert(permits(id,total,skill));
      assert(!permits(id,total+1,skill));
      assert(!permits(id,total,String(skill)));
      checked++;
    }
  }
  assert.equal(checked,52);
  for(const [id,[total,parts]] of Object.entries(conditional)){
    for(const [part,rows] of Object.entries(parts)){
      const gap={part:id.split('_').at(-1)+part,max:rows[0][1],score:0,loss:'More detail needed.'};
      assert.equal(match(id,total,gap),null);
    }
  }
});

test('a mixed part uses the stated loss only and skips ambiguous evidence',()=>{
  const {match}=window.ExamPractice;
  const choose=loss=>match('9618_s26_12_q2',13,{score:1,max:3,part:'Q2(b)',loss,
    credit:'Range check',fix:'A format check may also be useful.'});
  assert.equal(choose('No upper limit check.'),290);
  assert.equal(choose('Missing date format.'),289);
  assert.equal(choose('Range check and format check both omitted.'),null);
  assert.equal(choose('This is incomplete.'),null);
});

test('only a matching unlocked paper can personalise a future round, with no answer or comment stored',()=>{
  const review=window.PersonalReview,id='9618_s22_32_q1',s={...fresh(),chapter:3};
  const meta={id,chapters:[13]};
  const mark={max:9,score:8,parts:[{part:'Q1(a)',max:7,score:7},
    {part:'Q1(b)(ii)',score:0,max:1,loss:'private text',fix:'feedback'},
    {part:'Q1(b)(iii)',score:1,max:1}]};
  for(const bad of [{...meta,id:'9618_s22_32_q2'},{...meta,locked:true}]){
    review.note(s,id,50,8,9,bad,mark);
    assert.equal(s.pastFocus,undefined);
  }
  review.note(s,id,50,8,9,meta,mark);
  assert.deepEqual(JSON.parse(JSON.stringify(s.pastFocus)),{[id]:[50,8,9,316]});
  assert.equal(review.focus(s,51,[316])?.id,316);
  assert.equal(review.focus({...s,chapter:2},51,[316]),null);
  assert.equal(review.focus(s,57,[316]),null);
  assert.equal(review.clean({[id]:[50,8,9,318]}),undefined);
  const ids=[60,61,84];
  review.personalise({state:s,today:51,ids,due:[60],pool:[316]});
  assert.deepEqual(ids,[60,316,84]);
  review.note(s,id,52,9,9);
  assert.equal(s.pastFocus,undefined);
});

test('personalised G12 practice keeps the last exam point when the same strand has a spare slot',()=>{
  function replace(ids,id,{pick,due=[]}={}){
    const state={...fresh(),chapter:3,skillMisses:{[id]:[{index:0,corrected:false,via:4}]}};
    window.PersonalReview.personalise({state,today:20812,ids,due,pool:[id],pick});
    return ids;
  }
  assert.deepEqual(replace([68,84,332],60,{pick:84}),[60,84,332]);
  assert.deepEqual(replace([68,84,348],92,{due:[68]}),[68,92,348]);
  // No spare in this strand, or a new exam point takes the old one's place.
  assert.deepEqual(replace([68,84,332],60,{due:[68]}),[68,84,60]);
  assert.deepEqual(replace([68,84,332],316,{pick:84}),[68,84,316]);
  assert.deepEqual(replace([68,316,332],60),[68,316,60]);
});

test('the 71 exam cards transfer to distinct skills with 213 complete choice items',()=>{
  assert.equal(topics.length,91);
  assert.equal(examSkills.length,71);
  assert.equal(net.links.get(60),24);
  assert.equal(net.links.get(210),84);
  assert.equal(net.links.get(673),268);
  assert.equal(net.variantCount(271),undefined);
  assert.equal(net.variantCount(351),undefined);
  assert.equal(net.variantCount(363),undefined);
  const seen=new Set();
  for(const [j,t] of window.ExamPoints.entries()){
    const i=68+j,ch=t.examChapter;
    assert.equal(topics[i],t);
    assert.equal(ch,j<=16?j+2:j<20?j+1:[19,19,20][j-20]);
    assert.equal(net.notesChapter(1,i),ch);
    assert.equal(net.isProgramming(i),ch>=19);
    assert(net.sketches[i-6]?.startsWith('M'));
    assert.equal(t.cards.length,t.skills.length);
    assert(t.skills.length>=2&&t.skills.length<=4);
    const key=ch===2?2:ch>=13?3:ch+1;
    for(let c=1;c<=13;c++)assert.equal(net.inChapter({chapter:c},i),c===key);
    for(const [k,skill] of t.skills.entries()){
      const id=4*i+k,card=10*i+k;
      assert.equal(net.links.get(card),id);
      assert.deepEqual([...cards.cardsFor(id)],[card]);
      assert(t.cards[k].front.trim()&&t.cards[k].back.trim()&&skill.name.trim());
      assert(deck.record(fresh(),card,100,true));
      assert.equal(net.variantCount(id),3);
      assert.equal(recall.pick(fresh(),id,10,4),null);
      assert.equal(skill.items.map(item=>item.key).sort(byId).join(','),'0,1,2');
      for(const item of skill.items){
        assert.equal(item.format,'choice');
        assert(item.prompt.trim()&&item.hint.trim()&&item.explanation.trim());
        assert.equal(item.options.length,3);
        assert.equal(new Set(item.options.map(v=>v.trim().toLowerCase())).size,3);
        assert(item.options.every(v=>v.trim()));
        assert.equal(item.options[item.key],item.answer);
        seen.add(item.prompt.trim());
      }
    }
    for(let k=t.skills.length;k<4;k++){
      assert.equal(net.variantCount(4*i+k),undefined);
      assert.equal(recall.pick(fresh(),4*i+k,100,3),null);
      assert.equal(deck.record(fresh(),10*i+k,100,true),false);
    }
  }
  assert.equal(seen.size,213);
});

test('regular and extra rotation include every eligible skill once and separate the G12 strands',()=>{
  for(let chapter=2;chapter<=13;chapter++)for(const extra of [true,false]){
    const state={...fresh(),chapter};
    const ids=net.cycle(state,50,extra);
    const all=net.skills.filter(id=>net.inChapter(state,Math.floor(id/4)));
    assert.deepEqual([...ids].sort(byId),[...all]);
    assert(ids[2]>=272);
    assert.equal(net.roundLabel(ids),net.labelFor(chapter));
    if(chapter===3){
      assert(ids[0]>=60&&ids[0]<84);
      assert(ids[1]>=84&&ids[1]<96);
      const makeup=window.WeeklyGoal.plan(state,topics,50,49);
      assert.equal(makeup.ids.length,3);
      assert.equal(new Set(makeup.ids.map(id=>net.isProgramming(Math.floor(id/4)))).size,2);
    }
  }
  const s={...fresh(),chapter:3},seen=new Set();
  for(let d=50;d<180&&seen.size<21;d++){
    const {id}=cards.pick(s,d,topics);
    seen.add(Math.floor(id/10));
    assert(deck.record(s,id,d,true));
    s.goalCards[d]=id;
  }
  assert.deepEqual([...seen].sort(byId),[15,16,17,18,19,20,21,22,23,79,80,81,82,83,84,85,86,87,88,89,90]);
});

test('lower attempt counts cannot crowd programming or theory out of later G12 rounds',()=>{
  const state={...fresh(),chapter:3};
  const programming=id=>net.isProgramming(Math.floor(id/4));
  for(let day=40;day<66;day++){
    const pool=net.cycle(state,day);
    const ids=net.mixG12(state,pool,day,[]);
    assert.equal(new Set(ids).size,3);
    assert.equal(new Set(ids.map(programming)).size,2);
    assert(ids.some(id=>id>=272));
    state.logs[day]=ids.map(id=>({id,index:0}));
    for(const id of ids)state.tries[id]=(state.tries[id]||0)+1;
  }
  const pool=net.cycle(state,66);
  const reserved=net.mixG12(state,pool,66,[60,64]);
  assert.deepEqual([...reserved.slice(0,2)],[60,64]);
  assert(programming(reserved[2]));
  const onlyTheory=pool.filter(id=>!programming(id));
  assert.equal(net.mixG12(state,onlyTheory,66,[]).length,3);
});

test('G11 weeks include all 37 new points without increasing daily workload or revealing pending answers',()=>{
  const seen=new Set(),reviews=new Set();
  for(const week of window.G11Plan.weeks){
    if(!week.chapter)continue;
    const state=fresh();
    for(let d=week.start;d<=Math.min(week.end,week.start+4);d++){
      const plan=daily.current(state,d,true);
      const pool=plan.scope.chapter?net.cycle(plan.scope,d):Array.from({length:24},(_,i)=>i);
      const ids=daily.mix(plan,d,pool,[]);
      assert.equal(ids.length,3);
      assert.equal(new Set(ids).size,3);
      assert(ids.every(id=>net.inChapter(plan.scope,Math.floor(id/4))));
      if(plan.point!==undefined){
        assert.equal(ids[2],plan.point);
        seen.add(plan.point);
        const due=ids.slice(0,2);
        assert.deepEqual([...daily.mix(plan,d,pool,due)].slice(0,2),[...due]);
        assert(!daily.mix(plan,d,pool,[],plan.point).includes(plan.point));
      }
      const card=daily.card(plan,d,topics,ids);
      assert(!ids.some(id=>cards.cardsFor(id).includes(card.id)));
      if(card.id>=680)reviews.add(card.id);
      for(const id of ids)state.tries[id]=(state.tries[id]||0)+1;
      state.logs[d]=ids.map(id=>({id,index:0,correct:true}));
      state.days.push(d);
      assert(deck.record(state,card.id,d,true));
      state.goalCards[d]=card.id;
    }
  }
  const g11=examSkills.filter(id=>!net.inChapter({chapter:3},Math.floor(id/4)));
  assert.equal(g11.length,37);
  assert.deepEqual([...seen].sort(byId),[...g11]);
  assert(reviews.size>0);
});

test('a miss gets both alternatives before the delayed source check, with no false mastery',()=>{
  for(const id of examSkills){
    const s=fresh(),source=id%3;
    assert.equal(recall.record(s,id,3,100,false),false);
    assert(recall.record(s,id,source,100,false,false,false));
    const seen=new Set([source]);
    // Missed day 100, so checks fall on Mondays 102, 109 and 116.
    for(const d of [102,109]){
      const next=recall.pick(s,id,d,3);
      assert(!seen.has(next));
      seen.add(next);
      recall.assess(s,id,next,true,false);
      assert(recall.record(s,id,next,d,true,true,false));
      assert(!recall.mastered(s,id));
    }
    assert.equal(seen.size,3);
    const last=recall.pick(s,id,116,3);
    assert.equal(last,source);
    recall.assess(s,id,last,true,false);
    assert(recall.record(s,id,last,116,true,true,false));
    assert(recall.mastered(s,id));
    assert.equal(recall.queue(s,116)[0].status,'kept');
  }
});
