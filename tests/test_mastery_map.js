'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const load=()=>{
  const window={};
  vm.runInNewContext(fs.readFileSync('web/school-ui/evidence-signal.js','utf8'),{window});
  vm.runInNewContext(fs.readFileSync('web/school-ui/mastery-map.js','utf8'),{window});
  return window.MasteryMap;
};
const topics=()=>({list:[
    {name:'Binary',skills:[{name:'Convert'},{name:'Add'},{name:'Overflow'}],cards:[{front:'a',back:'b'}]},
    {name:'Networks',skills:[{name:'Packets'}],cards:[]},
    {name:'AI',skills:[{name:'ML'}],cards:[]},
  ]});
const chapterOf=i=>[1,2,19][i];
const build=(map,state)=>map.buildGuest(state,topics().list,chapterOf,null);
const loadRecall=()=>{
  const window={};
  vm.runInNewContext(fs.readFileSync('deploy/vercel/recall.js','utf8'),{window});
  return window.GuestRecall;
};

test('guest aggregation is conservative: passed alone is only completed',()=>{
  const map=load();
  const model=build(map,{passed:{0:true}});
  assert.equal(model.nodes[0].skills[0].state,'completed');
  assert.equal(model.nodes[0].state,'unseen'); // median of 3 skills
  assert.equal(model.nodes[0].displayState,'completed');
  assert.equal(model.nodes[0].attempted,1);
  assert.equal(map.chapterSummary(model.chapters[0]).display.learning,1);
  assert.equal(map.chapterSummary(model.chapters[0]).proven,0);
  assert.equal(model.total,3);
  assert.equal(model.chapters.length,20); // Ch1-20 all present, empty ones grey
  assert.equal(JSON.stringify(model.chapters.filter(c=>c.nodes.length).map(c=>c.chapter)),'[1,2,19]');
});

test('corrected, independent and delayed need their own evidence',()=>{
  const map=load();
  const state={
    skillMisses:{0:[{index:0,corrected:true}]},
    skillWins:{1:[0,1,2]},
    reviews:{2:{stage:3,due:null,independent:1}},
  };
  const model=build(map,state);
  assert.equal(JSON.stringify(model.nodes[0].skills.map(s=>s.state)),JSON.stringify(['corrected','independent','delayed']));
  assert.equal(map.medianState(model.nodes[0].skills.map(s=>s.state)),'independent');
  assert.equal(model.nodes[0].state,'completed'); // the corrected skill still needs independent evidence
  assert.equal(model.nodes[0].skillHint,'Practise without hints · Convert');
  assert.ok(model.nodes[0].evidence.length>=3);
});

test('every skill needs independent evidence before the map advances or declares completion',()=>{
  const window={GuestNetworks:{notesChapter:()=>1}};
  for(const file of ['deploy/vercel/recall','deploy/vercel/topic-plan','deploy/vercel/chapter-round','web/school-ui/mastery-map'])
    vm.runInNewContext(fs.readFileSync(file+'.js','utf8'),{window});
  const {GuestRecall:recall,MasteryMap:map,TopicPlan:plan}=window;
  for(const count of [2,3,4]){
    const skills=['Units','Binary','Hex','BCD'].slice(0,count).map(name=>({name}));
    const list=[{name:'Number systems',skills}],last=count-1;
    const state={sessions:{},passed:{},skillWins:{}};
    for(let id=0;id<last;id++)for(const i of [0,1,2])recall.assess(state,id,i,true,false);
    const path=()=>map.guestCourse(map.buildGuest(state,list,()=>1,recall),1);
    function outstanding(){
      const before=JSON.stringify(state),model=path(),node=model.nodes[0];
      assert.equal(model.current,node);
      assert.equal(model.completionLabel,undefined);
      assert.equal(map.chapterSummary(model.chapters[0]).proven,0);
      assert.equal(map.chapterSummary(model.chapters[0]).display.learning,1);
      assert.deepEqual(Array.from(plan.practice(state,list,0,100).ids),[last]);
      if(map.nextOnPath)assert.equal(map.nextOnPath(model,{guestFrom:1}).node,node);
      const fields={};
      map.topicList({},model.chapters[0],{add:(_,tag,cls,text)=>fields[cls]={
        text,setAttribute(k,v){this[k]=v;}}});
      const hint='Practise without hints · '+skills[last].name;
      assert.equal(fields['mm-topic-state'].text,'Learning');
      assert.equal(fields['mm-skill-count'].text,hint);
      assert.ok(fields['mm-topic']['aria-label'].includes(hint));
      assert.equal(JSON.stringify(state),before);
    }
    outstanding();
    state.chapterChecks={1:{seq:1,first:{items:[{skill:last,variant:0}],results:[true]}}};
    assert.equal(path().nodes[0].skills[last].state,'completed');
    outstanding();
    state.passed[last]=true;
    recall.assess(state,last,0,true,true);
    outstanding();
    for(const i of [1,2])recall.assess(state,last,i,true,false);
    outstanding();
    recall.assess(state,last,3,true,false);
    const complete=path();
    assert.equal(complete.current,null);
    assert.equal(complete.nodes[0].skillHint,undefined);
    assert.equal(map.chapterSummary(complete.chapters[0]).proven,1);
    assert.match(complete.completionLabel,/All practice topics mastered/);
    if(map.nextOnPath)assert.equal(map.nextOnPath(complete,{guestFrom:1}),null);
    const next=map.buildGuest(state,[...list,{name:'Next unit',skills}],()=>1,recall);
    assert.equal(next.current.name,'Next unit');
  }
});

test('a new miss pauses the topic until the first unassisted scheduled pass',()=>{
  const map=load(),recall=loadRecall(),state={passed:{0:true,1:true,2:true}};
  const list=topics().list;
  for(const id of [0,1,2])for(const i of [0,1,2])recall.assess(state,id,i,true,false);
  const model=()=>map.buildGuest(state,list,chapterOf,recall);
  assert.equal(model().nodes[0].state,'independent');
  recall.assess(state,2,3,false,false);
  recall.remember(state,2,3,false,2,undefined,100);
  assert.ok(recall.record(state,2,3,100,false,false,false));
  const before=JSON.stringify(state);
  const result=model(),topic=result.nodes[0],skill=topic.skills[2];
  assert.equal(result.current,topic);
  assert.equal(map.chapterSummary(result.chapters[0]).proven,0);
  assert.equal(topic.state,'completed');
  assert.equal(topic.skillHint,'Review pending · Overflow');
  assert.deepEqual(Array.from(topic.skills,s=>s.state),['independent','independent','completed']);
  assert.ok(skill.evidence.some(e=>e.source==='practice'&&e.label.includes('correctly')));
  assert.ok(skill.evidence.some(e=>e.source==='check'&&e.label.includes('pending')));
  assert.equal(JSON.stringify(state),before);

  // A correction, fresh practice wins and a hinted review preserve the schedule.
  recall.remember(state,2,3,true,2,undefined,100);
  for(const i of [4,5,6])recall.assess(state,2,i,true,false);
  assert.equal(map.guestSkill(state,2,recall).state,'corrected');
  assert.equal(model().nodes[0].state,'completed');
  assert.ok(recall.record(state,2,7,state.reviews[2].due,true,true,true));
  assert.equal(model().nodes[0].state,'completed');
  assert.ok(recall.record(state,2,8,state.reviews[2].due,true,true,false));
  const recovered=model();
  assert.equal(recovered.nodes[0].skills[2].state,'delayed');
  assert.equal(recovered.nodes[0].state,'independent');
  assert.equal(recovered.nodes[0].skillHint,undefined);
  assert.equal(map.chapterSummary(recovered.chapters[0]).proven,1);
});

test('the map scans validated schedules once and ignores malformed or missing reviews',()=>{
  const map=load(),recall=loadRecall(),state={skillWins:{0:[0,1,2],1:[0,1,2]}};
  let calls=0;
  const tracked={...recall,queue(...args){calls++;return recall.queue(...args);}};
  const topic=()=>map.buildGuest(state,topics().list,chapterOf,tracked).nodes[0];
  assert.equal(topic().state,'completed');
  assert.ok(recall.record(state,2,3,100,false));
  calls=0;
  assert.equal(topic().state,'completed'); // schedule alone, no pass or miss history
  assert.equal(calls,1);
  state.reviews[2].due=42;
  assert.equal(topic().state,'completed');
  assert.equal(topic().skills[2].state,'unseen');
  assert.equal(topic().skills[2].pendingReview,undefined);
  state.skillWins[2]=[0,1,2];
  assert.equal(topic().state,'independent');
});

test('a later review of a second question type can still be awaiting its first pass',()=>{
  const map=load(),recall=loadRecall(),state={skillWins:{0:[0,1,2],1:[0,1,2]}};
  recall.record(state,2,3,100,false);
  recall.record(state,2,4,state.reviews[2].due,true,true,false);
  const head=state.reviews[2];
  head.others=[{stage:0,due:head.due+1}];
  const tracked={...recall,cleanReview:(state,id)=>state.reviews[id]};
  const topic=()=>map.buildGuest(state,topics().list,chapterOf,tracked).nodes[0];
  assert.equal(topic().state,'completed');
  assert.equal(topic().skills[2].pendingReview,true);
  head.others[0]={stage:1,independent:1,due:head.due+8};
  assert.equal(topic().state,'independent');
});

test('one pending quick check keeps a strong topic on the path until every operation passes',()=>{
  const map=load(),recall=loadRecall();
  const list=[{name:'Number systems',skills:['Units','Binary','Hex','BCD'].map(name=>({name}))}];
  for(const previous of ['independent','delayed']){
    const state={reviews:{}};
    for(let id=0;id<4;id++){
      for(let i=0;i<3;i++)recall.assess(state,id,i,true,false);
      if(previous==='delayed')state.reviews[id]={day:95,lastItem:2,sourceItem:3,stage:3,due:null,independent:3};
    }
    function check(pending){
      const model=map.buildGuest(state,list,()=>1,recall);
      const summary=map.chapterSummary(model.chapters[0]);
      assert.equal(model.nodes[0].state,pending?'completed':previous);
      assert.equal(summary.proven,pending?0:1);
      assert.equal(summary.display.learning,pending?1:0);
      assert.equal(model.current,pending?model.nodes[0]:null);
      if(map.nextOnPath)assert.equal(map.nextOnPath(model)?.node,pending?model.nodes[0]:undefined);
    }
    check(false);
    const miss=index=>({index,quickCheck:true,via:4,corrected:false,quickDay:100});
    const extended=recall.variant(3,20);
    const a=miss(extended?16:3),b=miss(extended?20:4);
    state.skillMisses={3:[a,b]};
    check(true);
    a.quickPassed=102;
    b.corrected=true;
    check(true);
    b.quickPassed=103;
    check(false);
    recall.remember(state,3,b.index,false,4,undefined,104);
    check(true);
  }
});

test('flashcard recall is evidence but does not light the node alone',()=>{
  const map=load();
  const model=build(map,{cards:{0:true}});
  assert.equal(model.nodes[0].state,'unseen');
  assert.equal(model.nodes[0].cardsOnly,true);
  assert.equal(model.nodes[0].attempted,0);
  assert.equal(map.chapterSummary(model.chapters[0]).display.unseen,1);
  assert.match(model.nodes[0].evidence[0].label,/flashcards recalled/);
});

test('legacy attempts count as learning but zero or invalid counters do not',()=>{
  const map=load(),model=build(map,{tries:{0:0,1:1,2:'1',4:-1}});
  assert.equal(model.nodes[0].attempted,1);
  assert.equal(model.nodes[1].attempted,0);
  assert.equal(map.chapterSummary(model.chapters[0]).display.learning,1);
  assert.equal(map.chapterSummary(model.chapters[0]).proven,0);
});

test('school aggregation maps proof-chain stages and adds A2 sections unseen',()=>{
  const map=load();
  const transfer={topics:[
    {topic:'Binary',chapter:1,stage:'retained',chain:[{question_id:'q1',passed:true,first:true,source:'teacher'}]},
    {topic:'Logic',chapter:3,stage:'building',chain:[]},
    {topic:'SQL',chapter:8,stage:null,chain:[]},
  ]};
  const filter={chapters:{'13':{sections:[{code:'13.1',name:'Data types'}]}}};
  const model=map.buildSchool(transfer,filter);
  assert.equal(JSON.stringify(model.nodes.map(n=>[n.chapter,n.state])),JSON.stringify([[1,'delayed'],[3,'corrected'],[8,'unseen'],[13,'unseen']]));
  assert.equal(model.counts.delayed,1);
  assert.equal(model.current.name,'Logic');
});

test('empty evidence yields an all-unseen path, current is first node',()=>{
  const map=load();
  const model=build(map,{});
  assert.equal(model.counts.unseen,3);
  assert.equal(model.current.name,'Binary');
});

test('legacy kept review without independent record is not delayed',()=>{
  const map=load();
  const model=build(map,{reviews:{0:{stage:3,due:null}}});
  assert.notEqual(model.nodes[0].skills[0].state,'delayed');
});

test('school retry is a failed check, registry adds unseen topics',()=>{
  const map=load();
  const model=map.buildSchool(
    {topics:[{topic:'Binary',chapter:1,stage:'retry',chain:[]}]},null,
    {Binary:[{chapter:1}],Logic:[{chapter:3}]});
  assert.equal(JSON.stringify(model.nodes.map(n=>[n.name,n.state])),
    JSON.stringify([['Binary','completed'],['Logic','unseen']]));
});

test('chapter summary counts states and proven for the chapter bar',()=>{
  const map=load();
  const entry={chapter:1,nodes:[
    {state:'delayed'},{state:'independent'},{state:'corrected'},
    {state:'completed'},{state:'unseen'},{state:'unseen'}]};
  const sum=map.chapterSummary(entry);
  assert.equal(sum.name,'Information representation');
  assert.equal(sum.total,6);
  assert.equal(sum.proven,2);
  assert.equal(JSON.stringify(sum.counts),
    JSON.stringify({unseen:2,completed:1,corrected:1,independent:1,delayed:1}));
  // Display merges five evidence states into three colours.
  assert.equal(JSON.stringify(sum.display),
    JSON.stringify({mastered:2,learning:2,unseen:2}));
  assert.equal(JSON.stringify(map.DISPLAY.map(g=>g.key)),
    JSON.stringify(['mastered','learning','unseen']));
  const empty=map.chapterSummary({chapter:20,nodes:[]});
  assert.equal(empty.total,0);
  assert.equal(empty.proven,0);
  assert.equal(JSON.stringify(empty.display),JSON.stringify({mastered:0,learning:0,unseen:0}));
});

test('drilldown displayOf maps five states to three colours',()=>{
  const map=load();
  assert.equal(map.displayOf('delayed').key,'mastered');
  assert.equal(map.displayOf('independent').key,'mastered');
  assert.equal(map.displayOf('corrected').key,'learning');
  assert.equal(map.displayOf('completed').key,'learning');
  assert.equal(map.displayOf('unseen').key,'unseen');
});

test('school A2 sections light from attempts overview, capped at completed',()=>{
  const map=load();
  const filter={chapters:{'13':{sections:[{code:'13.1',name:'Data types'},{code:'13.3',name:'Floating point'}]}},
    groups:[{gid:'9618_s21_31_q1',section:'13.3',sources:[{id:'9618_s21_31_q1'},{id:'9618_s21_32_q1'}]},
            {gid:'9618_s21_31_q2',section:'13.1',sources:[{id:'9618_s21_31_q2'}]}]};
  const attempts={questions:[
    {question_id:'9618_s21_32_q1',count:2,graded:{score:9,max_marks:10}},
    {question_id:'9618_w22_11_q1',count:1,graded:{score:10,max_marks:10}},
    {question_id:'9618_s21_31_q2',count:0,graded:null}]};
  const model=map.buildSchool({topics:[]},filter,null,attempts);
  const byId=Object.fromEntries(model.nodes.map(n=>[n.id,n]));
  assert.equal(byId['a2-13.3'].state,'completed'); // never independent/delayed
  assert.match(byId['a2-13.3'].evidence[0].label,/latest mark 9\/10/);
  assert.equal(byId['a2-13.3'].note,undefined);
  assert.equal(byId['a2-13.1'].state,'unseen');
  assert.match(byId['a2-13.1'].note,/no attempts yet/);
  // Without the overview the sections stay unseen (fetch failure path).
  assert.equal(map.buildSchool({topics:[]},filter).nodes[0].state,'unseen');
});

test('Paper 3 distinguishes unavailable history from a successful empty overview',()=>{
  const map=load();
  const filter={chapters:{13:{sections:[{code:'13.1',name:'Data types'}]}}};
  const model=attempts=>map.buildSchool({topics:[]},filter,null,attempts);
  const empty=model({questions:[],total:0}).nodes[0];
  assert.match(empty.note,/no attempts yet/);
  assert.equal(empty.historyUnavailable,undefined);
  for(const attempts of [undefined,null,{},{questions:{}},{questions:[null]},{questions:[],total:1},
    {questions:[{question_id:'q',count:'1'}]}]){
    const node=model(attempts).nodes[0];
    assert.equal(node.state,'unseen');
    assert.match(node.note,/history unavailable/);
    assert.equal(node.historyUnavailable,true);
  }
  const elements=[];
  const add=(_,tag,cls,text)=>{
    const el={cls,text,style:{},setAttribute(key,value){this[key]=value;}};
    elements.push(el);
    return el;
  };
  map.render({},model(null),{add,openChapter:13});
  assert.equal(elements.find(e=>e.cls==='mm-topic-state').text,'Unavailable');
  assert.match(elements.find(e=>e.cls==='mm-topic')['aria-label'],/history unavailable/);
  assert.match(elements.find(e=>e.cls==='mm-track'&&e['aria-label'].startsWith('Ch 13 '))['aria-label'],
    /history unavailable/);
});

test('school Today thumbnail keeps its card against the button reset',()=>{
  // .sp-today button (0-1-1) strips border/background/padding; the
  // thumbnail rule must match that specificity and load after it, or
  // the school Today card renders as bare clipped text (guest is fine).
  const css=fs.readFileSync('web/school-ui/mastery-map.css','utf8');
  assert.match(css,/button\.mm-thumb\{[^}]*border:1px solid/);
  const html=fs.readFileSync('web/school.html','utf8');
  assert.ok(html.includes('study-plan.css')&&html.includes('mastery-map.css'));
  assert.ok(html.indexOf('study-plan.css')<html.indexOf('mastery-map.css'));
});
