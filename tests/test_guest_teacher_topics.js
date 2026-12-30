'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../deploy/vercel/teacher-topics.js'),'utf8');
const catalog = {
  g11:[{id:'array',name:'Array indices'},{id:'stack',name:'Stacks'},{id:'queue',name:'Queues'}],
  g12:[{id:'gates',name:'Logic gates and K-maps'},{id:'processor',name:'Processors and interrupts'}],
};
const today = Date.UTC(2026,11,27)/86400000;
const share = (result, day = today) => ({day,result});
const rows = [
  {course:'g11',topics:{array:share('first'),stack:share('corrected'),queue:share('retry',today-6)}},
  {course:'g11',topics:{array:share('first'),stack:share('corrected'),queue:share('first')}},
  {course:'g12',topics:{gates:share('corrected'),processor:share('retry')}},
];

function fixture() {
  function element(tag) {
    return {
      tag,children:[],listeners:{},value:'',
      append(node) { this.children.push(node); },
      replaceChildren(...nodes) { this.children = nodes; },
      setAttribute(key,value) { this[key] = value; },
      set textContent(text) { this.value = text; },
      get textContent() { return [this.value,...this.children.map(c=>c.textContent)].join(' ').trim(); },
      addEventListener(name,fn) { this.listeners[name] = fn; },
      find(tag) { return [...(this.tag===tag?[this]:[]),...this.children.flatMap(n=>n.find(tag))]; },
    };
  }
  const panel=element('details'),document=element('document'),timers=new Map();
  document.getElementById=id=>id==='teacher-topics'?panel:null;
  document.createElement=element;
  let now=Date.parse('2026-12-26T16:01:00Z');
  class Clock extends Date { static now(){return now;} }
  const cloud={
    calls:0,next:()=>rows,
    readTopicShares(options) { this.calls++;this.classOnly=options?.classOnly;return this.next(); },
  };
  const window={TopicCatalog:catalog,ClassCloud:cloud};
  vm.runInNewContext(source,{window,document,Date:Clock,
    setTimeout(fn,delay) { timers.set(fn,delay);return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  const api=window.TeacherTopics;
  const toggle=open=>{panel.open=open;panel.listeners.toggle();};
  const hide=hidden=>{document.hidden=hidden;document.listeners.visibilitychange();};
  const open=()=>{api.start();toggle(true);return api.refresh();};
  const clock=iso=>{now=Date.parse(iso);};
  return {api,cloud,panel,timers,toggle,hide,open,clock,window};
}

test('dashboard pages never fetch or show a second topic snapshot',async()=>{
  const {api,cloud,panel,open,window}=fixture();
  window.TeacherDashboard={};
  await open();
  await api.refresh();
  assert.equal(cloud.calls,0);
  assert.equal(panel.hidden,true);
  assert.equal(panel.find('table').length,0);
});

test('reads on demand and projects only a catalog topic, with the most missed first in each grade', async()=>{
  const {api,cloud,panel,toggle,hide,open}=fixture();
  toggle(true);await api.refresh();toggle(false);
  await api.start();await api.refresh();
  assert.equal(cloud.calls,0);
  await open();
  assert.equal(cloud.calls,1);
  assert.match(panel.textContent,/21.*27 Dec 2026.*Shanghai/);
  assert.match(panel.textContent,/choose whether to share.*latest share per topic.*grades/);
  assert.equal(cloud.classOnly,true);
  assert.equal(panel.find('table').length,1);
  const [g11]=panel.find('table');
  assert.equal(g11.find('caption')[0].textContent,'G11 2 students shared');
  assert.doesNotMatch(panel.textContent,/G12|Logic gates/);
  assert.deepEqual(g11.find('a').map(link=>link.textContent),['Queues','Stacks','Array indices']);
  assert.deepEqual(g11.find('thead')[0].find('th').map(cell=>cell.textContent),
    ['Open topic','Still missed','Corrected','1st try']);
  assert.deepEqual(g11.find('tbody')[0].find('span').map(node=>node.textContent),
    ['1','0','1','0','2','0','0','0','2']);
  const links=panel.find('a');
  assert.deepEqual(links.map(node=>node.href),['queue','stack','array'].map(id=>'./?v=99#topic/'+id));
  assert.ok(links.every(link=>link.target==='_blank'&&link.rel==='noopener noreferrer'));
  hide(true);hide(false);
  assert.equal(cloud.calls,1);
  await panel.find('button')[0].onclick();
  assert.equal(cloud.calls,2);
  toggle(false);
  assert.equal(panel.find('table').length,0);
  await api.refresh();
  assert.equal(cloud.calls,2);
});

test('switching the detail panel to G12 clears G11 and drops its late reply without starting a new read', async()=>{
  const {cloud,panel,open,toggle,api}=fixture();
  await open();
  let finish;
  cloud.next=()=>new Promise(resolve=>{finish=resolve;});
  const past=api.refresh();
  api.setCourse('g12');
  assert.equal(panel.open,false);
  assert.equal(panel.find('table').length,0);
  assert.equal(cloud.calls,2);
  cloud.next=()=>rows;toggle(true);await api.refresh();
  finish(rows.slice(0,2));await past;
  assert.equal(cloud.calls,3);
  assert.equal(cloud.classOnly,true);
  assert.equal(panel.find('table').length,1);
  assert.equal(panel.find('caption')[0].textContent,'G12 1 student shared');
  assert.deepEqual(panel.find('a').map(link=>link.textContent),['Processors and interrupts','Logic gates and K-maps']);
  assert.deepEqual(panel.find('a').map(link=>link.href),['processor','gates'].map(id=>'./?v=99#topic/'+id));
  assert.doesNotMatch(panel.textContent,/G11|Queues/);
});

test('unknown, old, future and cross-grade results do not enter counts, links or displayed text', async()=>{
  const {cloud,panel,open,api}=fixture();
  const secret='fixture-only';
  api.setCourse('g12');
  cloud.next=()=>[null,{course:'other',topics:{array:share('first')}},
    {course:'g11',topics:{array:share('first',today-7),stack:share('first',today+1),queue:share('retry',String(today))}},
    {course:'g11',topics:{array:share('unknown'),stack:share('constructor'),queue:share('first',today-0.5)}},
    {course:'g11',topics:{gates:share('retry'),[secret]:share('first')}},
    {course:'g12',topics:{array:share('first'),processor:null}},
    {course:'g12',uid:secret,topics:{gates:{...share('first'),answer:secret}}}];
  await open();
  assert.equal(panel.find('table').length,1);
  assert.match(panel.textContent,/G12 1 student shared/);
  assert.doesNotMatch(panel.textContent,/G11|fixture-only/);
  assert.deepEqual(panel.find('a').map(link=>link.href),['./?v=99#topic/gates']);
  cloud.next=()=>[];
  await api.refresh();
  assert.equal(panel.find('table').length,0);
  assert.match(panel.textContent,/No results shared/);
});

test('closing, hiding or signing out invalidates a late response even after reopening', async()=>{
  for(const action of ['close','hide','sign out']){
    const {cloud,panel,open,toggle,hide,api}=fixture();
    let finish;
    cloud.next=()=>new Promise(resolve=>{finish=resolve;});
    const first=open();
    assert.equal(cloud.calls,1);
    if(action==='close')toggle(false);
    else if(action==='hide'){hide(true);await api.refresh();hide(false);}
    else api.reset();
    assert.equal(cloud.calls,1);
    cloud.next=()=>[rows[2]];
    api.setCourse('g12');
    if(action==='hide')toggle(true);
    if(action==='hide')await api.refresh();
    else await open();
    finish(rows);
    await first;
    assert.equal(panel.find('table').length,1);
    assert.match(panel.textContent,/G12/);
    assert.doesNotMatch(panel.textContent,/G11/);
    api.reset();
    assert.equal(panel.open,false);
    assert.equal(panel.find('a').length,0);
  }
});

test('Shanghai midnight expires an open report and an in-flight response without polling', async()=>{
  const {cloud,panel,open,timers,clock,api}=fixture();
  clock('2026-12-27T15:59:50Z');
  await open();
  assert.deepEqual([...timers.values()],[10000]);
  clock('2026-12-27T16:00:00Z');
  [...timers.keys()][0]();
  assert.equal(timers.size,0);
  assert.equal(cloud.calls,1);
  assert.equal(panel.find('table').length,0);
  assert.match(panel.textContent,/new day/);
  await api.refresh();
  assert.match(panel.textContent,/22.*28 Dec 2026/);
  assert.equal(panel.find('a').some(a=>a.textContent==='Queues'),true);
  assert.equal(panel.find('a')[0].textContent,'Stacks');
  cloud.next=()=>{clock('2026-12-28T16:00:01Z');return rows;};
  await api.refresh();
  assert.equal(panel.find('table').length,0);
  assert.match(panel.textContent,/new day/);
  assert.equal(cloud.calls,3);
});

test('a failed report or lost access cannot resemble a zero count or expose backend details', async()=>{
  const {api,cloud,panel,open}=fixture();
  await open();
  cloud.next=()=>{throw Error('private backend details');};
  await api.refresh();
  assert.match(panel.textContent,/Could not load/);
  assert.doesNotMatch(panel.textContent,/private backend|No results shared/);
  assert.equal(panel.find('table').length,0);
  cloud.next=()=>rows;await api.refresh();
  cloud.next=()=>{throw {status:403};};
  await api.refresh();
  assert.equal(panel.find('table').length,0);
  assert.match(panel.textContent,/Sign in again/);
});
