'use strict';

// Exercise the real plan and dashboard with synthetic adapters only.
const assert=require('node:assert/strict'),test=require('node:test');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
function dashboard(hash='#revision',realMetrics=false){
  const elements={},events={},calls=[];
  function node(tag){
    const n={tagName:tag.toUpperCase(),children:[],attributes:{},className:'',dataset:{},style:{},focus(){},
      get textContent(){return (this.text||'')+this.children.map(c=>c.textContent).join('');},
      set textContent(value){this.text=value;this.children=[];},
      setAttribute(key,value){this.attributes[key]=value;},
      append(child){this.children.push(child);},
      replaceChildren(){this.children=[];},
      all(){return this.children.flatMap(child=>[child,...child.all()]);},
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
    TeacherHomeworkSeries:{load:async()=>[{year:2026,week:2,key:'2026-w2',byCode:{}}]},
    TeacherMetrics:{summary:()=>({size:0,today:1}),today:()=>1},
    PastPapers:{stop(){},mount(host,opts){calls.push(['paper',opts.course,opts.focusId]);}},
    WeeklyTeacher:{editing(){return !!this.dirty;},reset(){this.grade=null;},
      start(grade,entry){this.grade=grade;calls.push(['weekly',grade,entry?.key,entry?.revision]);}}
  };
  const document={createElement:node,createElementNS:(_,tag)=>node(tag),getElementById:el};
  const metrics=realMetrics?['topic-catalog','teacher-metrics']:[];
  for(const file of ['g11-teacher-checks','g11-plan','g11-revision',...metrics,'teacher-dashboard']){
    const source=readFileSync(__dirname+'/../deploy/vercel/'+file+'.js','utf8');
    vm.runInNewContext(source,{window,document,location});
  }
  window.TeacherDashboard.start();
  const picker=el('class-sidebar').querySelector('select');
  const find=q=>el('class-reports').querySelector(q);
  const tab=id=>el('class-reports').all().find(n=>n.dataset.tab===id);
  const week=n=>{const w=find('select');w.value=String(n);w.onchange();};
  const grade=value=>{picker.value=value;picker.onchange();};
  const visit=id=>el('class-sidebar').all().find(n=>n.dataset.section===id).onclick();
  return {window,calls,location,find,tab,week,grade,events,picker,visit};
}

test('rankings include class totals but individual reports show only the chosen named topics',async()=>{
  const {window,visit,find,grade}=dashboard('#revision',true);
  const day=window.TeacherMetrics.today(),code='CS-AAAAAAAA';
  const named=[{day,course:'g11',code,id:'stack',result:'retry'},
    {day,course:'g12',code:'CS-BBBBBBBB',id:'gates',result:'retry'}];
  window.ClassCloud.readGoals=async()=>[{course:'g11',code,card:false,daily:false}];
  window.ClassCloud.readTopicShares=async()=>({named,shares:[
    {course:'g11',topics:{stack:{day,result:'retry'},array:{day,result:'corrected'}}},
    {course:'g12',topics:{gates:{day,result:'retry'}}}
  ]});
  window.TeacherHomeworkSeries.load=async()=>[];
  window.TeacherHomeworkSeries.filter=()=>[];
  await window.TeacherDashboard.refresh();
  visit('topics');
  const choose=find('.td-topic-filter').querySelector('select');
  choose.value='array';choose.onchange();
  assert.equal(find('.td-topic-items'),undefined);
  const all=find('.td-topic-filter').querySelector('select');
  all.value='';all.onchange();
  assert.equal(find('.td-topic-items').textContent.startsWith('Stacks'),true);
  const table=find('.td-topic-filter').querySelector('select');
  assert.equal(table.value,'');
  const first=find('.td-topic-items');
  assert.doesNotMatch(first.textContent,/Array|Logic/);
  grade('g12');await window.TeacherDashboard.refresh();
  assert.match(find('.td-topic-items').textContent,/Logic gates/);
  assert.doesNotMatch(find('.td-topic-items').textContent,/Stacks/);
});

test('student search combines visible names and codes with confirmed non-submissions for one week',async()=>{
  const {window,find,visit,grade}=dashboard();
  const rows=['CS-AAAAAAAA','CS-BBBBBBBB','CS-CCCCCCCC'].map(code=>({code}));
  window.TeacherMetrics.summary=()=>({rows,size:3,today:20815});
  const sheet=(week,submitted)=>({year:2026,key:'2026-w'+week,week,title:'Practice',
    byCode:{'CS-AAAAAAAA':{submitted},'CS-BBBBBBBB':{submitted:!submitted}}});
  window.TeacherHomeworkSeries.load=async()=>[sheet(1,true),sheet(2,false),
    {...sheet(3,true),startsAt:'2027-01-01'}];
  await window.TeacherDashboard.refresh();
  visit('students');
  const bar=find('.td-roster'),[search,missing]=bar.querySelectorAll('input');
  const week=bar.querySelector('select');
  const visible=()=>find('tbody').rows.filter(r=>r.style.display!=='none').length;
  assert.equal(week.value,'2026-w2');
  assert.equal(visible(),3);
  missing.checked=true;missing.onchange();
  assert.equal(visible(),1);
  search.value=' bbb ';search.oninput();
  assert.equal(visible(),0);
  week.value='2026-w1';week.onchange();
  assert.equal(visible(),1);
  find('tbody').rows[1].querySelector('.student-link').textContent='小林';
  search.value='小林';search.oninput();
  assert.equal(visible(),1);
  search.value='';search.oninput();
  window.TeacherHomeworkSeries.load=async()=>[sheet(2,false)];
  await window.TeacherDashboard.refresh();
  assert.equal(visible(),0);
  grade('g12');
  await window.TeacherDashboard.refresh();
  assert.equal(visible(),3);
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
