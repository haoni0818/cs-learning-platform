'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const items=['book','log','clauses','rules','trace','program'].map(id=>({id,marks:5}));
const window={G12Week:{items},GuestNetworks:{topics:Array(18),links:new Map([[232,94]])}};
for(const file of ['recall','paper-focus','g12-focus']){
  vm.runInNewContext(readFileSync(join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8'),{window});
}
const {pick,resume,recent,accept,related}=window.G12Focus;
const grade=(gaps={program:0})=>({version:1,graded:1,returnedDay:100,
  marks:{...Object.fromEntries(items.map(q=>[q.id,5])),...gaps}});
const progress=()=>({chapter:3,sessions:{},days:[],logs:{},tries:{94:10}});
const plan=[60,84,64];
function log(s,day,index,correct=true,hintUsed=false){
  s.days.push(day);
  s.logs[day]=[60,94,64].map(id=>({id,index,correct,hintUsed}));
}

test('one related programming example for each question without changing progress or the original plan',()=>{
  for(const [i,ids] of [[84,85],[86],[88,89],[90,89],[93,92],[94]].entries()){
    const s=progress(),g=grade({[items[i].id]:0}),copy=JSON.stringify([g,s,plan]);
    const match=pick(g,s,101,plan);
    assert.equal(match.number,i+1);
    assert.ok(ids.includes(match.id));
    assert.equal(match.slot,1);
    assert.equal(JSON.stringify([g,s,plan]),copy);
  }
  assert.equal(pick(grade({log:4,program:0}),progress(),107,plan).id,94);
  assert.equal(window.PaperFocus.name(94),'');
  assert.equal(pick(grade(),{...progress(),chapter:2},101,plan),null);
});

const operations=[
  [[84,'012'],[85,'013']],[[86,'0123']],[[88,'012'],[89,'01']],
  [[90,'0123'],[89,'23']],[[93,'013'],[92,'23']],[[94,'0123']]
];
test('each homework operation pins only its own variants, including the teacher example',()=>{
  for(const [i,rows] of operations.entries()){
    const question=items[i].id,g=grade({[question]:0});
    assert.deepEqual([...related(question)],rows.map(([id])=>id));
    assert.ok(accept(i+1,related(question)[0],0));
    for(const [id,expected] of rows){
      const seen=new Set();
      for(let k=0;k<4;k++){
        const s=progress();
        s.tries=Object.fromEntries(rows.map(([other])=>[other,id===other?k:10]));
        const chosen=pick(g,s,101,plan);
        assert.equal(chosen.id,id);
        assert.equal(chosen.index===undefined,expected.length===4);
        const index=chosen.index??window.PaperFocus.example(s,id,101,4);
        seen.add(index);
        const round={day:101,ids:[60,id,64],variants:{[id]:k}};
        assert.equal(resume(g,round,101)?.number,expected.includes(k)?i+1:undefined);
      }
      assert.equal([...seen].sort().join(''),expected);
    }
  }
});

test('only registered parallel prompts for the same homework operation can start or resume',()=>{
  const original=window.GuestNetworks;
  try{
    window.GuestNetworks={...original,variantCount:id=>id>=84?16:4};
    assert.equal(accept(3,89,4),false);
    assert.equal(accept(6,94,7),false);
    window.GuestNetworks.programmingOperation=(_,i)=>i%4;
    for(const [i,rows] of operations.entries()){
      const g=grade({[items[i].id]:0});
      for(const [id,allowed] of rows){
        const seen=new Set();
        for(let k=0;k<16;k++){
          const ok=allowed.includes(k%4),round={day:101,ids:[60,id,64],variants:{[id]:k}};
          assert.equal(accept(i+1,id,k),ok);
          assert.equal(resume(g,round,101)?.number,ok?i+1:undefined);
          const s=progress();
          s.tries=Object.fromEntries(rows.map(([other])=>[other,id===other?k:20]));
          const selected=pick(g,s,101,plan);
          assert.equal(selected.id,id);
          seen.add(selected.index);
        }
        assert.deepEqual([...seen].sort(),[...allowed].map(Number).flatMap(n=>[n,n+4,n+8,n+12]).sort());
      }
    }
    const s={...progress(),reviews:{88:{due:108}},skillWins:{89:[0,4,6]}};
    const g=grade({clauses:0});
    assert.ok([1,5,9,13].includes(pick(g,s,101,plan).index));
    s.skillWins[89]=[4,5,6];
    assert.equal(pick(g,s,101,plan),null);
    const day=index=>[60,89,64].map(id=>({id,index:id===89?index:0,correct:true,hintUsed:false}));
    const follow={...progress(),reviews:{88:{due:108}},days:[101,102],logs:{101:day(1),102:day(2)}};
    // A newer rule question must not displace the earlier clause-count check.
    assert.ok([5,9,13].includes(pick(g,follow,104,plan).index));
    assert.equal(recent(g,items[2],follow,104),89);
    follow.logs[101]=day(3);
    assert.equal(recent(g,items[2],follow,104),null);
  }finally{window.GuestNetworks=original;}
});

test('setter checks repair each missed or assisted operation on two different examples',()=>{
  const original=window.GuestNetworks;
  try{
    window.GuestNetworks={...original,variantCount:id=>id===86?20:4,programmingOperation:(_,i)=>i%4};
    const g=grade({log:3});
    for(const hint of [false,true]){
      const s=progress();
      const add=(day,index,correct=true,hintUsed=false)=>{
        s.days.push(day);
        s.logs[day]=[{id:86,index,correct,hintUsed,total:1}];
      };
      const report=day=>window.G12Focus.evidence(s,86,100,day,2);
      add(101,3,hint,hint);
      add(102,0);add(103,1);
      assert.equal(report(104).status,hint?'helped':'miss');
      assert.equal(pick(g,s,104,plan),null); // Yesterday's skill stays on cooldown.
      assert.ok([7,11,15,19].includes(pick(g,s,105,plan).index));
      add(104,2,false);
      add(105,7);add(106,11);
      assert.equal(report(106).operation,2);
      add(107,6);
      assert.equal(report(107).status,'independent');
      s.logs[104][0].correct=true;
      assert.equal(report(107).status,'retained');
    }
  }finally{window.GuestNetworks=original;}
});

test('Week 1 quick practice stays on the missed operation and protects pending prompts',()=>{
  const net=window.GuestNetworks,recall=window.GuestRecall;
  try{
    const held=new Set(),bank=Array.from({length:20},(_,i)=>({format:'choice',prompt:'Example '+i}));
    window.GuestNetworks={...net,variantCount:()=>20,programmingOperation:(_,i)=>i%4};
    window.GuestRecall={...recall,chapterHolds:()=>held};
    const s=progress(),g=grade({log:3});
    s.days=[101];s.recent={86:3};
    s.logs[101]=[{id:86,index:3,total:1,correct:false,hintUsed:false}];
    const report=window.G12Focus.evidence(s,86,100,103,2);
    const next=pick(g,s,103,plan).index;
    const examples=(n=2,r=report)=>Array.from(window.G12Focus.examples(s,86,n,r,103,bank),t=>bank.indexOf(t));
    const before=JSON.stringify([s,g,bank]);
    const fresh=examples();
    assert.ok(fresh.length>=2);
    assert.ok(fresh.every(i=>[7,11,15,19].includes(i)&&i!==next));
    assert.deepEqual(examples(3),[]);
    assert.deepEqual(examples(2,{status:'none'}),[]);
    assert.equal(JSON.stringify([s,g,bank]),before);
    const [paused,duplicate,...rest]=fresh;
    s.sessions.daily={ids:[60,86,64],pos:0,variants:{86:paused}};
    bank[duplicate].prompt='  '+bank[paused].prompt+'  ';
    assert.deepEqual(examples(),rest);
    rest.forEach(i=>held.add(i));
    assert.deepEqual(examples(),[]);
    held.clear();
    s.sessions.daily={ids:[60,86,64],pos:1,item:paused};
    s.checkSeen={86:rest};
    assert.deepEqual(examples(),[]);
  }finally{window.GuestNetworks=net;window.GuestRecall=recall;}
});

test('a later success on a second skill cannot hide an unresolved Week 1 operation',()=>{
  const net=window.GuestNetworks;
  try{
    const s=progress(),g=grade({book:4});
    s.days=[101,102];
    s.logs[101]=[{id:84,index:0,total:1,correct:true,hintUsed:true}];
    s.logs[102]=[{id:85,index:1,total:1,correct:true,hintUsed:false}];
    assert.equal(recent(g,items[0],s,103),85);
    window.GuestNetworks={...net,variantCount:()=>20,programmingOperation:(_,i)=>i%4};
    assert.equal(recent(g,items[0],s,103),84);
  }finally{window.GuestNetworks=net;}
});

test('clause identification and rule construction do not share recall credit',()=>{
  const s=progress(),g=grade({clauses:0,rules:0});
  s.reviews={88:{due:108},90:{due:108}};
  function record(day,index){
    s.days.push(day);
    s.logs[day]=[60,89,64].map(id=>({id,index,correct:true,hintUsed:false}));
  }
  record(101,1);
  assert.equal(recent(g,items[2],s,101),89);
  assert.equal(recent(g,items[3],s,101),null);
  // A later success on rule construction cannot retire clause counting.
  record(104,3);
  const chosen=pick(g,s,106,plan);
  assert.equal(chosen.number,3);
  assert.equal(chosen.index,0);
  const round={day:106,ids:[60,89,64],pos:1,variants:{89:3},item:3};
  assert.equal(resume(g,round,106).number,4);
  assert.equal(resume(g,{...round,item:1},106),null);
  assert.equal(resume(grade({clauses:0}),round,106),null);
});

test('three wins shared between clauses and rules leave the untested operation eligible',()=>{
  const s={...progress(),reviews:{88:{due:108}},skillWins:{89:[0,2,3]}};
  const g=grade({clauses:0});
  assert.equal(window.GuestRecall.mastered(s,89),true);
  const next=pick(g,s,101,plan);
  assert.equal(next.id,89);
  assert.equal(next.index,1);
  s.skillWins[89]=[0,1,3];
  assert.equal(pick(g,s,101,plan),null);
});
test('chapter holds cannot force a different operation into a Week 1 review',()=>{
  const original=window.GuestRecall;
  const s={...progress(),reviews:{88:{due:108}}},g=grade({clauses:0});
  const held=new Set([0,1]);
  try{
    window.GuestRecall={...original,chapterHolds:()=>held};
    assert.equal(pick(g,s,101,plan),null);
    held.delete(1);
    assert.equal(pick(g,s,101,plan).index,1);
    held.add(1);held.add(2);held.add(3);
    assert.equal(pick(grade({log:0}),s,101,plan),null);
  }finally{window.GuestRecall=original;}
});

test('only a current complete grade on the following seven Shanghai dates is eligible',()=>{
  for(const g of [null,grade({}),grade({log:6}),grade({trace:-1}),grade({program:2.5}),
      {...grade(),returnedDay:NaN},{...grade(),version:2},{...grade(),marks:{program:0}}]){
    assert.equal(pick(g,progress(),101,plan),null);
  }
  for(const day of [99,100,108])assert.equal(pick(grade(),progress(),day,plan),null);
  assert.equal(pick(grade(),{...progress(),days:[101]},101,plan),null);
  assert.equal(pick(grade(),{...progress(),sessions:{daily:{day:101}}},101,plan),null);
});

test('leave scheduled reviews, flashcard transfers and an existing lesson intact',()=>{
  const g=grade(),s=progress();
  assert.equal(pick(g,s,101,[60,64,68],[60,64]).slot,2);
  assert.equal(pick(g,s,101,[84,88,60],[84,88]),null);
  assert.equal(pick(g,s,101,[60,94,64],[94]),null);
  assert.equal(pick(g,s,101,[60,92,64],[92]),null);
  assert.equal(pick(g,s,101,[1,2,3]),null);
  assert.equal(pick(g,{...s,reviews:{94:{due:103}}},101,plan),null);
  assert.equal(pick(g,{...s,goalCards:{101:232}},101,plan),null);
  const paused={day:101,ids:[60,94,64],variants:{94:2}};
  assert.equal(resume(g,paused,101).number,6);
  assert.equal(resume({...g,version:2},paused,101),null);
  assert.equal(resume(g,{...paused,variants:{}},101),null);
  assert.equal(resume(g,{...paused,scheduled:[94]},101),null);
  assert.equal(resume(g,paused,102),null);
});

test('separate daily evidence from a mark and retire only after different unaided examples',()=>{
  const g=grade(),s=progress(),question=items.at(-1);
  log(s,100,1);
  assert.equal(recent(g,question,s,100),null);
  assert.equal(pick(g,s,101,plan),null);
  log(s,101,1);
  assert.equal(recent(g,question,s,101),94);
  assert.equal(pick(g,s,103,plan),null);
  assert.equal(pick(g,s,104,plan).id,94);
  assert.notEqual(window.PaperFocus.example(s,94,104,4),1);
  for(const [index,hint] of [[2,true],[1,false],[2,false]]){
    const copy=structuredClone(s);
    log(copy,104,index,true,hint);
    assert.equal(pick(g,copy,107,plan)===null,index===2&&!hint);
  }
  assert.equal(g.marks.program,0);
});

test('Week 1 feedback survives the real mixed G12 rotation and a saved Daily round',()=>{
  const root=join(__dirname,'..'),window={};
  const early=execFileSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
    ['-B','-X','utf8','-c','import json;from scripts.build_vercel import public_topics;print(json.dumps(public_topics()))'],
    {cwd:root,encoding:'utf8',maxBuffer:2*1024*1024});
  const exams=readFileSync(join(root,'bank_data/exam_points_v1.json'),'utf8');
  for(const file of ['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension',
    'exam-points','networks','recall','paper-focus','oop-tasks','g12-week','g12-focus','week-one','clean-profile']){
    const source=readFileSync(join(root,'deploy/vercel',file+'.js'),'utf8')
      .replace('/*NETWORK_TOPICS*/[]',()=>early).replace('/*EXAM_BANK*/null',()=>exams);
    vm.runInNewContext(source,{window},{filename:file+'.js'});
  }
  const {GuestNetworks:net,G12Focus:focus,CleanProfile}=window;
  const s=progress(),day=20812,g={...grade({book:0}),returnedDay:day-1};
  const ids=net.mixG12(s,net.cycle(s,day),day,[]);
  assert.deepEqual([...ids].slice(0,2),[68,92]);
  const exam=ids[2];
  assert.ok(Array.from({length:8},(_,i)=>net.examSkills(i+13)).some(group=>group.includes(exam)));
  const chosen=focus.pick(g,s,day,ids);
  const {index:variant,...choice}=chosen;
  assert.deepEqual(choice,{id:84,slot:1,number:1});
  assert.equal(net.programmingOperation?.(84,variant)??variant,0);
  const round={day,ids:[68,84,exam],variants:{84:variant},pos:0,results:[],scheduled:[]};
  const saved=CleanProfile.copy({...s,sessions:{daily:round}}).sessions.daily;
  assert.deepEqual([...saved.ids],[68,84,exam]);
  assert.equal(saved.variants[84],variant);
  assert.deepEqual({...focus.resume(g,saved,day)},{id:84,number:1,returnedDay:day-1});
  const trace=focus.pick({...grade({trace:0}),returnedDay:day-1},{...s,tries:{93:1}},day,ids);
  assert.equal(trace.id,92);
  assert.match(net.topics[17].skills[0].items[trace.index].prompt,/LDX/);
  const rules={...grade({rules:0}),returnedDay:day-1};
  const stale=CleanProfile.copy({...s,sessions:{daily:{...round,ids:[68,89,exam],variants:{89:1}}}});
  assert.equal(focus.resume(rules,stale.sessions.daily,day),null);
  // One programming review is due. Prefer the spare legacy theory slot,
  // keeping the added exam topic. Don't replace the only theory question.
  assert.equal(focus.pick(g,s,day,[92,332,68],[92]).slot,2);
  assert.equal(focus.pick(g,s,day,[92,332,68],[92,68]),null);
  assert.equal(focus.pick(g,s,day,[92,348,68],[92]),null);
  assert.equal(focus.pick(g,s,day,[92,332,348],[92]).slot,2);
  assert.equal(focus.pick(g,s,day,[92,332,348],[92,348]),null);
  assert.equal(focus.pick(g,s,day,[68,92,272]),null);
  for(let d=day;d<day+30;d++){
    const mixed=net.mixG12(s,net.cycle(s,d),d,[]);
    const target=focus.pick({...g,returnedDay:d-1},s,d,mixed);
    assert.equal(target?.id,84);
    assert.ok(net.isProgramming(Math.floor(mixed[target.slot]/4)));
    assert.ok(mixed[target.slot]<96);
  }
  for(const bad of [{ids:null},{ids:[68,84]},{ids:[68,84,84]},{ids:[68,84,272]},
    {ids:[68,84,87]},{ids:[68,84,999]},{scheduled:[84]},{scheduled:42},
    {variants:{84:-1}},{variants:{84:net.variantCount(84)}},{weeklySkill:84},{cards:true},{optional:true}]){
    assert.equal(focus.resume(g,{...round,...bad},day),null,JSON.stringify(bad));
  }
});
