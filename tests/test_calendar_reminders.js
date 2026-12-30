'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const crypto=require('node:crypto').webcrypto;

// Run the device preferences and .ics download controls without storage or a network.
function simulate(today,api){
  const nodes=[],preferences={daily:{enabled:true,time:'19:30'},
    weekly:{enabled:true,time:'19:30',weekday:(today+4)%7}};
  function node(){
    const n={isConnected:true,classList:{toggle(){},add(){}},append(){},prepend(){},replaceChildren(){},
      remove(){this.isConnected=false;},setAttribute(k,v){this[k]=v;},
      querySelector(s){return nodes.find(r=>r.isConnected&&r.className?.split(' ').includes(s.slice(1)));},
      showModal(){},click(){},reportValidity(){return true;}};
    nodes.push(n);
    return n;
  }
  const events={addEventListener(){},removeEventListener(){}},window={...events};
  // 20:00 in Shanghai, after both reminders.
  let file,elapsed=0,timer;
  class Clock extends Date{static now(){return today*86400000+12*3600000+elapsed;}}
  window.ClassCloud=api;
  const env=vm.createContext({window,crypto,Date:Clock,Blob,URL:{createObjectURL(blob){file=blob;}},
    document:{...events,createElement:node,createElementNS:node,body:node()},
    location:{pathname:'/'},localStorage:{getItem:()=>JSON.stringify(preferences)},
    setTimeout(fn,delay){timer={fn,delay};},clearTimeout(){timer=null;},
    MutationObserver:class{disconnect(){}}});
  for(const name of ['goal-week','study-reminders','weekly-goal'])
    vm.runInContext(readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),env);
  window.StudyReminders.mount(node(),{profile:()=>api?.code||'local',day:()=>today,complete:()=>false});
  if(api){
    node().className='goal-dates';
    window.WeeklyGoal.mount(node(),{today,state:{days:[]},available:true,
      add:node,button:node,home(){},lineIcon(){},openDay(){}});
  }
  nodes.find(n=>n.title==='Reminders').onclick();
  return {
    visible:type=>nodes.some(n=>n.isConnected&&n.className==='reminder-row reminder-'+type),
    tick(){elapsed+=timer.delay;timer.fn();},
    refresh:window.WeeklyGoal.refresh,
    download(label){
      file=null;
      nodes.find(n=>n['aria-label']==='Download '+label+' .ics').onclick();
      return file.text();
    }
  };
}

const monday=20815,sunday=monday+6;
const normal=day=>({day,kind:'normal',completedDay:day});
const snapshot=(days,change={})=>({monday,today:sunday,startsAt:monday,days,...change});
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('the same weekly read hides only covered check-ins, including after a make-up',async()=>{
  const four=[0,1,2,4].map(i=>normal(monday+i));
  for(const [record,remind] of [
    [snapshot(four),true],[snapshot([...four,normal(monday+5)]),false],
    [snapshot([...four,{day:monday+3,completedDay:monday+4,kind:'makeup'}]),false],
    [snapshot([normal(sunday)]),false],[snapshot([],{startsAt:sunday+1}),false],
    [snapshot([normal(sunday)],{today:sunday-1}),true],[null,true]
  ]){
    let reads=0;
    const app=simulate(sunday,{code:'sample',attendance:async()=>{
      reads++;
      if(!record)throw Error('Offline');
      return record;
    }});
    assert.equal(app.visible('daily'),false);
    assert.equal(app.visible('weekly'),true);
    await settle();
    assert.equal(app.visible('daily'),remind);
    assert.equal(app.visible('weekly'),true);
    assert.equal(reads,1);
  }
});

test('delayed attendance cannot silence a newer reminder or leak between accounts',async()=>{
  let resolve;
  const api={code:'sample',attendance:()=>new Promise(done=>{resolve=done;})};
  const app=simulate(sunday,api);
  app.tick();
  assert.equal(app.visible('daily'),true);
  api.attendance=async()=>snapshot([]);
  await app.refresh();
  resolve(snapshot([normal(sunday)]));
  await settle();
  assert.equal(app.visible('daily'),true);
  api.attendance=async()=>snapshot([normal(sunday)]);
  await app.refresh();
  assert.equal(app.visible('daily'),false);
  assert.equal(app.visible('weekly'),true);
  api.attendance=()=>new Promise(done=>{resolve=done;});
  const switched=simulate(sunday,api);
  switched.tick();
  api.code='different';
  resolve(snapshot([normal(sunday)]));
  await settle();
  assert.equal(switched.visible('daily'),true);
});

test('only daily device notices pause for holidays and weeks with no goal',()=>{
  for(const day of [20853,20854,20856,20857,20862,20863,20864]){
    const app=simulate(day);
    assert.equal(app.visible('daily'),day<20854||day>=20864);
    assert.equal(app.visible('weekly'),true);
  }
});

test('new calendar exports skip the same Shanghai dates without changing weekly homework',async()=>{
  const before=simulate(20852),during=simulate(20854);
  const daily=await before.download('daily check-in');
  assert.match(daily,/DTSTART;TZID=Asia\/Shanghai:20270204T193000/);
  assert.deepEqual(daily.split('\r\n').filter(line=>line.startsWith('EXDATE')),
    Array.from({length:10},(_,i)=>'EXDATE;TZID=Asia/Shanghai:202702'+String(i+5).padStart(2,'0')+'T193000'));
  assert.match(await during.download('daily check-in'),/DTSTART;TZID=Asia\/Shanghai:20270215T193000/);
  const weekly=await during.download('weekly homework');
  assert.match(weekly,/DTSTART;TZID=Asia\/Shanghai:20270212T193000/);
  assert.match(weekly,/RRULE:FREQ=WEEKLY;BYDAY=FR/);
  assert.doesNotMatch(weekly,/EXDATE/);
});
