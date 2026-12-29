'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),{readFileSync}=require('node:fs');
const source=readFileSync(__dirname+'/../deploy/vercel/study.js','utf8');

// Use the actual route handler with app startup replaced. The guest bundle
// deliberately ships no PastPapers module or past-paper bank, so a shared
// #past-papers link must still land on the sign-in panel, not Today.
function tab({cloud=false,classBuild=false,pastPapers=false,hash='#past-papers'}={}){
  const nodes=[],location={hash};
  const node=()=>({append(){},setAttribute(){},classList:{toggle(){}}});
  const document={querySelector:s=>s.startsWith('#')?node():null,querySelectorAll:()=>[],
    body:node(),addEventListener(){},
    createElement(tag){const n={...node(),tag};nodes.push(n);return n;}};
  const history={state:null,
    replaceState(entry,_,url){this.state=entry;if(url)location.hash=url;}};
  const window={LocalProfiles:{cloud},GuestNetworks:{topics:[],links:[],fromHash:()=>null},
    CasePractice:{parse:()=>null},WeekOne:{items:[]},addEventListener(){}};
  if(cloud||classBuild)window.ClassCloud={g12:false};
  if(pastPapers)window.PastPapers={mount(_,opts){window.mounted=opts;}};
  const sandbox=vm.createContext({window,document,history,location});
  vm.runInContext(source.replace('  init();',`
    topics=[];
    clear=()=>{};
    home=()=>{window.returned='today';};
    Object.assign(window,{route});
  `),sandbox);
  return {window,nodes,location};
}
test('guest past-papers deep links open the sign-in panel instead of Today',()=>{
  for(const hash of ['#past-papers','#past-papers/9618_s22_13_q1']){
    const {window,nodes,location}=tab({hash});
    window.route();
    assert.equal(window.returned,undefined);
    assert.equal(location.hash,hash);
    assert.ok(nodes.some(n=>n.textContent==='Past papers'));
    assert.ok(nodes.some(n=>n.textContent?.startsWith('Sign in with your class account')));
    // No class sign-in exists in the guest bundle; a button that only opens
    // local profiles would mislead, so guests get the explanation only.
    assert.ok(!nodes.some(n=>n.textContent==='Sign in to open past papers'));
  }
});
test('signed-out class build keeps the sign-in button on the panel',()=>{
  const {window,nodes}=tab({classBuild:true,pastPapers:true});
  window.route();
  assert.ok(nodes.some(n=>n.textContent==='Sign in to open past papers'));
});
test('signed-in past-papers deep link still mounts the bank at the question',()=>{
  const {window}=tab({cloud:true,pastPapers:true,hash:'#past-papers/9618_s22_13_q1'});
  window.route();
  assert.equal(window.mounted.focusId,'9618_s22_13_q1');
  assert.equal(window.returned,undefined);
});
test('signed-in route without the bank module degrades to Today, not a crash',()=>{
  const {window}=tab({cloud:true});
  window.route();
  assert.equal(window.returned,'today');
});
