'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/school-ui/focus.js'),'utf8');

// The class page mounts the account asynchronously. Drive its header and the
// student controls with a wall clock that can advance without timer callbacks.
// Pin the start to a fixed midweek noon: the weekly summary resets at the
// week boundary, so a real-clock start made this suite fail near midnight.
function fixture(storage=new Map(),now=Date.UTC(2026,11,30,4,0),navigation='navigate'){
  const events={},nodes=new Map(),listeners={};
  let tick=null,watch,otherDialog=false;
  class Clock extends Date{static now(){return now;}}
  const node=()=>({
    dataset:{},children:[],style:{},open:false,
    append(n){this.children.push(n);},replaceChildren(){this.children=[];},
    querySelector:get,querySelectorAll(){return ['off','wind','rain'].map(sound=>({dataset:{sound},setAttribute(){}}));},
    setAttribute(k,v){this[k]=v;},addEventListener(){},
    showModal(){this.open=true;},close(){this.open=false;this.onclose();}
  });
  function get(key){
    if(!nodes.has(key))nodes.set(key,node());
    return nodes.get(key);
  }
  const profile=get('profile');
  profile.before=n=>nodes.set('fb-dock',n);
  const document={
    getElementById:k=>nodes.get(k),createElement:node,querySelector:()=>otherDialog,
    addEventListener(k,fn){events[k]=fn;}
  };
  get('app');
  const window={ClassCloud:{},LocalProfiles:{id:'guest'},addEventListener(k,fn){listeners[k]=fn;},
    performance:{getEntriesByType:()=>[{type:navigation}]}};
  const sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  vm.runInNewContext(source,{window,document,sessionStorage,Date:Clock,
    MutationObserver:class{constructor(fn){watch=fn;}observe(){}},
    setInterval(fn){tick=fn;return 1;},clearInterval(){tick=null;}
  });
  return {
    dashboard(code,state){
      const dashboard=require('node:fs').readFileSync(__dirname+'/../deploy/vercel/learning-dashboard.js','utf8');
      vm.runInNewContext(dashboard,{window,Date:Clock});
      window.LearningDashboard.connect(code,()=>state,()=>true);
    },
    get,clock:()=>get('.fb-time strong').textContent,summary:()=>get('.fb-week p span').textContent,
    mount(code){window.ClassCloud.code=code;profile.dataset.studentLogin=code?'account':'guest';watch();},
    click:selector=>get(selector).onclick(),primary:()=>get('.fb-primary').onclick(),
    preset:index=>get('.fb-presets').children[index].onclick(),
    advance(ms,suspended=false){now+=ms;if(!suspended)tick?.();},
    reload(code,elapsed=0){
      listeners.pagehide();
      const f=fixture(storage,now+elapsed,'reload');f.mount(code);return f;
    },
    signOut(){window.ClassCloud.code=null;listeners.pagehide();},
    copyTab(){const f=fixture(new Map(storage),now);f.mount(window.ClassCloud.code);return f;},
    setOtherDialog(){otherDialog=true;},visible(){events.visibilitychange();}
  };
}

test('the actual timer credits a completed focus block to the deadline date, never the break or another account',()=>{
  const code='CS-AAAAAAAA',state={},start=Date.UTC(2026,11,30,15,40);
  const day=Math.floor((start+28800000)/86400000);
  const f=fixture(new Map(),start);
  f.mount(code);f.dashboard(code,state);
  f.preset(0);f.primary();
  f.advance(30*60000,true);f.visible();f.visible();
  assert.deepEqual([...state.focusDays[day]],[1,0,0]);
  assert.equal(f.summary(),'1 block · 15 min');
  f.primary();f.advance(5*60000);
  assert.equal(state.focusDays[day+1],undefined);
  f.mount('CS-BBBBBBBB');
  assert.equal(f.summary(),'No blocks yet');
});

test('Each focus length counts once, excludes pauses and allows a five-minute break',()=>{
  const f=fixture();
  assert.equal(f.get('fb-dock').hidden,true);
  f.mount('fixture-1');
  f.click('.fb-toggle');
  for(const [i,m] of [15,25,45].entries()){
    f.preset(i);assert.equal(f.clock(),m+':00');
    f.primary();f.advance(60000);f.primary();
    f.advance(90000);assert.equal(f.clock(),(m-1)+':00');
    assert.ok(f.get('.fb-presets').children.every(b=>b.disabled));
    f.primary();f.advance((m-1)*60000);
    assert.equal(f.get('.fb-primary').dataset.mode,'player-play');
    f.primary();assert.equal(f.clock(),'05:00');
    f.advance(20000);f.primary();f.advance(450000);
    assert.equal(f.clock(),'04:40');
    f.primary();f.advance(280000);
    assert.equal(f.clock(),m+':00');
  }
  assert.equal(f.summary(),'3 blocks · 85 min');
});

test('A suspended tab catches up without covering another dialog or double-counting',()=>{
  const f=fixture();
  f.mount('fixture-1');f.primary();
  f.setOtherDialog();f.advance(26*60000,true);f.visible();f.visible();
  assert.equal(f.summary(),'1 block · 25 min');
  assert.equal(f.get('.fb-panel').open,false);
  f.click('.fb-toggle');assert.equal(f.get('.fb-panel').open,false);
});

test('Changing accounts clears the old clock, selected duration and focus log',()=>{
  const f=fixture();
  f.mount('fixture-1');f.click('.fb-toggle');f.preset(2);f.primary();f.advance(45*60000);
  assert.equal(f.summary(),'1 block · 45 min');
  f.mount('fixture-2');
  assert.equal(f.get('.fb-panel').open,false);
  assert.equal(f.summary(),'No blocks yet');
  assert.equal(f.clock(),'25:00');
  f.primary();f.advance(9000);f.mount(null);f.advance(26*60000);
  assert.equal(f.summary(),'No blocks yet');
});

test('Reload restores the same focus deadline, paused time and optional break',()=>{
  let f=fixture();f.mount('first');f.preset(0);f.primary();
  f=f.reload('first',60000);
  assert.equal(f.clock(),'14:00');
  assert.equal(f.get('.fb-panel').open,false);
  f.primary();f=f.reload('first',45*60000);
  assert.equal(f.clock(),'14:00');
  assert.equal(f.get('.fb-primary').dataset.mode,'player-play');
  f.primary();f=f.reload('first',15*60000);
  assert.equal(f.summary(),'1 block · 15 min');
  f=f.reload('first',60000);f.visible();
  assert.equal(f.summary(),'1 block · 15 min');
  f.primary();f=f.reload('first',90000);
  assert.equal(f.clock(),'03:30');
  f.primary();f=f.reload('first',6*60000);
  assert.equal(f.clock(),'03:30');
  f.primary();f=f.reload('first',6*60000);
  assert.equal(f.clock(),'15:00');
  assert.equal(f.summary(),'1 block · 15 min');
});

test('A reload after reset, sign-out or a changed account never restores the old clock',()=>{
  let f=fixture();f.mount('first');f.preset(2);f.primary();f.advance(30000);
  assert.equal(f.copyTab().clock(),'25:00');
  f.primary();f.click('.fb-secondary');
  f=f.reload('first',50000);assert.equal(f.clock(),'45:00');
  f.primary();f.signOut();
  f=f.reload('first',1000);assert.equal(f.clock(),'25:00');
  f.primary();f=f.reload('second',27*60000);
  assert.equal(f.summary(),'No blocks yet');
});
