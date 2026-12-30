'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');

function load(sameOperation,pendingCheck,currentMastery){
  const window={GuestRecall:{target:3,wins:(state,id)=>state.skillWins[id],sameOperation,pendingCheck,currentMastery}};
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/review-progress.js'),'utf8'),{window});
  return window.ReviewProgress.mastery;
}

test('only wins for the operation just answered can produce a progress or mastery notice',()=>{
  const kinds=['queue','stack','queue','stack','stack','stack','queue','queue'];
  const mastery=load((id,a,b)=>id===232&&kinds[a]===kinds[b]);
  const notice=(indices,index)=>mastery({skillWins:{232:Object.freeze(indices)}},232,index);
  assert.equal(notice([1,3,4],2),undefined);
  assert.match(notice([1,3,4],4),/^Mastered/);
  assert.match(notice([1,3,2],2),/1 of 3/);
  assert.match(notice([1,0,2],2),/2 of 3/);
  assert.equal(notice([1,0,2],6),undefined);
  assert.match(notice([0,2,6],6),/^Mastered/);
});

test('an unverified chapter miss takes priority over an old mastery celebration',()=>{
  const mastery=load(undefined,(_,id,index)=>id===1&&index===3);
  assert.match(mastery({skillWins:{1:[0,1,2]}},1,3),/later check/);
  assert.match(mastery({skillWins:{1:[0,1,2]}},1,3,false,true),/practice only/);
});

test('three wins on one question type cannot retire a skill with another check pending',()=>{
  const state={skillWins:{3:[1,2,3]},pending:16};
  const mastery=load((id,a,b)=>(a<16)===(b<16),
    (s,id,index)=>s.pending===index,
    (s,id,index)=>id===3&&(index!==undefined||s.pending===undefined));
  assert.equal(mastery(state,3,3),undefined);
  assert.match(mastery(state,3,16),/later check/);
  delete state.pending;
  assert.match(mastery(state,3,3),/^Mastered/);
});

test('a single-operation bank needs no operation classifier',()=>{
  const mastery=load();
  assert.match(mastery({skillWins:{0:[0,1]}},0,1),/2 of 3/);
  assert.match(mastery({skillWins:{0:[0,1,2]}},0,2),/^Mastered/);
});

test('a confirmed chapter response gets one notice without promoting another pending skill',()=>{
  const mastery=load(undefined,undefined,s=>s.complete);
  const state={skillWins:{3:[1,2,3]},complete:false};
  assert.equal(mastery(state,3,4,true),'You solved a new question without a hint.');
  state.complete=true;
  assert.equal(mastery(state,3,4,true),'Mastered · You solved a new question without a hint.');
  assert.doesNotMatch(mastery(state,3,4),/new question/);
});
