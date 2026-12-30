'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(__dirname+'/../deploy/vercel/study.js','utf8');

// Stop the clock one second before Shanghai midnight. Exercise the real
// question, feedback and navigation handlers with a synthetic learner.
function lesson({results=[false],size=3,catchUp=false,form=false,choice=false}={}){
  let now=Date.parse('2026-12-31T15:59:59Z'),timer,writes=0;
  const listeners=[];
  class Clock extends Date{static now(){return now;}}
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.dataset={};}
    get isConnected(){return this===app||!!this.parentNode?.isConnected;}
    append(child){child.remove();this.children.push(child);child.parentNode=this;}
    prepend(child){child.remove();this.children.unshift(child);child.parentNode=this;}
    remove(){
      if(this.parentNode)this.parentNode.children.splice(this.parentNode.children.indexOf(this),1);
      this.parentNode=null;
    }
    before(child){
      child.remove();
      const list=this.parentNode.children;
      list.splice(list.indexOf(this),0,child);child.parentNode=this.parentNode;
    }
    replaceChildren(){this.children.forEach(c=>c.parentNode=null);this.children=[];}
    all(){return [this,...this.children.flatMap(c=>c.all())];}
    querySelector(q){return this.all().find(n=>q.split(',').some(s=>n.tag===s||'.'+n.className===s));}
    setAttribute(k,v){this[k]=v;}
    addEventListener(k,fn){this[k]=fn;}
    focus(){}
  }
  const app=new Element('main');
  const document={createElement:t=>new Element(t),body:new Element('body'),querySelectorAll:()=>[],
    querySelector:q=>q==='#app'?app:q.startsWith('#')?new Element():null,
    addEventListener(k,fn){if(k==='visibilitychange')listeners.push(fn);}};
  const window={LocalProfiles:{save(){writes++;return true;}},addEventListener(){},scrollTo(){},
    setTimeout(fn,ms){timer={fn,ms};return timer;},clearTimeout(id){if(timer===id)timer=null;},
    NetworkExplain:{stop(){}},LabMedia:{stop(){}},GuestNetworks:{topics:[],links:[],isProgramming:()=>false,
      choices(host,item,add){add(host,'input');return host;}},
    GoalWeek:{consistency:()=>({last28:1})},StudioRound:{items:()=>[],mount(){}},
    RoundRating:{mount(host){host.append(new Element('textarea'));}},
    WeekOne:{items:[]},SavedShelf:{controls:()=>({mount(){}})},ExamLayout:{working(){}},
    GuestRecall:{queue:()=>[],pick:()=>0,pendingCheck:()=>false},PeerQuestion:{options:()=>[]},
    ChapterReview:{practiceIndex:(_state,_id,_day,_topics,index)=>index},
    RepairCoach:{feedback:()=>false,solution:()=>{},focusFeedback(){}}};
  const run={day:Math.floor((now+8*3600000)/86400000),ids:Array.from({length:size},(_,i)=>i),
    title:'Daily three',results,pos:results.length-Number(!form),cards:false,item:0,
    history:results.map((correct,id)=>({id,index:0,correct}))};
  if(catchUp)run.catchUp={target:run.day-1};
  const sandbox={document,window,history:{},location:{hash:'#today'},run,choice,Date:Clock,crypto:require('node:crypto'),
    matchMedia:()=>({matches:false})};
  vm.runInNewContext(source.replace('  init();',`
    terms=()=>{};
    todayCard=()=>({done:false});
    topics=[{skills:run.ids.map(id=>({name:'Skill '+id,items:[{prompt:'Q',format:choice?'choice':'text'}]}))}];
    session=run;slot=run.catchUp?'catchUp':'daily';
    if(!run.catchUp)state.sessions.daily=run;
    home=()=>{clear();window.left=true;};
    show();
  `),sandbox);
  return {app,window,run,writes:()=>writes,timer:()=>timer,midnight(){now+=1000;},
    restore(){listeners.forEach(fn=>fn());},action:()=>app.querySelector('.primary')};
}

test('a delayed Continue cannot assign or save an uncheckable next question',()=>{
  for(const catchUp of [false,true]){
    const f=lesson({catchUp}),before=JSON.stringify(f.run),question=f.app.querySelector('article');
    assert.equal(f.action().textContent,'Continue');
    f.midnight();
    f.action().onclick(); // the suspended tab has not fired its timer yet
    f.restore();
    assert.equal(f.app.querySelector('article'),question);
    assert.match(f.app.querySelector('.round-closed').textContent,/31 Dec · 1 of 3 answered/);
    assert.equal(JSON.stringify(f.run),before);
    assert.equal(f.writes(),0);
    assert.equal(f.window.left,undefined);
    assert.equal(f.action().textContent,'Back to today');
    f.action().onclick();
    assert.equal(f.window.left,true);
  }
});

test('midnight preserves the actual checked score for short and full rounds',()=>{
  for(const size of [1,2,3]){
    const f=lesson({size,results:Array.from({length:size},(_,i)=>i!==0)});
    assert.equal(f.action().textContent,'See results');
    assert.equal(f.timer().ms,1000);
    f.midnight();f.timer().fn();f.restore();
    assert.equal(f.timer(),null);
    assert.match(f.app.querySelector('.round-closed').textContent,new RegExp('31 Dec · '+(size-1)+' of '+size+' correct'));
    assert.equal(f.app.all().filter(n=>n.role==='status').length,1);
    assert.equal(f.writes(),0);
    assert.equal(f.action().textContent,'Back to today');
  }
});

test('tab restore leaves unsubmitted text or a choice in place without checking it',()=>{
  for(const choice of [false,true]){
    const f=lesson({results:[],form:true,choice}),form=f.app.querySelector('form');
    const input=form.querySelector('input');
    input.value='draft';input.checked=true;
    f.midnight();f.restore();
    form.onchange?.();
    form.onsubmit({preventDefault(){}});
    assert.equal(form.querySelector('input'),input);
    assert.equal(input.value,'draft');
    assert.equal(input.checked,true);
    assert.equal(f.action().disabled,false);
    assert.equal(f.action().type,'button');
    assert.equal(f.action().textContent,'Back to today');
    assert.equal(f.writes(),0);
    assert.deepEqual(f.run.results,[]);
  }
});

test('a normal Continue still advances and retires the old timer',()=>{
  const f=lesson(),previous=f.timer();
  f.action().onclick();
  assert.equal(f.run.pos,1);
  assert.equal(f.action().textContent,'Check answer');
  assert.notEqual(f.timer(),previous);
  f.midnight();
  previous.fn();
  assert.equal(f.action().textContent,'Check answer');
  f.timer().fn();
  assert.equal(f.action().textContent,'Back to today');
});

test('a result already on screen keeps its optional comment and gets its original date',()=>{
  const f=lesson({size:1,results:[true]});
  f.action().onclick();
  const comment=f.app.querySelector('textarea'),before=f.writes();
  comment.value='Example feedback';
  f.midnight();f.restore();
  assert.equal(f.app.querySelector('textarea'),comment);
  assert.equal(comment.value,'Example feedback');
  assert.equal(f.app.querySelector('.end').children[0].textContent,'Daily results · 31 Dec');
  assert.equal(f.writes(),before);
  assert.equal(f.window.left,undefined);
});
