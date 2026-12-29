'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const source=name=>readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');

// Use the actual route and tile handlers, replacing app startup with an
// isolated tab. No account service or question assets are needed here.
function tab(course,chapter,hash='#today'){
  const nodes=[],events=[],location={hash};
  const node=()=>({append(){},setAttribute(){},classList:{toggle(){}}});
  const document={querySelector:s=>s.startsWith('#')?node():null,querySelectorAll:()=>[],body:node(),
    addEventListener(){},createElement(tag){const n={...node(),tag};nodes.push(n);return n;}};
  const history={
    state:null,
    pushState(entry,_,url){this.state=entry;location.hash=url;events.push('push');},
    replaceState(entry,_,url){this.state=entry;location.hash=url;events.push('replace');}
  };
  const cloud={g12:course==='g12',paperWork(){assert.equal(course,'g11');return {};}};
  const window={ClassCloud:cloud,LocalProfiles:{cloud:!!course},
    GuestNetworks:{topics:[],links:[],labelFor:c=>c>=2?'Chapter '+c:undefined,
      hashFor:c=>c===3?'#g12':'#chapter-'+(c||1)},
    WeekOne:{items:[]},G12Week:{items:[],title:'Library systems'},G12Pending:{read(){}},addEventListener(){},
    PaperPack:{render(_,opts){window.view='g11';window.back=opts.back;}}};
  const sandbox=vm.createContext({window,document,history,location,chapter});
  vm.runInContext(source('g12-homework'),sandbox);
  window.G12Homework={...window.G12Homework,mount(_,opts){window.view='g12';window.back=opts.back;}};
  vm.runInContext(source('study').replace('  init();',`
    topics=[];state.chapter=chapter;
    clear=()=>{};
    home=()=>{window.returned=state.chapter||1;};
    backToMistakes=()=>{window.returned='mistakes';};
    Object.assign(window,{route,homeworkEntry,openG12,openPapers});
  `),sandbox);
  return {window,history,events,nodes,location};
}
test('shared and wrong-grade links use the signed-in class without a history loop',()=>{
  for(const course of ['g11','g12']){
    const target=course==='g11'?'#homework':'#g12-homework';
    for(const hash of ['#homework','#g12-homework','#papers']){
      const {window,location,events}=tab(course,3,hash);
      window.route();
      assert.equal(window.view,course);
      assert.equal(location.hash,target);
      assert.deepEqual(events,hash===target?[]:['replace']);
    }
  }
});
test('the assignment follows the account while the chosen practice chapter survives a return',()=>{
  for(const [course,chapter] of [['g12',undefined],['g12',2],['g11',3]]){
    const {window,nodes,events,location}=tab(course,chapter);
    window.homeworkEntry();
    assert.ok(nodes.some(n=>n.textContent===course.toUpperCase()+' homework · Week 1'));
    nodes.find(n=>n.tag==='button').onclick();
    assert.equal(window.view,course);
    assert.deepEqual(events,['push']);
    window.back();
    assert.equal(window.returned,chapter||1);
    assert.equal(location.hash,chapter===3?'#g12':chapter===2?'#chapter-2':'#chapter-1');
  }
});
test('the guest gate covers both classes and the G12 tile opens without querying an account',()=>{
  const gate=tab(null,undefined,'#homework');
  gate.window.route();
  for(const text of ['G11','G12','Sign in'])assert.ok(gate.nodes.some(n=>n.textContent?.startsWith(text)));
  const g12=tab(null,3);
  g12.window.homeworkEntry();
  assert.ok(g12.nodes.some(n=>n.textContent==='G12 homework · Week 1'));
  g12.nodes.find(n=>n.tag==='button').onclick();
  assert.equal(g12.location.hash,'#g12-homework');
});
test('return to Mistakes survives reloading a homework receipt for either class',()=>{
  for(const course of ['g11','g12']){
    const {window,history}=tab(course,2,'#mistakes');
    if(course==='g11')window.openPapers(false,{version:1,id:'q'});
    else window.openG12({book:true,id:'rules'});
    assert.deepEqual(Object.keys(history.state).sort(),['fromMistakes','homeworkChapter']);
    window.route();window.back();
    assert.equal(window.returned,'mistakes');
  }
});
