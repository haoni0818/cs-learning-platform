'use strict';

// Exercise the real plan and dashboard with synthetic adapters only.
const assert=require('node:assert/strict'),test=require('node:test');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
function dashboard(hash='#revision',realMetrics=false){
  const elements={},events={},calls=[];
  function node(tag){
    const n={tagName:tag.toUpperCase(),children:[],attributes:{},className:'',dataset:{},focus(){},
      setAttribute(key,value){this.attributes[key]=value;},
      append(child){this.children.push(child);},
      replaceChildren(){this.children=[];},
      all(){return this.children.flatMap(child=>[child,...child.all()]);},
      contains(child){return this.all().includes(child);},
      querySelectorAll(q){return this.all().filter(child=>q.startsWith('.')?
        child.classList.contains(q.slice(1)):child.tagName===q.toUpperCase());},
      querySelector(q){return this.querySelectorAll(q)[0];},
      get tHead(){return this.querySelector('thead');},get tBodies(){return this.querySelectorAll('tbody');},
      get rows(){return this.children;},get cells(){return this.children;}
    };
    n.classList={contains:id=>n.className.split(' ').includes(id),
      add:id=>{n.className+=' '+id;},remove:id=>{n.className=n.className.split(' ').filter(k=>k!==id).join(' ');}};
    return n;
  }
  const el=id=>elements[id]??=node('div');
  const location={hash,pathname:'/teacher.html',search:'?preview=1'};
  const window={scrollTo(){},addEventListener(key,handler){events[key]=handler;},
    history:{replaceState(a,b,path){location.hash=path.startsWith('#')?path:'';}},
    ClassCloud:{readGoals:async()=>[],readTopicShares:async()=>[]},
    TeacherHomeworkSeries:{load:async({course})=>[{course,year:2026,week:2,key:'2026-w2',byCode:{}}]},
    TeacherMetrics:{summary:()=>({size:0,today:1}),today:()=>1},
    PastPapers:{stop(){},mount(host,opts){calls.push(['paper',opts.course,opts.focusId]);}},
    WeeklyTeacher:{editing(){return !!this.dirty;},reset(){this.grade=null;},
      start(grade,entry){this.grade=grade;this.entry=entry;calls.push(['weekly',grade,entry?.key,entry?.revision]);}}
  };
  const document={createElement:node,createElementNS:(_,tag)=>node(tag),getElementById:el,
    querySelector:el,
    addEventListener(key,handler){events[key]=handler;}};
  const scopes=[];
  let offset=0;
  class Clock extends Date {static now(){return Date.now()+offset;}}
  window.TeacherTopics={setCourse:grade=>scopes.push('topics-'+grade)};
  window.TeacherGoals={setCourse:grade=>scopes.push('goals-'+grade)};
  for(const file of ['g11-teacher-checks','g11-plan','g11-revision',...(realMetrics?['topic-catalog','teacher-metrics']:[]),'teacher-dashboard']){
    const source=readFileSync(__dirname+'/../deploy/vercel/'+file+'.js','utf8');
    vm.runInNewContext(source,{window,document,location,Date:Clock});
  }
  window.TeacherDashboard.start();
  const picker=el('class-sidebar').querySelector('select');
  const find=q=>el('class-reports').querySelector(q);
  const tab=id=>el('class-reports').all().find(n=>n.dataset.tab===id);
  const week=n=>{const w=find('select');w.value=String(n);w.onchange();};
  const grade=value=>{picker.value=value;picker.onchange();};
  return {window,calls,location,find,tab,week,grade,events,picker,el,scopes,document,advance:ms=>{offset+=ms;}};
}

test('the class picker scopes both details and the main chart before any delayed responses',async()=>{
  const {window,grade,el,scopes}=dashboard('',true);
  assert.deepEqual(scopes,['goals-g11','topics-g11']);
  assert.deepEqual(dashboard('#paper-card-teacher').scopes,['goals-g12','topics-g12']);
  const text=()=>el('class-reports').all().map(n=>n.textContent).join(' ');
  const g11={code:'CS-AAAAAAAA',course:'g11',card:true,daily:false};
  const g12={code:'CS-BBBBBBBB',course:'g12',card:true,daily:true};
  let finish;
  window.ClassCloud.readGoals=()=>new Promise(resolve=>{finish=resolve;});
  const previous=window.TeacherDashboard.refresh();
  const options=[];
  window.ClassCloud.readGoals=async opts=>{options.push(opts.classOnly);return [g11,g12];};
  window.ClassCloud.readTopicShares=async opts=>{options.push(opts.classOnly);return [];};
  window.TeacherHomeworkSeries.load=async()=>[];
  grade('g12');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(scopes,['goals-g11','topics-g11','goals-g12','topics-g12']);
  assert.deepEqual(options,[true,true]);
  assert.match(text(),/CS-BBBBBBBB/);
  assert.doesNotMatch(text(),/CS-AAAAAAAA/);
  const before=text();
  finish([g11]);await previous;
  assert.equal(text(),before);
  window.ClassCloud.readGoals=async()=>{throw Error('offline');};
  window.TeacherHomeworkSeries.load=async()=>[{course:'g11',week:2,expected:1,submitted:0,
    byCode:{[g11.code]:{submitted:false,graded:false}}}];
  await window.TeacherDashboard.refresh();
  assert.match(text(),/Daily reports unavailable/);
  assert.match(text(),/homework records are unavailable/);
  assert.doesNotMatch(text(),/CS-|Done today|0 \/ 1/);
  el('class-sidebar').all().find(n=>n.dataset.section==='daily').onclick();
  assert.equal(el('class-reports').querySelector('progress'),undefined);
});

test('a class warm-up projects only a public topic ID and counts voluntary shares for that topic',async()=>{
  const {window,grade,el,find}=dashboard('',true);
  const date=window.TeacherMetrics.today();
  const result=(result,day=date)=>({day,result});
  const shares=[
    ...['retry','retry','first'].map(value=>({course:'g11',topics:{stack:result(value),queue:result('corrected')}})),
    {course:'g11',topics:{stack:result('retry',date-7),trace:result('first',date-1),'bad?private':result('retry')}},
    ...[1,2].map(()=>({course:'g12',topics:{stack:result('retry'),floating:result('corrected')}}))
  ];
  let reads=0;
  window.ClassCloud.readTopicShares=async()=>{reads++;return shares;};
  window.TeacherHomeworkSeries.load=async()=>[];
  await window.TeacherDashboard.refresh();
  function check(id,label){
    const card=find('.td-warmup'),link=card.querySelector('a');
    assert.match(card.all().map(n=>n.textContent).join(' '),label);
    assert.equal(link.href,'./?v=99#topic/'+id);
    assert.equal(link.target,'_blank');
    assert.equal(link.rel,'noopener noreferrer');
    assert.match(link.textContent,/Project warm-up/);
  }
  check('stack',/Stacks 2 of 3 missed when shared/);
  el('class-sidebar').all().find(n=>n.dataset.section==='topics').onclick();
  assert.match(el('class-reports').all().map(n=>n.textContent).join(' '),/4 students · 7 results · Last 7 days/);
  assert.ok(el('class-reports').querySelectorAll('svg').some(n=>n.attributes.class==='td-chart'));
  const urls=()=>find('tbody').querySelectorAll('a').map(n=>n.href);
  assert.deepEqual(urls(),['stack','queue','trace'].map(id=>'./?v=99#topic/'+id));
  assert.equal(reads,1);
  grade('g12');
  assert.equal(find('.td-warmup'),undefined);
  await new Promise(resolve=>setImmediate(resolve));
  check('floating',/Recheck · Floating-point numbers 2 of 2 corrected/);
  assert.deepEqual(urls(),['./?v=99#topic/floating']);
  assert.equal(reads,2);
});

test('one class-only topic refresh updates the warm-up, chart and table together without rereading homework',async()=>{
  const {window,find,el}=dashboard('',true);
  const day=window.TeacherMetrics.today();
  const go=id=>el('class-sidebar').all().find(n=>n.dataset.section===id).onclick();
  const text=()=>el('class-reports').all().map(n=>n.textContent).join(' ');
  const reload=()=>find('.td-topic-refresh').onclick();
  let goals=0,weeks=0,result='retry',reads=0;
  window.ClassCloud.readGoals=async()=>{goals++;return [];};
  window.TeacherHomeworkSeries.load=async()=>{weeks++;return [];};
  window.ClassCloud.readTopicShares=async opts=>{
    assert.equal(opts.classOnly,true);
    reads++;
    return [1,2].map(()=>({course:'g11',topics:{stack:{day,result}}}));
  };
  await window.TeacherDashboard.refresh();
  go('topics');
  assert.equal(reads,1);
  assert.match(text(),/2 of 2 missed when shared/);
  assert.match(text(),/Missed when shared/);
  assert.match(text(),/G11 · .*Shanghai/);
  assert.match(text(),/2 students shared voluntarily.*Do not use these counts as grades/);
  const numbers=()=>find('tbody').querySelectorAll('td').map(td=>td.textContent);
  assert.deepEqual(numbers(),[0,0,2,'0%']);
  result='first';
  await reload();
  assert.deepEqual(numbers(),[2,0,0,'100%']);
  assert.equal(find('.td-warmup'),undefined);
  assert.doesNotMatch(text(),/2 of 2 missed when shared/);
  go('overview');
  assert.equal(find('.td-warmup'),undefined);
  go('topics');
  result='corrected';
  await reload();
  assert.match(text(),/Recheck · Stacks 2 of 2 corrected/);
  assert.deepEqual(numbers(),[0,2,0,'0%']);
  assert.deepEqual([reads,goals,weeks],[3,1,1]);
  window.ClassCloud.readTopicShares=async()=>{throw Error('private backend detail');};
  await reload();
  assert.match(text(),/Topic reports unavailable/);
  assert.doesNotMatch(text(),/Shared topic results|Project warm-up|No shared|private backend/);
  window.ClassCloud.readTopicShares=async()=>[];
  await reload();
  assert.match(text(),/No shared results/);
  assert.doesNotMatch(text(),/unavailable|Shared topic results|Project warm-up/);
});

test('Topics keeps weekly losses separate from voluntary shares and reuses the selected class snapshot',async()=>{
  for(const course of ['g11','g12']){
    const {window,el,find,grade,calls}=dashboard('',true);
    const day=window.TeacherMetrics.today(),reports=el('class-reports');
    const go=id=>el('class-sidebar').all().find(n=>n.dataset.section===id).onclick();
    const text=()=>reports.all().map(n=>n.textContent).join(' ');
    let reads=0,shares=[];
    window.ClassCloud.readTopicShares=async()=>shares;
    window.ClassCloud.readGoals=async()=>Array.from('ABCDEFG',letter=>({
      code:'CS-'+letter.repeat(8),course,daily:true,card:true
    }));
    window.TeacherHomeworkSeries.filter=()=>[];
    window.TeacherHomeworkSeries.load=async()=>{
      reads++;
      return [2,3].map(week=>({course,week,year:2026,key:'2026-w'+week,title:'private title',
        byCode:{},graded:4,submitted:5,expected:7,rate:60,gaps:[{question:week,below:week,max:5}]}));
    };
    if(course==='g12')grade(course);
    await window.TeacherDashboard.refresh();
    const loaded=reads;
    calls.length=0;
    assert.equal(reports.querySelectorAll('.td-reteach').length,1);
    find('.student-link').onclick();
    assert.equal(find('.td-reteach'),undefined);
    go('topics');
    assert.equal(reports.querySelectorAll('.td-reteach').length,1);
    assert.match(text(),/Returned homework · 5-minute review.*Q3 5 marks 3 of 4 students lost marks/);
    assert.match(text(),/4 of 5 latest submissions graded/);
    assert.match(text(),/Students choose which Topic review results.*Daily three, flashcards and homework.*No shared results/);
    assert.doesNotMatch(text(),/private title|CS-|Shared topic results/);
    const old=find('.td-reteach'),picker=old.querySelector('select');
    picker.value='2026-w2';picker.onchange();
    shares=[{course,topics:{[course==='g11'?'stack':'gates']:{day,result:'first'}}}];
    await find('.td-topic-refresh').onclick();
    assert.equal(reads,loaded);
    assert.equal(find('.td-reteach').querySelector('select').value,'2026-w2');
    assert.match(text(),/Q2 5 marks 2 of 4 students lost marks.*Shared topic results/);
    assert.match(text(),/1 student · 1 result · .*1 first try · 0 corrected · 0 missed when shared/);
    assert.ok(!el('class-reports').querySelectorAll('svg').some(n=>n.attributes.class==='td-chart'));
    assert.deepEqual(find('tbody').querySelectorAll('td').map(td=>td.textContent),[1,0,0,'100%']);
    assert.match(text(),/1 student shared voluntarily/);
    assert.doesNotMatch(text(),/private title|CS-/);
    old.querySelector('button').onclick();
    assert.equal(calls.length,0);
    find('.td-reteach').querySelector('button').onclick();
    assert.deepEqual(calls,[['weekly',course,'2026-w2',undefined]]);
    assert.equal(window.WeeklyTeacher.entry.reviewItem,2);
    assert.equal(find('.td-reteach'),undefined);
  }
});

test('late topic reads cannot replace a newer class snapshot or survive navigation, hiding or sign-out',async()=>{
  for(const action of ['full','switch','hide','leave','logout']){
    const {window,el,find,events,grade,document}=dashboard('',true);
    const day=window.TeacherMetrics.today();
    const stale=[1,2].map(()=>({course:'g11',topics:{stack:{day,result:'retry'}}}));
    window.TeacherHomeworkSeries.load=async()=>[];
    await window.TeacherDashboard.refresh();
    const go=id=>el('class-sidebar').all().find(n=>n.dataset.section===id).onclick();
    go('topics');
    let finish;
    window.ClassCloud.readTopicShares=()=>new Promise(done=>{finish=done;});
    const past=find('.td-topic-refresh').onclick();
    assert.ok(find('.td-topic-refresh').disabled);
    window.ClassCloud.readTopicShares=async()=>[];
    if(action==='full')await window.TeacherDashboard.refresh();
    if(action==='switch'){grade('g12');await new Promise(resolve=>setImmediate(resolve));}
    if(action==='leave'){go('overview');go('topics');}
    if(action==='hide'){
      document.hidden=true;events.visibilitychange();
      document.hidden=false;events.visibilitychange();
    }
    if(action==='logout')window.TeacherDashboard.reset();
    finish(stale);await past;
    assert.equal(find('.td-warmup'),undefined);
    if(action==='logout')assert.equal(find('.td-topic-refresh'),undefined);
    else assert.equal(find('.td-topic-refresh').disabled,false);
  }
});

test('a topic review expires at Shanghai midnight even with a refresh in flight',async()=>{
  const {window,el,find,advance}=dashboard('',true);
  const day=window.TeacherMetrics.today();
  const shares=[1,2].map(()=>({course:'g11',topics:{stack:{day,result:'retry'}}}));
  let finish,expire;
  window.setTimeout=fn=>{expire=fn;};
  window.TeacherHomeworkSeries.load=async()=>[];
  window.ClassCloud.readTopicShares=async()=>shares;
  await window.TeacherDashboard.refresh();
  el('class-sidebar').all().find(n=>n.dataset.section==='topics').onclick();
  assert.ok(find('.td-warmup'));
  window.ClassCloud.readTopicShares=()=>new Promise(done=>{finish=done;});
  const past=find('.td-topic-refresh').onclick();
  advance(86400000);
  expire();
  finish(shares);
  await past;
  assert.equal(find('.td-warmup'),undefined);
  assert.equal(find('table'),undefined);
  assert.match(el('class-reports').all().map(n=>n.textContent).join(' '),/new day has started in Shanghai/);
});

test('no warm-up for isolated misses, mixed retry and correction, private views or failed reads',async()=>{
  const {window,find,el}=dashboard('',true);
  const day=window.TeacherMetrics.today();
  const report=result=>({course:'g11',topics:{queue:{day,result}}});
  window.TeacherHomeworkSeries.load=async()=>[];
  window.TeacherHomeworkSeries.filter=()=>[];
  window.ClassCloud.readGoals=async()=>[{code:'CS-AAAAAAAA',course:'g11',daily:false,card:false}];
  for(const shares of [[],[report('retry')],['retry','corrected','corrected'].map(report),null]){
    window.ClassCloud.readTopicShares=async()=>{if(!shares)throw Error('Offline');return shares;};
    await window.TeacherDashboard.refresh();
    assert.equal(find('.td-warmup'),undefined);
  }
  window.ClassCloud.readTopicShares=async()=>['retry','retry'].map(report);
  await window.TeacherDashboard.refresh();
  assert.ok(find('.td-warmup'));
  find('.student-link').onclick();
  assert.equal(find('.td-warmup'),undefined);
  assert.equal(el('class-reports').querySelector('a'),undefined);
});

test('class review shows the graded denominator and opens only the chosen class and week',async()=>{
  const {window,find,calls}=dashboard('');
  const rows=[2,3].map(week=>({course:'g11',week,year:2026,key:'2026-w'+week,title:'private title',
    byCode:{},graded:4,submitted:5,expected:7,rate:60,gaps:[{question:week,below:week,max:6}]}));
  window.TeacherHomeworkSeries.load=async()=>rows;
  await window.TeacherDashboard.refresh();
  const card=find('.td-reteach'),select=card.querySelector('select');
  const text=()=>card.all().map(n=>n.textContent).join(' ');
  assert.equal(select.value,'2026-w3');
  assert.match(text(),/Q3 6 marks 3 of 4 students lost marks/);
  assert.match(text(),/4 of 5 latest submissions graded/);
  assert.doesNotMatch(text(),/private|CS-/);
  select.value='2026-w2';select.onchange();
  assert.match(text(),/Q2 6 marks 2 of 4/);
  assert.equal(calls.length,0);
  await window.TeacherDashboard.refresh();
  assert.equal(find('.td-reteach').querySelector('select').value,'2026-w2');
  const open=find('.td-reteach').querySelector('button');
  window.WeeklyTeacher.dirty=true;open.onclick();assert.equal(calls.length,0);
  window.WeeklyTeacher.dirty=false;open.onclick();
  assert.deepEqual(calls,[['weekly','g11','2026-w2',undefined]]);
  assert.equal(window.WeeklyTeacher.entry.reviewItem,2);
  assert.equal(find('.td-reteach'),undefined);

  const other=dashboard('');
  other.window.TeacherHomeworkSeries.load=async()=>rows;
  await other.window.TeacherDashboard.refresh();
  other.grade('g12');
  await other.window.TeacherDashboard.refresh();
  assert.equal(other.find('.td-reteach'),undefined);
});

test('Week 1 shows the exact printed reference or G12 task and avoids opening an individual submission',async()=>{
  for(const course of ['g11','g12'])for(const page of ['overview','topics']){
    const {window,find,el,grade}=dashboard('');
    window.ClassCloud.paperMaxima={'9618_s24_13_q1':9,'9618_w22_13_q9':4};
    window.G12Week={items:[{}, {topic:'Python OOP',title:'Setter',marks:5}]};
    window.TeacherHomeworkSeries.load=async()=>[{course,year:2026,week:1,key:'2026-w1',
      byCode:{},graded:4,submitted:5,expected:7,rate:60,gaps:[{question:2,below:3,max:course==='g11'?4:5}]}];
    if(course==='g12')grade(course);
    await window.TeacherDashboard.refresh();
    if(page==='topics')el('class-sidebar').all().find(n=>n.dataset.section==='topics').onclick();
    const card=find('.td-reteach');
    const text=card.all().map(n=>n.textContent).join(' ');
    assert.match(text,course==='g11'?/Hexadecimal, denary and BCD · 9618\/13 · W22 · Q9 · 4 marks/:/Python OOP · Setter · 5 marks/);
    let focused=false;
    const target={focus(){focused=true;},scrollIntoView(){},querySelector(){return target;},
      click(){assert.fail('Should not trigger a question download');}};
    const panel=el('paper-insights');
    panel.querySelector=q=>q==='[data-assignment-item="2"]'?target:null;
    panel.querySelectorAll=()=>[{},target];
    el('g12-teacher').querySelector=()=>panel;
    card.querySelector('button').onclick();
    assert.ok(panel.open&&focused);
    if(course==='g12')assert.ok(target.open);
  }
});

test('signed-in #revision opens Homework, previews the exact paper and returns to the selected week',()=>{
  const {window,find,tab,week,calls,location}=dashboard();
  assert.equal(tab('revision').attributes['aria-pressed'],'true');
  week(3);
  const id=window.G11Plan.weeks[2].questions[0].id;
  find('.rev-ref').querySelector('button').onclick();
  assert.equal(location.hash,'#past-papers');
  assert.deepEqual(calls,[['paper','g11',id]]);
  find('.td-back').onclick();
  assert.equal(location.hash,'#revision');
  assert.equal(Number(find('select').value),3);
  week(1);
  assert.equal(find('.rev-primary'),undefined);
});

test('existing weeks and new drafts go through the weekly editor without publishing anything',async()=>{
  for(const n of [2,3]){
    const {window,find,week,calls,location,tab}=dashboard();
    await window.TeacherDashboard.refresh();
    week(n);
    assert.equal(find('.rev-primary').textContent,n===2?'Open existing week':'Prepare Week 3 homework');
    find('.rev-primary').onclick();
    assert.equal(tab('weekly').attributes['aria-pressed'],'true');
    assert.equal(location.hash,'');
    assert.deepEqual(calls,[['weekly','g11','2026-w'+n,n]]);
  }
});

test('pending edits block plan actions, hash changes and class switches, and G12 cannot access the plan',()=>{
  const {window,events,find,tab,calls,grade,picker,location}=dashboard();
  tab('weekly').onclick();
  window.WeeklyTeacher.dirty=true;
  tab('revision').onclick();
  location.hash='#revision';events.hashchange();
  grade('g12');
  assert.equal(picker.value,'g11');
  assert.equal(location.hash,'');
  assert.equal(find('.rev-plan'),undefined);
  assert.deepEqual(calls,[]);
  window.WeeklyTeacher.dirty=false;
  tab('revision').onclick();
  assert.equal(location.hash,'#revision');
  grade('g12');
  location.hash='#revision';events.hashchange();
  assert.equal(location.hash,'');
  assert.equal(tab('revision'),undefined);
  assert.equal(find('.rev-plan'),undefined);
  assert.equal(tab('first').attributes['aria-pressed'],'true');
});
