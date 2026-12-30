'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const browser = {};
for (const file of ['week-one','transfer','recall','follow-up']) {
  vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/'+file+'.js'),'utf8'),
    {window:browser});
}
const {GuestRecall:practice,GuestFollowUp:homework,WeekOne:week} = browser;
const copy = value => JSON.parse(JSON.stringify(value));

test('a correct hinted check holds earlier passes and gives a different question tomorrow', () => {
  const s = {};
  const read = day => practice.book(s,day)[0];
  assert.ok(practice.record(s,2,1,10,false,false,false));
  assert.ok(practice.record(s,2,2,11,true,true,false));
  assert.equal(read(11).independent,1);
  assert.equal(read(11).due,18);
  // Hinted pass still retries tomorrow, holding the earlier independent pass.
  assert.ok(practice.record(s,2,3,20,true,true,true));
  assert.deepEqual(copy(read(20)),{id:2,lastItem:3,stage:1,due:21,status:'waiting',day:20,assisted:true,independent:1});
  const sameDay = copy(s);
  assert.equal(practice.record(s,2,4,20,true,true,false),false);
  assert.equal(practice.record(s,2,4,21,true,false,true),false);
  assert.equal(practice.record(s,2,4,21,true,true,'no'),false);
  assert.deepEqual(copy(s),sameDay);
  const fresh = practice.pick(s,2,21,16);
  assert.ok(![1,3].includes(fresh));
  assert.ok(practice.record(s,2,fresh,21,true,true,false));
  assert.equal(read(21).assisted,undefined);
  assert.equal(read(21).independent,2);
  assert.equal(read(21).due,25);
  assert.ok(practice.record(s,2,7,25,true,true,true));
  assert.equal(read(25).due,26);
  assert.equal(read(25).stage,2);
  assert.ok(practice.record(s,2,8,26,true,true,false));
  assert.equal(read(26).status,'kept');
  assert.equal(read(26).independent,3);
  assert.equal(practice.record(s,2,9,27,true,true,false),false);
});

test('old stages retain their dates without inventing independent passes, and a new miss resets evidence', () => {
  const s = {reviews:{4:{day:10,due:17,stage:2,lastItem:2,sourceItem:1}}};
  const read = day => practice.queue(s,day)[0];
  assert.equal(read(10).independent,undefined);
  // Legacy rows keep their stored due date; new scheduling is natural-week.
  assert.equal(read(10).due,17);
  assert.ok(practice.record(s,4,3,17,true,true,true));
  assert.equal(read(17).independent,0);
  assert.ok(practice.record(s,4,4,18,true,true,false));
  assert.equal(read(18).stage,3);
  assert.equal(read(18).independent,1);
  assert.ok(practice.record(s,4,5,19,false,false,true));
  assert.equal(read(19).stage,0);
  assert.equal(read(19).independent,0);
  assert.ok(practice.record(s,4,6,25,true,true,false));
  assert.ok(practice.record(s,4,7,32,false,true,true));
  assert.equal(read(32).due,39);
  assert.equal(read(32).independent,0);
  assert.equal(read(32).assisted,undefined);
});

function submit(state,day,wrong) {
  const versions = state.homework.versions;
  const answers = Object.fromEntries(week.items.map(q => [q.id,wrong.includes(q.id) ?
    browser.GuestTransfer.items[q.id][0].answer : q.answer]));
  const submitted = new Date(day*86400000 - 8*3600000).toISOString();
  versions.push({version:versions.length+1,submitted,answers});
}

test('both numeric and hexadecimal transfers rotate after help and preserve the original homework', () => {
  for (const {id} of week.items.slice(0,2)) {
    const s = {homework:{id:week.id,versions:[]}};
    submit(s,10,[id]);
    const before = copy(s.homework);
    const read = day => homework.rows(s,day)[0];
    assert.equal(homework.record(s,id,0,11,true,true,null),false);
    assert.ok(homework.record(s,id,0,11,true,true,false));
    assert.ok(homework.record(s,id,1,18,true,true,true));
    assert.equal(read(18).index,2);
    assert.equal(read(18).due,19);
    assert.equal(read(18).independent,1);
    assert.equal(read(18).assisted,true);
    assert.deepEqual(copy(read(18).misses),[]);
    assert.equal(homework.record(s,id,2,18,true,true,false),false);
    assert.ok(homework.record(s,id,5,18,false,false));
    assert.deepEqual(copy(read(19).misses),[{index:5,corrected:false}]);
    assert.equal(read(19).assisted,true);
    assert.equal(read(19).independent,1);
    assert.equal(read(19).due,19);
    assert.ok(homework.record(s,id,2,19,true,true,false));
    assert.equal(read(19).assisted,undefined);
    assert.equal(read(19).independent,2);
    assert.equal(read(19).due,25);
    assert.ok(homework.record(s,id,3,25,true,true,false));
    assert.equal(read(25).independent,3);
    assert.equal(read(25).status,'kept');
    assert.deepEqual(copy(s.homework),before);
  }
});

test('homework follow-ups do not carry assistance or verified passes into a new cycle', () => {
  const s = {homework:{id:week.id,versions:[]}};
  const id = week.items[0].id;
  submit(s,10,[id]);
  const read = day => homework.rows(s,day)[0];
  assert.ok(homework.record(s,id,0,11,true,true));
  assert.equal(read(11).independent,undefined);
  assert.ok(homework.record(s,id,1,18,true,true,false));
  assert.equal(read(18).independent,1);
  assert.equal(read(18).stage,2);
  assert.ok(homework.record(s,id,2,25,true,true,true));
  assert.equal(read(25).due,26);
  assert.ok(homework.record(s,id,3,26,false,true,true));
  assert.equal(read(26).independent,0);
  assert.equal(read(26).assisted,undefined);
  assert.ok(homework.record(s,id,4,32,true,true,false));
  assert.ok(homework.record(s,id,5,39,true,true,true));
  submit(s,40,[]);
  submit(s,41,[id]);
  assert.equal(read(41).due,46);
  assert.equal(read(41).stage,0);
  assert.equal(read(41).assisted,undefined);
  assert.equal(read(41).independent,undefined);
});
