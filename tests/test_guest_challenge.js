'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const window = {};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/challenge.js'),'utf8'),{window});
const {get,options,url,parse} = window.PeerQuestion;
const base = 'https://haoni0818.github.io/cs-learning-platform/';
function bank() {
  return Array.from({length:6},(_,t)=>({skills:Array.from({length:4},(_,i)=>{
    const skill = t*4+i;
    const items = Array.from({length:{0:9,1:20,2:20,3:24,5:20,6:24,16:9}[skill]??16},(_,j)=>({
      prompt:'Question '+skill+'.'+j,hint:'First suggestion',answer:'solution',explanation:'Reason'
    }));
    return {name:'Skill '+skill,items};
  })}));
}

test('both hint choices round-trip all public skill and item positions without sender data',()=>{
  const topics = bank();
  let count = 0;
  const hints = new Set();
  for (let skill=0;skill<24;skill++) {
    const unit = topics[Math.floor(skill/4)].skills[skill%4];
    unit.items.forEach((item,index)=>{
      const other = [...options(topics,skill,index)];
      assert.deepEqual(other,unit.items.map((_,i)=>i).filter(i=>i!==index));
      for (const style of [0,1]) {
        const q = get(topics,skill,index,style);
        assert.equal(q.name,unit.name);
        assert.equal(q.item,item);
        if (style===0) assert.equal(q.hint,item.hint);
        else {
          assert.ok(q.hint && q.hint!==item.hint);
          hints.add(q.hint);
        }
        const hash = '#challenge/1/'+skill+'/'+index+'/'+style;
        assert.equal(url({...q,student:'private',note:'private',score:5}),base+hash);
        assert.deepEqual(parse(topics,hash),q);
        count++;
      }
    });
  }
  assert.equal(count,796);
  assert.equal(hints.size,31);
});

test('alternative hints match conversion direction, width and sign for appended questions',()=>{
  const topics=bank();
  const hint=(skill,index)=>get(topics,skill,index,1).hint;
  assert.match(hint(1,15),/eight bits/);
  assert.match(hint(3,15),/byte/);
  assert.match(hint(6,15),/256/);
  for(let i=16;i<20;i++){
    assert.match(hint(1,i),/12 bits/);
    assert.match(hint(2,i),/three groups/);
    assert.match(hint(3,i),/12 bits.*one denary digit/);
    assert.match(hint(3,i+4),/12 bits.*per decimal digit/);
    assert.match(hint(5,i),/12 bits/);
    assert.match(hint(6,i),/leading 0.*12-bit/);
    assert.match(hint(6,i+4),/12 bits.*leading 1.*4096/);
  }
});

test('only canonical fragments select an existing question and one of the two hints',()=>{
  const topics = bank();
  for (const hash of [null,123,{},'#challenge/2/0/0/0','#challenge/1/0/9/1','#challenge/1/16/9/0',
    '#challenge/1/23/16/0','#challenge/1/24/0/0','#challenge/1/2/1/2','#challenge/1/0/00/1',
    '#challenge/1/01/2/0','#challenge/1/-1/0/1','#challenge/1/2/2/0?x=3','#challenge/1/2/2/1/',
    '#challenge/1/2/1/0\n','#challenge/1/0/%30/0',base+'#challenge/1/0/1/1']) {
    assert.equal(parse(topics,hash),null);
  }
  for (const [skill,index,style] of [['1',1,0],[3,0,true],[null,2,1],[8,5,'1'],[8,5.1,0],
    [20,-1,0],[24,1,0],[16,9,1],[0,0,2],[0,'0?profile=private',1],[0,0,NaN],
    [1,20,0],[2,20,0],[3,24,1],[5,20,0],[6,24,1]]) {
    assert.equal(get(topics,skill,index,style),null);
    assert.equal(url({skill,index,style}),null);
  }
});

test('missing or repeated questions do not enter the peer picker',()=>{
  const topics = bank();
  const items = topics[0].skills[0].items;
  delete items[3];
  items[4] = items[0];
  items[5].hint = '';
  assert.equal(parse(topics,'#challenge/1/0/3/0'),null);
  assert.equal(parse(topics,'#challenge/1/0/5/1'),null);
  assert.deepEqual([...options(topics,0,0)],[1,2,6,7,8]);
  assert.equal(options(topics,0,3).length,0);
  assert.equal(options(topics,'homework',1).length,0);
  assert.equal(options([],0,1).length,0);
});
