'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const source = file => readFileSync(__dirname+'/../deploy/vercel/'+file+'.js','utf8');
const commit = 'synthetic';
const cards = ['p3-13-01','p3-17-57'].map((id,i) =>
  ({id,topic:'Sample',front:'Which one? '+i,back:'First\nThen ✓'}));
const digests = Object.fromEntries(cards.map(c => [
  c.id, crypto.createHash('sha256').update(JSON.stringify(Object.values(c))).digest('base64')
]));
const browser = {};
vm.runInNewContext(source('paper-card-pack').replace('/*PAPER_CARD_MANIFEST*/null',
  JSON.stringify({commit,digests})), {window:browser,crypto:crypto.webcrypto,btoa,TextEncoder});
const pack = browser.PaperCardPack;

test('Paper 3 exam wording leaves the original publication and IDs intact',()=>{
  const exam=JSON.parse(readFileSync(__dirname+'/../scripts/paper_card_exam.json','utf8'));
  const manifest=JSON.parse(readFileSync(__dirname+'/../scripts/paper_card_digests.json','utf8'));
  const window={};
  vm.runInNewContext(source('paper-card-pack').replace('/*PAPER_CARD_MANIFEST*/null',
    JSON.stringify({...manifest,exam})),{window});
  const p=window.PaperCardPack;
  const original=id=>Object.freeze({id:'p3-'+id,topic:'Test',front:'Prompt',back:'Body'});
  const show=id=>p.exam(original(id));
  for(const key of Object.keys(exam)){
    const row=original(key.slice(3)),view=p.exam(row);
    assert.ok(p.ids.includes(key)&&view.source&&view.front&&view.back);
    assert.equal(view.id,row.id);
    assert.equal(row.back,'Body');
    assert.equal(row.source,undefined);
  }
  for(const [id,end] of [['13-25','ENDTYPE'],['13-34','ENDCLASS'],['13-35','ENDFUNCTION']])
    assert.equal(show(id).back,'Body\n'+end);
  assert.match(show('14-32').back,/tracker/i);
  assert.match(show('15-76').front,/NOR/);
  assert.match(show('16-20').front,/8-unit.*3-unit/);
  assert.match(show('17-38').back,/symmetric session keys/);
  const unchanged=original('13-01');
  assert.equal(p.exam(unchanged),unchanged);
});

test('A teacher imports the whole revision. The shelf can read a subset or a withdrawal.', async () => {
  const imported = await pack.load('\ufeff'+JSON.stringify({cards:cards.slice().reverse(),commit}));
  assert.equal(pack.author,'Zhao Jiachen');
  assert.ok(!JSON.stringify(imported.cards).includes(pack.author));
  assert.equal(JSON.stringify(imported.cards),JSON.stringify(cards));
  assert.ok(Object.isFrozen(imported.cards[0]));
  assert.equal((await pack.validate([cards[1]])).length,1);
  assert.equal((await pack.validate([])).length,0);
  for (const file of [{commit,cards:[cards[0]]},{commit:'other',cards},{commit,cards,note:''}])
    await assert.rejects(pack.load(JSON.stringify(file)),{code:'invalid'});
});

test('Edited answers, swapped IDs, unknown cards, duplicates and extra fields fail closed',async () => {
  const first=cards[0];
  for (const row of [{...first,back:'Changed'}, {...first,id:cards[1].id}, {...first,id:'constructor'},
    {...first,note:'local'}, {...first,topic:undefined}, null]) {
    await assert.rejects(pack.validate([row]),{code:'invalid'});
  }
  await assert.rejects(pack.validate([first,first]),{code:'invalid'});
});

test('Saved teacher decisions must match the revision and stay separate from card bodies',() => {
  const entry = {decision:'edit',note:'Private review'};
  const file = pack.exportReview(new Map([[cards[1].id,entry]]));
  assert.equal(pack.restore(file).get(cards[1].id).note,entry.note);
  assert.ok(!file.includes(cards[1].front));
  for (const invalid of [file.replace(commit,'old'), file.replace('edit','publish'),
    file.replace(cards[1].id,'unrelated'), file.replace('Private review','x'.repeat(901))])
    assert.throws(()=>pack.restore(invalid),{code:'invalid'});
});

test('G12 sync keeps only valid scheduling fields, even if a local profile supplies card text',() => {
  for (const name of ['week-one','transfer','recall','follow-up','clean-profile'])
    vm.runInNewContext(source(name),{window:browser});
  const dates = {day:20230,stage:2,due:20233};
  const input = {paperCards:{[cards[0].id]:{...dates,front:'personal text'},
    [cards[1].id]:{...dates,stage:1},other:dates}};
  const copy = () => JSON.parse(JSON.stringify(browser.CleanProfile.copy(input)));
  assert.equal(copy().paperCards,undefined);
  browser.ClassCloud = {g12:true};
  assert.deepEqual(copy().paperCards,{[cards[0].id]:dates});
  assert.deepEqual(copy().days,[]);
  assert.deepEqual(copy().cardReviews,{});
});
