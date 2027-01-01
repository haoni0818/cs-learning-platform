'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const browser = {};
for (const name of ['week-one','transfer','recall','follow-up','clean-profile']) {
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+name+'.js'),'utf8'),{window:browser});
}
const week = browser.WeekOne;
const field = week.items[0].id;
const stamp = '2026-12-22T07:00:00.000Z';
const day = Math.floor(Date.parse(stamp)/86400000);
const copy = state => JSON.parse(JSON.stringify(browser.CleanProfile.copy(state)));
const answers = Object.fromEntries(week.items.map(item => [item.id,item.answer]));
function original() {
  const versions = [
    {version:1,submitted:stamp,answers:{...answers,[field]:'3000'}},
    {version:2,submitted:'2026-12-22T07:02:00.000Z',answers:{...answers}},
  ];
  const draft = {base:2,current:field,reviewing:false,updated:stamp,answers:{...answers,[field]:'1,'}};
  const history = [{id:field,index:0,correct:false,scheduled:true}];
  const state = {
    homework:{id:week.id,versions,draft},
    days:[day],logs:{[day]:[...history,{id:1,index:2,correct:true,scheduled:false},{id:8,index:1,correct:true,scheduled:false}]},
    passed:{1:true},cardMisses:{34:true},tries:{1:1,bonus:5},recent:{1:2},
    sessions:{
      daily:{day:day+1,ids:[field,1,8],cards:false,pos:0,results:[false],title:'Daily three',scheduled:[field],
        optional:false,item:0,variants:{[field]:0},history},
      'cards-3':{day,ids:[30,31,32,33,34],cards:true,pos:2,results:[true,false],title:'Images',scheduled:[],optional:false},
      single:{day,ids:[1],cards:false,pos:0,results:[],title:'Retry',scheduled:[],optional:true,item:2,variants:{1:2}},
    },
    hwRetry:{[field]:{version:1,correct:true,day}},
  };
  browser.GuestCards.record(state,34,day,false);
  browser.GuestRecall.remember(state,1,2,false,1);
  browser.GuestRecall.record(state,1,2,day,false);
  // day is Tuesday; the homework check is due next Monday, day+6.
  assert.ok(browser.GuestFollowUp.record(state,field,0,day+6,false,true));
  return state;
}

test('past paper practice syncs only bounded score pairs and never includes answers', () => {
  const valid = {'9618_s23_33_q12':[0,10],'9618_w22_41_q2':[31,31]};
  const state = {...original(),pastScores:{...valid,
    '9618_s26_11_q1':[1,3,'private answer'],'9618_w23_12_q3':[3,2],
    '9618_s25_22_q4':[-1,6],'9618_s24_13_q1':[0,0],invalid:[2,2],
    '9618_s21_31_q2':{answer:'private answer'},'9618_s25_42_q1':[12,76],
  }};
  assert.deepEqual(copy(state).pastScores,valid);
  assert.deepEqual(copy(copy(state)).pastScores,valid);
  state.pastReviews={'9618_s23_33_q12':[1,24400],'9618_w22_41_q2':[2,24401],invalid:[1,24400]};
  assert.deepEqual(copy(copy(state)).pastReviews,{'9618_w22_41_q2':[2,24401]});
  for(const bad of [[3,1],[1,0],[4,0],[2,24401,'text'],[1,'text']]){
    state.pastReviews['9618_w22_41_q2']=bad;
    assert.equal(copy(state).pastReviews,undefined);
  }
});

test('focus keeps only bounded preset counts on at most 30 school days',()=>{
  const state=original();
  state.focusDays={owner:'discard',[day+2]:[1,2,3,'text'],[day+1]:[-1,0,2]};
  for(let n=0;n<33;n++)state.focusDays[day-n]=[0,1,2];
  const days=copy(state).focusDays;
  assert.equal(Object.keys(days).length,30);
  assert.deepEqual(days[day],[0,1,2]);
  assert.equal(days[day+1],undefined);
  assert.equal(days.owner,undefined);
  state.dailyCounts={[day]:[3,2,1],[day-1]:[2,1,1]};
  assert.deepEqual(copy(state).dailyCounts,{[day]:[3,2,1]});
  for(const counts of [[1,2,0],[3,2,3],[2,1,1,'text']]){
    state.dailyCounts[day]=counts;
    assert.equal(copy(state).dailyCounts,undefined);
  }
});

test('real card, review, follow-up, draft and unfinished sessions survive without sharing references', () => {
  const state = original();
  const expected = JSON.parse(JSON.stringify(state));
  const result = browser.CleanProfile.copy(state);
  assert.deepEqual(copy(result),expected);
  result.homework.versions[0].answers[field] = '1';
  result.sessions.daily.history[0].correct = true;
  result.followUps[field].misses.length = 0;
  assert.deepEqual(JSON.parse(JSON.stringify(state)),expected);
});

test('review evidence and a challenge miss survive a profile round trip without text', () => {
  const state = original();
  const {GuestRecall:practice,GuestFollowUp:homework} = browser;
  assert.ok(practice.record(state,1,3,day+6,true,true,false));
  assert.ok(practice.record(state,1,4,day+13,true,true,true));
  assert.ok(homework.record(state,field,1,day+13,true,true,false));
  assert.ok(homework.record(state,field,2,day+20,true,true,true));
  practice.remember(state,2,1,false,8);
  state.sessions.daily.hintUsed = state.sessions.daily.reviewed = true;
  state.logs[day][1].hintUsed = true;
  state.reviewHints = {2:{day,index:1,text:'discard'},25:{day,index:0},3:{day,index:-1}};
  const saved = copy(copy(state));
  assert.deepEqual(saved.reviewHints,{2:{day,index:1}});
  assert.equal(saved.reviews[1].due,day+14);
  for (const row of [saved.reviews[1],saved.followUps[field]]) {
    assert.equal(row.assisted,true);
    assert.equal(row.independent,1);
    assert.equal(row.stage,1);
  }
  assert.equal(saved.sessions.daily.hintUsed,true);
  assert.equal(saved.sessions.daily.reviewed,true);
  assert.equal(saved.logs[day][1].hintUsed,true);
  assert.deepEqual(saved.skillMisses[2],[{index:1,via:8,corrected:false}]);
});

test('arbitrary nested extensions, local profile codes, comments and ratings stay local', () => {
  const state = original();
  const expected = copy(state);
  const privateText = 'CS-00112233';
  for (const obj of [state,state.logs[day][0],state.sessions.daily,state.sessions.daily.history[0],
    state.followUps[field],state.followUps[field].misses[0],state.hwRetry[field],state.reviews[1],
    state.skillMisses[1][0],state.homework,state.homework.versions[0],state.homework.draft,
    state.homework.draft.answers,state.homework.versions[0].answers,state.cardReviews[34]]) {
    obj.comment = privateText;
  }
  state.profile = state.sessions.daily.title = privateText;
  state.ratings = [{stars:3,comment:privateText}];
  state.sessions[privateText] = state.sessions.daily;
  state.sessions.daily.variants[privateText] = 1;
  state.tries[privateText] = 2;
  state.days.push(privateText);
  state.logs[privateText] = state.logs[day];
  assert.deepEqual(copy(state),expected);
});

test('invalid submitted history is rejected as a unit', () => {
  for (const change of [
    w => { w.id = 'another-week'; }, w => { w.versions[1].version = 3; },
    w => { w.versions[0].submitted = '2026-02-30T00:00:00.000Z'; },
    w => { w.versions[0].answers[field] = 'any text'; }, w => { delete w.versions[1].answers[field]; },
    w => { w.versions = new Array(101).fill(w.versions[0]); }
  ]) {
    const state = original();
    change(state.homework);
    assert.throws(() => copy(state),/Invalid homework history/);
  }
});

test('unsafe draft or session cannot replace valid submissions or other progress', () => {
  const state = original();
  state.homework.draft.answers[field] = 'free text';
  state.sessions.daily.ids = ['local name',1,8];
  state.sessions.single.results = ['hidden comment'];
  const safe = copy(state);
  assert.equal(safe.homework.draft,null);
  assert.equal(safe.homework.versions.length,2);
  assert.deepEqual(Object.keys(safe.sessions),['cards-3']);
  assert.equal(safe.cards[34],false);
  assert.equal(copy({days:[],comments:['unrelated text']}).comments,undefined);
});

test('confidence tallies sync as bounded counts and corrupted tallies stay behind', () => {
  const state = {...original(), cardConfidence:{guess:[4,1], unsure:[6,3], sure:[12,9], other:[1,1]}};
  assert.deepEqual(copy(state).cardConfidence, {guess:[4,1], unsure:[6,3], sure:[12,9]});
  assert.deepEqual(copy(copy(state)).cardConfidence, {guess:[4,1], unsure:[6,3], sure:[12,9]});
  const corrupt = {...original(), cardConfidence:{sure:[2,3]}};
  assert.equal(copy(corrupt).cardConfidence, undefined);
});
