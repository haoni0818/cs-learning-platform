'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');

function load(sameOperation,pendingCheck){
  const window={GuestRecall:{target:3,wins:(state,id)=>state.skillWins[id],sameOperation,pendingCheck}};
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
});

test('a single-operation bank needs no operation classifier',()=>{
  const mastery=load();
  assert.match(mastery({skillWins:{0:[0,1]}},0,1),/2 of 3/);
  assert.match(mastery({skillWins:{0:[0,1,2]}},0,2),/^Mastered/);
});
