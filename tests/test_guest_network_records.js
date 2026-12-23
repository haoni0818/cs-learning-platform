'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const load=(name,context)=>vm.runInNewContext(
  readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),context);
const plain=value=>JSON.parse(JSON.stringify(value));
const topics=Array.from({length:15},(_,i)=>({
  name:'Topic '+i,cards:[{},{},{},{}],
  skills:Array.from({length:i<6?4:3},(_,j)=>({
    name:'Skill '+(4*i+j),items:Array.from({length:4},()=>({format:'choice',options:['A','B','C'],key:1}))
  }))
}));
function client(networks=true) {
  const window={};
  for (const name of ['week-one','transfer','recall','marks','goal-week','clean-profile','scenes','week-insight']) {
    load(name,{window});
  }
  if (networks) window.GuestNetworks={topics:topics.slice(6)};
  return window;
}
const round=(ids,extra={})=>({day:10,ids,pos:0,results:[],...extra});
const attempt=(id,index,correct,hintUsed)=>({id,index,correct,hintUsed,answer:'private',selected:2});

test('only real bank positions survive, preserving Chapter 1 when Networks is unavailable',()=>{
  const {GuestRecall:r,GuestCards:c,StudyMarks:m,CleanProfile:clean}=client();
  const state={chapter:2,passed:{},tries:{},recent:{}};
  for (let i=6;i<=14;i++) {
    for (let j=0;j<4;j++) {
      const id=4*i+j;
      state.passed[id]=true;state.tries[id]=1;state.recent[id]=3;
      assert.equal(r.record(state,id,3,10,false),j<3);
      assert.equal(m.toggle(state,{kind:'practice',id,index:3}),j<3);
      assert.ok(c.record(state,10*i+j,10,false));
      assert.ok(m.toggle(state,{kind:'card',id:10*i+j}));
    }
    assert.equal(c.record(state,10*i+4,10,true),false);
  }
  for (const [id,index] of [[23,16],[24,4],[27,0],[59,0],[60,0],['24',0],[24,'2']]) {
    assert.equal(r.record(state,id,index,11,false),false);
    assert.equal(m.toggle(state,{kind:'practice',id,index}),false);
    r.remember(state,id,index,false,1);
  }
  assert.equal(state.skillMisses,undefined);
  assert.ok(r.record(state,23,15,9,false));
  assert.ok(c.record(state,53,9,true));
  assert.ok(m.toggle(state,{kind:'practice',id:23,index:15}));
  const restored=plain(clean.copy(clean.copy(state)));
  assert.equal(restored.chapter,2);
  assert.equal(restored.marks.length,64);
  assert.equal(Object.keys(restored.passed).length,27);
  assert.equal(r.queue(restored,11).length,28);
  assert.equal(c.queue(restored,11).length,37);
  assert.equal(restored.recent[27],undefined);
  assert.equal(restored.tries[59],undefined);
  const old=client(false),legacy=plain(old.CleanProfile.copy(restored));
  assert.equal(legacy.chapter,undefined);
  assert.deepEqual(legacy.marks,[{kind:'practice',id:23,index:15}]);
  assert.deepEqual(Object.keys(legacy.reviews),['23']);
  assert.deepEqual(legacy.cards,{53:true});
  for (const chapter of [1,'2',true,3]) assert.equal(clean.copy({chapter}).chapter,undefined);
});

test('paused sessions retain the exact skill, variant and help flags but no choice text or index',()=>{
  const {CleanProfile:clean}=client();
  const state={chapter:2,sessions:{
    'skills-6':round([24,25,26],{item:2,results:[false],variants:{24:2,25:4,0:1},answer:'private'}),
    'cards-14':round([140,141,142,143],{cards:true}),
    'skills-0':round([24]),'cards-0':round([60]),'cards-7':round([10]),'skills-8':round([1]),
    focus:round([56,58]),extra:round([24,28,32]),cardGoal:round([60],{cards:true}),
    cardMistake:round([143],{cards:true}),cardReview:round([0,61],{cards:true}),
    scheduled:round([0,58],{scheduled:[0,58],item:0,hintUsed:false}),
    daily:round([1,24,58],{pos:1,results:[true,false],item:3,hintUsed:true,reviewed:true,
      scheduled:[24],history:[attempt(1,4,true,false),attempt(24,3,false,true)]}),
    saved:round([58],{item:3,scheduled:[58],selected:0}),
  },reviewHints:{24:{index:2,day:9},25:{index:4,day:8},27:{index:0,day:8}}};
  const out=plain(clean.copy(state)),s=out.sessions;
  assert.deepEqual(plain(clean.copy(out)),out);
  assert.doesNotMatch(JSON.stringify(out),/private|selected/);
  assert.deepEqual(out.reviewHints,{24:{index:2,day:9}});
  for (const key of ['skills-0','cards-0','cards-7','skills-8']) assert.equal(s[key],undefined);
  for (const key of Object.keys(s)) assert.deepEqual(s[key].ids,state.sessions[key].ids);
  assert.equal(Object.keys(s).length,10);
  assert.deepEqual(s['skills-6'].variants,{24:2});
  assert.equal(s['cards-14'].title,topics[14].name);
  assert.equal(s.focus.title,topics[14].name);
  assert.equal(s.daily.history[1].hintUsed,true);
  assert.equal(s.daily.reviewed,true);
  assert.equal(s.scheduled.hintUsed,false);
  assert.ok(s.saved.optional && !s.saved.scheduled.length && s.saved.item===3);
  const invalid={focus:round([0,24]),daily:round([23,24,27]),'skills-6':round([24],{item:4,results:[true]})};
  assert.deepEqual(plain(clean.copy({sessions:invalid}).sessions),{});
});

test('two synthetic tabs share due reviews, new variants, marks and hint evidence without raw answers',async()=>{
  let head;
  async function tab() {
    const window=client(),store=new Map();
    window.StudentLogin={mount(){},status(){}};
    window.addEventListener=()=>{};
    window.ClassCloud={code:'fixture',resume(){return this.code;},async snapshot(){return head&&plain(head);},
      async commit(old,payload,receipt){
        assert.equal(receipt,undefined);
        assert.equal(old?.revision,head?.revision);
        assert.doesNotMatch(payload,/private|selected/);
        head={payload,version:0,revision:(old?.revision||0)+1};
        return plain(head);
      }};
    load('cloud-progress',{window,URL,location:{href:'https://example.invalid/'},document:{addEventListener(){}},
      sessionStorage:{setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k),getItem:k=>store.get(k)??null},
      setTimeout(){},clearTimeout(){}});
    const account=await window.CloudProgress.open({});
    return {account,state:JSON.parse(account.read())||{chapter:2},...window};
  }
  const a=await tab(),id=58;
  a.GuestRecall.remember(a.state,id,2,false,1,'private');
  assert.ok(a.GuestRecall.record(a.state,id,2,9,false,false,false));
  assert.ok(a.GuestRecall.record(a.state,id,1,10,true,true,true));
  assert.ok(a.StudyMarks.toggle(a.state,{kind:'practice',id,index:2,answer:'private'}));
  assert.ok(a.account.save(a.state));await a.account.flush();
  const b=await tab(),r=b.GuestRecall;
  assert.equal(b.state.chapter,2);
  assert.equal(r.book(b.state,11)[0].assisted,true);
  const next=r.pick(b.state,id,11,4);
  assert.ok([0,3].includes(next));
  assert.ok(r.record(b.state,id,next,11,true,true,false));
  r.remember(b.state,id,2,true,4);
  assert.ok(b.account.save(b.state));await b.account.flush();
  const restored=(await tab()).state;
  assert.deepEqual(restored.skillMisses[id],[{index:2,via:1,corrected:true}]);
  assert.equal(restored.reviews[id].independent,1);
  assert.equal(restored.reviews[id].due,14);
  assert.deepEqual(restored.marks,[{kind:'practice',id,index:2}]);
});

test('one shared week and one scene unlock, with optional practice in the preferred chapter',()=>{
  const {CleanProfile:clean,GuestCards:cards,StudyScenes:scenes,WeekInsight:week}=client();
  const state={chapter:2,days:[8,10],logs:{
    8:[attempt(58,0,true,true),attempt(0,2,true,false),attempt(24,1,false,false)],
    10:[attempt(1,0,true),attempt(58,3,true,false),attempt(2,1,false,true)],
  },passed:{0:true,1:true,2:true,56:true,57:true,59:true}};
  assert.ok(cards.record(state,143,9,true));
  assert.ok(cards.record(state,53,10,false));
  state.goalCards=cards.calendar(state,10);
  assert.ok(!scenes.progress(state,10).earned.includes('coast'));
  state.passed[58]=true;
  assert.ok(scenes.progress(state,10).earned.includes('coast'));
  state.scenes={choice:'coast',seen:['coast']};
  const saved=plain(clean.copy(state));
  assert.equal(scenes.progress(saved,10).choice,'coast');
  assert.equal(scenes.progress(saved,10).current,3);
  const opts={topics,today:10,state:saved,practice:i=>i};
  const view=week.summary(opts);
  assert.equal(view.active,3);
  assert.deepEqual([view.rounds,view.solo,view.helped,view.unknown],[2,2,1,1]);
  assert.deepEqual(plain(view.gain),{skill:'Skill 58',from:8,to:10,helped:true});
  assert.equal(week.next(opts).go(),6);
  delete saved.chapter;
  assert.equal(week.next(opts).go(),0);
});
