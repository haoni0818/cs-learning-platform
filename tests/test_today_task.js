'use strict';
// P0-5 rule table: every priority row, conflicts, cap and empty states.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/today-task.js'),'utf8'),{window});
const {plan,DUE_CAP}=window.TodayTask;
const c=(kind,title=kind)=>({kind,title,id:title});

test('each rule row wins when it is the only candidate',()=>{
  for(const kind of ['homework','followup','verification','daily','cards','explore']){
    const r=plan({candidates:[c(kind)]});
    assert.equal(r.primary.kind,kind);
    assert.ok(r.primary.reason&&r.primary.verify&&r.primary.cta);
    assert.equal(r.state,'active');
  }
});
test('conflict: homework beats followup beats verification beats daily beats cards',()=>{
  const r=plan({candidates:[c('cards'),c('daily'),c('verification'),c('followup'),c('homework')]});
  assert.equal(r.primary.kind,'homework');
  assert.deepEqual(r.secondary.map(x=>x.kind),['followup','verification','daily','cards']);
});
test('same kind keeps caller order (nearest deadline first)',()=>{
  const r=plan({candidates:[c('homework','Friday'),c('homework','Monday')]});
  assert.equal(r.primary.title,'Friday');
});
test('verification cap defers the rest and says so',()=>{
  const many=Array.from({length:DUE_CAP+2},(_,i)=>c('verification','v'+i));
  const r=plan({candidates:many});
  assert.equal(r.deferred,2);
  assert.equal(1+r.secondary.length,DUE_CAP);
});
test('duplicates collapse',()=>{
  const r=plan({candidates:[c('daily'),c('daily')]});
  assert.equal(r.secondary.length,0);
});
test('states: done / new / empty / returning',()=>{
  assert.equal(plan({candidates:[],context:{allDone:true}}).state,'done');
  assert.equal(plan({candidates:[],context:{isNew:true}}).state,'new');
  assert.equal(plan({candidates:[]}).state,'empty');
  assert.equal(plan({candidates:[c('daily')],context:{returning:true}}).state,'returning');
});
test('caller copy overrides defaults; invalid kinds are ignored',()=>{
  const r=plan({candidates:[{kind:'daily',title:'Daily three',reason:'Due Friday',etaMinutes:4},
    {kind:'nope',title:'x'}]});
  assert.equal(r.primary.reason,'Due Friday');
  assert.equal(r.primary.etaMinutes,4);
  assert.equal(r.secondary.length,0);
});
const {dailyState}=window.TodayTask;
test('paused Daily is a Continue candidate even with zero answers',()=>{
  const r=dailyState({done:false,sessionSize:3,sessionAnswered:0,planSize:0});
  assert.equal(r.candidate.kind,'daily');
  assert.equal(r.candidate.cta,'Continue Daily three');
  assert.match(r.candidate.reason,/0 of 3 answered/);
  const p=plan({candidates:[r.candidate],context:{isNew:true}});
  assert.equal(p.state,'active');
  assert.equal(p.primary.cta,'Continue Daily three');
});
test('paused Daily mid-round keeps answered count; small round named practice',()=>{
  const r=dailyState({done:false,sessionSize:2,sessionAnswered:1});
  assert.equal(r.candidate.title,'Daily practice');
  assert.equal(r.candidate.cta,'Continue Daily practice');
  assert.match(r.candidate.reason,/1 of 2 answered/);
});
test('fresh Daily plan still starts normally; nothing available is not done',()=>{
  assert.equal(dailyState({done:false,planSize:3}).candidate.title,'Daily three');
  const none=dailyState({done:false});assert.equal(none.allDone,false);assert.equal(none.candidate,null);
});
test('finished Daily with uncorrected misses points at retry, not complete',()=>{
  const r=dailyState({done:true,missedLeft:2,cardDone:false});
  assert.equal(r.allDone,false);
  assert.equal(r.candidate.id,'retry');
  assert.equal(r.candidate.title,'Retry 2 missed questions');
  const p=plan({candidates:[r.candidate],context:{allDone:r.allDone}});
  assert.notEqual(p.state,'done');
});
test('finished Daily with flashcard goal open points at the card',()=>{
  const r=dailyState({done:true,missedLeft:0,cardDone:false});
  assert.equal(r.allDone,false);
  assert.equal(r.candidate.kind,'cards');
  assert.equal(r.candidate.id,'goal-card');
});
test('only fully settled Daily side may declare allDone',()=>{
  const r=dailyState({done:true,missedLeft:0,cardDone:true});
  assert.equal(r.allDone,true);assert.equal(r.candidate,null);
});

// P0-9 wiring: render reports today_view; the main CTA reports the mapped
// task_type plus first_action; secondary items report first_action only.
test('render wires metrics call sites with mapped task types',()=>{
  const calls=[];
  const metricsWindow={CSMetrics:{
    todayView:()=>calls.push(['today_view']),
    primaryTaskClick:t=>calls.push(['primary_task_click',t]),
    firstAction:()=>calls.push(['first_action']),
  }};
  vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/today-task.js'),'utf8'),
    {window:metricsWindow});
  const el=()=>({children:[],dataset:{},className:'',textContent:'',
    append(...kids){this.children.push(...kids);},
    setAttribute(){}});
  const doc={createElement:()=>el()};
  const host=el();host.ownerDocument=doc;
  const opened=[];
  const result=metricsWindow.TodayTask.plan({candidates:[
    {kind:'followup',title:'Fix it',id:'q1'},{kind:'cards',title:'Cards',id:'c1'}]});
  const card=metricsWindow.TodayTask.render(host,result,item=>opened.push(item.kind));
  assert.deepEqual(calls,[['today_view']]);
  const find=(node,cls)=>node.className===cls?node:
    node.children.map(k=>find(k,cls)).find(Boolean);
  find(card,'tt-cta').onclick();
  assert.deepEqual(calls,[['today_view'],['primary_task_click','correction'],['first_action']]);
  find(card,'tt-next-item').onclick();
  assert.deepEqual(calls.at(-1),['first_action']);
  assert.deepEqual(opened,['followup','cards']);
});
