'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path'),vm=require('node:vm');
const crypto=require('node:crypto').webcrypto;
const monday=20815,today=monday+3;
const topics=Array.from({length:24},(_,i)=>({
  cards:Array([4,4,3,5,4,4][i]??4).fill({}),
  skills:Array.from({length:i<6?4:3},()=>({items:Array(4).fill({})})),
}));
const code='test',normal=day=>({day,kind:'normal',completedDay:day});
function fixture(storage=new Map()){
  const api={code};
  const window={ClassCloud:api};
  class Clock extends Date{static now(){return (api.today??today)*86400000;}}
  const context=vm.createContext({window,Date:Clock,crypto,location:{pathname:'/class/'},sessionStorage:{
    getItem:key=>storage.get(key)??null,setItem:(key,v)=>storage.set(key,v),removeItem:key=>storage.delete(key),
  }});
  for(const name of ['networks','recall','card-plan','goal-week','weekly-goal']){
    const text=readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8');
    vm.runInContext(text.replace('/*NETWORK_TOPICS*/[]',JSON.stringify(topics.slice(6))),context);
  }
  return {api,storage,window,cards:window.GuestCards,...window.WeeklyGoal};
}

async function dashboard(client,state,days=[normal(today)]){
  const actions=[],lessons=[];
  const node=()=>({classList:{add(){},toggle(){}},setAttribute(){},replaceChildren(){}});
  const week={...node(),isConnected:true,querySelector:s=>s==='.goal-dates'?node():null};
  client.api.attendance=async()=>({today,monday,startsAt:monday,days});
  client.mount(week,{today,state,topics,available:true,lineIcon(){},home(){},
    add:(p,t,cls)=>cls==='weekly-actions'?{replaceChildren(){actions.length=0;}}:node(),
    button:(p,cls,title,click)=>actions.push({title,click}),
    begin:(round,progress)=>lessons.push({round,progress})});
  await client.refresh();
  return {actions,lessons};
}

async function interrupted(pos=2,chapter=1){
  const current=fixture();
  const state={chapter,days:[today],tries:{},recent:{},goalCards:{[today]:0},
    logs:{[today]:[0,1,2].map(id=>({id,index:0}))}};
  const start=await dashboard(current,state);
  await start.actions[0].click();
  const {round}=start.lessons[0];
  assert.equal(current.cards.record(state,round.card,today,false),true);
  const results=[false,true];
  const history=results.map((correct,i)=>{
    const id=round.ids[i],index=round.variants[id];
    state.tries[id]=1;state.recent[id]=index;
    return {id,index,correct,hintUsed:i===0};
  });
  current.pause({catchUp:round,pos,results,history,hintUsed:pos===2},state);
  return {state,round,current};
}

test('a make-up resumes its own fixed variants, previous answers and current feedback without credit',async()=>{
  for(const [pos,chapter] of [[1,1],[2,1],[2,3]]){
    const {state,round,current}=await interrupted(pos,chapter);
    const fresh=fixture(current.storage);
    const snapshot=JSON.stringify(state);
    const resumed=await dashboard(fresh,state);
    assert.match(resumed.actions[0].title,/^Resume .*3\/4 done$/);
    assert.match(resumed.actions[1].title,/^Make up /);
    let writes=0;
    fresh.api.checkIn=async target=>{writes++;return {days:[normal(today),{day:target,kind:'makeup'}]};};
    await resumed.actions[0].click();
    const {round:r,progress}=resumed.lessons[0];
    assert.deepEqual(JSON.parse(JSON.stringify(r)),JSON.parse(JSON.stringify(round)));
    assert.equal(progress.pos,pos);
    assert.deepEqual([...progress.results],[false,true]);
    assert.equal(progress.hintUsed,pos===2);
    assert.equal(progress.history[0].hintUsed,true);
    assert.equal(progress.history[1].index,r.variants[r.ids[1]]);
    assert.equal(JSON.stringify(state),snapshot);
    fresh.complete(r);
    assert.equal(writes,0);
    assert.equal(r.save,undefined);
    progress.results.push(false);
    fresh.complete(r);await r.save;
    assert.equal(writes,1);
    assert.equal(current.storage.size,0);
  }
});

test('resume rechecks attendance at the click, including a late receipt and an account switch',async()=>{
  const {current,state,round}=await interrupted();
  const days=[normal(today)];
  const {actions,lessons}=await dashboard(current,state,days);
  const resume=actions[0].click;
  days.push({day:round.target,kind:'makeup',completedDay:today});
  await resume();
  assert.equal(lessons.length,0);
  assert.equal(actions.length,1);
  assert.match(actions[0].title,/^Make up /);
  assert.equal(current.storage.size,0);
  const second=await interrupted();
  const next=await dashboard(second.current,second.state);
  let reply;
  second.current.api.attendance=()=>new Promise(resolve=>{reply=resolve;});
  const pending=next.actions[0].click();
  second.current.api.code='another';
  reply({today,monday,startsAt:monday,days:[normal(today)]});
  await pending;
  assert.equal(next.lessons.length,0);
  assert.ok((await dashboard(second.current,second.state)).actions.every(a=>a.title.startsWith('Make up ')));
  second.current.api.code=code;second.current.forget();
  assert.equal(second.current.storage.size,0);
});

test('a rated flashcard survives navigation when storage is blocked and a failed attendance read never starts it',async()=>{
  const ui=fixture({set(){throw Error();},get(){throw Error();},delete(){throw Error();}});
  const state={days:[today],goalCards:{[today]:0},tries:{}};
  const first=await dashboard(ui,state);
  await first.actions[0].click();
  const {round}=first.lessons[0];
  assert.equal(ui.cards.record(state,round.card,today,true),true);
  ui.pause({catchUp:round,pos:0,results:[]},state);
  const next=await dashboard(ui,state);
  assert.match(next.actions[0].title,/^Resume .*1\/4 done$/);
  ui.api.attendance=async()=>{throw Error('Offline');};
  await next.actions[0].click();
  assert.equal(next.lessons.length,0);
  const retry=await dashboard(ui,state);
  await retry.actions[0].click();
  assert.equal(retry.lessons[0].progress.pos,0);
});

test('a damaged, completed, stale or unverified make-up never resumes from storage',async()=>{
  const {state,current,round}=await interrupted();
  const [[key,value]]=current.storage;
  const valid=JSON.parse(value);
  assert.deepEqual(Object.keys(valid).sort(),['today','target','chapter','card','ids','indices','pos','results','hintUsed','hints','tries'].sort());
  for(const patch of [{today:today-1},{target:today-1},{chapter:3},{pos:3},{results:[false,true,true]},
    {tries:[3,2]},{indices:[0,1,99]},{ids:[1,1,1]},{card:0},{card:{toString:null}},{results:['yes',true]}]){
    const client=fixture(new Map([[key,JSON.stringify({...valid,...patch})]]));
    const panel=await dashboard(client,state);
    assert.match(panel.actions[0].title,/^Make up /);
    assert.equal(panel.lessons.length,0);
  }
  for(const patch of [{tries:{}},{cardReviews:{}},{recent:{[round.ids[0]]:88}}]){
    const panel=await dashboard(fixture(new Map(current.storage)),{...state,...patch});
    assert.match(panel.actions[0].title,/^Make up /);
  }
});

test('finishing a pair waits for the server then reuses the receipt without another read',async()=>{
  const {window,api,completion,refresh}=fixture();
  const status={dataset:{},isConnected:true,setAttribute(k,v){this[k]=v;}};
  let pending=true,reads=0;
  window.GoalSync={pending:()=>pending};
  api.attendance=async()=>{reads++;throw Error('Offline');};
  await completion({},today,()=>status);
  assert.equal(status.role,'status');
  assert.match(status.textContent,/pending/);
  pending=false;
  api.confirmedDays=()=>4;
  await refresh();
  assert.equal(status.textContent,'Checked in · 4 of 5 days this week');
  assert.equal(reads,0);
  api.today=today+1;
  await refresh();
  assert.ok(status.hidden);
});

test('late companion goals update one live receipt without replacing a result or a rating',async()=>{
  const source=readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
  const result=source.slice(source.indexOf('  function finish(panel)'),source.indexOf('  function offerDailyFix('));
  for(const slot of ['cardGoal','daily']){
    const {window,api,refresh}=fixture(),card=slot==='cardGoal';
    const state={sessions:{},days:card?[]:[today],goalCards:card?{[today]:0}:{}};
    const session={day:today,pos:1,ids:[24],results:[true],cards:card};
    const panel={children:[]},backToToday=()=>{};
    function add(parent,tag,cls,textContent){
      const node={tag,cls,textContent,children:[],dataset:{},isConnected:true,setAttribute(){},contains:()=>false,
        replaceChildren(){this.children=[];},querySelector:s=>node.children.find(n=>n.tag===s)};
      parent.children.push(node);
      return node;
    }
    let late;
    api.attendance=()=>new Promise(done=>{late=done;});
    window.RoundRating={mount:end=>add(end,'textarea','','unfinished')};
    const apply=vm.runInNewContext(result+'\nfinish(panel);acceptOtherGoal',{
      window,slot,state,session,add,backToToday,crypto,panel,topics,day:()=>api.today??today,
      save(){},rewardPicture(){},roundActions(){},offerDailyFix:()=>false,skillPlan:()=>({ids:[]}),dailyFocus:()=>null,
      button:(host,cls,label,fn)=>{add(host,'button',cls,label).onclick=fn;},
      app:{querySelector:()=>panel.children[0]},document:{querySelector:()=>null},
      teacherPicks:new WeakMap(),personalPicks:new WeakMap(),todayCard:()=>({done:state.goalCards[today]===0}),
      profiles:{cloud:true,onOtherGoal(){}},persistent:true,previewOnly:false,homeworkOpen:false,homePaper:null
    });
    const end=panel.children[0],actions=end.children.find(n=>n.cls==='goal-actions'),rating=end.querySelector('textarea');
    if(card){
      assert.match(end.querySelector('p').textContent,/1 \/ 1 goal/);
      assert.equal(actions.children.length,1);
      assert.equal(actions.children[0].onclick,backToToday);
    }else assert.equal(rating.textContent,'unfinished');
    assert.equal(actions.children.some(n=>n.cls==='week-receipt'),false);
    assert.equal(apply(live=>{live.days=[today];live.goalCards[today]=0;return true;}),true);
    assert.equal(end.querySelector('h2').textContent,'Both goals complete!');
    const receipts=actions.children.filter(n=>n.cls==='week-receipt');
    assert.equal(receipts.length,1);
    assert.equal(end.querySelector('textarea'),rating);
    api.confirmedDays=()=>2;
    await refresh();
    late({today,days:[]});
    await new Promise(resolve=>setImmediate(resolve));
    assert.match(receipts[0].textContent,/Checked in · 2 of 5/);
    api.today=today+1;
    assert.equal(apply(()=>assert.fail('Never apply across days')),false);
  }
});

test('returning to a Sunday result on a holiday Monday hides the old receipt in place',async()=>{
  const {window,api,completion}=fixture();
  const sunday=20856,status={dataset:{},isConnected:true,hidden:false,setAttribute(){}};
  let reads=0,visible;
  api.today=sunday;
  api.attendance=async()=>{reads++;return {today:sunday,days:[normal(sunday)]};};
  await completion({},sunday,()=>status);
  assert.match(status.textContent,/1 of 2 days/);
  const source=readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
  const handler=source.slice(source.lastIndexOf("  document.addEventListener('visibilitychange'"),source.lastIndexOf('  init();'));
  vm.runInNewContext(handler,{window,topics,previewOnly:false,session:{day:sunday},inActivity:()=>true,
    day:()=>api.today,app:{querySelector:selector=>selector.includes('.week-receipt')?status:null},
    document:{hidden:false,addEventListener:(_,fn)=>{visible=fn;}},home(){assert.fail('Do not replace the result');}});
  await visible();
  assert.equal(status.hidden,false);
  api.today=sunday+1;
  assert.equal(window.GoalWeek.targetFor(api.today),0);
  await visible();
  assert.equal(status.hidden,true);
  assert.equal(reads,1);
});

test('an unconfirmed completion cannot show a weekly credit or replace a newer receipt',async()=>{
  const {api,completion,refresh}=fixture();
  const status={dataset:{},isConnected:true,setAttribute(){}};
  api.attendance=async()=>({today,days:[normal(today-1)]});
  await completion({},today,()=>status);
  assert.match(status.textContent,/unconfirmed/);
  let finish;
  api.attendance=()=>new Promise(resolve=>{finish=resolve;});
  const slow=refresh();
  api.confirmedDays=()=>5;
  await refresh();
  finish({today,days:[]});
  await slow;
  assert.equal(status.textContent,'Weekly goal reached · 5 days');
  const other={...status,dataset:{}};
  delete api.confirmedDays;
  const waiting=completion({},today,()=>other);
  api.code='other';
  finish({today,days:[normal(today)]});
  await waiting;
  assert.equal(other.dataset.confirmed,undefined);
});

test('one completed card cannot show an extra check-in beside the account receipts',async()=>{
  const {api,mount,refresh}=fixture();
  const element=()=>({
    classList:{add(){},toggle(){}},setAttribute(k,v){this[k]=v;},replaceChildren(){},
  });
  const heading=element(),summary={parentNode:heading,textContent:'This week 1/5 · 1 of last 28 days'};
  const strip=element(),blocks={};
  const week={...element(),isConnected:true,querySelector:s=>
    ({'.goal-run span':summary,'.goal-dates':strip})[s]};
  api.attendance=async()=>({today,monday,startsAt:monday,days:[]});
  mount(week,{today,state:{days:[],goalCards:{[today]:1}},available:true,
    add(parent,tag,cls,text){return blocks[cls]={...element(),textContent:text};},
    button:element,home(){},lineIcon(){}});
  await refresh();
  assert.equal(summary.textContent,'History');
  assert.doesNotMatch(heading['aria-label'],/1\/5/);
  assert.equal(blocks['weekly-total'].textContent,'This week · 0/5 days');
});

test('only after a normal day, within this week and the two-day window, with two credits per week',()=>{
  const {eligibility}=fixture();
  const days=[],options=(day,startsAt=monday)=>Array.from(eligibility({today:day,monday,startsAt,days}).options);
  assert.deepEqual(options(today),[]);
  days.push(normal(today));
  assert.deepEqual(options(today),[today-2,today-1]);
  assert.deepEqual(options(today,today-1),[today-1]);
  days.push({day:today-1,kind:'makeup',completedDay:today});
  assert.deepEqual(options(today),[today-2]);
  days.push({day:today-2,kind:'makeup',completedDay:today},normal(monday+6));
  assert.deepEqual(options(monday+6),[]);
  days.splice(0,days.length,normal(monday));
  assert.deepEqual(options(monday),[]);
  days.splice(0,1,normal(monday+1));
  assert.deepEqual(options(monday+1),[monday]);
});

test('signed-in weekly totals and save receipts respect partial and zero goals without changing catch-up',async()=>{
  const {api,mount,refresh,result,settings}=fixture();
  for(const [d,goal] of [[20853,2],[20854,2],[20860,0],[20863,0],[20866,5]]){
    api.today=d;
    const blocks={},actions=[],element=()=>({
      classList:{add(){},toggle(name,on){this[name]=on;}},setAttribute(){},replaceChildren(){}
    });
    const week={...element(),isConnected:true,querySelector:s=>s==='.goal-dates'?element():null};
    const days=[normal(d-1)],state={days:[d-1,d],goalCards:{}};
    api.attendance=async()=>({today:d,monday:d-(d+3)%7,startsAt:20850,days});
    const ui={add(parent,tag,cls,text){return blocks[cls]={...element(),textContent:text};},
      button(parent,cls,label){actions.push(label);return element();},home(){},lineIcon(){}};
    mount(week,{today:d,state,available:true,...ui});
    await refresh();
    assert.equal(settings.target,goal);
    assert.equal(blocks['weekly-total'].textContent,goal?'This week · 1/'+goal+' days':'No weekly goal · 1 recorded');
    assert.equal(blocks['weekly-total'].classList['weekly-done'],false);
    if(d>=20854&&d<=20863)assert.match(blocks['weekly-message'].textContent,/No check-in required/);
    days.push(normal(d));
    await refresh();
    assert.equal(blocks['weekly-total'].classList['weekly-done'],goal===2);
    assert.ok(actions.some(label=>label.startsWith('Make up ')));
    await result(week,{today:d,target:d,account:code,save:Promise.resolve({days})},ui);
    assert.ok(blocks['week-saving'].textContent.includes(goal?'2 / '+goal+' days this week':'No weekly goal · 2 recorded'));
    if(d===20853){
      days[1]=normal(d-3);
      await refresh();
      assert.equal(blocks['weekly-message'].textContent,'Weekly goal reached.');
    }
  }
});

test('each track draws two disjoint rounds, excluding today’s real card and questions',()=>{
  const {plan}=fixture();
  for(const chapter of [1,2,3]){
    const first=[0,0,6,15][chapter],limit=[0,6,15,24][chapter];
    const state={chapter,logs:{[today]:[0,1,2].map(n=>({id:4*first+n}))},goalCards:{[today]:10*first}};
    const ids=new Set(state.logs[today].map(a=>a.id)),cards=new Set([10*first]);
    const before=JSON.stringify(state);
    for(const target of [today-1,today-2]){
      const round=plan(state,topics,today,target);
      assert.ok(round.card>=first*10&&round.card<limit*10&&!cards.has(round.card));
      cards.add(round.card);
      assert.equal(round.ids.length,3);
      for(const id of round.ids){
        assert.ok(id>=first*4&&id<limit*4&&!ids.has(id));
        assert.ok(topics[Math.floor(id/4)].skills[id%4].items[round.variants[id]]);
        ids.add(id);
      }
      if(chapter===3)assert.ok(round.ids.some(id=>id>=84)&&round.ids.some(id=>id<84));
    }
    assert.equal(plan(state,topics,today,today-3),undefined);
    assert.equal(JSON.stringify(state),before);
  }
});

test('a lost response is verified once, two make-ups have different receipts and neither writes daily goals',async()=>{
  const {api,storage,complete}=fixture();
  const receipts=[normal(today)],proofs=[];
  api.checkIn=async(day,proof)=>{
    proofs.push(proof);
    receipts.push({day,kind:'makeup',completedDay:today});
    throw Error('reply lost');
  };
  api.attendance=async()=>({days:receipts});
  for(const target of [today-2,today-1]){
    const round={today,target,account:code};
    complete(round);complete(round);
    assert.equal((await round.save).days.at(-1).day,target);
    assert.equal(storage.size,0);
  }
  assert.equal(proofs.length,2);
  for(const p of proofs){
    assert.equal(p.daily,3);
    assert.equal(p.card,1);
    assert.match(p.round,/^[0-9a-f]{32}$/);
  }
  assert.notEqual(proofs[0].round,proofs[1].round);
});

test('unfinished confirmation never counts as a receipt, and retry reuses the round ID',async()=>{
  const {api,storage,complete,result,forget}=fixture();
  let online=false;
  const attempts=[];
  api.checkIn=async(day,proof)=>{
    attempts.push(proof.round);
    if(!online)throw Error('offline');
    return {days:[normal(today),{day,kind:'makeup',completedDay:today}]};
  };
  api.attendance=async()=>({days:[normal(today)]});
  const round={today,target:today-1,account:code};
  complete(round);
  assert.equal(await round.save,null);
  assert.equal(storage.size,1);
  const status={setAttribute(){}},buttons=[];
  await result({isConnected:true},round,{add:()=>status,button:(host,cls,text,action)=>{
    const button={action};buttons.push(button);return button;
  }});
  assert.equal(buttons[0].hidden,false);
  online=true;await buttons[0].action();
  assert.equal(buttons[0].hidden,true);
  assert.equal(attempts.length,2);
  assert.equal(attempts[0],attempts[1]);
  assert.equal(storage.size,0);
  online=false;
  const next={today,target:today-2,account:code};
  complete(next);await next.save;
  forget();
  assert.equal(storage.size,0);
  complete({today:today-1,target:today-2,account:code});
  complete({today,target:today-2,account:'other'});
  assert.equal(attempts.length,3);
});
