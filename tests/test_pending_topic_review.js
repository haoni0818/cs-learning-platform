'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');

function fixture(){
  const window={scrollTo(){}};
  for(const name of ['recap-g11','recap-g12','review-sets','review-view']){
    vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel',name+'.js'),'utf8'),{window});
  }
  return window;
}
const plain=value=>JSON.parse(JSON.stringify(value));
const result=({id,index},first=true,correct=first)=>({id,index,first,correct});
const save=()=>true;

// Recreate a history written before pending items had priority in suggestions.
function history(e,t,attempts){
  const state={};
  for(const [day,[start,first]] of attempts.entries()){
    const items=e.questions([{...t,start}],{});
    assert(e.record(state,items,[result(items[0],first)],day,save));
  }
  return plain(state);
}
function openToday(window,state,course,day){
  const task=window.ReviewSets.ready(state,day,course);
  let round;
  window.RecapRound={mount(_host,opts){round=opts;}};
  window.TopicReview.mount({},{
    state,save,day:()=>day,fromToday:true,followUp:task.item.topics,
    cloud:{g12:course==='g12',code:'fixture',shareTopics(){assert.fail('No automatic sharing');}},
    add:()=>({isConnected:true,replaceChildren(){}})
  });
  assert(round);
  return round;
}

test('a correction cannot move the date of an overdue independent week check',()=>{
  const w=fixture(),e=w.ReviewSets,t=w.RecapG11.find(row=>row.id==='stack');
  const state=history(e,t,[[0,false],[1,true],[2,true]]);
  const round=openToday(w,state,'g11',10);
  assert.equal(round.items[0].index,0);
  assert(e.record(state,round.items,[result(round.items[0],false,true)],10,save));
  const row=e.clean(state).stack;
  assert.deepEqual(plain(row.wins),[1,2]);
  assert.equal(row.day,2);
  assert.equal(e.status(row,10),'Week check');
});

for(const [course,id,miss] of [['g11','stack',0],['g12','gates',4]]){
  test(course+' three other wins never hide an unresolved question',()=>{
    const w=fixture(),e=w.ReviewSets;
    const bank=course==='g12'?w.RecapG12:w.RecapG11;
    const topic=bank.find(t=>t.id===id);
    const attempts=[[miss,false]];
    for(let i=1;i<=3;i++)attempts.push([(miss+i)%topic.items.length,true]);
    const state=history(e,topic,attempts),rows=e.clean(state);
    const before=plain(state);
    assert.equal(rows[id].wins.length,3);
    assert.equal(e.status(rows[id],3),'See Mistakes');
    const message=e.outcome({},rows,[{id,topic:topic.name}],3);
    assert(message.includes(topic.name+' · Q'+(miss+1)));
    assert.doesNotMatch(message,/mastered|week/i);
    assert.equal(e.ready(state,3,course),null);
    assert.equal(e.select([topic],rows,3).length,0);
    assert.equal(e.ready(state,4,course==='g12'?'g11':'g12'),null);
    for(const day of [4,17]){
      const task=e.ready(state,day,course);
      assert.equal(task.due,4);
      assert.match(task.name,/Topic review/);
      assert.deepEqual(plain(task.item.topics),[id]);
      const selection=e.select(bank,rows,day);
      assert.equal(selection[0].id,id);
      assert.equal(e.questions(selection,rows,day)[0].index,miss);
      assert.equal(openToday(w,state,course,day).items[0].prompt,topic.items[miss].prompt);
    }
    assert.deepEqual(state,before);
    // An explicit Mistakes correction clears the gap without adding a new win.
    assert(e.retry(state,id,miss,true,save));
    assert.deepEqual(plain(state.topicRounds[id].wins),before.topicRounds[id].wins);
    assert.equal(state.topicRounds[id].day,3);
    assert.equal(e.status(e.clean(state)[id],4),'Mastered');
    assert.equal(e.select([topic],e.clean(state),4).length,0);
    assert.equal(e.ready(state,17,course),null);
  });
}

test('G12 repeated misses go to the back, and the next day opens the remaining exact item',()=>{
  const w=fixture(),e=w.ReviewSets,t=w.RecapG12[0];
  const state=history(e,t,[[4,false],[1,false],[0,true],[2,true],[3,true]]);
  const pending=()=>plain(e.clean(state)[t.id].pending);
  const one=openToday(w,state,'g12',5);
  assert.equal(one.items[0].index,4);
  assert(one.finish([result(one.items[0],false)]));
  assert.deepEqual(pending(),[1,4]);
  assert.match(one.outcome(),/2 questions/);
  assert.equal(e.ready(state,5,'g12'),null);
  assert.equal(e.select([t],e.clean(state),5).length,0);
  assert.notEqual(e.questions([t],e.clean(state),5)[0].index,4);
  const two=openToday(w,state,'g12',6);
  assert.equal(two.items[0].index,1);
  assert(two.finish([result(two.items[0],false,true)]));
  assert.deepEqual(pending(),[4]);
  const three=openToday(w,state,'g12',7);
  assert.equal(three.items[0].index,4);
  // Even a caller reporting a first-pass success cannot turn this open
  // question into a new independent win.
  assert(three.finish([result(three.items[0])]));
  assert.deepEqual(pending(),[]);
  assert.equal(e.status(e.clean(state)[t.id],7),'Corrected');
  assert.equal(e.clean(state)[t.id].step,0);
  assert.equal(e.clean(state)[t.id].wins,undefined);
});

test('three topics at a time, oldest misses first, with no same-day automatic repeat',()=>{
  const w=fixture(),e=w.ReviewSets,bank=w.RecapG11;
  const state={};
  for(let i=0;i<4;i++){
    const items=e.questions([bank[i]],{});
    assert(e.record(state,items,[result(items[0],false)],4-i,save));
  }
  const next=openToday(w,state,'g11',5);
  assert.deepEqual(plain(next.items.map(q=>q.id)),[bank[3].id,bank[2].id,bank[1].id]);
  assert(next.items.every(q=>q.index===0));
  assert(next.finish(next.items.map(q=>result(q))));
  assert.deepEqual(plain(e.ready(state,5,'g11').item.topics),[bank[0].id]);
  assert.equal(e.select(bank,e.clean(state),5)[0].id,bank[0].id);
});

test('a newly mastered topic in a mixed round does not hide another topic’s gap',()=>{
  const w=fixture(),e=w.ReviewSets,[a,b]=w.RecapG11;
  const state=history(e,a,[[0,true],[1,true]]);
  const before=e.clean(state),items=e.questions([a,b],before,8);
  assert(e.record(state,items,[result(items[0]),result(items[1],false)],8,save));
  const after=e.clean(state),message=e.outcome(before,after,items,8);
  assert.equal(e.status(after[a.id],8),'Mastered');
  assert(message.includes(b.name+' · Q1'));
  assert.doesNotMatch(message,/mastered/i);
  assert.deepEqual(plain(e.ready(state,9,'g11').item.topics),[b.id]);
});
