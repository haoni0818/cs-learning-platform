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

test('both versions keep the givens and grading of every public practice item',()=>{
  const originals=structuredClone(topics);
  let total=0;
  const numbers=s=>s.match(/\d+/g).sort();
  for(const [skill,unit] of topics.flatMap(t=>t.skills).entries()){
    for(const [index,q] of unit.items.entries()){
      const prompts=new Set([q.prompt]);
      for(const style of [0,1]){
        const remixed=make(topics,skill,index,style);
        assert.ok(remixed,q.prompt);
        const {prompt,hint,unit,answer,explanation}=remixed;
        assert.deepEqual([unit,answer,explanation],[q.unit,q.answer,q.explanation]);
        assert.deepEqual(numbers(prompt),numbers(q.prompt),prompt);
        if(index>=16){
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
  assert.equal(total,796);
  assert.deepEqual(topics,originals);
});

test('reject invalid coordinates, missing items and changes to the original conditions',()=>{
  for(const args of [[24,0,0],[0,9,0],[1,20,1],[2,20,0],[3,24,1],[5,20,0],[6,24,1],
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
});
