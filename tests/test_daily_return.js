'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const source=readFileSync(__dirname+'/../deploy/vercel/study.js','utf8');

// Exercise the live Today link, start, question and feedback handlers.
// Use synthetic profiles and stop at the entry to the results screen.
function daily({size=3,right=false,attempt,old=false,closed=false,primary}={}){
  const nodes=[];
  const node=()=>({dataset:{},append(child){child.parentNode=this;},setAttribute(k,v){this[k]=v;},
    querySelector:()=>null,classList:{toggle(){}}});
  const document={querySelector:s=>s.startsWith('#')?node():null,querySelectorAll:()=>[],
    body:node(),addEventListener(){},createElement(){const n=node();nodes.push(n);return n;}};
  const today=Math.floor((Date.now()+8*3600000)/86400000);
  const ids=Array.from({length:size},(_,i)=>i),pos=size-1;
  const results=ids.map(i=>i!==pos||right);
  const rows=ids.map(id=>({id,index:0,correct:results[id],total:size}));
  const run={day:today,ids,pos,results,item:0,title:'Daily three',cards:false};
  if(!old)run.history=rows;
  const profile={days:[today],sessions:{daily:run},logs:old?{}:{[today]:rows}};
  const window={LocalProfiles:{save:()=>true},GuestNetworks:{topics:[],links:[],
    inChapter:()=>true,isProgramming:()=>false},WeekOne:{items:[]},addEventListener(){},
    SavedShelf:{controls:()=>({mount(){}})},GuestRecall:{queue:()=>[],pendingCheck:()=>false},
    PeerQuestion:{options:()=>[]},RepairCoach:{feedback:()=>false,focusFeedback(){},
      solution:(_,item,info)=>{window.feedback=info;}}};
  const sandbox={window,document,history:{},location:{hash:'#today'},profile,today,attempt,closed,primary};
  vm.runInNewContext(source.replace('  init();',`
    clear=terms=()=>{};
    todayCard=()=>({done:true});
    finish=()=>{window.finished=true;};
    state=profile;
    const run=state.sessions.daily;
    topics=[{skills:run.ids.map(id=>({name:'Skill '+id,items:[{prompt:'Example'}]}))}];
    if(attempt)dailyAnswers.set(run,{[run.pos]:attempt});
    if(closed){
      delete state.sessions.daily;
      openDay=(day,focus)=>{window.opened={day,focus};};
    }
    completedLinks(today,true,undefined,primary);
    window.suggestion=dailyReview();
  `),sandbox);
  return {profile,window,link:nodes.find(n=>n.dataset.goal==='daily'),nodes};
}

test('full and short Daily reopen the last feedback without changing a score or earning another day',()=>{
  for(const size of [1,2,3])for(const right of [false,true]){
    const {profile,window,link,nodes}=daily({size,right});
    const snapshot=JSON.stringify(profile);
    assert.equal(link.textContent,'Review last answer');
    assert.equal(window.suggestion.label,link.textContent);
    assert.equal(link['aria-label'],(size===3?'Daily three':'Daily practice')+', complete. Review last answer');
    link.onclick();
    assert.equal(window.feedback.right,right);
    assert.equal(window.feedback.answer,undefined);
    assert.equal(JSON.stringify(profile),snapshot);
    assert.equal(nodes.some(n=>n.textContent==='Check answer'),false);
    nodes.find(n=>n.textContent==='See results').onclick();
    assert.equal(window.finished,true);
    assert.equal(profile.days.length,1);
    assert.equal(profile.sessions.daily.results.length,size);
  }
});

test('only the same in-memory question, variant and result can show the checked response',()=>{
  const checked={id:2,index:0,answer:'FF',correct:false};
  for(const diff of [{},{id:1},{index:1},{correct:true}]){
    const {profile,window}=daily({attempt:{...checked,...diff}});
    window.suggestion.go();
    assert.equal(window.feedback.answer,Object.keys(diff).length?undefined:'FF');
    assert.ok(!JSON.stringify(profile).includes('FF'));
  }
});

test('a main Retry action keeps the full recap accessible without a duplicate retry link',()=>{
  for(const size of [1,2,3]){
    const {link,window,profile}=daily({closed:true,size,primary:{kind:'daily',id:'retry'}});
    const before=JSON.stringify(profile);
    assert.equal(link.textContent,'View answers');
    link.onclick();
    assert.equal(window.opened.focus,'daily');
    window.suggestion.go();
    assert.equal(window.opened.focus,'fix');
    assert.equal(JSON.stringify(profile),before);
    const fallback=daily({closed:true,size});
    assert.equal(fallback.link.textContent,'Retry 1 missed question');
    fallback.link.onclick();
    assert.equal(fallback.window.opened.focus,'fix');
  }
});

test('old rounds without an exact question record can still reach results',()=>{
  const {window,link}=daily({old:true});
  assert.equal(link.textContent,'See results');
  link.onclick();
  assert.equal(window.finished,true);
  assert.equal(window.feedback,undefined);
});
