'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
// Use the same original questions and append order as build_vercel.py.
const [first,advanced]=JSON.parse(execFileSync(process.env.PYTHON||
  (process.platform==='win32'?'python':'python3'),['-B','-X','utf8','-c',
  'import json;from scripts.build_vercel import bank,public_topics;print(json.dumps([bank()["topics"],public_topics()]))'
],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024}));
const examBank=read('bank_data/exam_points_v1.json');
const window={};
for(const name of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
  'exam-points','networks','recall','paper-focus','chapter-bank','chapter-round','chapter-review',
  'topic-plan','study-resume','week-one','clean-profile']){
  const source=read('deploy/vercel/'+name+'.js')
    .replace('/*NETWORK_TOPICS*/[]',()=>JSON.stringify(advanced))
    .replace('/*EXAM_BANK*/null',()=>examBank);
  vm.runInNewContext(source,{window},{filename:name+'.js'});
}
vm.runInNewContext(read('web/school-ui/chapter-check.js'),{window});
vm.runInNewContext(read('web/school-ui/mastery-map.js'),{window});
const {GuestNetworks:net,GuestRecall:recall,ChapterBank:{build},ChapterCheck:{plan}}=window;
const topics=first.concat(net.topics),day=21000;
const item=(id,i)=>topics[Math.floor(id/4)].skills[id%4].items[i];
const plain=value=>JSON.parse(JSON.stringify(value));
const traces=[232,233,234];
const theory=[60,61,62,64,65,66,68,69,70,72,73,74,76,77,78,80,81,82];
const theoryCount=net.variantCount(60);
const networkGroups=[[32,33,34,36,37,38,48,49,50],[40,41,42,44,45,46,56,57,58],
  [24,25,26,28,29,30,52,53,54]];
const networks=networkGroups.flat();
const programming=[84,85,86,88,89,90,92,93,94];
const transfer19=[352,353,354,356,357],transfer20=[360,361,362];
const expandedExam=JSON.parse(examBank).topics.length>20;
const transfers=expandedExam?[...transfer19,...transfer20]:[];
const codeCount=net.variantCount(84);
const bcdCount=topics[0].skills[3].items.length,traceCount=net.variantCount(traces[0]);
const unitCount=topics[0].skills[0].items.length,bitmapCount=topics[3].skills[2].items.length;

test('a solution just shown in a Quick check cannot supply the next practice win when a fresh variant exists',()=>{
  // Each append-only release changes the deterministic shuffle. Use an
  // actual same-day collision from each installed question bank.
  const d=unitCount===17?20853:unitCount===13?20917:bcdCount===24?20817:20844,id=8,n=topics[2].skills[0].items.length;
  const state={sessions:{},days:[d],tries:{},guide:'skip',passed:{},cards:{},recent:{}};
  for(const t of [d-2,d-1]){
    const index=recall.pick(state,id,t,n);
    recall.assess(state,id,index,true,false);
    state.recent[id]=index;state.tries[id]=(state.tries[id]||0)+1;
    recall.record(state,id,index,t,true,false,false);state.passed[id]=true;
  }
  const prior=recall.pick(state,id,d,n);
  const questions=plan({...build({topics,state,chapter:1,day:d}),chapter:1,seed:d+'-1-0-false'});
  assert.ok(questions.some(q=>q.skill===id&&q.variant===prior));
  const first={items:questions.map(({skill,variant})=>({skill,variant})),results:questions.map(()=>true)};
  state.chapterChecks={1:{day:d,seq:1,first}};
  for(const q of questions)window.ChapterRound.record(state,q,true,undefined,d);
  const before=JSON.stringify(state);
  const next=recall.pick(state,id,d,n);
  assert.notEqual(next,prior);
  assert.ok(!recall.wins(state,id).includes(next));
  assert.equal(recall.mastered(state,id),false);
  assert.equal(JSON.stringify(state),before);
  assert.equal(recall.pick(window.CleanProfile.copy(state),id,d,n),next);
  state.chapterChecks[1].day=d-1;
  assert.equal(recall.pick(state,id,d,n),prior);
});

// The five distinct Ch 2 topics in the mobile regression. Only the
// prefix with a recorded response is evidence that a skill was tried.
function checked(results){
  const items=[56,52,44,26,32].map(skill=>({skill,variant:0}));
  const state={chapter:2,days:[],cards:{},sessions:{},tries:{},recent:{},passed:{},
    chapterChecks:{2:{seq:1,day,first:{items,results}}}};
  results.forEach((right,i)=>window.ChapterRound.record(state,items[i],right,undefined,day));
  return window.CleanProfile.copy(state);
}
function mapSummary(state,chapter){
  const map=window.MasteryMap;
  const model=map.buildGuest(state,topics,i=>net.notesChapter(null,i),recall);
  return map.chapterSummary(model.chapters.find(c=>c.chapter===chapter));
}

test('a cleaned check shows attempted topics as Learning without awarding mastery or a Daily',()=>{
  for(const results of [[],[true,false],[true,true,true,true,true],[true,false,true,false,true]]){
    const state=checked(results),save=plain(state),c=state.chapterChecks[2];
    const attempted=c.first.items.slice(0,results.length).map(q=>q.skill);
    assert.deepEqual(plain(c.tried||[]),plain(attempted));
    const summary=mapSummary(state,2);
    assert.deepEqual(plain(summary.display),{learning:results.length,unseen:10-results.length,mastered:0});
    assert.equal(summary.proven,0);
    assert.equal(mapSummary(state,1).display.learning,0);
    assert.deepEqual(plain(state.days),[]);
    assert.deepEqual(plain(state.passed),{});
    assert.equal(Object.keys(state.skillWins||{}).length,0);
    assert.equal(recall.queue(state,day).length,0);
    assert.deepEqual(plain(state),save);
  }
});

test('coverage survives a new check, but reserved slots, wrong chapters and invalid variants do not count',()=>{
  const state=checked([true]);
  const check=state.chapterChecks[2];
  check.tried.push(56,27,0,'26',{skill:26});
  check.seq++;
  check.first={items:[{skill:26,variant:net.variantCount(26)},{skill:32,variant:0}],results:[true]};
  const clean=window.CleanProfile.copy(state);
  assert.deepEqual(plain(clean.chapterChecks[2].tried),[56]);
  assert.equal(mapSummary(clean,2).display.learning,1);
});

test('one practice answer starts a topic, while only an unaided success contributes a win',()=>{
  for(const assisted of [true,false]){
    const state={days:[],passed:{0:true},tries:{0:1},sessions:{},cards:{}};
    recall.assess(state,0,0,true,assisted);
    const stored=window.CleanProfile.copy(state);
    assert.deepEqual(plain(mapSummary(stored,1).display),{learning:1,unseen:5,mastered:0});
    assert.equal(recall.wins(stored,0).length,assisted?0:1);
  }
});

test('manual practice pins a fresh missed skill across reload without early delayed credit',()=>{
  const state=checked([true,false,true,false,true]),topic=6,id=26;
  const review=window.ChapterReview,miss=state.skillMisses[id][0];
  const prior=plain(state),next=review.practice(state,topic,topics,day);
  assert.equal(next.id,id);
  assert.notEqual(item(id,next.index).prompt,item(id,miss.index).prompt);
  assert.equal(review.pick(state,id,day,topics),null);
  assert.equal(review.confirm(state,id,next.index,day,true,false,topics),false);
  assert.deepEqual(plain(state),prior);
  state.sessions['skills-6']={day,ids:[id,24,25],pos:0,results:[],variants:{[id]:next.index}};
  const stored=window.CleanProfile.copy(state);
  assert.equal(window.StudyResume.find(stored,topics,day).key,'skills-6');
  assert.equal(stored.sessions['skills-6'].variants[id],next.index);
  assert.equal(review.practice(stored,topic,topics,day),undefined);
  assert.deepEqual(plain(stored.skillMisses[id][0]),plain(miss));
  assert.deepEqual(plain(stored.days),[]);
  assert.equal(stored.sessions.daily,undefined);
  stored.skillMisses[id][0].quickPassed=day;
  assert.equal(window.CleanProfile.copy(stored).skillMisses[id][0].quickPassed,undefined);
});

test('a hint survives an unfinished Daily, rotating wins and another missed question',()=>{
  const {ChapterReview:r,CleanProfile:profile}=window;
  const id=24,topic=6,today=recall.dueFor(day,0,false);
  const alternatives=net.variantCount(id)===20?[4,8,12,16]:[1,2,3];
  const earlier=alternatives.slice(0,-1),hinted=alternatives.at(-1),last=earlier.at(-1);
  const state={days:[],sessions:{},recent:{24:last},skillWins:{24:earlier},tries:{24:earlier.length}};
  window.ChapterRound.record(state,{skill:id,variant:0},false,undefined,day);
  assert.equal(r.pick(state,id,today,topics).index,hinted);
  r.note(state,id,hinted);
  assert.equal(r.confirm(state,id,hinted,today,true,true,topics),false);
  state.recent[id]=hinted;
  recall.assess(state,id,earlier[0],false,false);
  state.recent[id]=earlier[0];
  const saved=profile.copy(state);
  assert.deepEqual(plain(saved.checkSeen[id]).sort((a,b)=>a-b),[0,...alternatives]);
  assert.equal(r.pick(saved,id,today,topics),null);
  assert.equal(r.exhausted(saved,id,0,today,topics),true);
  for(const i of [...alternatives.slice(1),alternatives[0]]){
    const plan=window.TopicPlan.practice(saved,topics,topic,today);
    assert.equal(plan.quick,undefined);
    assert.equal(plan.repeat.index,i);
    assert.equal(plan.ids[0],id);
    assert.equal(r.confirm(saved,id,i,today,true,false,topics),false);
    saved.recent[id]=i;
  }
  assert.deepEqual(plain(saved.days),[]);
  assert.equal(recall.pendingCheck(saved,id),true);
  saved.checkSeen={24:[1,1,'private',-1,999],25:[1,2],8888:[0]};
  assert.deepEqual(plain(profile.copy(saved).checkSeen),{24:[1]});
  saved.skillMisses[id][0].quickPassed=today;
  assert.equal(profile.copy(saved).checkSeen,undefined);
});

test('a previously hinted item cannot become fresh by clearing wins and rotating recent',()=>{
  if(theoryCount<16)return;
  const {ChapterReview:r,CleanProfile:profile}=window;
  const id=72,today=recall.dueFor(day,0,false);
  const state={days:[],sessions:{},recent:{72:8},skillWins:{72:[4,8]},tries:{72:2}};
  window.ChapterRound.record(state,{skill:id,variant:0},false,undefined,day);
  const hinted=r.pick(state,id,today,topics).index;
  assert.ok([12,16].includes(hinted));
  r.note(state,id,hinted);
  state.recent[id]=hinted;
  r.note(state,id,10);
  recall.assess(state,id,10,false,false);
  state.recent[id]=10;
  const saved=profile.copy(state);
  for(const i of [4,8,hinted,10])assert.equal(r.confirm(saved,id,i,today,true,false,topics),false);
  const next=r.pick(saved,id,today,topics);
  if(theoryCount===16)return assert.equal(next,null);
  assert.equal(next.index,hinted===12?16:12);
  assert.ok(r.confirm(saved,id,next.index,today,true,false,topics));
  assert.equal(profile.copy(saved).checkSeen,undefined);
});

test('later independent recall leaves the original intact and no longer prioritises that gap',()=>{
  const state=checked([true,true,true,false,true]),id=26;
  const later=recall.dueFor(day,0,false),review=window.ChapterReview;
  const book=(s,t)=>plain(recall.book(s,t).find(r=>r.id===id));
  const weak=(s,t)=>build({topics,state:s,chapter:2,day:t}).weak.includes(id);
  const retry=review.pick(state,id,later,topics);
  assert.ok(retry);
  assert.equal(book(state,day).retry,0);
  assert.equal(weak(state,day),true);
  assert.equal(review.confirm(state,id,retry.index,later,true,true,topics),false);
  assert.equal(book(state,later).retry,0);
  assert.equal(review.confirm(state,id,retry.index,later,true,false,topics),true);
  const restored=window.CleanProfile.copy(state),before=plain(restored);
  assert.deepEqual(book(restored,later),{id,status:'recalled',delay:later-day});
  assert.equal(weak(restored,later),false);
  assert.equal(restored.skillMisses[id][0].corrected,false);
  assert.equal(book(restored,day).retry,0);
  assert.equal(mapSummary(restored,2).proven,0);
  assert.deepEqual(plain(restored),before);
  recall.remember(restored,id,0,true,4,undefined,later);
  assert.equal(book(restored,later).status,'recalled');
  assert.equal(restored.skillMisses[id][0].corrected,true);
  recall.remember(restored,id,0,false,4,undefined,later);
  assert.equal(book(restored,later).retry,0);
  assert.equal(weak(restored,later),true);
  assert.equal(review.pick(restored,id,later,topics),null);
  assert.equal(restored.skillMisses[id][0].quickPassed,undefined);
  assert.deepEqual(plain(restored.days),[]);
});

test('a quick check feeds Mistakes across courses, only an exact retry repairs the original',()=>{
  for(const chapter of [1,2,19]){
    const first=build({topics,chapter,day}).items[0];
    const id=first.skill,record=window.ChapterRound.record;
    const state={days:[],sessions:{},recent:{},tries:{},cards:{},passed:{}};
    record(state,first,false,undefined,day);
    const stored=window.CleanProfile.copy(state);
    assert.deepEqual(plain(stored.skillMisses[id]),[{index:0,via:4,quickCheck:true,quickDay:day,corrected:false}]);
    assert.equal(stored.recent[id],0);
    assert.equal(recall.book(stored,day).find(r=>r.id===id).status,'extra');
    assert.ok(build({topics,state:stored,chapter,day}).weak.includes(id));
    record(stored,{skill:id,variant:1},true,undefined,day);
    assert.equal(stored.skillMisses[id][0].corrected,false);
    record(stored,first,true,undefined,day);
    assert.equal(stored.skillMisses[id][0].corrected,true);
    assert.equal(stored.skillMisses[id][0].quickCheck,true);
    assert.equal(stored.skillMisses[id][0].quickDay,day);
    assert.equal(recall.queue(stored,day).length,0);
    assert.deepEqual(plain(stored.days),[]);
    assert.deepEqual(plain(stored.tries),{});
    assert.deepEqual(plain(stored.passed),{});
    assert.equal(recall.wins(stored,id).length,0);
  }
});

test('a chapter miss keeps an in-flight daily variant and the existing error source',()=>{
  const daily={day,ids:[0,1,2],item:5,pos:0,results:[]};
  const state={sessions:{daily},recent:{0:3}};
  recall.remember(state,0,0,false,1);
  window.ChapterRound.record(state,{skill:0,variant:0},false,undefined,day);
  assert.equal(state.skillMisses[0].length,1);
  assert.equal(state.skillMisses[0][0].via,5);
  assert.equal(state.recent[0],3);
  assert.deepEqual(state.sessions.daily,{day,ids:[0,1,2],item:5,pos:0,results:[]});
});

test('all real chapter prompts map back to the same skill and variant, with no solution data',()=>{
  // Course banks and appended exam points can expand independently. Check each whole
  // release against a known total rather than accepting any bank size.
  assert.ok([16,24,32].includes(bcdCount));
  assert.ok([4,8].includes(traceCount));
  assert.ok([4,16,20].includes(codeCount));
  assert.ok([4,16,20].includes(theoryCount));
  for(const group of networkGroups){
    const count=net.variantCount(group[0]);
    assert.ok([4,20].includes(count));
    for(const id of group)assert.equal(net.variantCount(id),count);
  }
  for(const id of theory)assert.equal(net.variantCount(id),theoryCount);
  for(const id of programming)assert.equal(net.variantCount(id),codeCount);
  assert.deepEqual(plain(net.examSkills(19)),[344,345,346,...(expandedExam?transfer19:[])]);
  assert.deepEqual(plain(net.examSkills(20)),[348,349,350,...(expandedExam?transfer20:[])]);
  for(const id of transfers){
    assert.equal(net.variantCount(id),3);
    assert.equal(recall.variant(id,2),true);
    assert.equal(recall.variant(id,3),false);
  }
  for(const id of traces){
    assert.equal(net.variantCount(id),traceCount);
    assert.equal(recall.variant(id,traceCount-1),true);
    assert.equal(recall.variant(id,traceCount),false);
  }
  assert.ok([9,13,17].includes(unitCount));
  assert.equal(bitmapCount,unitCount===17?32:unitCount===13?24:16);
  if(unitCount===17)assert.equal(bcdCount,32);
  if(unitCount===13)assert.equal(bcdCount,24);
  const paper3=[21,21,21,21,21,27].map(n=>n+3*(theoryCount-4));
  const communication=120+networks.reduce((extra,id)=>extra+net.variantCount(id)-4,0);
  const totals=[unitCount===17?450:unitCount===13?410:bcdCount===24?398:370,communication,84,84,60,60,45,84,42,traceCount===8?81:69,45,54,...paper3,
    expandedExam?24:9,(expandedExam?54:45)+9*(codeCount-4)];
  const keys=new Set();
  for(const [i,total] of totals.entries()){
    const chapter=i+1,bank=build({topics,chapter,day});
    assert.equal(bank.items.length,total,'Ch '+chapter);
    for(const ref of bank.items){
      assert.deepEqual(Object.keys(ref).sort(),['chapter','key','skill','topic','variant']);
      assert.equal(net.notesChapter(null,Math.floor(ref.skill/4)),chapter);
      assert.equal(ref.key,item(ref.skill,ref.variant).prompt.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase());
      keys.add(ref.key);
    }
    const picked=plan({...bank,chapter});
    assert.equal(picked.length,chapter===19&&!expandedExam?3:5);
    assert.equal(new Set(picked.map(row=>row.skill)).size,picked.length);
  }
  assert.equal(keys.size,totals.reduce((sum,n)=>sum+n,0));
  assert.equal(build({topics:topics.slice(0,6),chapter:20,day}).items.length,0);
});

test('an earlier three-question Chapter 19 check resumes in place after new skills are appended',()=>{
  const chapter=19;
  // The first 88 topics predate the two Chapter 19 additions and the Chapter 20 addition.
  const old=build({topics:topics.slice(0,88),chapter,day});
  const original=plan({...old,chapter,seed:day+'-19-0-false'});
  assert.equal(original.length,3);
  const items=original.map(({skill,variant})=>({skill,variant}));
  const state=window.CleanProfile.copy({chapter:3,days:[],sessions:{},tries:{},passed:{},cards:{},recent:{},
    chapterChecks:{19:{seq:1,day,first:{items,results:[true]}}}});
  const resume=window.StudyResume.find(state,topics,day+1);
  assert.equal(resume.kind,'check');
  assert.equal(resume.chapter,chapter);
  assert.equal(resume.note,'Question 2 of 3');
  assert.deepEqual(plain(state.chapterChecks[19].first.items),plain(items));
  const before=plain(state),{skill,variant}=items[1];
  let prompt,heading;
  const add=(_,tag,cls,text)=>{
    if(cls==='cc-label')heading=text;
    return {setAttribute(){},replaceChildren(){},showModal(){},focus(){},classList:{add(){}}};
  };
  // Even a new Daily reservation cannot replace the question already on screen.
  const daily=()=>({day:day+1,ids:[skill],item:variant,pos:0,results:[]});
  const opened=window.ChapterRound.mount({},{chapter,state,day:()=>day+1,topics,networks:net,add,button:add,
    daily,resume(){},terms:(_,text)=>{prompt=text;},save(){assert.fail('saved check was rewritten');}});
  assert.equal(opened,true);
  assert.match(heading,/2 of 3/);
  assert.equal(prompt,item(skill,variant).prompt);
  assert.deepEqual(plain(state),before);
});

test('early mixed practice leaves the third exam question for an independent chapter check',()=>{
  const {ChapterRound:round,ChapterReview:review,CleanProfile:profile}=window;
  // These skills enter the next day's ordinary rotation in the respective banks.
  for(const [course,id,d,retry] of [[11,306,20836,1],expandedExam?[3,356,20836,1]:[3,344,20819,2]]){
    const chapter=net.notesChapter(null,Math.floor(id/4)),early=d+1,due=recall.dueFor(d,0,false);
    const state={chapter:course,sessions:{},days:[],recent:{},cards:{},passed:{},tries:{}};
    const first={items:[{skill:id,variant:0}],results:[false]};
    const check={day:d,seq:1,first};
    state.chapterChecks={[chapter]:check};
    round.record(state,first.items[0],false,undefined,d);
    check.retry={items:[{skill:id,variant:retry}],results:[true]};
    round.record(state,check.retry.items[0],true,undefined,d);
    const last=3-retry;
    const mix=course===3?net.mixG12:recall.mix;
    const ids=mix(state,net.cycle(state,early),early,[]);
    assert.ok(ids.includes(id));
    assert.ok(early<due);
    for(const daily of [true,false]){
      const saved=profile.copy(state);
      const pos=ids.indexOf(id);
      const session={day:early,ids,pos,results:ids.slice(0,pos).map(()=>true)};
      saved.sessions[daily?'daily':'extra']=session;
      const preferred=recall.pick(saved,id,early,3);
      assert.equal(preferred,last);
      const before=plain(saved);
      const picked=review.practiceIndex(saved,id,early,topics,preferred,{daily});
      assert.equal(picked,retry);
      assert.deepEqual(plain(saved),before);
      assert.ok(saved.checkSeen[id].includes(picked));
      assert.equal(review.confirm(saved,id,picked,early,true,false,topics),false);
      review.note(saved,id,picked);
      saved.recent[id]=picked;
      session.item=picked;
      session.results.push(true);
      const later=profile.copy(saved);
      assert.equal(review.dailyPick(later,id,due-1,topics),null);
      assert.deepEqual(plain(review.dailyPick(later,id,due,topics)),{id,index:last,due});
      // Daily can confirm a due check. Extra practice still cannot.
      assert.equal(review.practiceIndex(later,id,due,topics,last,{daily:true}),last);
      assert.equal(review.practiceIndex(later,id,due,topics,last,{daily:false}),retry);
      assert.equal(review.confirm(later,id,last,due,true,false,topics),true);
      assert.equal(recall.pendingCheck(later,id),false);
    }
  }
});

test('a due Mistakes review can confirm the final fresh chapter question without a Daily check-in',()=>{
  // Use the player's submission handler so the route, hint and date gates
  // run before the answer gets added to the history of seen prompts.
  const study=read('deploy/vercel/study.js');
  const start=study.indexOf('form.onsubmit=e=>{',study.indexOf('  function show(){'));
  const end=study.indexOf('if(!choice&&matchMedia',start);
  assert.ok(start>=0&&end>start);
  const submit=new vm.Script(study.slice(start,end));
  for(const [id,d] of [[306,20866],[expandedExam?356:344,20938]]){
    const missed=d+1,due=recall.dueFor(missed,0,false);
    const state={chapter:id===306?11:3,days:[missed],sessions:{},recent:{},tries:{[id]:1},passed:{},cards:{},
      logs:{[missed]:[{id,index:1,correct:false,hintUsed:false,scheduled:false,total:1}]}};
    window.ChapterRound.record(state,{skill:id,variant:2},false,undefined,d);
    recall.remember(state,id,1,false,1,undefined,missed);
    window.ChapterReview.note(state,id,1);
    state.recent[id]=1;
    assert.ok(recall.record(state,id,1,missed,false,false,false));
    assert.equal(recall.pick(state,id,due,3),0);
    assert.equal(window.ChapterReview.pick(state,id,due,topics).index,0);
    for(const slot of ['single','scheduled']){
      function answer(saved,today,{index=0,correct=true,hintUsed=false,opened=today,optional=false,scheduled=true}={}){
        const ids=[id],results=[],form={isConnected:true,remove(){}};
        const session={ids,results,day:opened,item:index,hintUsed,optional,pos:0,scheduled:scheduled?ids:[]};
        const q=item(id,index);
        let confirmed=false;
        submit.runInNewContext({window,state:saved,recall,topics,slot,session,id,ids,results,form,index,item:q,pos:0,
          scheduled,assessed:true,follow:false,peer:false,topicRun:false,bookRun:false,choice:true,hint:{},day:()=>today,
          networks:{read:()=>q.options.find(value=>(value===q.answer)===correct)},matches:(q,a)=>q.answer===a,
          reviewFor:()=>recall.queue(saved,today).find(r=>r.id===id),coach:{match(){}},clearDraft:null,
          home(){},button(){},backToMistakes(){},msg:{},progress:{},trimReviewBatch(){},dueNow(){},
          sceneProgress(){},rememberScenes(){},save(){},feedback:(_,code,ok)=>{confirmed=ok;}});
        form.onsubmit({preventDefault(){}});
        return confirmed;
      }
      for(const opts of [{hintUsed:true},{correct:false},{index:2},{optional:true},{scheduled:false},{opened:due-1}]){
        const saved=window.CleanProfile.copy(state);
        assert.equal(answer(saved,due,opts),false);
        assert.equal(recall.pendingCheck(saved,id),true);
      }
      const saved=window.CleanProfile.copy(state);
      assert.equal(answer(saved,due-1),false);
      assert.equal(answer(saved,due),true);
      assert.equal(recall.pendingCheck(saved,id),false);
      assert.equal(saved.reviews[id].stage,1);
      for(let stage=2;stage<=3;stage++){
        const next=saved.reviews[id].due;
        assert.equal(answer(saved,next,{index:recall.pick(saved,id,next,3)}),false);
        assert.equal(saved.reviews[id].stage,stage);
      }
      const final=window.CleanProfile.copy(saved);
      assert.equal(recall.currentMastery(final,id),true);
      assert.equal(window.MasteryMap.guestSkill(final,id,recall).state,'delayed');
      assert.deepEqual(plain(final.days),[missed]);
      assert.deepEqual(plain(final.logs),plain(state.logs));
    }
  }
});

test('chapter retries, collisions and delayed checks preserve the original operation in the real bank',()=>{
  const {ChapterRound:round,ChapterReview:review}=window;
  const add=()=>({setAttribute(){},replaceChildren(){},showModal(){},focus(){},classList:{add(){}}});
  for(const id of [3,...traces,...networks,...theory,...programming,...transfers]){
    const code=programming.includes(id),paper3=theory.includes(id),network=networks.includes(id);
    const chapter=transfer19.includes(id)?19:transfer20.includes(id)?20:paper3?Math.floor(id/4)-2:code?20:network?2:id===3?1:10;
    const rows=build({topics,chapter,day}).items.filter(q=>q.skill===id);
    const expanded=paper3?theoryCount>=16:code?codeCount>=16:network?net.variantCount(id)===20:id===3?bcdCount>=24:traces.includes(id)&&traceCount===8;
    assert.equal(rows.length,net.variantCount(id)??bcdCount);
    if(expanded)assert.equal(typeof recall.sameOperation,'function');
    // Derive the operation from the displayed question independently of
    // the bank's index mapping. Earlier banks have a single rotation.
    function operation(i){
      if(code||paper3||network)return i%4;
      const q=item(id,i);
      if(id!==3)return /queue/i.test(q.prompt)?'queue':'stack';
      return q.format==='denary'?'decode':/12 bits/i.test(q.prompt)?'encode12':'encode8';
    }
    for(const source of rows){
      const v=source.variant;
      const same=i=>recall.sameOperation?.(id,v,i)??true;
      if(expanded&&code)assert.equal(net.programmingOperation(id,v),operation(v));
      if(expanded&&(paper3||network))assert.equal(net.choiceOperation(id,v),operation(v));
      if(expanded&&traces.includes(id))assert.equal(net.traceKind(id,v),operation(v));
      if(expanded)for(const q of rows){
        assert.equal(same(q.variant),operation(v)===operation(q.variant),'skill '+id+' variants '+v+' and '+q.variant);
      }
      const state={days:[],sessions:{},recent:{},tries:{},cards:{},passed:{},
        chapterChecks:{[chapter]:{seq:1,first:{items:[source],results:[false]}}}};
      round.record(state,source,false,undefined,day);
      const fresh=i=>{
        assert.ok(rows.some(q=>q.variant===i&&q.key!==source.key),'new prompt for '+id+'/'+v);
        assert.ok(same(i),'same operation for '+id+'/'+v+' and '+i);
      };
      fresh(review.practice(state,Math.floor(id/4),topics,day).index);
      fresh(review.similar(state,topics,[{id,index:v,item:item(id,v)}],day)[id]);
      const controls={};
      const button=(_,cls,text,click)=>{controls[cls]=click;return add();};
      round.mount({},{chapter,state,day:()=>day,topics,networks:net,add,button,daily(){},resume(){},terms(){},save(){}});
      controls['cc-retry']();
      const stored=window.CleanProfile.copy(state);
      const retry=stored.chapterChecks[chapter].retry.items[0];
      assert.equal(retry.skill,id);
      fresh(retry.variant);
      // A future retry colliding with tomorrow's Daily needs a replacement
      // of the same kind. Keep the first question's feedback intact.
      const collision=rows.find(q=>q.variant===retry.variant);
      const first={key:'already shown'},run={items:[first,collision],results:[true],feedback:true};
      assert.equal(round.refresh(run,{items:rows,exclude:[collision.key]},[source]),true);
      assert.equal(run.items[0],first);
      assert.notEqual(run.items[1].variant,retry.variant);
      fresh(run.items[1].variant);
      if(expanded){
        const old=rows.find(q=>!same(q.variant));
        const paused={items:[first,old],results:[],feedback:false};
        assert.equal(round.refresh(paused,{items:rows,exclude:[]},[source]),true);
        assert.equal(paused.items[0],first);
        fresh(paused.items[1].variant);
        const displayed={items:[old],results:[],feedback:false};
        assert.equal(round.refresh(displayed,{items:rows,exclude:[]},[source]),false);
        assert.equal(displayed.items[0],old);
      }
      const next=review.pick(stored,id,recall.dueFor(day,0,false),topics);
      fresh(next.index);
      assert.notEqual(next.index,retry.variant);
      if(expanded&&(code||paper3)){
        const due=recall.dueFor(day,0,false);
        const other=(v+1)%rows.length;
        assert.equal(review.confirm(stored,id,other,due,true,false,topics),false);
        assert.equal(review.confirm(stored,id,next.index,due,true,false,topics),true);
      }
    }
  }
});

test('a later BCD check needs unseen decoding even after three older passes and a correction',()=>{
  if(bcdCount<24)return;
  const state={days:[],sessions:{},tries:{},passed:{3:true},skillWins:{3:[16,17,18]}};
  const missed={skill:3,variant:19};
  const today=recall.dueFor(day,0,false);
  window.ChapterRound.record(state,missed,false,undefined,day);
  window.ChapterRound.record(state,missed,true,undefined,day);
  const saved=window.CleanProfile.copy(state);
  const round=window.TopicPlan.practice(saved,topics,0,today);
  assert.equal(round.pending.has(3),true);
  assert.equal(recall.currentMastery(saved,3),false);
  if(bcdCount===24){
    assert.equal(round.quick,undefined);
    return;
  }
  assert.equal(round.ids[0],3);
  assert.equal(round.quick.id,3);
  const index=round.quick.index;
  assert.ok(index>=24&&index<28);
  assert.equal(window.ChapterReview.confirm(saved,3,28,today,true,false,topics),false);
  assert.equal(window.ChapterReview.confirm(saved,3,index,today,true,true,topics),false);
  assert.equal(window.ChapterReview.confirm(saved,3,index,today,true,false,topics),true);
  const reopened=window.CleanProfile.copy(saved);
  assert.equal(recall.currentMastery(reopened,3),true);
  assert.deepEqual(plain(reopened.days),[]);
});

test('a teacher-selected operation excludes the exact same question the Daily player will show',()=>{
  const daily={ids:[0,1,3],pick:3,paper:'9618_w23_12_q3'};
  const state={recent:{3:1}},bank=build({topics,state,chapter:1,day,daily});
  const count=topics[0].skills[3].items.length;
  const selected=window.PaperFocus.example(state,3,day,count,daily.paper);
  if(count>=24)assert.ok(selected>=16&&selected<20||count===32&&selected>=24&&selected<28);
  const reserved=bank.items.filter(q=>q.skill===3&&bank.exclude.includes(q.key));
  assert.deepEqual(Array.from(reserved,q=>q.variant),[selected]);
  assert.ok(!JSON.stringify(bank).includes(daily.paper));
});

test('normalise full prompts, keep all skill edges, and reserve identical wording across variants',()=>{
  const q=prompt=>({prompt,get answer(){throw Error('read answer');}});
  const common='An unusually long common opening. '.repeat(7);
  const local=[{name:'Topic',skills:[
    {items:[q('  ONE\n TWO '),q(common+'A')]},{items:[q('one two'),q(common+'B')]}]}];
  const state={sessions:{daily:{day,ids:[0],pos:0,item:0}}};
  const bank=build({topics:local,state,day,chapter:1});
  assert.equal(bank.items.length,4);
  assert.deepEqual(plain(bank.exclude),['one two']);
  assert.equal(bank.items[2].key,bank.items[0].key);
  const picked=plan({...bank,chapter:1});
  assert.equal(picked.length,2);
  assert.ok(picked.every(row=>row.variant===1));
});

test('a returned G12 skill can reserve a specific rule or a clause question before Daily starts',()=>{
  const id=89,chapter=net.notesChapter(null,Math.floor(id/4)),state={};
  const normal=window.PaperFocus.example(state,id,day,net.variantCount(id));
  const exact=(normal+2)%4;
  const daily={ids:[68,id,332],pick:id,index:exact};
  const bank=build({topics,state,day,chapter,daily});
  const reserved=bank.items.filter(q=>q.skill===id&&bank.exclude.includes(q.key));
  assert.deepEqual(plain(reserved.map(q=>q.variant)),[exact]);
});
test('daily preview, active sessions, teacher recommendations and scheduled checks are reserved without writes',()=>{
  const state={logs:{},tries:{},sessions:{
    practice:{day,ids:[1,2,3],pos:1,item:2,variants:{1:3,2:5,3:4}},
    flashcards:{day,cards:true,ids:[4],item:1},
    old:{day:day-1,ids:[5],item:2}
  },skillWins:{6:[3]},recent:{7:4},skillMisses:{8:[{index:2,corrected:false}],9:[{index:1,corrected:true}]}};
  recall.record(state,10,3,day-8,false);
  const first=recall.pick(state,0,day,unitCount);
  state.logs[day-1]=[0,11,12].map(id=>({id,index:id===0?first:0,correct:true,scheduled:false}));
  state.logs[day]=[{id:13,index:1,correct:false}];
  const before=JSON.stringify(state),daily={ids:[0,14,'follow-up'],pick:0};
  const bank=build({topics,state,day,chapter:1,daily});
  const key=(id,i)=>bank.items.find(row=>row.skill===id&&row.variant===i).key;
  const teacher=window.PaperFocus.example(state,0,day,unitCount);
  assert.notEqual(teacher,first);
  const expected=[[0,teacher],[1,3],[2,2],[3,4],[10,recall.pick(state,10,day,16)],
    [13,1],[14,recall.pick(state,14,day,bitmapCount)]];
  assert.deepEqual([...bank.exclude].sort(),expected.map(pair=>key(...pair)).sort());
  for(const entry of [[0,first],[6,3],[7,4],[8,2],[9,1],[10,3],[13,1]])
    assert.ok(bank.seen.includes(key(...entry)));
  assert.deepEqual([...bank.weak].sort((a,b)=>a-b),[8,10]);
  assert.equal(JSON.stringify(state),before);
});
