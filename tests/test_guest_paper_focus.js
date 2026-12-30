'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const window={WeekOne:{items:[]}};
const source=file=>readFileSync(path.join(__dirname,'..',file),'utf8');
for(const file of ['paper-focus','recall','transfer','clean-profile','review-progress']){
  vm.runInNewContext(source('deploy/vercel/'+file+'.js'),{window});
}
window.GuestNetworks={topics:[]};
const {PaperFocus:plan,CleanProfile:clean}=window;
const returned=(...skills)=>({version:1,total:38,returnedDay:100,
  gaps:skills.map((skill,i)=>({id:'q'+i,skill,mark:1,max:3}))});
const mix=[2,3,4];
const daily=(day,hintUsed)=>clean.copy({days:[day],logs:{[day]:[0,1,2].map(id=>
  ({id,index:1,correct:true,hintUsed,scheduled:false}))}});

test('practice labels cover the same 24 skill IDs as the Chapter 1 bank',()=>{
  const block=source('scripts/build_vercel.py').split('TOPICS = (')[1].split('\n)')[0];
  const groups=block.split('\n').filter(line=>line.includes('"')).map(line=>{
    const [,name,...skills]=Array.from(line.matchAll(/"([^"]+)"/g),m=>m[1]);
    return {name,skills};
  });
  assert.deepEqual(JSON.parse(JSON.stringify(plan.groups)),groups);
  assert.deepEqual(Array.from({length:24},(_,i)=>plan.name(i)),groups.flatMap(g=>g.skills));
  for(const value of [24,-1,1.5,null,undefined,'0'])assert.equal(plan.name(value),'');
});

test('the exact printed question and missed part select the most costly directly practisable skill',()=>{
  const cases=[
    ['s24_13_q1',8,9,'Q1(a) 3/4 — Review.',0],
    ['s24_13_q1',8,9,'(a) 4/4 — Correct.\n(c) 0/1 — Review.',7],
    ['w22_13_q9',3,4,'Q9(a)(i) 0/1',2],
    ['w23_12_q3',5,6,'Q3 (b) (i) 0 / 1: Review.',5],
    ['s25_12_q2',6,7,'Q2(b)(i) 0/1',6],
    ['s25_12_q2',6,7,'Q2(a) 1/2 — Missing binary answer.',1],
    ['s22_11_q1',4,5,'Q1(b) 0/1',5],
    ['s23_12_q4',5,6,'Q4(b) 1/2',4],
    ['s26_13_q6',7,8,'Q6(c) 0/1',6],
    ['w25_11_q1',4,7,'Q1(a)(ii) 0/1\nQ1(b)(ii) 0/2',7],
    ['w25_11_q1',6,7,'Q1(a)(ii) 0/1',3],
    ['s24_13_q1',3,9,'',0]
  ];
  for(const [id,mark,max,note,expected] of cases)
    assert.equal(plan.recommend('9618_'+id,mark,max,note),expected,id);
});

test('validated feedback preserves printed order, free text and stable part keys for revision',()=>{
  const id='9618_w23_12_q3';
  const comment='(a) 1/1\r\nCheck the working.\nQ3 (B) (II) 0 / 1: Review.\n(c) 1/2';
  const result=plan.feedback(id,4,6,comment);
  assert.deepEqual(Array.from(result.lines,row=>row.key),['a',undefined,'bii','c']);
  assert.equal(result.lines[1].text,'Check the working.');
  assert.equal(result.lines.find(row=>row.score<row.max).key,'bii');
  assert.equal(result.bcd,true);
  assert.equal(result.skill,3);
  assert.equal(plan.feedback(id,5,6,comment),undefined);
  assert.equal(plan.feedback(id,5,6,'Q3(c) 2/2').bcd,false);
  assert.equal(plan.feedback(id,5,6,'Review the BCD display.').bcd,false);
  assert.equal(plan.feedback(id,5,6,'Q3(c) 1/2').skill,undefined);
});

test('no guesses from an ambiguous total, unrelated task, stale submark or wrong question',()=>{
  for(const [id,mark,max,text] of [
    ['s24_13_q1',8,9,'Review binary.'],['s24_13_q1',9,9,'Q1(a) 3/4'],
    ['s24_13_q1',8,9,'Q1(d)(ii) 1/2'],['s24_13_q1',8,9,'Q1(a) 2/4'],
    ['s24_13_q1',8,9,'Q1(a) 0/1'],['w22_13_q9',3,4,'Q2(a)(i) 0/1'],
    ['s24_13_q1',7,9,'Q1(a) 3/4\nQ1(a) 3/4'],['s23_12_q4',5,6,'Q4(d) 0/1'],
    ['s25_12_q2',6,7,'Q2(a) 1/2'],['s26_13_q6',7,8,'Q6(a) 3/4'],
    ['s25_12_q2',6,7,'Q2(a) 1/2 — Binary is correct.'],
    ['w25_11_q1',null,7,'Q1(b)(ii) 0/2'],['unknown',0,9,'Q1(a) 0/4']
  ])assert.equal(plan.recommend('9618_'+id,mark,max,text),undefined,id);
});

test('printed conversions keep their direction, digit count and sign across Daily and later reviews',()=>{
  const r=window.GuestRecall;
  for(const [paper,id,start,end,extra] of [
    ['w22_13_q9',2,0,16],['w23_12_q3',5,16,24],['w23_12_q3',3,16,20,24],
    ['s25_12_q2',1,16,24],['s25_12_q2',6,0,16],['s22_11_q1',5,0,16],
    ['s26_13_q6',6,16,20,24],['w25_11_q1',2,16,24],['w25_11_q1',3,20,24,28],['w25_11_q1',6,20,24,28]
  ]){
    const source='9618_'+paper;
    const within=i=>i>=start&&i<end||extra!==undefined&&i>=extra&&i<extra+4;
    const index=plan.example({},id,103,r.size(id),source);
    assert.ok(within(index),source);
    assert.ok(plan.label(source,id));
    const state={};
    assert.ok(r.record(state,id,index,103,false));
    const seen=new Set([index]);
    for(let i=0;i<3;i++){
      const due=state.reviews[id].due;
      const next=r.pick(state,id,due,r.size(id));
      assert.ok(within(next)&&!seen.has(next),source);
      assert.ok(r.record(state,id,next,due,true,true,false));
      seen.add(next);
    }
    assert.equal(state.reviews[id].due,null);
    assert.deepEqual(Array.from(clean.copy(state).reviews[id].used),Array.from(seen).slice(1));
  }
});
test('each expanded operation exhausts the other seven variants before repeating across reloads',()=>{
  const r=window.GuestRecall;
  for(const [id,first] of [[0,9],[1,16],[2,16],[3,16],[3,20],[5,16],[6,16],[6,20],[14,16],[14,20]]){
    const seen=new Set([first]);
    let state={};
    assert.ok(r.record(state,id,first,100,false));
    for(let i=0;i<7;i++){
      const day=state.reviews[id].due;
      const next=r.pick(state,id,day,r.size(id));
      assert.equal(plan.variantLabel(id,next),plan.variantLabel(id,first));
      assert.ok(!seen.has(next));
      seen.add(next);
      assert.ok(r.record(state,id,next,day,true,true,true));
      state=clean.copy(state);
    }
    assert.equal(state.reviews[id].used.length,7);
  }
});
test('an independent BCD encoding does not retire a decoding gap, and vice versa',()=>{
  const decode='9618_w23_12_q3',encode='9618_w25_11_q1';
  const s={days:[101,102],logs:{101:[{total:1,id:3,index:20,correct:true,hintUsed:false}],
    102:[{total:1,id:3,index:22,correct:true,hintUsed:false}]}};
  const saved=clean.copy(s);
  assert.equal(plan.recall(saved,3,100,104,decode).status,'none');
  assert.equal(plan.recall(saved,3,100,104,encode).status,'retained');
  const status={version:2,returnedDay:100,gaps:[
    {id:encode,skill:3,mark:6,max:7},{id:decode,skill:3,mark:5,max:6}]};
  assert.equal(plan.target(status,saved,104,mix).paper,decode);
  const round={day:104,ids:mix,variants:{3:17}};
  assert.equal(plan.resume(status,round,104).paper,decode);
  assert.equal(plan.resume(status,{...round,variants:{3:20}},104).paper,encode);
  assert.equal(plan.resume({...status,gaps:status.gaps.slice(0,1)},round,104),null);
  assert.equal(plan.resume(status,{...round,weeklySkill:3},104),null);
  assert.equal(plan.resume(status,{...round,variants:{3:0}},104),null);
  assert.equal(plan.resume(status,round,105),null);
  assert.equal(plan.walkthrough(decode,3),2);
  assert.equal(plan.walkthrough(encode,3),undefined);
  assert.equal(plan.walkthrough(decode,5),undefined);
  assert.equal(plan.walkthrough('9618_s26_13_q6',6),6);
  assert.equal(plan.walkthrough('9618_w25_11_q1',6),7);
  const wrong={};
  window.GuestRecall.record(wrong,3,17,101,false);
  assert.equal(window.GuestRecall.record(wrong,3,20,wrong.reviews[3].due,true,true,false),false);
  assert.equal(wrong.reviews[3].stage,0);
});
test('prefix comparisons, KiB, bitmap headers, raw bits and raw bytes keep independent review records',()=>{
  const recall=window.GuestRecall;
  for(const [id,first,last,other,label] of [[0,0,8,9,'Compare KiB and kB'],[0,9,16,8,'Bytes to KiB'],
    [14,0,15,16,'Bitmap with header'],[14,16,19,20,'Pixel data in bits'],[14,20,23,16,'Pixel data in bytes']]){
    assert.equal(plan.variantLabel(id,last),label);
    const within=i=>i>=first&&i<=last||id===14&&first>=16&&i>=first+8&&i<=last+8;
    for(let index=0;index<recall.size(id);index++)
      assert.equal(recall.sameOperation(id,first,index),within(index));
    const s={};
    assert.equal(recall.record(s,id,last,101,false),true);
    const checked=new Set([last]);
    for(let i=0;i<3;i++){
      const day=s.reviews[id].due;
      assert.equal(recall.record(s,id,other,day,true,true,false),false);
      const index=recall.pick(s,id,day,recall.size(id));
      assert(within(index)&&!checked.has(index));
      assert.equal(recall.record(s,id,index,day,true,true,false),true);
      checked.add(index);
    }
    assert.equal(s.reviews[id].due,null);
    const fresh=plan.practice(clean.copy(s),id,first,135);
    assert(fresh!==first&&within(fresh));
  }
  for(const id of ['9618_s24_13_q1','9618_w23_12_q3','9618_s22_11_q1']){
    assert(plan.matches(id,0,8));
    assert(!plan.matches(id,0,9));
    const s={days:[102],logs:{102:[{id:0,index:12,total:1,correct:true,hintUsed:false}]}};
    assert.equal(plan.recall(s,0,100,103,id).status,'none');
    assert(plan.example(s,0,103,recall.size(0),id)<9);
  }
});
test('three earlier wins can retire only the matching conversion in a returned assignment',()=>{
  const r=window.GuestRecall,ids=[0,1,2];
  const gap=(id,skill=3)=>({version:1,returnedDay:100,gaps:[{id,mark:1,max:3,skill}]});
  const decode=gap('9618_w23_12_q3'),encode=gap('9618_w25_11_q1');
  const state=clean.copy({skillWins:{3:[0,1,2],6:[16,17,18],0:[1,2,3]}});
  const before=JSON.stringify(state);
  assert.equal(r.mastered(state,3),true);
  assert.equal(r.mastered(state,3,16),false);
  assert.equal(r.mastered(state,3,0),true);
  assert.equal(plan.choose(decode,state,101,ids),3);
  assert.equal(plan.choose(encode,state,101,ids),3);
  assert.equal(plan.choose(decode,state,101,ids,[],new Set([3])),null);
  assert.equal(plan.choose(decode,state,101,ids,[1,2]),null);
  assert.equal(plan.choose(gap('9618_s26_13_q6',6),state,101,ids),null);
  assert.equal(plan.choose(gap('9618_w25_11_q1',6),state,101,ids),6);
  assert.equal(plan.choose(gap('9618_s24_13_q1',0),state,101,ids),null);
  assert.equal(JSON.stringify(state),before);
  for(const wins of [[16,17,19],[20,21,22],[0,16,20]]){
    const s=clean.copy({skillWins:{3:wins}});
    assert.equal(plan.choose(decode,s,101,ids),wins[0]===16?null:3);
    assert.equal(plan.choose(encode,s,101,ids),wins[0]===20?null:3);
  }
});
test('a newer Week 1 loss earns one unused BCD check without rewriting mastery',()=>{
  const paper='9618_w23_12_q3',ids=[2,4,5];
  const time=d=>new Date(d*86400000-8*3600000).toISOString();
  const status={version:2,received:time(99),returnedDay:100,gaps:[{id:paper,mark:4,max:6,skill:3}]};
  const prior={sourceItem:16,lastItem:19,used:[17,18,19],independent:3,stage:3,due:null,day:98};
  const s={...clean.copy({skillWins:{3:[17,18,19]}}),reviews:{3:prior}};
  const before=JSON.stringify([s,ids,status]);
  const check=(state=s,change={})=>plan.target({...status,...change},state,101,ids);
  const choice=check();
  assert.equal(choice?.id,3);
  assert.equal(choice.paper,paper);
  assert.ok([24,25,26,27].includes(choice.index));
  assert.equal(JSON.stringify([s,ids,status]),before);
  assert.equal(window.GuestRecall.mastered(s,3,16),true);
  for(const received of [null,undefined,'invalid',time(98),time(101),time(99).slice(0,10)])
    assert.equal(check(s,{received}),null);
  for(const change of [{day:99},{used:[17,17,19]},{independent:2},{sourceItem:20},{used:[17,21,19]}])
    assert.equal(check({...s,reviews:{3:{...prior,...change}}}),null);
  assert.equal(check({...s,reviews:{}}),null);
  assert.equal(check({...s,sessions:{extra:{ids:[3,1],results:[]}}}),null);
  assert.equal(check({...s,days:[99],logs:{}}),null);
  assert.equal(plan.target(status,s,101,ids,[4,5]),null);
  assert.equal(plan.target(status,s,101,ids,[],new Set([3])),null);
  for(const d of [99,100,101]){
    const checked={...s,days:[d],logs:{[d]:[{id:3,index:24,total:1,correct:false}]}};
    assert.equal(plan.target(status,checked,103,ids),null);
  }
  assert.equal(check(s,{gaps:[...status.gaps,{id:'9618_s25_12_q2',mark:2,max:7,skill:1}]}).id,1);
});
test('Mistakes names the actual operation and keeps it when practising after the last review',()=>{
  const r=window.GuestRecall;
  assert.equal(plan.variantLabel(3,16),'BCD to denary');
  assert.equal(plan.variantLabel(3,23),'Denary to 12-bit BCD');
  assert.equal(plan.variantLabel(3,0),'Denary to 8-bit BCD');
  assert.equal(plan.variantLabel(3,24),'BCD to denary');
  assert.equal(plan.variantLabel(3,31),'Denary to 12-bit BCD');
  assert.equal(plan.variantLabel(3,32),undefined);
  assert.equal(plan.variantLabel(12,0),undefined);
  assert.equal(plan.practice({},12,0,102),undefined);
  for(const id of [1,2,3,5,6])for(let i=0;i<r.size(id);i++){
    const group=Array.from({length:r.size(id)},(_,v)=>v).filter(v=>v!==i&&r.sameOperation(id,i,v));
    const state={recent:{[id]:group[0]},skillMisses:{[id]:[{index:i}]}};
    assert.ok(plan.variantLabel(id,i));
    for(const all of [false,true]){
      if(all)state.skillWins={[id]:group.slice(0,3)};
      const j=plan.practice(state,id,i,102);
      assert.ok(group.includes(j)&&j!==group[0]);
      assert.equal(plan.variantLabel(id,j),plan.variantLabel(id,i));
    }
  }
});
test('a corrected trace keeps its structure when the next practice pick would switch it',()=>{
  const id=232,kinds=['queue','stack','queue','stack','stack','stack','queue','queue'];
  const traceKind=(skill,i)=>skill===id?kinds[i]:undefined;
  const scope={GuestNetworks:{traceKind},GuestRecall:{
    size:()=>kinds.length,wins:()=>[],pick:(_,id,day)=>day%kinds.length,
    sameOperation:(skill,a,b)=>traceKind(skill,a)===traceKind(skill,b)
  }};
  vm.runInNewContext(source('deploy/vercel/paper-focus.js'),{window:scope});
  const {variantLabel,practice}=scope.PaperFocus;
  for(const index of [0,1]){
    const label=index===0?'Queue operations':'Stack operations';
    const state={recent:{[id]:index},skillMisses:{[id]:[{index,corrected:true}]}};
    assert.equal(variantLabel(id,index),label);
    for(let day=0;day<kinds.length;day++){
      const next=practice(state,id,index,day);
      assert.notEqual(next,index);
      assert.equal(variantLabel(id,next),label);
    }
  }
  assert.equal(variantLabel(id,8),undefined);
  assert.equal(plan.variantLabel(id,0),undefined);
});

test('optional practice follows the operation on the mistake after the schedule ends',()=>{
  const names=['Process states','Round robin','Shortest remaining time','Shortest job first'];
  const choiceOperation=(id,index)=>id===72&&index>=0&&index<16?index%4:undefined;
  const choiceLabel=(id,index)=>names[choiceOperation(id,index)];
  const scope={GuestNetworks:{choiceLabel,choiceOperation},GuestRecall:{
    size:()=>16,wins:()=>[10],pick:(_,id,day)=>day%16,
    // Older recall implementations group by skill alone.
    sameOperation:()=>true
  }};
  vm.runInNewContext(source('deploy/vercel/paper-focus.js'),{window:scope});
  const {variantLabel,practice}=scope.PaperFocus;
  const state={recent:{72:6},skillMisses:{72:[{index:2,corrected:true},{index:3,corrected:true}]}};
  assert.equal(variantLabel(72,2),'Shortest remaining time');
  assert.equal(variantLabel(72,3),'Shortest job first');
  assert.equal(variantLabel(72,16),undefined);
  for(let day=0;day<16;day++)assert.equal(practice(state,72,2,day),14);
  assert.equal(practice(state,73,2,8),undefined);
});

test('mastering eight-bit BCD does not label the first decoding check as mastered',()=>{
  const state={};
  for(const i of [0,1,2])window.GuestRecall.assess(state,3,i,true,false);
  window.GuestRecall.assess(state,3,16,true,false);
  assert.equal(window.ReviewProgress.mastery(state,3,16),undefined);
  assert.match(window.ReviewProgress.mastery(state,3,1),/^Mastered/);
});

test('older returns without a skill use only provable losses, without modifying past records',()=>{
  const gap={id:'9618_s24_13_q1',mark:3,max:9};
  const status={version:1,returnedDay:100,gaps:[gap]};
  assert.equal(plan.choose(status,{},101,[2,3,4]),0);
  assert.equal(Object.hasOwn(gap,'skill'),false);
  gap.mark=8;
  assert.equal(plan.choose(status,{},101,[2,3,4]),null);
  gap.mark=3;gap.skill=7;
  assert.equal(plan.choose(status,{},101,[2,3,4]),7);
});

test('only returned partial marks for the current week can influence a fresh Chapter 1 round',()=>{
  const status=returned(0);
  assert.equal(plan.choose(status,{},100,mix),0);
  assert.equal(plan.choose(status,{},106,mix),0);
  for(const day of [99,107])assert.equal(plan.choose(status,{},day,mix),null);
  for(const invalid of [undefined,{version:2},returned(),returned(undefined),returned(-1),returned(24),
    returned('0'),{...status,gaps:[{skill:0,mark:3,max:3}]},{...status,gaps:[{skill:0,mark:null,max:3}]}])
    assert.equal(plan.choose(invalid,{},100,mix),null);
  for(const state of [{chapter:2},{chapter:3},{days:[100]},{sessions:{daily:{day:100}}}])
    assert.equal(plan.choose(status,state,100,mix),null);
});

test('review slots, follow-up skills, paused work and the last ordinary slot stay protected',()=>{
  const status=returned(0);
  const ids=Object.freeze(['follow-up',3,4]),due=['follow-up'];
  assert.equal(plan.slot({},ids,due),2);
  assert.equal(plan.choose(status,{},100,ids,due),0);
  assert.equal(plan.choose(status,{},100,ids,due,new Set([0])),null);
  assert.equal(plan.choose(status,{},100,ids,[...due,3]),null);
  assert.equal(plan.choose(returned(4),{},100,ids,[...due,3]),4);
  const waiting={reviews:{4:{due:101}}};
  assert.equal(plan.slot(waiting,ids,due),-1);
  assert.equal(plan.choose(status,waiting,100,ids,due),null);
  const missed={};
  assert.equal(window.GuestRecall.record(missed,0,1,100,false),true);
  for(const d of [100,101,103])assert.equal(plan.choose(status,clean.copy(missed),d,mix),null);
});

test('rotation uses complete synced logs and never infers independent recall from a hint or a missing flag',()=>{
  const status=returned(0,0,12);
  assert.equal(plan.choose(status,{},100,mix),0);
  assert.equal(plan.choose(status,{},101,mix),12);
  assert.equal(plan.choose(returned(0),daily(99,false),101,mix),0);
  assert.equal(plan.choose(returned(0),daily(100,false),102,mix),0);
  assert.equal(plan.choose(returned(0),daily(101,false),103,mix),null);
  for(const hint of [true,undefined]){
    const state=daily(101,hint);
    assert.equal(plan.choose(returned(0),state,102,mix),null);
    assert.equal(plan.choose(returned(0),state,103,mix),0);
    assert.equal(plan.choose(status,state,104,mix),12);
  }
  assert.equal(plan.choose(returned(0,4),{},100,mix),4);
});

const history=(...attempts)=>clean.copy({
  days:attempts.map(([day])=>day),
  logs:Object.fromEntries(attempts.map(([day,index,correct=true,hintUsed=false,id=0])=>[day,[
    {id,index,correct,hintUsed},{id:6,index:7,correct:false},{id:2,index:1,correct:true}
  ]]))
});
const result=(state,id=0,start=100,today=106)=>{
  const before=JSON.stringify(state);
  const report=plan.recall(state,id,start,today);
  assert.equal(JSON.stringify(state),before);
  return JSON.parse(JSON.stringify(report));
};
const none={status:'none',day:null,count:0,fresh:false};

test('a second check waits two full days and uses another example even after other practice',()=>{
  const first=window.GuestRecall.pick({},0,104,9);
  const state=history([101,first]);
  assert.equal(plan.choose(returned(0),state,103,mix),null);
  assert.equal(plan.choose(returned(0),state,104,mix),0);
  assert.equal(plan.choose(returned(0,12),state,104,mix),12);
  const second=plan.example(state,0,104,9);
  assert.notEqual(second,first);
  assert.equal(plan.choose(returned(0),history([101,first],[104,second]),106,mix),null);
  assert.equal(plan.choose(returned(0),state,107,mix),null);
});

test('a returned mark only uses completed later days inside the rolling week',()=>{
  const state=history([99,1],[100,2],[101,3],[107,4]);
  assert.deepEqual(result(state,0,100,100),none);
  assert.deepEqual(result(state),{status:'independent',day:101,count:1,fresh:false});
  assert.deepEqual(result(state,0,99,108),{status:'independent',day:107,count:1,fresh:false});
  assert.deepEqual(result(state,0,100,114),none);
  assert.deepEqual(result(state,23),none);
  state.days=[];
  assert.deepEqual(result(state),none);
});

test('paper feedback recognises only the latest matching Daily retry and reopens on another miss',()=>{
  const js=source('deploy/vercel/study.js'),paper='9618_w23_12_q3';
  const miss=index=>[{id:3,index,total:1,correct:false,hintUsed:false}];
  const state={days:[101],logs:{101:miss(16)}};
  const render=vm.runInNewContext(js.slice(js.indexOf('  function paperCheck('),js.indexOf('  function paperMistakes('))+
    '\npaperCheck',{window,profiles:{cloud:true},day:()=>103,state,add:(out,tag,cls,text)=>{
      assert(!cls.includes('checked'));if(text)out.push(text);return out;
    }});
  const label=(place='book')=>{const out=[];render(out,3,100,place,paper);return out.join(' ');};
  const remember=(index,ok,via)=>window.GuestRecall.remember(state,3,index,ok,via);
  remember(16,false,4);remember(16,true,4);
  assert.match(label(),/Try again/); // Practice alone is not evidence of a Daily correction.
  remember(16,false,1);remember(16,true,4);
  assert.match(label(),/Daily question corrected on retry/);
  assert.match(label('paper'),/Daily question corrected on retry/);
  assert.equal(plan.recall(state,3,100,103,paper).status,'miss');
  assert.equal(state.logs[101][0].correct,false);
  state.days.push(102);state.logs[102]=miss(17);remember(17,false,1);
  assert.match(label(),/Try again/);
  remember(17,true,4);
  assert.match(label(),/corrected on retry/);
  remember(17,false,4);
  assert.match(label(),/Try again/);
});

test('independent days count once and retained needs different examples',()=>{
  const state=history([101,0],[102,0],[103,8],[104,0]);
  assert.deepEqual(result(state,0,100,102),{status:'independent',day:102,count:2,fresh:false});
  assert.deepEqual(result(state,0,100,103),{status:'retained',day:103,count:3,fresh:true});
  state.days.push(104);
  assert.deepEqual(result(state),{status:'retained',day:104,count:4,fresh:false});
  assert.equal(result(state,0,103,104).status,'independent');
});

test('a miss, a hint or absent hint history breaks the independent sequence',()=>{
  for(const [status,correct,hint] of [['miss',false,false],['helped',true,true],['unknown',true,null]]){
    const state=history([101,1],[102,2],[103,3,correct,hint],[104,3],[106,4]);
    assert.deepEqual(result(state,0,100,103),{status,day:103,count:0,fresh:true});
    assert.deepEqual(result(state,0,100,104),{status:'independent',day:104,count:1,fresh:false});
    assert.deepEqual(result(state),{status:'retained',day:106,count:2,fresh:true});
  }
});

test('a damaged or missing check-in cannot prove retention or retire a recommendation',()=>{
  for(const damage of [
    rows=>rows.pop(),rows=>{rows[2]=rows[1];},rows=>{delete rows[1];},
    rows=>{rows[1].id='unknown';},rows=>{rows[2].correct=1;},rows=>{rows[0].index=17;},
    rows=>{rows[0].hintUsed='false';},rows=>{rows[0].scheduled=1;}
  ]){
    const state=history([102,1]);
    damage(state.logs[102]);
    assert.equal(result(state),null);
    assert.equal(plan.choose(returned(0),state,105,mix),0);
  }
  const state=history([101,1],[102,2],[103,3]);
  delete state.logs[102];
  assert.equal(result(state,0,100,102),null);
  assert.deepEqual(result(state),{status:'independent',day:103,count:1,fresh:false});
  for(const id of [null,-1,'0',24,1.5])assert.equal(result(state,id),null);
  for(const args of [[null],[{}],[state,0,101,100],[state,0,-1],[state,0,100,NaN]])
    assert.equal(result(...args),null);
});

test('valid mixed rounds count only the selected Chapter 1 skill',()=>{
  const state=history([101,15,true,false,23]);
  state.logs[101][1]={id:'s24_13_q1_a',index:5,correct:true};
  window.GuestNetworks.topics=Array(15);
  try{
    state.logs[101][2]={id:24,index:3,correct:true};
    assert.equal(result(state,23).status,'independent');
    assert.deepEqual(result(state,0),none);
    state.logs[101][2].index=4;
    assert.equal(result(state,23),null);
  }finally{window.GuestNetworks.topics=[];}
});
