'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const window={};
const topics=Array.from({length:18},()=>({skills:[{},{},{}]}));
for(const name of ['g11-theory','g11-algorithms','g11-extension','g11-daily',
                   'as-hardware-bank','as-processor-bank','networks','recall','card-plan','paper-focus','chapter-review','personal-review',
                   'week-one','clean-profile','recap-g11','recap-g12','review-sets','review-view','next-review']){
  const src=readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
  vm.runInNewContext(src.replace('/*NETWORK_TOPICS*/[]',JSON.stringify(topics)),{window});
}
const {PersonalReview:plan,GuestRecall:questions,GuestCards:cards}=window;
const today=100;
const choose=(state,pool,ids=[0,4,8],options={})=>{
  const next=ids.slice();
  plan.personalise({state,today,ids:next,due:[],pool,...options});
  return next;
};
function log(state,day,id,hintUsed,index=0){
  (state.days??=[]).push(day);
  (state.logs??={})[day]=[{id,index,correct:true,hintUsed,total:1}];
  (state.recent??={})[id]=index;
}

test('a dated check waits for a free slot and preserves the lesson, assigned work and paused Daily',()=>{
  const topics=Array.from({length:4},(_,i)=>({skills:[{items:[{prompt:'test '+i},{prompt:'new '+i}]}]}));
  const miss={via:4,corrected:false,index:0,quickDay:100,quickCheck:true};
  const state={skillMisses:{12:[miss]}};
  const run=(today,options={})=>{
    const ids=[0,4,8];
    const quick=plan.personalise({state,today,ids,due:[],pool:[12],topics,...options});
    return {ids,quick:quick&&{...quick}};
  };
  assert.deepEqual(run(100).ids,[0,4,8]);
  assert.deepEqual(run(101).ids,[0,4,8]);
  assert.deepEqual(run(102,{pick:4,due:[0]}).ids,[0,4,8]);
  assert.deepEqual(run(102,{skip:12}).ids,[0,4,8]);
  assert.deepEqual(run(102,{planned:{ids:[0,8],point:8}}).ids,[0,12,8]);
  miss.corrected=true;
  const {ids,quick}=run(102);
  assert.deepEqual(ids,[0,4,12]);
  assert.deepEqual(quick,{id:12,index:1,due:102});
  const daily={day:102,ids,quick,pos:0,results:[]};
  state.sessions={daily};
  assert.deepEqual(run(102).ids,[0,4,8]);
  const copy=window.CleanProfile.copy;
  assert.deepEqual({...copy(state).sessions.daily.quick},{id:12,index:1});
  for(const overwrite of [{scheduled:[12]},{variants:{12:0}},{optional:true},{quick:{id:12,index:9999}},
    {quick:{id:13,index:1}},{pos:2,results:[true,true],item:0}]){
    assert.equal(copy({sessions:{daily:{...daily,...overwrite}}}).sessions.daily?.quick,undefined);
  }
  miss.quickPassed=101;
  assert.equal(copy(state).skillMisses[12][0].quickPassed,undefined);
  miss.quickPassed=102;
  questions.remember(state,12,0,true,4);
  assert.equal(copy(copy(state)).skillMisses[12][0].quickPassed,102);
  assert.deepEqual(run(109).ids,[0,4,8]);
});

test('a later chapter error pauses mastery without changing historic wins or adding an early Daily slot',()=>{
  const scope={...window};
  for(const file of ['deploy/vercel/chapter-round','web/school-ui/mastery-map']){
    vm.runInNewContext(readFileSync(__dirname+'/../'+file+'.js','utf8'),{window:scope});
  }
  const bank=[{skills:[{}, {name:'Binary',items:Array.from({length:16},(_,i)=>({prompt:'Convert '+i}))}]}];
  const state={},item={skill:1,variant:1};
  const {ChapterRound:round,ChapterReview:review,MasteryMap:map}=scope;
  const display=()=>map.guestSkill(state,1,questions).state;
  for(const index of [0,1,2])questions.assess(state,1,index,true,false);
  round.record(state,item,true,undefined,99);
  assert.equal(display(),'independent');
  assert.equal(questions.currentMastery(state,1),true);
  state.reviews={1:{stage:3,due:null,day:98,sourceItem:5,lastItem:2,independent:3}};
  assert.equal(display(),'delayed');
  const history=JSON.stringify([state.skillWins,state.reviews]);
  round.record(state,item,false,undefined,100);
  state.chapterChecks={1:{day:100,seq:1,first:{items:[item],results:[false]}}};
  state.recent={1:1};
  assert.equal(questions.currentMastery(state,1),false);
  assert.equal(display(),'completed');
  const manual=review.practice(state,0,bank,100);
  assert.ok(manual.index>2);
  state.recent[1]=2;
  assert.equal(review.practice(state,0,bank,100),undefined);
  const daily=day=>{
    const pool=[1,4,8,12],ids=[...questions.mix(state,pool,day)];
    assert.ok(!ids.includes(1));
    const quick=plan.personalise({state,today:day,ids,due:[],pool,topics:bank});
    return {ids,quick};
  };
  assert.equal(daily(100).ids.includes(1),false);
  questions.remember(state,1,1,true,4,undefined,100);
  assert.equal(display(),'corrected');
  assert.equal(daily(101).ids.includes(1),false);
  for(const head of [[],[4],[4,8]]){
    const short=head.slice();
    const prompt=plan.personalise({state,today:102,ids:short,due:head,pool:[1],topics:bank});
    assert.deepEqual(short,[...head,1]);
    const session={ids:short,target:short.length,results:[],pos:0,day:102,scheduled:head,quick:prompt};
    const cleaned=window.CleanProfile.copy({sessions:{daily:session}}).sessions.daily;
    assert.deepEqual({...cleaned.quick},{id:1,index:prompt.index});
    assert.deepEqual([...cleaned.scheduled],head);
  }
  const {ids,quick}=daily(102);
  assert.ok(ids.includes(1)&&quick.id===1&&quick.index>2&&quick.due===102);
  assert.equal(review.confirm(state,1,quick.index,102,true,true,bank),false);
  assert.equal(questions.currentMastery(state,1),false);
  assert.equal(review.confirm(state,1,quick.index,102,true,false,bank),true);
  assert.equal(display(),'delayed');
  assert.equal(questions.currentMastery(state,1),true);
  assert.equal(daily(109).ids.includes(1),false);
  assert.equal(JSON.stringify([state.skillWins,state.reviews]),history);
});

test('due work uses actual distinct errors and hints, with a bounded boost and no edits to schedules',()=>{
  const state={};
  const today=102; // a Monday, when the natural-week checks fall due
  questions.record(state,0,0,98,false);
  questions.record(state,4,0,90,false);
  questions.record(state,8,0,98,false);
  questions.remember(state,8,0,false,1);
  questions.remember(state,8,1,false,2);
  questions.record(state,12,0,94,false);
  questions.record(state,12,1,101,true,true,true);
  const homework={id:'follow',skill:3};
  const rows=[homework,...questions.queue(state,today)];
  const before=JSON.stringify([state,rows]);
  const ranked=plan.order(state,today,rows);
  assert.deepEqual(Array.from(ranked,r=>r.id),['follow',4,8,12,0]);
  assert.equal(plan.focus(state,today,[4,8]).reason,'Review overdue');
  assert.equal(plan.focus(state,today,[0,8]).reason,'2 open mistakes');
  assert.equal(plan.focus(state,today,[12]).reason,'Used a hint');
  assert.ok(![0,1].includes(questions.pick(state,12,today,16)));
  assert.equal(JSON.stringify([state,rows]),before);
  questions.remember(state,8,1,true,2);
  assert.equal(plan.focus(state,today,[8]).reason,'Missed question');
  questions.remember(state,8,0,true,1);
  assert.equal(plan.focus(state,today,[8]).reason,'Review due');
  questions.record(state,8,2,today,true,true,false);
  assert.equal(plan.focus(state,today,[8]),null);
});

test('a recent assisted success earns a new example until a later unaided response',()=>{
  const state={};
  log(state,98,15,true,3);
  const prior=JSON.stringify(state);
  assert.deepEqual(choose(state,[15]),[0,4,15]);
  assert.equal(plan.focus(state,today,[15]).reason,'Used a hint');
  assert.notEqual(questions.pick(state,15,today,16),3);
  assert.equal(JSON.stringify(state),prior);
  log(state,99,15,false,2);
  assert.deepEqual(choose(state,[15]),[0,4,8]);
  assert.equal(plan.focus(state,today,[15]),null);
  for(const entry of [{total:2},{hintUsed:undefined},{index:-1}]){
    const incomplete={};
    log(incomplete,99,15,true);
    Object.assign(incomplete.logs[99][0],entry);
    assert.equal(plan.focus(incomplete,today,[15]),null);
  }
});

test('only dated Again ratings suggest matching concepts in the selected chapter',()=>{
  const state={cards:{13:false}};
  const linked=[7,24,84];
  assert.equal(plan.focus(state,today,linked),null);
  for(const id of [13,60,210])cards.record(state,id,99,false);
  const original=JSON.stringify(state);
  assert.deepEqual(choose(state,linked),[0,7,8]);
  assert.equal(plan.focus(state,today,linked).id,7);
  assert.equal(JSON.stringify(state),original);
  state.chapter=2;
  assert.deepEqual(choose(state,linked,[28,32,36]),[28,32,24]);
  assert.equal(plan.focus(state,today,linked).id,24);
  state.chapter=3;
  assert.deepEqual(choose(state,linked,[60,88,64]),[60,84,64]);
  assert.deepEqual({...plan.focus(state,today,linked)},{id:84,reason:'Marked Again'});
  cards.record(state,210,today,false);
  assert.equal(plan.focus(state,today,linked),null);
  cards.record(state,210,today,true);
  assert.equal(plan.focus(state,today+2,linked),null);
});

test('extra practice can inform one rotating slot without overwriting a teacher choice or a review',()=>{
  const state={};
  questions.remember(state,16,2,false,4);
  assert.deepEqual(choose(state,[16]),[0,4,16]);
  assert.deepEqual(choose(state,[16],[0,4,8],{pick:8}),[0,16,8]);
  assert.deepEqual(choose(state,[16],[0,4,8],{pick:8,due:[0]}),[0,4,8]);
  assert.deepEqual(choose(state,[16],['follow',4,8],{due:['follow'],skip:16}),['follow',4,8]);
  assert.deepEqual(choose(state,[16],[0,4,8],{due:[4,8]}),[0,4,8]);
  assert.deepEqual(choose(state,[16],[0,4,16]),[0,4,16]);
  questions.assess(state,16,3,true,false);
  assert.equal(plan.focus(state,today,[16]),null);
});

test('protect G12 Paper 3 and programming, active sessions and skills between reviews',()=>{
  const state={chapter:3};
  log(state,99,92,true);
  const ids=[60,84,64];
  assert.deepEqual(choose(state,[92],ids),[60,92,64]);
  assert.deepEqual(choose(state,[92],ids,{pick:84}),ids);
  assert.deepEqual(choose(state,[92],ids,{due:[84]}),ids);
  assert.deepEqual(choose({...state,sessions:{daily:{day:today,ids}}},[92],ids),ids);
  questions.record(state,92,0,today,false);
  assert.deepEqual(choose(state,[92],ids),ids);
  for(const index of [0,1,2])questions.assess(state,92,index,true,false);
  assert.equal(plan.focus(state,today+1,[92]),null);
});

const question='9618_s25_12_q7';
const mark=(state,loss,chapters=[1],date=today,id=question)=>plan.note(state,id,date,1,3,
  {chapters,tags:['Networks','Data representation']},
  {score:1,max:3,parts:[{score:1,max:1,credit:'Correct use of BCD.'},{score:0,max:2,loss,fix:'Use the correct operation.'}]});

test('a missed subpart selects one matching skill, respects the daily plan and retires after independent recall',()=>{
  const state={recent:{5:2}};
  assert.equal(mark(state,'The two’s complement conversion omitted the final addition.'),'Two’s complement');
  const original=JSON.stringify(state);
  assert.deepEqual(choose(state,[3,5,9]),[0,5,8]);
  assert.deepEqual({...plan.focus(state,today,[0,5,8])},{id:5,reason:'Review S25/12 Q7'});
  assert.notEqual(questions.pick(state,5,today,16),2);
  assert.deepEqual(choose(state,[5],[0,4,8],{pick:4}),[0,4,8]);
  assert.deepEqual(choose(state,[5],[0,4,8],{due:[0,8]}),[0,4,8]);
  assert.deepEqual(choose({...state,sessions:{daily:{day:today}}},[5]),[0,4,8]);
  assert.deepEqual(choose({...state,days:[today]},[5]),[0,4,8]);
  assert.deepEqual(choose({...state,chapter:2},[5],[28,32,36]),[28,32,36]);
  assert.deepEqual(choose({...state,goalCards:{[today]:10}},[5]),[0,4,8]);
  assert.equal(plan.focus(state,today+7,[5]),null);
  assert.equal(JSON.stringify(state),original);
  log(state,today+1,5,false);
  assert.equal(plan.focus(state,today+4,[5]),null);
  plan.note(state,question,today+4,3,3);
  assert.equal(state.pastFocus,undefined);
});

test('G12 alternation, membership of the selected bank, reviews and help history take precedence',()=>{
  const state={chapter:3};
  const ids=[60,84,64];
  mark(state,'The rule body belongs after the head of the clause.',[20],today-2);
  assert.deepEqual(choose(state,[89],ids),[60,89,64]);
  assert.deepEqual(choose(state,[89],ids,{pick:84}),ids);
  assert.deepEqual(choose(state,[89],ids,{due:[84]}),ids);
  log(state,today-1,89,true);
  assert.equal(plan.focus(state,today,[89]).reason,'Used a hint');
  questions.record(state,89,2,today,false);
  assert.equal(plan.focus(state,today,[89]),null);
  assert.deepEqual(choose(state,[89],ids),ids);
  mark(state,'The mantissa is not normalised.',[13]);
  assert.deepEqual(choose(state,[62],ids),[62,84,64]);
  mark(state,'Use indexed addressing.',[4]);
  assert.deepEqual(choose(state,[92],ids),[60,92,64]);
  mark(state,'The constructor initialises each instance.',[20]);
  assert.equal(plan.focus(state,today,[84]).id,84);
  for(const index of [1,2,3])questions.assess(state,84,index,true,false);
  assert.equal(plan.focus(state,today,[84]),null);
});

test('no generic fallback for unrelated chapters or vague feedback, no stale mistakes after re-marking',()=>{
  const state={chapter:2};
  mark(state,'State how the subnet mask identifies the network.',[2]);
  assert.equal(plan.focus(state,today,[50]).id,50);
  mark(state,'That was incorrect.',[2]);
  assert.equal(plan.focus(state,today,[50]),null);
  mark(state,'State how the subnet mask identifies the network.',[1]);
  assert.equal(state.pastFocus,undefined);
  mark(state,'Mention the two’s complement sign bit.',[1],today+1);
  assert.equal(plan.focus({...state,chapter:1},today,[5]),null);
  plan.note(state,question,today,0,2,{chapters:[1]},{score:0,max:2,parts:[null]});
  assert.equal(state.pastFocus,undefined);
});

test('AS hardware and processor chapter numbers differ from their saved course keys',()=>{
  const state={chapter:4};
  assert.equal(mark(state,'Distinguish SRAM from DRAM.',[3]),'SRAM and DRAM');
  assert.deepEqual(choose(state,[97],[100,104,108]),[100,104,97]);
  state.chapter=5;
  assert.equal(mark(state,'Fetch–execute cycle not shown.',[4]),'The fetch–execute cycle');
  assert.deepEqual(choose(state,[128],[120,124,132]),[120,124,128]);
  assert.equal(mark(state,'Comparing processor performance requires more than one factor.',[4]),'Comparing processor performance');
  assert.deepEqual(choose(state,[125],[120,124,132]),[120,125,132]);
});

test('account round trips keep only bounded numeric links for a matching score',()=>{
  const state={pastScores:{[question]:[1,3]}};
  mark(state,'Private text mentioning the bitmap file size.');
  const clean=state=>JSON.parse(JSON.stringify(window.CleanProfile.copy(state)));
  const restored=clean(state);
  assert.deepEqual(restored.pastFocus,{[question]:[today,1,3,14]});
  assert.equal(plan.focus(restored,today,[14]).id,14);
  assert.deepEqual(clean(restored),restored);
  state.pastScores[question]=[3,3];
  assert.equal(clean(state).pastFocus,undefined);
  for(const bad of [[100,1,3,5,'private'],[100,1,3,27],[100,1,3,500],[100,1,3,5,5],[100,5,3,5],[100,1,3],null]){
    assert.equal(plan.clean({[question]:bad}),undefined);
  }
  const focus=Object.fromEntries(Array.from({length:30},(_,n)=>['9618_s25_11_q'+(n+1),[n,1,3,5]]));
  assert.equal(Object.keys(plan.clean(focus)).length,24);
  assert.equal(Object.keys(plan.clean(focus))[0],'9618_s25_11_q30');
});

test('Paper 2 short topics stay optional, with no extra daily item or change to the selected course',()=>{
  const examples=[
    [9,'The trace table skips an update.','trace'],[10,'Use the upper array bound.','array'],
    [10,'Check the stack pointer after POP.','stack'],[10,'The queue front is incorrect.','queue'],
    [10,'Change the next node in this linked list.','linked'],[10,'Use a record field.','records'],
    [11,'The argument is passed by reference.','parameters'],[12,'Include boundary test data.','testing']
  ];
  const engine=window.ReviewSets;
  for(const [chapter,text,id] of examples){
    const state={chapter:4};
    assert.equal(mark(state,text,[chapter],today,'9618_s25_21_q1'),'');
    const snapshot=JSON.stringify(state);
    assert.deepEqual(choose(state,[100,104,108],[100,104,108]),[100,104,108]);
    const choice=engine.ready(state,today,'g11');
    assert.equal(choice.type,'topic');
    assert.deepEqual(Array.from(choice.item.topics),[id]);
    assert.equal(JSON.stringify(state),snapshot);
    const r={index:0,day:today-1,result:'first',step:1,missed:false,wins:[0]};
    state.topicRounds={stack:r};
    assert.equal(engine.ready(state,today,'g11').name,'Paper 2 · Topic review');
    state.topicRounds={[id]:{...r,step:2,wins:[0,1,2]}};
    assert.equal(engine.ready(state,today,'g11'),null);
  }
  const state={chapter:3};
  mark(state,'A binary tree traversal has the children in reverse order.',[19]);
  assert.equal(engine.ready(state,today,'g12'),null);
});

test('a G12 Chapter 19 gap can launch a single ADT check without sharing a cross-course report',()=>{
  const state={chapter:3,days:[today],pastScores:{'9618_s25_31_q5':[1,3]}};
  mark(state,'After the enqueue operation, update the circular queue pointer.',[19],today,'9618_s25_31_q5');
  const restored=window.CleanProfile.copy(state);
  const pick=()=>window.NextReview.pick({state:restored,today,course:'g12',deck:{ready:[]},skills:[]});
  const choice=pick();
  assert.equal(choice.item.topics[0],'queue');
  let round;
  window.RecapRound={mount:(host,opts)=>{round=opts;}};
  window.scrollTo=()=>{};
  const add=()=>({isConnected:true,replaceChildren(){}});
  const cloud={g12:true,shareTopics(){throw Error('wrong course');}};
  window.TopicReview.mount({},{state:restored,add,day:()=>today,save:()=>true,cloud,fromToday:true,
    followUp:choice.item.topics});
  assert.equal(round.items.length,1);
  assert.equal(round.items[0].id,'queue');
  assert.equal(round.share,undefined);
  assert.ok(round.finish([{id:'queue',index:0,first:true,correct:true}]));
  assert.equal(pick(),null);
  assert.equal(restored.chapter,3);
  assert.deepEqual(Array.from(restored.days),[today]);
});

test('extended AS links use the registered course, survive sync and ignore incidental English keywords',()=>{
  const gaps=[
    [5,'Choose an interpreter for this trial.',2,1,'Interpreter'],
    [6,'The format check should rule out misplaced digits.',2,2,'Format check'],
    [7,'Specify rights under the open-source licence.',0,0,'Open-source software'],
    [8,'Use GROUP BY to obtain separate totals.',3,1,'GROUP BY'],
    [9,'Decomposition breaks a problem into parts.',0,1,'Decomposition'],
    [10,'Check the next pointer in this linked list.',1,2,'Linked list pointers'],
    [11,'Use BYREF so the caller sees the change.',1,1,'Parameters and return values'],
    [12,'The abnormal test value must be outside the limits.',2,2,'Abnormal value'],
    [12,'Set a breakpoint inside the loop to inspect each update.',3,1,'Debugging a loop']
  ];
  for(const [chapter,loss,t,j,title] of gaps){
    const state={chapter:chapter+1,pastScores:{[question]:[1,3]}};
    const id=4*(window.GuestNetworks.course(chapter+1).first+t)+j;
    assert.equal(mark(state,loss,[chapter]),title);
    const restored=window.CleanProfile.copy(state);
    assert.equal(restored.pastFocus[question][3],id);
    assert.equal(restored.chapter,chapter+1);
    assert.equal(plan.focus(restored,today,[id]).id,id);
    assert.equal(plan.focus({...restored,chapter:3},today,[id]),null);
  }
  for(const chapter of [8,9,11]){
    const state={chapter:chapter+1};
    mark(state,'Explain where and why this does not work for all inputs or update the example.',[chapter]);
    assert.equal(state.pastFocus,undefined);
  }
});

test('a signed-in G11 plan targets the scheduled chapter without overwriting a different practice chapter',()=>{
  window.ClassCloud={code:'synthetic',g12:false};
  window.G11Plan={current:()=>({chapter:11,start:today,end:today+6,week:15})};
  try{
    const state={chapter:2};
    assert.equal(mark(state,'Use a BYREF parameter.',[11]),'Parameters and return values');
    const {scope}=window.G11Daily.current(state,today,true);
    const course=window.GuestNetworks.course(12),skill=(course.first+1)*4+1;
    const ids=[course.first*4,skill-1,course.first*4+8];
    assert.deepEqual(choose(state,[skill],[24,28,32]),[24,28,32]);
    assert.deepEqual(choose(scope,[skill],ids),[ids[0],skill,ids[2]]);
    assert.equal(state.chapter,2);
    assert.equal(window.ReviewSets.ready(state,today,'g11').item.topics[0],'parameters');
    log(state,today,skill,false);
    assert.equal(window.ReviewSets.ready(state,today,'g11'),null);
    const legacy={pastFocus:{[question]:[today,1,3,1006]}};
    assert.equal(window.ReviewSets.ready(legacy,today,'g11').item.topics[0],'parameters');
  }finally{
    delete window.ClassCloud;
    delete window.G11Plan;
  }
});
