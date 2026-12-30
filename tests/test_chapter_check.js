'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../web/school-ui/chapter-check.js'),'utf8'),{window});
const {plan,summary}=window.ChapterCheck;
const item=(skill,topic='A',key='p'+skill,variant=0)=>Object.freeze({chapter:1,topic,skill,key,variant});
const choose=(items,options={})=>Array.from(plan({items,chapter:1,...options}));
const plain=value=>JSON.parse(JSON.stringify(value));
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/chapter-round.js'),'utf8'),{window});

test('resuming a follow-up preserves feedback and replaces newly reserved prompts only',()=>{
  const checked=item(0),due=item(1),other=item(2);
  const original=item(1,'A','old',1),fresh=item(1,'A','next',2);
  const run={items:[checked,due,other],results:[false],feedback:true};
  const bank={items:[checked,due,other,original,fresh],exclude:[checked.key,due.key]};
  assert.ok(window.ChapterRound.refresh(run,bank,[original]));
  assert.deepEqual(run,{items:[checked,fresh,other],results:[false],feedback:true});
  assert.equal(window.ChapterRound.refresh(run,bank,[original]),false);
});

test('a chapter follow-up and its replacement after a clash test the same conversion',()=>{
  const first=item(3,'BCD','read',16),wrong=item(3,'BCD','write',20),next=item(3,'BCD','read again',17);
  const mixed={ChapterCheck:window.ChapterCheck,GuestRecall:{sameOperation:(_,a,b)=>a>>2===b>>2}};
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/chapter-round.js'),'utf8'),{window:mixed});
  const bank={items:[first,wrong,next],seen:[],weak:[],exclude:[]};
  mixed.ChapterBank={build:()=>bank};
  const state={chapterChecks:{1:{seq:1,first:{items:[first],results:[false]}}}};
  const controls={};
  const add=()=>({setAttribute(){},replaceChildren(){},showModal(){},focus(){},classList:{add(){}}});
  const button=(_,cls,text,click)=>{controls[cls]=click;return add();};
  const topics=[{skills:[{},{},{},{name:'BCD',items:Array.from({length:24},()=>({prompt:'Test'}))}]}];
  const settings={chapter:1,state,day:()=>102,topics,daily(){},add,button,resume(){},terms(){},save(){}};
  mixed.ChapterRound.mount({},settings);
  controls['cc-retry']();
  assert.deepEqual(plain(state.chapterChecks[1].retry.items),[{skill:3,variant:17}]);
  const extra=item(3,'BCD','third',18);
  const run={items:[item(2),next],results:[true],feedback:true};
  bank.exclude=[next.key];bank.items.push(extra);
  assert.equal(mixed.ChapterRound.refresh(run,bank,[first]),true);
  assert.equal(run.items[1],extra);
  delete controls['cc-retry'];
  delete state.chapterChecks[1].retry;
  bank.exclude.push(extra.key);
  mixed.ChapterRound.mount({},settings);
  assert.equal(controls['cc-retry'],undefined);
});

test('strict chapter boundaries, reserved prompts, malformed rows and empty pools',()=>{
  const one=item(0);
  const items=[one,item(2),item(3,'B','p2'),{...item(4),chapter:2},{...item(5),chapter:'1'},
    null,{},item(-1),item(6,'B',' '),item(7,'A','bad',-1)];
  assert.deepEqual(choose(items,{exclude:['p2']}),[one]);
  assert.equal(choose(items,{limit:0}).length,0);
  assert.equal(choose(items,{chapter:3}).length,0);
  assert.equal(plan({items}).length,0);
  assert.equal(plan().length,0);
});

test('the plan moves a shared prompt to fill a short check without duplicate skills or keys',()=>{
  const rows=[item(1,'A','shared'),item(1,'A','backup',1),item(2,'B','shared'),item(3,'C','shared')];
  for(let seed=0;seed<12;seed++){
    const picked=choose(rows,{seed,weak:[3]});
    assert.deepEqual(picked.map(q=>q.skill).sort(),[1,3]);
    assert.deepEqual(picked.map(q=>q.key).sort(),['backup','shared']);
  }
});

test('prefer unused items, then topic breadth, then weak skills, with seen items as fallback',()=>{
  const rows=[item(0),item(1),item(2,'B'),item(3,'C')];
  const options={weak:[1,3],seen:['p3'],limit:2};
  assert.deepEqual(choose(rows,options).map(q=>q.skill).sort(),[1,2]);
  assert.equal(choose(rows,{...options,limit:4}).length,4);
  assert.deepEqual(choose([...rows,item(3,'C','fresh',1)],options).map(q=>q.skill).sort(),[1,3]);
});

test('seed rotates tied original items, keeps default length and never mutates the bank',()=>{
  const items=Object.freeze(Array.from({length:12},(_,i)=>item(i)));
  const picked=choose(items,{seed:'round-1'});
  assert.equal(picked.length,5);
  assert.ok(picked.every(q=>items.includes(q)));
  assert.deepEqual(picked,choose(items,{seed:'round-1'}));
  assert.notDeepEqual(picked,choose(items,{seed:'round-2'}));
  assert.equal(new Set(picked.map(q=>q.skill)).size,5);
});

test('diagnostics distinguish skips from misses without writing results or exposing prompts',()=>{
  const rows=Object.freeze([item(1),item(2),item(3),item(4,'B'),item(5,'C')]);
  const results=Object.freeze([false,false,true,0]);
  assert.deepEqual(plain(summary(rows,results)),{total:5,answered:3,correct:1,complete:false,
    missedSkills:[1,2],missedTopics:['A'],unansweredSkills:[4,5]});
  assert.equal(summary(rows,[false,true,true,true,true]).complete,true);
  assert.equal(summary([],[]).complete,false);
});
