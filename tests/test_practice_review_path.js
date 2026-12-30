'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const window={};
for(const name of ['recall','week-one','transfer','goal-week','topic-plan','clean-profile','scenes']){
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),{window,document:{}});
}
const {GuestRecall:r,TopicPlan:plan,StudyScenes:scenes}=window;
const plain=x=>JSON.parse(JSON.stringify(x));
const copy=x=>plain(window.CleanProfile.copy(x));
const topics=[{name:'Numbers',skills:Array.from({length:4},()=>({items:Array.from({length:16},()=>({}))}))}];
const practice=(s,day)=>plan.practice(s,topics,0,day);
const passed=()=>({passed:{0:true,1:true,2:true,3:true},sessions:{},days:[],
  skillWins:{0:[0,1,2],1:[0,1,2],2:[0,1,2],3:[0,1,2]}});

test('a miss reopens one skill without removing previous passes or a scene reward',()=>{
  const s=passed(),before=plain(scenes.progress(s,21000));
  assert.equal(practice(s,21000).secure.length,4);
  assert.deepEqual(plain(practice(s,21000).ids),[0,1,2,3]);
  r.assess(s,3,4,false,false);
  assert.ok(r.record(s,3,4,21000,false,false,false));
  const due=s.reviews[3].due;
  for(const i of [5,6,7])r.assess(s,3,i,true,false);
  const saved=copy(s);
  const waiting=practice(saved,21000);
  assert.deepEqual(plain(waiting.secure),[0,1,2]);
  assert.equal(waiting.next,due);
  assert.ok(waiting.pending.has(3));
  assert.deepEqual(plain(waiting.due),[]);
  assert.equal(r.record(saved,3,8,21000,true,false,false),false);
  const ready=practice(saved,due);
  assert.deepEqual(plain(ready.ids),[3]);
  assert.deepEqual(plain(ready.due),[3]);
  assert.ok(r.record(saved,3,8,due,true,true,false));
  assert.equal(practice(saved,due).due.length,0);
  assert.deepEqual(saved.passed,s.passed);
  assert.deepEqual(plain(scenes.progress(saved,21000)),before);
  assert.deepEqual(saved.days,[]);
});

test('the earliest due skill opens first, the remaining order and resumed feedback are stable',()=>{
  const s={sessions:{},passed:{3:true}};
  r.record(s,3,2,21000,false);
  r.record(s,1,2,21007,false);
  const day=s.reviews[1].due;
  const before=plain(s),p=practice(s,day);
  assert.deepEqual(plain(p.due),[3,1]);
  assert.deepEqual(plain(p.ids),[3,0,1,2]);
  assert.deepEqual(plain(s),before);
  const run={ids:p.ids,scheduled:p.due,day,pos:0,results:[],cards:false,
    variants:{3:6},item:6,hintUsed:true};
  s.sessions['skills-0']=run;
  const resumed=copy(s);
  assert.equal(plan.closest(resumed,topics,day).resume,true);
  assert.deepEqual(resumed.sessions['skills-0'].scheduled,[3,1]);
  assert.equal(resumed.sessions['skills-0'].hintUsed,true);
  assert.ok(r.record(s,3,6,day,true,true,true));
  run.results.push(true);run.reviewed=true;
  const feedback=copy(s);
  assert.equal(feedback.sessions['skills-0'].reviewed,true);
  assert.equal(feedback.sessions['skills-0'].item,6);
  assert.equal(r.queue(feedback,day).find(row=>row.id===3).stage,0);
  assert.deepEqual(plain(practice(feedback,day).due),[1]);
  assert.deepEqual(feedback.days,[]);
});

test('resume a displayed review, never jump to an unrelated question, a flashcard or stale feedback',()=>{
  const s=passed();
  r.record(s,3,0,21000,false);
  const day=s.reviews[3].due;
  const displayed={day,ids:[3],pos:0,results:[],scheduled:[3],item:7,hintUsed:true};
  for(const key of ['daily','scheduled','single']){
    s.sessions={[key]:displayed};
    assert.equal(practice(s,day).resume,key);
    for(const change of [{cards:true},{optional:true},{item:undefined},{ids:[1,3]},
        {scheduled:[]},{results:[false]},{day:day-1},{item:999}]){
      s.sessions[key]={...displayed,...change};
      assert.equal(practice(s,day).resume,undefined);
    }
  }
  s.reviews[3].due=0;
  assert.equal(practice(s,day).pending.size,0);
});
