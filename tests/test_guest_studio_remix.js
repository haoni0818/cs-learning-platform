'use strict';

const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const root=path.join(__dirname,'..'),window={};
vm.runInNewContext(readFileSync(path.join(root,'deploy/vercel/studio-remix.js'),'utf8'),{window});
const {make}=window.StudioRemix;
const topics=JSON.parse(execFileSync(process.platform==='win32'?'python':'python3',[
  '-B','-c','import json; from scripts.build_vercel import bank; print(json.dumps(bank()["topics"]))'
],{cwd:root,encoding:'utf8'}));

test('both versions keep the givens and grading of every published Studio recipe',()=>{
  const originals=structuredClone(topics);
  let total=0;
  const numbers=s=>s.match(/\d+/g).sort();
  for(const [skill,unit] of topics.flatMap(t=>t.skills).entries()){
    for(const [index,q] of unit.items.entries()){
      if(index>=window.StudioRemix.size(skill))continue;
      const prompts=new Set([q.prompt]);
      for(const style of [0,1]){
        const remixed=make(topics,skill,index,style);
        assert.ok(remixed,q.prompt);
        const {prompt,hint,unit,answer,explanation}=remixed;
        assert.deepEqual([unit,answer,explanation],[q.unit,q.answer,q.explanation]);
        assert.deepEqual(numbers(prompt),numbers(q.prompt),prompt);
        if(skill===0&&index>=9){
          assert.match(prompt,/bytes.*KiB/s);
          assert.doesNotMatch(prompt,/kB/);
          assert.equal(Number(answer),Number(numbers(prompt)[0])/1024);
        }else if(skill===14&&index>=16){
          assert.match(prompt,/Ignore metadata, padding and compression/);
          assert.ok(prompt.includes('in '+unit));
          assert.doesNotMatch(prompt+hint,/header/);
          const bits=numbers(prompt).reduce((a,b)=>a*Number(b),1);
          assert.equal(Number(answer),index<20?bits:bits/8);
        }else if(index>=16){
          const bits=q.prompt.match(/[01]{4} [01]{4} [01]{4}/)?.[0];
          if(bits)assert.ok(prompt.includes(bits),prompt);
          if(skill===2)assert.match(prompt,/three (?:hexadecimal )?digits/);
          if(skill===3)assert.match(prompt,index<20?/into denary|denary reading/:/12-bit/);
          else assert.match(prompt,/12[ -]bits?/);
          assert.doesNotMatch(hint,/\b(?:byte|eight bits|8-bit|256)\b/i);
        }
        for(const text of [q.prompt,prompt]){
          if(skill>=16&&skill<=19)assert.doesNotMatch(text,/\b(?:mono|stereo|PCM)\b/i);
          if(skill===17||skill===18)assert.match(text,/\btwo channels\b/i);
          if(skill===18){
            const [ms,rate,,bits]=text.match(/\d+/g).map(Number);
            assert.equal(Number(answer),2*ms*rate*bits/8);
            assert.match(text,/both channels|in total/i);
          }
          if(skill===19)assert.match(text,/\bone channel\b/i);
        }
        if(skill===4||skill===5)assert.ok(prompt.includes(q.prompt.match(/-\d+/)[0]));
        if(skill===7)assert.deepEqual(prompt.match(/\+\d+/g),q.prompt.match(/\+\d+/g));
        if(skill===8)assert.deepEqual(prompt.match(/\b[A-Z]\b/g),q.prompt.match(/\b[A-Z]\b/g));
        if(skill===20)assert.ok(prompt.includes(q.prompt.match(/[BW]+/)[0]));
        assert.equal(prompt.includes('\n'),style===1);
        assert.equal(hint.includes('\n'),style===1);
        assert.equal(make(topics,skill,index,style).prompt,prompt);
        prompts.add(prompt);total++;
      }
      assert.equal(prompts.size,3);
    }
  }
  assert.equal(total,820);
  assert.deepEqual(topics,originals);
});

test('practice additions stay outside the published Studio recipe range',()=>{
  const scope={window:{}};
  for(const name of ['recall','studio-remix','studio-round'])
    vm.runInNewContext(readFileSync(path.join(root,'deploy/vercel/'+name+'.js'),'utf8'),scope);
  const {GuestRecall,StudioRemix,StudioRound}=scope.window;
  for(const [id,limit] of [[0,13],[1,20],[2,20],[3,24],[5,20],[6,24],[14,24]]){
    assert.ok(GuestRecall.size(id)>limit);
    assert.equal(StudioRemix.size(id),limit);
    assert.equal(StudioRemix.make(topics,id,limit,0),null);
    const rows=index=>StudioRound.items(topics,{ids:[id],results:[true],variants:{[id]:index}});
    assert.equal(rows(limit).length,0);
    assert.equal(rows(limit-1).length,1);
  }
});

test('reject invalid coordinates, missing items and changes to the original conditions',()=>{
  for(const args of [[24,0,0],[0,13,0],[14,24,1],[1,20,1],[2,20,0],[3,24,1],[5,20,0],[6,24,1],
    [4,16,1],[0,1.5,0],['0',0,1],[0,0,'1'],[0,0,2]]){
    assert.equal(make(topics,...args),null);
  }
  assert.equal(make(null,0,0,0),null);
  const changed=structuredClone(topics);
  const q=changed[0].skills[0].items[0];
  q.prompt=q.prompt.replace('KiB','MiB');
  assert.equal(make(changed,0,0,1),null);
  const bcd=changed[0].skills[3].items;
  [bcd[16],bcd[20]]=[bcd[20],bcd[16]];
  assert.equal(make(changed,3,16,1),null);
  assert.equal(make(changed,3,20,0),null);
  const pixels=changed[3].skills[2].items;
  [pixels[16],pixels[20]]=[pixels[20],pixels[16]];
  assert.equal(make(changed,14,16,1),null);
  assert.equal(make(changed,14,20,0),null);
  changed[0].skills[0].items[9].unit='kB';
  assert.equal(make(changed,0,9,1),null);
});

test('shared size questions reopen the original unit and answer in both styles',()=>{
  for(const name of ['bits','media','codes'])
    vm.runInNewContext(readFileSync(path.join(root,'deploy/vercel/studio-'+name+'.js'),'utf8'),{window});
  const codes=window.StudioCodes;
  codes.useBank(topics);
  for(const [skill,start] of [[0,9],[14,16],[14,20]]){
    for(let index=start;index<start+4;index++)for(const style of [0,1]){
      const original=topics[Math.floor(skill/4)].skills[skill%4].items[index];
      const id=['2',skill,index,style].join('/');
      const recipe=codes.url(id).split('#studio/try/')[1];
      assert.equal(recipe,id);
      const {item}=codes.parse(recipe);
      assert.equal(item.answer,original.answer);
      assert.equal(item.unit,original.unit);
      assert.equal(item.format,original.format);
      assert.notEqual(item.prompt,original.prompt);
    }
  }
});
