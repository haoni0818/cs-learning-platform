'use strict';
// Mastery map phase 2: the Today system recommendation follows the
// map path. Priority is unchanged (Aaron 2026-12-30): Daily goal >
// homework > follow-up > verification > cards > path recommendation.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const load=()=>{
  const window={};
  for(const file of ['evidence-signal.js','mastery-map.js','today-task.js'])
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../web/school-ui',file),'utf8'),{window});
  return window;
};
const node=(chapter,name,state)=>({id:'n-'+chapter+'-'+name,name,chapter,state,skills:[],evidence:[]});
const model=nodes=>{
  const chapters=[];
  for(let chapter=1;chapter<=20;chapter++)
    chapters.push({chapter,nodes:nodes.filter(n=>n.chapter===chapter)});
  return {chapters,nodes,total:nodes.length};
};

test('next topic is the first not-yet-mastered node in path order',()=>{
  const {MasteryMap}=load();
  const next=MasteryMap.nextOnPath(model([
    node(1,'Binary','independent'),node(1,'Logic','corrected'),
    node(1,'Storage','unseen'),node(2,'Networks','unseen')]));
  assert.equal(next.node.name,'Logic'); // Learning continues before Not started
  assert.equal(next.state,'learning');
  assert.equal(next.proven,1);
  assert.equal(next.total,3);
});

test('a Quick check shows Learning on Today without claiming mastery or crossing courses',()=>{
  const {MasteryMap}=load();
  const started={...node(1,'Binary','unseen'),displayState:'completed'};
  const path=model([started,node(1,'Logic','unseen'),node(13,'Graphs','unseen')]);
  const next=MasteryMap.nextOnPath(path,{from:1,to:12});
  assert.equal(next.node,started);
  assert.equal(next.state,'learning');
  assert.equal(next.proven,0);
  const candidate=MasteryMap.pathCandidate(path,null,{from:1,to:12});
  assert.equal(candidate.cta,'Continue this topic');
  assert.equal(candidate.reason,'Continue · Ch 1 · 0/2 mastered');
  assert.equal(started.state,'unseen');
  const other=MasteryMap.nextOnPath(path,{from:13});
  assert.equal(other.node.name,'Graphs');
  assert.equal(other.state,'unseen');
  started.historyUnavailable=true;
  assert.equal(MasteryMap.nextOnPath(path,{from:1,to:12}),null);
});

test('never skips an unmastered prerequisite, even if later nodes are lit',()=>{
  const {MasteryMap}=load();
  // Student jumped ahead: Ch2/Ch19 mastered, Ch1 second topic untouched.
  const next=MasteryMap.nextOnPath(model([
    node(1,'Binary','delayed'),node(1,'Logic','unseen'),
    node(2,'Networks','independent'),node(19,'Thinking','delayed')]));
  assert.equal(next.node.name,'Logic');
  assert.equal(next.chapter,1);
});

test('finished chapter rolls into the next chapter with topics',()=>{
  const {MasteryMap}=load();
  const next=MasteryMap.nextOnPath(model([
    node(1,'Binary','independent'),node(1,'Logic','delayed'),
    // Ch2 has no topics in this registry; Ch3 is next on the path.
    node(3,'Hardware','unseen')]));
  assert.equal(next.node.name,'Hardware');
  assert.equal(next.chapter,3);
  assert.equal(next.state,'unseen');
});

test('no data or all mastered falls back (null), never invents a topic',()=>{
  const {MasteryMap}=load();
  assert.equal(MasteryMap.nextOnPath(null),null);
  assert.equal(MasteryMap.nextOnPath(model([])),null);
  assert.equal(MasteryMap.nextOnPath(model([
    node(1,'Binary','independent'),node(2,'Networks','delayed')])),null);
  assert.equal(MasteryMap.pathCandidate(null),null);
});

test('candidate carries path context and opens the topic',()=>{
  const {MasteryMap}=load();
  let opened=null;
  const candidate=MasteryMap.pathCandidate(model([
    node(1,'Binary','independent'),node(1,'Logic','unseen')]),
    n=>{opened=n;});
  assert.equal(candidate.kind,'explore');
  assert.equal(candidate.title,'Logic');
  assert.equal(candidate.reason,'Next · Ch 1 · 1/2 mastered');
  candidate.open();
  assert.equal(opened.name,'Logic');
  const learning=MasteryMap.pathCandidate(model([node(8,'SQL','completed')]));
  assert.equal(learning.reason,'Continue · Ch 8 · 0/1 mastered');
  assert.equal(learning.cta,'Continue this topic');
});

test('Today priority unchanged: Daily > homework > path; path alone is primary',()=>{
  const {MasteryMap,TodayTask}=load();
  const pathCandidate=MasteryMap.pathCandidate(model([node(1,'Binary','unseen')]));
  const planned=TodayTask.plan({candidates:[pathCandidate,
    {kind:'homework',id:'h1',title:'Homework'},
    {kind:'daily',id:'daily',title:'Daily three'},
    {kind:'cards',id:'goal-card',title:'One flashcard'}]});
  assert.equal(planned.primary.kind,'daily');
  assert.deepEqual(planned.secondary.map(x=>x.kind),['homework','cards','explore']);
  const alone=TodayTask.plan({candidates:[pathCandidate]});
  assert.equal(alone.primary.title,'Binary');
  assert.equal(alone.secondary.length,0); // queue never repeats the card
});

test('guest model integration: evidence decides the recommended topic',()=>{
  const {MasteryMap}=load();
  const topics=[
    {name:'Binary',skills:[{name:'Convert'}],cards:[]},
    {name:'Networks',skills:[{name:'Packets'}],cards:[]}];
  const chapterOf=i=>[1,2][i];
  // First topic independent (3 no-hint wins) -> recommend Networks.
  const built=MasteryMap.buildGuest({skillWins:{0:[0,1,2]}},topics,chapterOf,null);
  assert.equal(MasteryMap.nextOnPath(built).node.name,'Networks');
  // No evidence -> start of path, not a later chapter.
  const fresh=MasteryMap.buildGuest({},topics,chapterOf,null);
  assert.equal(MasteryMap.nextOnPath(fresh).node.name,'Binary');
});

test('Today opens the current AS lesson or G12 path and leaves required work first',()=>{
  const window=load();
  const read=name=>fs.readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8');
  for(const name of ['as-hardware-bank','as-processor-bank','networks'])
    vm.runInNewContext(read(name).replace('/*NETWORK_TOPICS*/[]',
      'Array.from({length:18},(_,i)=>({name:"Topic "+i,skills:[{name:"Test"}]}))'),{window});
  const networks=window.GuestNetworks,topics=[
    ...Array.from({length:6},(_,i)=>({name:'Ch1 '+i,skills:[{name:'Test'}]})),...networks.topics];
  const study=read('study');
  const open=study.match(/^  function openPathTopic\(node\)\{[\s\S]*?^  \}/m)[0];
  const build=study.match(/^      const buildTodayList=\(\)=>\{[\s\S]*?^      \};/m)[0];
  const homeworkBySource=new Map([['weekly',{kind:'homework',title:'Weekly homework',id:'week'}]]);
  for(const [key,planned,chapter,expectedKey] of [[3,null,13,3],[3,2,13,3],[2,null,2,2],[1,4,3,4]]){
    const state={chapter:key,sessions:{},days:[]};
    let started,slot,paused;
    const get=vm.runInNewContext(open+'\n'+build+'\nbuildTodayList',{
      window,networks,topics,state,recall:null,homeworkBySource,openHomework:()=>[...homeworkBySource.values()],
      today:21000,done:false,planToday:{ids:[1,2,3]},plannedDay:()=>planned?{scope:{chapter:planned}}:null,
      lessonFocus:key===3?'':'Ch. 2 · Networks',
      pendingTopic:()=>paused,day:()=>21000,
      todayCard:()=>({done:true}),cardPlan:()=>({ready:[]}),start:(k,i)=>{started=i;slot=k;}
    });
    const {list}=get();
    const {primary,secondary}=window.TodayTask.plan({candidates:list});
    assert.equal(primary.kind,'daily');
    if(key!==3)assert.equal(primary.reason,'Ch. 2 · Networks');
    assert.deepEqual(Array.from(secondary,r=>r.kind),['homework','explore']);
    assert.equal(secondary[1].pathNode.chapter,chapter);
    assert.equal(state.chapter,key);
    secondary[1].open();
    assert.equal(state.chapter,expectedKey);
    assert.equal(networks.notesChapter(null,started),chapter);
    assert.equal(networks.inChapter(state,started),true);
    assert.equal(slot,'skills-'+started);
    paused={topic:started};
    secondary[1].open();
    assert.equal(slot,'focus');
    window.StudyResume={find:()=>paused,topicKey:()=> 'focus'};
    assert.deepEqual(Array.from(get().list,r=>r.kind),['homework','daily']);
    delete window.StudyResume;
  }
});

test('the optional task follows the map forward, then revisits earlier gaps within the same course',()=>{
  const {MasteryMap}=load();
  const path=model([node(1,'Binary','unseen'),node(2,'Networks','delayed'),
    node(3,'Hardware','completed'),node(13,'Data representation','unseen')]);
  const pick=()=>MasteryMap.pathCandidate(path,null,{guestFrom:2});
  assert.equal(pick().pathNode.chapter,3);
  path.nodes[2].state='independent';
  assert.equal(pick().pathNode.chapter,1);
  assert.equal(pick().reason,'Revisit · Ch 1 · 0/1 mastered');
  assert.equal(pick().pathNode,MasteryMap.guestCourse(path,2).current);
  path.nodes[0].state='delayed';
  assert.equal(pick(),null);
  assert.equal(MasteryMap.pathCandidate(path,null,{guestFrom:13}).pathNode.chapter,13);
});

test('a finished AS path never switches to A2 and missing P3 history is not a recommendation',()=>{
  const {MasteryMap}=load();
  const path=model([node(12,'Software development','independent'),
    node(13,'Data representation','unseen'),node(14,'Communication','unseen')]);
  assert.equal(MasteryMap.pathCandidate(path,null,{from:12,to:12}),null);
  assert.equal(MasteryMap.pathCandidate(path,null,{from:13}).pathNode.chapter,13);
  path.nodes[1].historyUnavailable=true;
  assert.equal(MasteryMap.pathCandidate(path,null,{from:13}),null);
});

test('both surfaces wire the path candidate without reviving a finished day',()=>{
  const guest=fs.readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
  const school=fs.readFileSync(path.join(__dirname,'../web/school-ui/study-plan.js'),'utf8');
  assert.match(guest,/MasteryMap\?\.pathCandidate\(/);
  assert.match(guest,/list\.length\|\|!daily\.allDone/);
  assert.match(guest,/id:'choose-topic'/); // fallback stays
  assert.match(school,/MasteryMap\?\.pathCandidate\(masteryModel/);
  assert.match(school,/list\.length\|\|!today\?\.finished/);
  // Codex review: partial model (registry failed) makes no
  // recommendation; titles go through the English label conversion;
  // AS topics open practice focus, not a guessed notes section.
  assert.match(school,/masteryRegistryOk&&window\.MasteryMap\?\.pathCandidate/);
  assert.match(school,/title:label\(\{topic:pathNext\.title\}\)/);
  assert.match(school,/node\.chapter<=12\?returnToFocus\(node\.name\)/);
  // No new homepage entry points: recommendation rides the main card.
  assert.doesNotMatch(guest,/path-entry|mastery-entry/);
  assert.doesNotMatch(school,/path-entry|mastery-entry/);
});
