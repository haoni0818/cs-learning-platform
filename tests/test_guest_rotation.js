'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const plain=value=>JSON.parse(JSON.stringify(value));
function client(length=15) {
  const window={WeekOne:{items:[]}};
  for (const file of ['recall','marks','clean-profile']) {
    vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8'),{window});
  }
  window.GuestNetworks={topics:Array.from({length},(_,i)=>({name:'Unit '+(6+i)}))};
  return window;
}

test('Paper 3 chapter, topics, exact variants and flashcards survive a clean profile round trip',()=>{
  const {GuestRecall:r,GuestCards:c,StudyMarks:m,CleanProfile:clean}=client();
  const round=ids=>({day:10,ids,pos:0,results:[],item:3});
  const s={chapter:3,passed:{},sessions:{
    daily:round([60,61,62]),'skills-20':round([80,81,82]),
    'cards-15':{...round([150,151,152,153]),cards:true},
    'cards-14':{...round([150]),cards:true},focus:round([80,82]),
  }};
  for (let i=15;i<=20;i++) {
    for (let j=0;j<4;j++) {
      const id=4*i+j;
      s.passed[id]=true;
      assert.equal(r.record(s,id,3,10,false),j<3);
      assert.equal(r.record(s,id,4,10,false),false);
      assert.equal(m.toggle(s,{kind:'practice',id,index:3}),j<3);
      assert.equal(c.record(s,10*i+j,10,false),true);
      assert.equal(m.toggle(s,{kind:'card',id:10*i+j}),true);
    }
    assert.equal(c.record(s,10*i+4,10,true),false);
  }
  assert.ok(!r.networks.complete({60:true,61:true,63:true}));
  assert.ok(r.networks.complete({80:true,81:true,82:true}));
  const out=plain(clean.copy(s));
  assert.deepEqual(plain(clean.copy(out)),out);
  assert.equal(out.chapter,3);
  assert.equal(out.sessions.daily.item,3);
  assert.equal(out.sessions.focus.title,'Unit 20');
  assert.equal(out.sessions['skills-20'].title,'Unit 20');
  assert.equal(out.sessions['cards-15'].title,'Unit 15');
  assert.equal(out.sessions['cards-14'],undefined);
  assert.equal(Object.keys(out.passed).length,18);
  assert.equal(out.marks.length,42);
  assert.equal(r.queue(out,11).length,18);
  assert.equal(c.queue(out,11).length,24);
  assert.equal(c.calendar(out,10)[10],150);
  const old=client(9),legacy=old.CleanProfile.copy(out);
  assert.equal(legacy.chapter,undefined);
  assert.equal(old.GuestRecall.queue(legacy,11).length,0);
  assert.equal(old.GuestCards.queue(legacy,11).length,0);
  assert.equal(legacy.marks,undefined);
  assert.equal(Object.keys(legacy.sessions).length,0);
  assert.equal(client(14).GuestRecall.networks,null);
});

test('G12 programming progress persists without admitting reserved slots or private fields',()=>{
  const {GuestRecall:r,GuestCards:c,StudyMarks:m,CleanProfile:clean}=client(18);
  const round=ids=>({day:10,ids,pos:0,results:[],item:3});
  const s={chapter:3,passed:{},sessions:{daily:round([68,86,72]),focus:round([92,93]),
    'skills-21':round([84,85,86]),'cards-22':{...round([220,221,222,223]),cards:true}},
    goalCards:{10:233},days:[9],logs:{9:[60,90,82].map(id=>({id,correct:true,index:2,answer:'private'}))}};
  for(let topic=21;topic<24;topic++){
    for(let j=0;j<4;j++){
      const id=4*topic+j;
      s.passed[id]=true;
      assert.equal(r.record(s,id,3,10,false),j<3);
      assert.equal(m.toggle(s,{kind:'practice',id,index:3}),j<3);
      assert.ok(c.record(s,10*topic+j,10,false));
      assert.ok(m.toggle(s,{kind:'card',id:10*topic+j}));
    }
    assert.equal(c.record(s,10*topic+4,10,true),false);
  }
  const out=plain(clean.copy(s));
  assert.deepEqual(plain(clean.copy(out)),out);
  assert.equal(out.chapter,3);
  assert.equal(out.sessions['skills-21'].title,'Unit 21');
  assert.equal(out.sessions.focus.title,'Unit 23');
  assert.equal(out.sessions['cards-22'].title,'Unit 22');
  assert.deepEqual(out.sessions.daily.ids,[68,86,72]);
  assert.equal(out.goalCards[10],233);
  assert.equal(out.logs[9][1].id,90);
  assert.ok(!JSON.stringify(out).includes('private'));
  assert.equal(Object.keys(out.passed).length,9);
  assert.equal(out.marks.length,21);
  assert.equal(r.queue(out,11).length,9);
  assert.equal(c.queue(out,11).length,12);
  const old=plain(client(15).CleanProfile.copy(out));
  assert.equal(old.chapter,3);
  assert.deepEqual(old.sessions,{});
  assert.equal(old.marks,undefined);
});

test('review cycles cover every non-source variant before repeating even with misses and hints',()=>{
  const {GuestRecall:r,CleanProfile:clean}=client();
  for (const [id,count] of [[0,9],[2,16],[24,4],[60,4],[82,4]]) {
    for (const source of [0,count-1]) {
      let s={recent:{},tries:{[id]:1}};
      assert.ok(r.record(s,id,source,1,false,false,false));
      const order=[];
      for (let i=0;i<2*(count-1);i++) {
        const day=s.reviews[id].due;
        const item=r.pick(s,id,day,count);
        assert.equal(r.pick(s,id,day,count),item);
        assert.notEqual(item,source);
        assert.notEqual(item,s.reviews[id].lastItem);
        order.push(item);
        s.recent[id]=item;
        s.tries[id]++;
        const helped=i%2===0;
        assert.ok(r.record(s,id,item,day,helped,true,helped));
        s=plain(clean.copy(s));
        assert.equal(s.reviews[id].stage,0);
        // Hinted passes retry tomorrow; a missed check waits for next Monday.
        assert.equal(s.reviews[id].due,helped?day+1:day-((day+3)%7)+7);
      }
      assert.equal(new Set(order.slice(0,count-1)).size,count-1);
      assert.deepEqual(order.slice(count-1),order.slice(0,count-1));
      assert.equal(s.reviews[id].used.length,count-1);
    }
  }
});

test('three independent scheduled reviews use three different examples and keep their due dates',()=>{
  const {GuestRecall:r,CleanProfile:clean}=client();
  let s={chapter:3};
  assert.ok(r.record(s,61,1,0,false,false,false));
  const seen=new Set([1]);
  for (const day of [4,11,18]) {
    assert.equal(s.reviews[61].due,day);
    const next=r.pick(s,61,day,4);
    assert.ok(!seen.has(next));
    seen.add(next);
    assert.ok(r.record(s,61,next,day,true,true,false));
    s=plain(clean.copy(s));
  }
  assert.equal(s.reviews[61].due,null);
  assert.equal(s.reviews[61].independent,3);
  assert.ok(r.record(s,61,0,19,false));
  assert.equal(s.reviews[61].used,undefined);
  assert.equal(s.reviews[61].sourceItem,0);
});

test('legacy reviews skip the source, last scheduled example and most recent optional practice',()=>{
  const {GuestRecall:r,CleanProfile:clean}=client();
  const s={reviews:{60:{sourceItem:2,lastItem:1,stage:0,day:10,due:11}},recent:{60:0}};
  const saved=plain(clean.copy(s));
  assert.equal(saved.reviews[60].used,undefined);
  assert.equal(r.pick(saved,60,11,4),3);
  assert.ok(r.record(saved,60,3,11,true,true,false));
  assert.equal(r.pick(saved,60,14,4),1);
  saved.recent[60]=3;
  assert.equal(r.pick(saved,60,14,4),0);
  assert.equal(r.pick({recent:{60:1}},60,1,4)!==1,true);
});

test('the review history allows only bounded, unique, numeric public question references',()=>{
  const {CleanProfile:clean}=client();
  const s={reviews:{2:{sourceItem:2,lastItem:1,stage:0,day:10,due:11,
    used:[2,3,'private',3,16,-1,1,5,{answer:'private'}],selected:1}}};
  const copy=plain(clean.copy(s));
  assert.deepEqual(copy.reviews[2].used,[3,5,1]);
  assert.doesNotMatch(JSON.stringify(copy),/private|selected/);
  s.reviews[2].used=Array(17).fill(4);
  assert.deepEqual(plain(clean.copy(s)).reviews[2].used,[1]);
});
