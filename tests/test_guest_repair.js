'use strict';

const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const vm=require('node:vm');
const test=require('node:test');
const root=path.join(__dirname,'..'),window={};
const build=JSON.parse(execFileSync(process.platform==='win32'?'python':'python3',[
  '-B','-c','import json; from scripts.build_vercel import coaching,bank;print(json.dumps([coaching(),bank()]))'
],{cwd:root,encoding:'utf8'}));
const [data,bank]=build;
for(const name of ['week-one','transfer','recall','follow-up','clean-profile','repair-bits','repair-media','repair']){
  const source=readFileSync(path.join(root,'deploy/vercel/'+name+'.js'),'utf8');
  vm.runInNewContext(source.replace('/*CHAPTER_ONE_COACHING*/null',()=>JSON.stringify(data)),{window});
}
const coach=window.RepairCoach, skill=id=>bank.topics[Math.floor(id/4)].skills[id%4];

test('feedback keys track the exact exercise and keep a transfer question for any other answer',()=>{
  for(const [id,rows] of data.matches.entries()){
    const unit=skill(id);
    assert.equal(window.GuestRecall.size(id),unit.items.length);
    for(const [index,keys] of rows.entries()){
      const q=unit.items[index];
      assert.equal(coach.normalise(q,q.answer),q.answer);
      assert.equal(coach.match(id,index,q.answer),undefined);
      for(const [wrong,code] of Object.entries(keys)){
        assert.equal(coach.match(id,index,coach.normalise(q,wrong)),code);
        assert.equal(coach.exercise(id,index,code).tip,data.guides[code].tip);
      }
      for(const value of ['unknown','constructor','__proto__',42,{},null,undefined]){
        assert.equal(coach.valid(id,index,value),false);
        assert.equal(coach.match(id,index,value),undefined);
        const fallback=coach.exercise(id,index,value);
        assert.equal(fallback.tip,undefined);
        assert.notEqual(fallback.prompt,q.prompt);
        assert.equal(fallback.options.length,2);
      }
    }
  }
  assert.equal(coach.exercise(24,0),undefined);
  assert.equal(coach.exercise(0,100),undefined);
  assert.equal(coach.exercise('18',12),undefined);
});

test('quick checks preserve the direction and width of each appended group',()=>{
  for(const [id,index,expected] of [[0,9,'4 KiB'],[14,16,'160 bits'],[14,20,'24 bytes'],
    [1,16,'0001 0000 0001'],[2,16,'0B5'],[3,16,'205'],
    [3,20,'0011 0000 0010'],[5,16,'1111 1111 0000'],[6,16,'258'],[6,20,'−6']]){
    const appended=index+([3,6,14].includes(id)?8:4);
    for(const start of [index,appended])for(let n=start;n<start+4;n++){
      const check=coach.exercise(id,n);
      assert.equal(check.options[check.key],expected);
      assert.ok(check.why&&check.prompt);
    }
  }
});
test('a pixel-count miss keeps the required output unit and the specific tip',()=>{
  for(const [index,unit] of [[16,'bits'],[20,'bytes'],[24,'bits'],[28,'bytes']]){
    const q=skill(14).items[index];
    const [width,height]=q.prompt.match(/\d+/g).map(Number);
    const code=coach.match(14,index,String(width*height));
    assert.equal(code,'raw_pixel_count');
    const check=coach.exercise(14,index,code);
    assert.equal(check.tip,data.guides[code].tip);
    assert.equal(check.options[check.key].split(' ').at(-1),unit);
    assert.doesNotMatch(check.prompt,/header/i);
  }
});
test('the channel and bit mistakes get different checks and the BCD collision gets neither diagnosis',()=>{
  const clip=skill(18).items[12];
  assert.equal(clip.answer,'48');
  const why=value=>coach.match(18,12,coach.normalise(clip,value));
  assert.equal(why('＋０２４.０'),'mono_only');
  assert.equal(why('384'),'audio_bits');
  assert.notEqual(coach.exercise(18,12,why('24')).prompt,coach.exercise(18,12,why('384')).prompt);
  assert.equal(why(clip.answer),undefined);
  assert.throws(()=>why('24 bits'));
  assert.equal(coach.normalise(skill(3).items[15],'0b0011 0101'),'00110101');
  assert.equal(coach.match(3,15,'00110101'),undefined);
  assert.throws(()=>coach.normalise(skill(3).items[15],'110101'));
  assert.equal(coach.normalise(skill(2).items[0],'0x0a'),'0A');
  assert.equal(coach.normalise(skill(9).items[0],'D'),'D');
  assert.equal(coach.normalise(skill(23).items[0],'025.00 %'),'25');
  assert.equal(coach.normalise(clip,'−00.0'),'0');
  assert.equal(coach.normalise(clip,'12,345'),'12345');
  assert.throws(()=>coach.normalise(clip,'12,34'));
});

test('the private record can carry a verified category, never arbitrary answers or advice',()=>{
  const {remember}=window.GuestRecall;
  const state={};
  const copy=()=>window.CleanProfile.copy(state).skillMisses[18][0];
  remember(state,18,12,false,1,'mono_only');
  const miss=state.skillMisses[18][0];
  miss.answer='24.00';miss.note='private text';
  assert.deepEqual(JSON.parse(JSON.stringify(copy())),{index:12,via:1,corrected:false,repair:'mono_only'});
  for(const forged of ['ascii_upper','private text','24.00','__proto__',{code:'mono_only'}]){
    miss.repair=forged;
    assert.equal(copy().repair,undefined);
  }
  remember(state,18,12,false,2,'audio_bits');
  remember(state,18,12,true,1);
  assert.equal(copy().repair,'audio_bits');
  assert.equal(copy().via,3);
  assert.equal(copy().corrected,true);
  remember(state,18,12,false,4);
  assert.equal(copy().repair,undefined);
  assert.equal(copy().corrected,false);
  assert.equal(state.days,undefined);
  assert.equal(state.reviews,undefined);
  assert.equal(state.homework,undefined);
});
