'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const window={};
vm.runInNewContext(fs.readFileSync(__dirname+'/../deploy/vercel/past-review.js','utf8'),{window});
const id='9618_s24_31_q1';

test('a corrected mistake needs three spaced full marks, never an early or historic score',()=>{
  let today=20;
  const state={},book=window.PastReview.create(state,()=>today);
  const mark=(score,historical=false)=>book.record(id,score,5,null,null,()=>true,historical);
  mark(5);
  assert.equal(book.status(id),null);
  mark(2);assert.equal(book.counts().retry,1);
  mark(5);mark(5);assert.equal(book.status(id).due,21);
  today=21;assert.equal(book.counts().due,1);
  mark(5,true);assert.equal(book.counts().due,1);
  mark(5);assert.equal(book.status(id).due,24);
  today=26;mark(5);assert.equal(book.status(id).due,33);
  today=33;mark(5);assert.equal(book.counts().mastered,1);
  assert.equal(book.counts().ready,0);
  mark(0);assert.equal(book.counts().retry,1);
  mark(5);assert.equal(book.status(id).due,34);
});

test('failed persistence restores both the score and schedule, including a thrown save',()=>{
  const state={pastScores:{[id]:[5,5]},pastReviews:{[id]:[1,19]}};
  const prior=JSON.stringify(state);
  const book=window.PastReview.create(state,()=>20);
  assert.equal(book.record(id,1,5,null,null,()=>false),false);
  assert.equal(JSON.stringify(state),prior);
  assert.throws(()=>book.record(id,5,5,null,null,()=>{throw Error('offline');}));
  assert.equal(JSON.stringify(state),prior);
});

test('chapter rates include full marks and exclude unmarked, locked and duplicate tags',()=>{
  const rows=[[1,1,2],[1],[2],[3]].map((chapters,i)=>({id:i,chapters,locked:i===2,marks:4}));
  const ranked=window.PastReview.chapters(rows,new Map([[0,0],[1,4],[2,0]]));
  assert.deepEqual(JSON.parse(JSON.stringify(ranked)),[
    {chapter:2,missed:1,total:1},{chapter:1,missed:1,total:2}]);
});
