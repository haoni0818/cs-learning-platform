'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {test}=require('node:test');
const vm=require('node:vm');

const day='2026-12-30',next='2026-12-31';
const week=(daily,cards,daily_attempted=daily,date=day)=>({days:[{day:date,daily,cards,daily_attempted}]});
const receipt=(completed,tries=0,date=day)=>({day:date,finished:completed===3,completed,
  steps:Array.from({length:3},(_,i)=>({topic:'Arrays',tries:i===completed?tries:0}))});

// Mount both modules and exercise their public refresh paths. No browser
// storage, marking requests or real learner identifiers are available.
function page(){
  const createElement=()=>({
    ownerDocument:document,children:[],dataset:{},classList:{add(){}},
    append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}},
    before(node){this.parentElement.append(node);},replaceChildren(){this.children=[];},
    setAttribute(){},removeAttribute(){},hasAttribute(){return false;},
    querySelector(){return null;},contains(){return false;},
  });
  const document={createElement,createElementNS:createElement,addEventListener(){}};
  const panel=createElement(),opens=[],calls=[];
  const noop=()=>{},controls={mount:noop,leave:noop,refresh:noop,entry:noop};
  const window={Recall:controls,ChapterRun:controls,StudyMap:controls,SkillProgress:controls,
    PaperDrill:controls,ClassRelay:controls,TodayFocus:{url:()=>'/focus?',render:noop},
    CSEnglish:{text:v=>v},CardStudio:{catalog:noop,all:()=>[]},
    Daily:{open:()=>opens.push('daily')},Community:{dailyCard:c=>opens.push('card:'+c)}};
  let result,checkin={};
  const api=async(url,method='GET')=>{
    calls.push(method);
    if(url.startsWith('/focus'))return result;
    if(url.startsWith('/v1/study-growth'))return checkin;
    throw Error('Unavailable');
  };
  const scope=vm.createContext({window,document,api,role:'student',leaving:false,
    location:{hash:'#today'},el:()=>panel,setTimeout:noop,clearTimeout:noop,
    navigation:{describe:()=>({label:'Q1'})}});
  for(const file of ['today-task','study-plan'])
    vm.runInContext(readFileSync(join(__dirname,'../web/school-ui/'+file+'.js'),'utf8'),scope);
  const study=window.StudyPlan;
  study.mount(panel,false);
  const nodes=n=>[n,...n.children.flatMap(nodes)];
  const find=cls=>nodes(panel).find(n=>n.className?.split(' ').includes(cls));
  return {find,opens,calls,daily:study.daily,
    async attendance(date){
      checkin={day:date,week:[{day:date,done:false}]};
      await study.checkin();
    },
    async load(summary,items=[]){
      result=summary?{focus:{day:summary.days[0].day},week:summary,items,waiting:[],evidence:[],lesson_chapter:2}:null;
      await study.refresh(false);
    }};
}

test('a completed week receipt keeps Daily in Review when a separate Daily read fails',async()=>{
  const p=page();
  await p.load(week(3,1));
  p.daily(null);
  assert.match(p.find('tt-kicker').textContent,/2 \/ 2/);
  assert.equal(p.find('tt-cta'),undefined);
  await p.find('sp-goal-link').onclick();
  assert.deepEqual(p.opens,['daily']);
  await p.load(week(3,1),[{kind:'assigned',question_id:'Q1',topic:'Stack',max_marks:3}]);
  assert.equal(p.find('tt-cta').dataset.kind,'homework');
  assert.deepEqual(new Set(p.calls),new Set(['GET']));
});

test('continue at the first miss or furthest pass even when the next response is stale',async()=>{
  const p=page();
  await p.load(week(0,0));
  assert.equal(p.find('tt-cta').textContent,'Start Daily three');
  p.daily(receipt(0,1));
  assert.equal(p.find('tt-cta').textContent,'Continue Daily three');
  assert.match(p.find('tt-reason').textContent,/Step 1 of 3/);
  p.daily(receipt(2));
  p.daily(null);
  await p.load(week(1,0));
  assert.match(p.find('tt-reason').textContent,/Step 3 of 3/);
  p.find('tt-cta').onclick();
  p.daily(receipt(3));
  p.daily(null);
  p.find('tt-cta').onclick();
  assert.deepEqual(p.opens,['daily','card:2']);
});

test('a new server day supersedes a stale finished path and never carries over card credit',async()=>{
  const p=page();
  await p.load(week(3,1));
  p.daily(receipt(3));
  p.daily(receipt(0,0,'2027-02-30'));
  assert.match(p.find('tt-kicker').textContent,/2 \/ 2/);
  await p.load(week(0,0,1,next));
  assert.equal(p.find('tt-cta').textContent,'Continue Daily three');
  assert.match(p.find('tt-reason').textContent,/Step 1 of 3/);
  assert.match(p.find('tt-kicker').textContent,/0 \/ 2/);
  assert.equal(p.find('sp-goal-link'),undefined);
  p.daily(receipt(3,0,next));
  assert.equal(p.find('tt-cta').dataset.kind,'cards');
});

test('missing data offers a way in without claiming zero or completion',async()=>{
  const p=page();
  await p.load(null);
  assert.equal(p.find('tt-cta').textContent,'Open Daily three');
  assert.doesNotMatch(p.find('tt-kicker').textContent,/0 \/ 2/);
  p.find('tt-cta').onclick();
  assert.deepEqual(p.opens,['daily']);
  await p.load(week(2,1));
  assert.match(p.find('tt-reason').textContent,/Step 3 of 3/);
});

test('a late first check-in clears yesterday’s Review link before new counts arrive',async()=>{
  const p=page();
  await p.load(week(3,1));
  await p.attendance(next);
  assert.equal(p.find('sp-goal-link'),undefined);
  assert.equal(p.find('tt-cta').textContent,'Open Daily three');
  await p.load(week(1,0,1,next));
  assert.match(p.find('tt-reason').textContent,/Step 2 of 3/);
});
