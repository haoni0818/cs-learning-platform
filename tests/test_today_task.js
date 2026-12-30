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
test('conflict: daily goal beats homework beats followup beats verification beats cards',()=>{
  // Aaron 2026-12-30: Daily goal not done is the main card, then
  // homework, then the system recommendation queue.
  const r=plan({candidates:[c('cards'),c('daily'),c('verification'),c('followup'),c('homework')]});
  assert.equal(r.primary.kind,'daily');
  assert.deepEqual(r.secondary.map(x=>x.kind),['homework','followup','verification','cards']);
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
test('daily completion does not confirm homework while the receipt is unavailable',()=>{
  const item=()=>({children:[],dataset:{},append(n){this.children.push(n);},setAttribute(){}});
  const host=item();host.ownerDocument={createElement:item};
  const progress='Today’s goals 2 / 2';
  const card=window.TodayTask.render(host,plan({context:{allDone:true,progress}}),()=>{});
  const [kicker,title,message]=card.children.map(n=>n.textContent);
  assert.equal(kicker,progress);
  assert.equal(title,'Daily goals complete');
  assert.match(message,/Check Homework/);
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
  for(const size of [1,2]){
    const {candidate}=dailyState({done:false,planSize:size});
    const {primary}=plan({candidates:[candidate]});
    assert.equal(primary.title,'Daily practice');
    assert.equal(primary.cta,'Start practice');
    assert.equal(primary.reason,size===1?'One short question today.':'Two short questions today.');
    assert.match(dailyState({done:true,completedSize:size,missedLeft:1}).candidate.reason,/Daily practice/);
  }
  assert.equal(dailyState({done:false,planSize:3}).candidate.title,'Daily three');
  const none=dailyState({done:false});assert.equal(none.allDone,false);assert.equal(none.candidate,null);
});
test('finished Daily with uncorrected misses points at retry, not complete',()=>{
  const one=dailyState({done:true,completedSize:1,missedLeft:1,retrySkill:'BCD',cardDone:true});
  assert.equal(one.candidate.title,'BCD');
  assert.equal(one.candidate.cta,'Retry one question');
  assert.equal(one.candidate.etaMinutes,1);
  assert.match(one.candidate.verify,/original score/);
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
test('main-task colours do not inherit the school --accent highlight',()=>{
  // studio.css sets --accent to a pale lime for highlights; the CTA pairs its
  // background with white text, so inheriting --accent made it unreadable on
  // the school Today card. The guest bundle has no root --accent.
  const css=readFileSync(path.join(__dirname,'../web/school-ui/today-task.css'),'utf8');
  assert.ok(!css.includes('var(--accent'),css);
  // .sp-today button reset (0-1-1) must not strip the CTA: scope under .tt-card.
  assert.ok(!/^\.tt-(cta|next-item)[{:\s]/m.test(css),css);
  assert.match(css,/\.tt-card \.tt-cta\{[^}]*background:var\(--tt-accent,#0b6e4f\)/);
});
test('a 40-item backlog defers 37 and the guest surface passes every due item',()=>{
  const many=Array.from({length:40},(_,i)=>c('verification','v'+i));
  const r=plan({candidates:many});
  assert.equal(1+r.secondary.length,DUE_CAP);
  assert.equal(r.deferred,40-DUE_CAP);
  // Truncating candidates before plan() understated the deferred note
  // ("2 more checks" for a 27-item Chapter 2 backlog); the guest caller
  // must hand over the full due list and let plan() apply the cap.
  const study=readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
  assert.ok(!/personalDue\(today\)\.slice\(/.test(study),study);
  assert.match(study,/for\(const row of personalDue\(today\)\)\{/);
});
test('the mistakes pacing note wraps on narrow screens instead of overflowing',()=>{
  const study=readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
  assert.match(study,/'total pacing-note'/);
  const css=readFileSync(path.join(__dirname,'../deploy/vercel/study.css'),'utf8');
  // display:block too: at <=369px .head .total is hidden, the note must not be.
  assert.match(css,/\.head \.total\.pacing-note\{display:block;flex-basis:100%;white-space:normal/);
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
test('due verification is named as this week independent check',()=>{
  const at=lagDays=>plan({candidates:[{kind:'verification',id:'v',title:'BCD',lagDays}]}).primary;
  assert.match(at(7).reason,/Independent check this week/);
  assert.match(at(3).reason,/Independent check this week/);
  assert.match(at(7).verify,/later week/);
  // Caller-provided reason wins; no lag keeps the generic copy.
  assert.equal(plan({candidates:[{kind:'verification',id:'v',title:'BCD',lagDays:7,reason:'Custom'}]}).primary.reason,'Custom');
  assert.match(plan({candidates:[c('verification')]}).primary.reason,/corrected this before/);
});
