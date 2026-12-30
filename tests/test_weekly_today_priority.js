'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

const sheet=(week,due,status={version:0,draft:0},year=2026)=>({week,due,status,year,open:true,title:'Algorithms'});
const check=(stage='day2',question=0,version=1)=>({sheet:'2026-w3',stage,version,question,title:'Week 3 · Algorithms'});
const agenda=(sheets,pending=[])=>({sheets,count:sheets.length,pending});
const settle=()=>new Promise(resolve=>setImmediate(resolve));

async function screen(data,report){
  const calls=[],reports=[];
  const node=tag=>({tag,children:[],textContent:'',isConnected:true,append(n){this.children.push(n);},
    replaceChildren(){this.children=[];},setAttribute(){},scrollIntoView(){}});
  const root=node('main'),nodes=n=>[n,...n.children.flatMap(nodes)];
  const api={agenda:async()=>data};
  const cloud={code:'fixture',g12:true,weekly:()=>api};
  const window={ClassCloud:cloud,addEventListener(){},removeEventListener(){}};
  // The school day is already 31 December, while UTC is still 30 December.
  class Clock extends Date{constructor(...args){super(...(args.length?args:['2026-12-30T17:00:00Z']));}}
  const ctx=vm.createContext({window,Date:Clock,document:{createElement:node}});
  for(const file of ['deploy/vercel/weekly','deploy/vercel/weekly-student','web/school-ui/today-task']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'),ctx);
  }
  const refresh=window.WeeklyStudent.today(root,(...args)=>calls.push(args),item=>{
    reports.push(item);return report?.(item);
  });
  await settle();
  return {api,cloud,window,root,calls,refresh,update(next){data=next;return refresh(true);},
    get candidate(){return reports.at(-1);},text:()=>nodes(root).map(n=>n.textContent).join(' '),
    click:cls=>nodes(root).find(n=>n.className===cls).onclick()};
}

test('nearest outstanding assignment wins across years, ahead of checks, late or undated work',async()=>{
  const late=sheet(8,'2026-12-30'),today=sheet(7,'2026-12-31',{version:1,draft:2});
  const next=sheet(2,'2027-01-01',undefined,2027),undated=sheet(9,'');
  const view=await screen(agenda([next,undated,late,today],[check()]));
  assert.equal(view.candidate.kind,'homework');
  assert.equal(view.candidate.cta,'Continue homework');
  assert.match(view.candidate.reason,/V2 draft.*Due 31 Dec/);
  view.candidate.open();view.click('wk-next-lead');view.click('wk-next-all');
  assert.deepEqual(view.calls,[['2026-w7'],['2026-w7'],[]]);
  await view.update(agenda([late,next,undated,{...today,open:false}]));
  assert.equal(view.candidate.id,'weekly-2027-w2');
  assert.equal(view.candidate.cta,'Start homework');
  assert.match(view.text(),/Due 1 Jan 2027/);
  await view.update(agenda([late,undated]));
  assert.equal(view.candidate.id,'weekly-2026-w9');
  await view.update(agenda([late]));
  assert.match(view.candidate.reason,/Past due 30 Dec/);
});

test('Today offers two distinct assignments and one waiting check without repeating the footer shortcut',async()=>{
  const submitted=sheet(4,'2026-12-29',{version:1,draft:0});
  const closed={...sheet(5,'2026-12-31'),open:false};
  const edit=sheet(6,'2026-12-31',{version:1,draft:2});
  const next=sheet(7,'2027-01-01'),later=sheet(8,''),waiting=check('day2',1,2);
  const view=await screen(agenda([null,submitted,closed,next,edit,later,edit],
    [null,{...check(),state:'answered'},waiting,check('day7')]),()=>true);
  const tasks=[view.candidate,...view.candidate.upNext];
  assert.deepEqual(tasks.map(t=>t.id),['weekly-2026-w6','weekly-2026-w7','weekly-check-2026-w3-v2-day2-q2']);
  assert.match(tasks[0].reason,/V1 received.*V2 draft.*Not submitted.*Due 31 Dec/);
  assert.match(tasks[1].title,/Week 7.*Algorithms/);
  assert.match(tasks[1].reason,/Due 1 Jan 2027/);
  assert.match(tasks[2].title,/Independent check.*Week 3/);
  const buttons=view.root.children[0].children.filter(n=>n.tag==='button');
  assert.deepEqual(buttons.map(n=>n.className),['wk-next-all']);
  tasks.forEach(t=>t.open());view.click('wk-next-all');
  assert.deepEqual(view.calls,[['2026-w6'],['2026-w7'],[null,waiting],[]]);

  await view.update(agenda([{...edit,status:{version:2,draft:3}},submitted],null));
  tasks.forEach(t=>t.open());
  assert.equal(view.calls.length,4,'a changed version and removed tasks cannot be reopened');
  assert.equal(view.candidate.upNext,undefined);
  await view.update(agenda([edit,next],[waiting]));
  view.cloud.g12=false;
  view.candidate.upNext.forEach(t=>t.open());
  assert.equal(view.calls.length,4,'queued buttons belong to the original grade');
});

test('checks have a distinct identity, stale buttons cannot reopen them and homework outranks them',async()=>{
  const submitted=sheet(3,'',{version:1,draft:0,feedback:true});
  const pending=[check(),check('day7'),check('day7',1),check('day7',1,2)];
  const view=await screen(agenda([submitted],[pending[0]]));
  const old=view.candidate,ids=new Set([old.id]);
  assert.equal(old.kind,'followup');
  assert.match(old.reason,/Day 2 · V1 · Q1/);
  assert.equal(view.window.TodayTask.plan({candidates:[old,{kind:'homework',title:'Week 1'}]}).primary.title,'Week 1');
  for(const t of pending.slice(1)){
    await view.update(agenda([submitted],[t]));
    ids.add(view.candidate.id);
  }
  assert.equal(ids.size,4);
  assert.equal(view.candidate.id,'weekly-check-2026-w3-v2-day7-q2');
  assert.match(view.candidate.reason,/Day 7 · V2 · Q2/);
  old.open();view.candidate.open();
  assert.deepEqual(view.calls,[[null,pending.at(-1)]]);
  await view.update(agenda([submitted],[]));
  assert.equal(view.candidate,null);
  assert.match(view.text(),/Feedback ready/);
});

test('an unavailable receipt has a route to check, never a false missing assignment',async()=>{
  const unknown=sheet(4,'2026-12-31',null);
  const view=await screen(agenda([unknown]));
  assert.equal(view.candidate,null);
  assert.match(view.text(),/check your submission.*Due 31 Dec/);
  assert.doesNotMatch(view.text(),/Not submitted|Start assignment/);
  view.click('wk-next-lead');
  assert.deepEqual(view.calls,[['2026-w4']]);
  for(const data of [agenda([unknown, sheet(6,'')]),agenda([unknown],[check()])]){
    await view.update(data);
    assert.ok(view.candidate);
    assert.match(view.text(),/Some receipts unavailable. Open All weeks to check./);
  }
  await view.update(agenda([sheet(6,'')],null));
  assert.equal(view.candidate.kind,'homework');
  assert.match(view.text(),/Checks unavailable/);
  await view.update(null);
  assert.equal(view.candidate,null);
  assert.match(view.text(),/Check weekly assignments/);
});

test('a delayed refresh cannot replace the latest task and a previous account cannot open it',async()=>{
  const view=await screen(agenda([]));
  let release;
  const slow=view.update(new Promise(resolve=>{release=resolve;}));
  await view.update(agenda([sheet(4,'')]));
  release(agenda([sheet(6,'')]));
  await slow;
  assert.equal(view.candidate.id,'weekly-2026-w4');
  view.cloud.code='other';
  view.candidate.open();view.click('wk-next-all');
  assert.deepEqual(view.calls,[]);
});

test('an assignment check replaced by a different question falls back to the inbox',async()=>{
  const s={...sheet(3,''),questions:['First','Second'],maxima:[1,1]};
  const view=await screen(agenda([s]));
  const replacement={...check('day2',1),state:'sent',prompt:'Second prompt'};
  Object.assign(view.api,{sheet:async()=>s,assigned:async()=>replacement,sheets:async()=>[s],inbox:async()=>[replacement]});
  view.window.WeeklyStudent.mount(view.root,()=>{},null,check());
  await settle();
  assert.match(view.text(),/That check is no longer waiting/);
  assert.match(view.text(),/Open check →/);
  assert.doesNotMatch(view.text(),/Second prompt/);
});
