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
  assert.equal(read(11).due,14);
  assert.ok(practice.record(s,2,3,16,true,true,true));
  assert.deepEqual(copy(read(16)),{id:2,lastItem:3,stage:1,due:17,status:'waiting',day:16,assisted:true,independent:1});
  const sameDay = copy(s);
  assert.equal(practice.record(s,2,4,16,true,true,false),false);
  assert.equal(practice.record(s,2,4,17,true,false,true),false);
  assert.equal(practice.record(s,2,4,17,true,true,'no'),false);
  assert.deepEqual(copy(s),sameDay);
  const fresh = practice.pick(s,2,17,16);
  assert.ok(![1,3].includes(fresh));
  assert.ok(practice.record(s,2,fresh,17,true,true,false));
  assert.equal(read(17).assisted,undefined);
  assert.equal(read(17).independent,2);
  assert.equal(read(17).due,24);
  assert.ok(practice.record(s,2,7,24,true,true,true));
  assert.equal(read(24).due,25);
  assert.equal(read(24).stage,2);
  assert.ok(practice.record(s,2,8,25,true,true,false));
  assert.equal(read(25).status,'kept');
  assert.equal(read(25).independent,3);
  assert.equal(practice.record(s,2,9,26,true,true,false),false);
});

test('old stages retain their dates without inventing independent passes, and a new miss resets evidence', () => {
  const s = {reviews:{4:{day:10,due:17,stage:2,lastItem:2,sourceItem:1}}};
  const read = day => practice.queue(s,day)[0];
  assert.equal(read(16).independent,undefined);
  assert.ok(practice.record(s,4,3,17,true,true,true));
  assert.equal(read(17).independent,0);
  assert.ok(practice.record(s,4,4,18,true,true,false));
  assert.equal(read(18).stage,3);
  assert.equal(read(18).independent,1);
  assert.ok(practice.record(s,4,5,19,false,false,true));
  assert.equal(read(19).stage,0);
  assert.equal(read(19).independent,0);
  assert.ok(practice.record(s,4,6,20,true,true,false));
  assert.ok(practice.record(s,4,7,23,false,true,true));
  assert.equal(read(23).due,24);
  assert.equal(read(23).independent,0);
  assert.equal(read(23).assisted,undefined);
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
    assert.ok(homework.record(s,id,1,14,true,true,true));
    assert.equal(read(14).index,2);
    assert.equal(read(14).due,15);
    assert.equal(read(14).independent,1);
    assert.equal(read(14).assisted,true);
    assert.deepEqual(copy(read(14).misses),[]);
    assert.equal(homework.record(s,id,2,14,true,true,false),false);
    assert.ok(homework.record(s,id,5,14,false,false));
    assert.deepEqual(copy(read(15).misses),[{index:5,corrected:false}]);
    assert.equal(read(15).assisted,true);
    assert.equal(read(15).independent,1);
    assert.equal(read(15).due,15);
    assert.ok(homework.record(s,id,2,15,true,true,false));
    assert.equal(read(15).assisted,undefined);
    assert.equal(read(15).independent,2);
    assert.equal(read(15).due,22);
    assert.ok(homework.record(s,id,3,22,true,true,false));
    assert.equal(read(22).independent,3);
    assert.equal(read(22).status,'kept');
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
  assert.ok(homework.record(s,id,1,14,true,true,false));
  assert.equal(read(14).independent,1);
  assert.equal(read(14).stage,2);
  assert.ok(homework.record(s,id,2,21,true,true,true));
  assert.equal(read(21).due,22);
  assert.ok(homework.record(s,id,3,22,false,true,true));
  assert.equal(read(22).independent,0);
  assert.equal(read(22).assisted,undefined);
  assert.ok(homework.record(s,id,4,23,true,true,false));
  assert.ok(homework.record(s,id,5,26,true,true,true));
  submit(s,26,[]);
  submit(s,27,[id]);
  assert.equal(read(27).due,28);
  assert.equal(read(27).stage,0);
  assert.equal(read(27).assisted,undefined);
  assert.equal(read(27).independent,undefined);
});
