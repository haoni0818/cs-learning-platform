'use strict';

// Exercise the real plan and dashboard with synthetic adapters only.
const assert=require('node:assert/strict'),test=require('node:test');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
function dashboard(hash='#revision'){
  const elements={},events={},calls=[];
  function node(tag){
    const n={tagName:tag.toUpperCase(),children:[],attributes:{},className:'',dataset:{},focus(){},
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
  for(const file of ['g11-teacher-checks','g11-plan','g11-revision','teacher-dashboard']){
    const source=readFileSync(__dirname+'/../deploy/vercel/'+file+'.js','utf8');
    vm.runInNewContext(source,{window,document,location});
  }
  window.TeacherDashboard.start();
  const picker=el('class-sidebar').querySelector('select');
  const find=q=>el('class-reports').querySelector(q);
  const tab=id=>el('class-reports').all().find(n=>n.dataset.tab===id);
  const week=n=>{const w=find('select');w.value=String(n);w.onchange();};
  const grade=value=>{picker.value=value;picker.onchange();};
  return {window,calls,location,find,tab,week,grade,events,picker};
}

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
