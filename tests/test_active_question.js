'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../deploy/vercel/study.js'),'utf8');
const block=source.slice(source.indexOf('  function heldPrompt('),source.indexOf('  function openSaved('));
const day=20816;
const items=[
  {prompt:'Write 12 in binary.',format:'binary'},
  {prompt:'Write   12 in binary.',format:'binary'},
  {prompt:'Write 12 in binary.',format:'choice',options:['1100','1101']},
  {prompt:'Write 13 in binary.',format:'binary'}
];
const lookup=id=>id===4||id==='follow'?{items}:undefined;
const active=(extra={})=>({day,ids:[4],item:0,pos:0,results:[],...extra});
const held=vm.runInNewContext(block+'\nheldPrompt');
const find=(sessions,index=0,optional=false)=>held(sessions,{id:4,index},day,lookup,optional)?.key;

test('challenge and saved links protect the exact item, including an equivalent prompt',()=>{
  const single=active({title:'Mistake review',scheduled:[4],hintUsed:false});
  assert.equal(find({single}),'single');
  assert.equal(find({single},1),'single');
  assert.equal(find({single},2),undefined);
  assert.equal(find({single},3),undefined);
  assert.equal(find({apply:active(),single},0,true),'single');
  assert.equal(find({apply:active()}),undefined);
  assert.equal(find({apply:active()},0,true),'apply');
  assert.equal(find({single:active({title:'Retry'})}),undefined);
  assert.equal(find({single:active({results:[false]})}),undefined);
  assert.equal(find({daily:active({day:day-1})}),undefined);
  assert.equal(find({cards:active({cards:true})}),undefined);
  assert.equal(find({'skills-1':active({day:day-1})}),'skills-1');
});
test('switching rows keeps an equivalent question with its paused review until checked or expired',()=>{
  const pin={day,index:0},state={sessions:{single:active({ids:[3]})},reviews:{4:{due:day-1,paused:pin}}};
  const calls=[];
  const pending=vm.runInNewContext(block+'\npendingPrompt',{state,day:()=>day,skillFor:lookup,
    location:{hash:'#saved'},document:{querySelector:()=>null},reviewFor:()=>({status:'due'}),
    home:()=>false,rebuildSession:(...args)=>calls.push(JSON.stringify(args))});
  const ref={id:4,index:1},link=pending(ref);
  assert.equal(link.label,'Continue review');
  assert.equal(pending({id:4,index:3}),undefined);
  link.go();
  assert.deepEqual(calls,[JSON.stringify(['single',[4],'Mistake review',[4]])]);
  state.reviews[4].paused={...pin};
  assert.equal(link.go(),false);
  state.reviews[4].paused.day--;
  assert.equal(pending(ref),undefined);
  assert.equal(calls.length,1);
});
test('a pinned future question stays private before and after checking the previous answer',()=>{
  const daily=active({ids:[0,4,2],variants:{4:0}});
  assert.equal(find({daily}),'daily');
  daily.results.push(false);
  assert.equal(find({daily}),'daily');
  assert.equal(find({daily:active({ids:[0,4],quick:{id:4,index:0}})}),'daily');
  assert.equal(find({daily:active({ids:[0,4]})}),undefined);
  daily.pos=1;daily.results.push(true);
  assert.equal(find({daily}),undefined);
});
test('Continue opens the existing slot without advancing it, and ignores a stale owner or item',()=>{
  let now=day;
  const run=active({ids:[0,4],variants:{4:0},hintUsed:true}),before=structuredClone(run);
  const context={state:{sessions:{daily:run}},day:()=>now,skillFor:lookup,location:{hash:'#challenge/1/4/0/0'},
    document:{querySelector:()=>null},history:{replaceState:(_,s,url)=>{context.location.hash=url;}},
    home:()=>false,start:key=>key,mode:'skills'};
  const pending=vm.runInNewContext(block+'\npendingPrompt',context);
  const link=pending({id:4,index:0});
  assert.match(link.note,/Question 2 of 2/);
  assert.equal(link.go(),'daily');
  assert.equal(context.location.hash,'#today');
  assert.deepEqual(run,before);
  now++;
  assert.equal(link.go(),false);
  now=day;
  run.variants[4]=3;
  assert.equal(link.go(),false);
  run.variants[4]=0;
  context.state={sessions:{daily:run}};
  assert.equal(link.go(),false);
});
