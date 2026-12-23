'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const browser={};
const topics=Array.from({length:24},(_,i)=>({
  cards:Array.from({length:[4,4,3,5,4,4][i]??4},()=>({})),
  skills:Array.from({length:i<6?4:3},()=>({items:[{},{}]}))
}));
for(const name of ['networks','recall','card-plan']){
  const source=readFileSync(__dirname+'/../deploy/vercel/'+name+'.js','utf8');
  vm.runInNewContext(source.replace('/*NETWORK_TOPICS*/[]',JSON.stringify(topics.slice(6))),{window:browser});
}
const {resume,application}=browser.GoalCard;
const {record}=browser.GuestCards;
const round=ids=>({day:8,ids,cards:true,pos:0,results:[],title:'Card review'});

test('A rating in another view removes only that prompt from the paused queue',()=>{
  const cardReview={...round([0,1,2,3]),pos:1,results:[true]};
  const state={sessions:{cardReview}};
  for(const id of cardReview.ids)record(state,id,7,false);
  record(state,0,8,true);
  record(state,1,8,true);
  record(state,3,8,false);
  const before=JSON.stringify(state);
  const next=resume(state,8,topics,[2]);
  assert.deepEqual(Array.from(next.ids),[0,2]);
  assert.equal(next.ids[next.pos],2);
  assert.deepEqual(Array.from(next.results),[true]);
  assert.equal(JSON.stringify(state),before);
  record(state,2,8,true);
  assert.equal(resume(state,8,topics,[]),null);
});

test('Changing course or study day never substitutes an old queue for the visible one',()=>{
  const cardReview=round([60,61]);
  const state={chapter:2,sessions:{cardReview}};
  assert.equal(resume(state,8,topics,[60,61]),cardReview);
  assert.equal(resume(state,9,topics,[60,61]),null);
  state.chapter=3;
  assert.equal(resume(state,8,topics,[150]),null);
  state.chapter=1;
  assert.equal(resume(state,8,topics,[0]),null);
  assert.equal(state.sessions.cardReview,cardReview);
});

test('An explicit retry keeps only cards still marked Again today',()=>{
  const cardReview={...round([150,151]),title:'Review'};
  const state={chapter:3,sessions:{cardReview}};
  record(state,150,8,false);
  record(state,151,8,false);
  assert.equal(resume(state,8,topics,[]),cardReview);
  record(state,150,8,true);
  assert.deepEqual(Array.from(resume(state,8,topics,[]).ids),[151]);
  assert.equal(resume(state,9,topics,[151]),null);
  record(state,151,8,true);
  assert.equal(resume(state,8,topics,[]),null);
});

test('Apply it respects skill slots, chapter and the original prompt for feedback',()=>{
  const apply={day:8,ids:[24],cards:false,pos:0,results:[],item:1,title:'Apply it'};
  const state={chapter:2,sessions:{apply}};
  assert.equal(application(state,topics),apply);
  apply.results=[false];
  assert.equal(application(state,topics),apply);
  state.chapter=3;
  assert.equal(application(state,topics),null);
  apply.ids=[84];
  assert.equal(application(state,topics),apply);
  apply.ids=[87];
  assert.equal(application(state,topics),null);
  apply.ids=[84];
  delete apply.item;
  assert.equal(application(state,topics),null);
});
