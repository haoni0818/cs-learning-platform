'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const crypto=require('node:crypto').webcrypto;

// Run the device preferences and .ics download controls without storage or a network.
function simulate(today){
  const nodes=[],preferences={daily:{enabled:true,time:'19:30'},
    weekly:{enabled:true,time:'19:30',weekday:(today+4)%7}};
  function node(){
    const n={isConnected:true,classList:{toggle(){}},append(){},prepend(){},remove(){},
      setAttribute(k,v){this[k]=v;},querySelector(){},showModal(){},click(){},reportValidity(){return true;}};
    nodes.push(n);
    return n;
  }
  const events={addEventListener(){},removeEventListener(){}},window={...events};
  // 20:00 in Shanghai, after both reminders.
  class Clock extends Date{static now(){return today*86400000+12*3600000;}}
  let file;
  const env=vm.createContext({window,crypto,Date:Clock,Blob,URL:{createObjectURL(blob){file=blob;}},
    document:{...events,createElement:node,createElementNS:node,body:node()},
    localStorage:{getItem:()=>JSON.stringify(preferences)},setTimeout(){},clearTimeout(){},
    MutationObserver:class{disconnect(){}}});
  for(const name of ['goal-week','study-reminders'])
    vm.runInContext(readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8'),env);
  window.StudyReminders.mount(node(),{profile:()=>'local',day:()=>today,complete:()=>false});
  nodes.find(n=>n.title==='Reminders').onclick();
  return {
    visible:type=>nodes.some(n=>n.className==='reminder-row reminder-'+type),
    download(label){
      file=null;
      nodes.find(n=>n['aria-label']==='Download '+label+' .ics').onclick();
      return file.text();
    }
  };
}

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
