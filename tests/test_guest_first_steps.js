'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const browser = {};
for (const name of ['week-one','recall','clean-profile','first-steps','goal-week']) {
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),{window:browser});
}
const {FirstSteps,GuestCards,CleanProfile,GoalWeek} = browser;
const save = state => JSON.parse(JSON.stringify(state));
const copy = state => save(CleanProfile.copy(state));
const calendar = (state,d) => save(GuestCards.calendar(state,d));
const fresh = () => copy({});
function firstCard(known) {
  const state = fresh();
  assert.ok(GuestCards.record(state,2,100,known));
  state.goalCards = calendar(state,100);
  state.guide = 'daily';
  return state;
}

test('only an empty Today profile starts the guide and existing work opens the dashboard', () => {
  for (const hash of ['','#today']) {
    assert.equal(FirstSteps.phase(fresh(),hash),'card');
    for (const work of [
      {cards:{2:false}}, {days:[99]}, {tries:{2:1}}, {reviews:{1:{stage:0}}},
      {passed:{2:true}}, {skillMisses:{1:[{index:0}]}}, {sessions:{daily:{pos:0}}},
      {homework:{draft:{answers:{}}}}, {homework:{versions:[{version:1}]}},
    ]) assert.equal(FirstSteps.phase({...fresh(),...work},hash),null);
  }
});

test('direct links bypass both steps and Skip survives a profile round trip', () => {
  for (const state of [fresh(), firstCard(false)]) {
    for (const hash of ['#homework','#practice','#flashcards','#mistakes','#notes']) {
      assert.equal(FirstSteps.phase(state,hash),null);
    }
    state.guide = 'skip';
    assert.equal(FirstSteps.phase(copy(state),'#today'),null);
  }
});

test('returning from other work dismisses even an unfinished guide', () => {
  const state = firstCard(false);
  for (const work of [
    {homework:{draft:{answers:{}}}}, {homework:{versions:[{version:1}]}},
    {sessions:{'cards-2':{ids:[20,21,22]}}}, {sessions:{'skills-1':{ids:[4,5,6,7]}}},
    {cards:{2:false,10:true}}, {tries:{8:1},passed:{8:true}},
  ]) assert.equal(FirstSteps.phase({...state,...work},'#today'),null);
});

test('both ratings unlock Daily three after refresh, preserving a paused lesson until completion', () => {
  for (const known of [false,true]) {
    const state = firstCard(known);
    for (const restored of [save(state),copy(state)]) {
      assert.equal(FirstSteps.phase(restored,'#today'),'daily');
      assert.equal(restored.cards[2],known);
      assert.deepEqual(restored.goalCards,{100:2});
      assert.deepEqual(restored.days,[]);
      restored.tries[2] = 1;
      restored.passed[2] = true;
      restored.sessions.daily = {day:100, pos:1, ids:[2,1,12], results:[true], variants:{2:1,1:0,12:10}};
      const resumed = copy(restored);
      assert.equal(resumed.sessions.daily.pos,1);
      assert.equal(FirstSteps.phase(resumed,'#today'),'daily');
      resumed.days.push(100);
      assert.equal(FirstSteps.phase(resumed,'#today'),null);
    }
  }
});

test('calendar counts actual ratings only, never undated ratings or scheduled dates', () => {
  const state = {cards:{0:false,1:true},goalCards:{99:0,100:1}};
  assert.deepEqual(calendar(state,100),{});
  assert.ok(GuestCards.record(state,2,96,true));
  assert.ok(GuestCards.record(state,3,96,false));
  assert.equal(GuestCards.entry(state,2).due,97);
  assert.deepEqual(calendar(state,98),{96:2});
  assert.equal(GoalWeek.streak(98,[],Object.keys(calendar(state,98)).map(Number)),0);
  state.goalCards = {96:3};
  assert.ok(GuestCards.record(state,3,100,true));
  assert.deepEqual(calendar(state,100),{96:3,100:3});
  assert.deepEqual(calendar(state,186),{100:3});
});

test('account import excludes arbitrary guide and card data and keeps only dated card IDs', () => {
  const state = firstCard(true);
  const marker = 'private field';
  state.profile = marker;
  state.guide = {text:marker};
  state.cardReviews[2].comment = marker;
  state.goalCards = {10:2, '099':2, 94:9, 95:'2', 96:{id:2,marker}, 97:1, 98:2, 101:2, marker};
  const clean = copy(state);
  assert.deepEqual(clean.goalCards,{98:2,100:2});
  assert.equal(clean.guide,undefined);
  assert.equal(JSON.stringify(clean).includes(marker),false);
  assert.deepEqual(copy(clean),clean);
});
