'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const window={};
vm.runInNewContext(readFileSync(path.join(__dirname,'../deploy/vercel/recap-g12.js'),'utf8'),{window});
const topics=Array.from(window.RecapG12);
const questions=id=>topics.find(t=>t.id===id).items;
const key=q=>q.choices[q.answer];
const rows=q=>q.code.split('\n').slice(1).map(line=>line.trim().split(/\s+/));

test('G12 recap keeps the agreed order and presents a distinct short check on each card',()=>{
  assert.deepEqual(topics.map(t=>t.id),['gates','processor','scheduling','paging','translation','pathfinding','learning','floating']);
  assert.deepEqual(topics.map(t=>t.chapter),[15,15,16,16,16,18,18,13]);
  const seen=new Set();
  for(const {name,items} of topics){
    assert.ok(name&&items.length>=4);
    assert.equal(new Set(items.map(q=>q.answer)).size,3,name);
    for(const q of items){
      assert.ok(!seen.has(q.prompt),q.prompt);
      seen.add(q.prompt);
      assert.equal(q.choices.length,3);
      assert.equal(new Set(q.choices).size,3);
      assert.ok(Number.isInteger(q.answer)&&key(q));
      assert.notEqual(q.tip,q.why);
      for(const s of [q.prompt,...q.choices,q.tip,q.why,...(q.code?[q.code]:[])]){
        assert.ok(typeof s==='string'&&s.trim()&&s===s.trim());
      }
    }
  }
});

test('logic follows the supplied inputs and the edge pair in the map',()=>{
  const [sensor,switches,circuit,edge,groups]=questions('gates');
  assert.equal(key(sensor),'XOR');
  assert.equal(key(switches),'NAND');
  const [a,b,c]=circuit.code.split('\n')[0].match(/[01]/g).map(Number);
  const p=1-(a&b),q=1-(p|c);
  assert.equal(key(circuit),'P = '+p+', Q = '+q);
  const columns=edge.code.split('\n')[0].split(/\s+/).slice(1);
  for(const [height,...data] of rows(edge)){
    assert.deepEqual(data,columns.map(label=>String((1-Number(label[1]))*Number(height))));
  }
  assert.equal(key(edge),'(NOT B) AND C');
  // The left and right groups of four share the middle live column.
  assert.deepEqual(rows(groups).map(row=>row.slice(1).join('')),['1110','1110']);
  assert.equal(key(groups),'Two groups');
});

test('processor, scheduling and paging keys agree with the tables',()=>{
  const cpu=questions('processor');
  assert.equal(key(cpu[3]),'Program counter');
  const highest=cpu[4].code.split('\n').map(line=>line.split(/\s+/)).sort((a,b)=>b[1]-a[1])[0];
  assert.equal(key(cpu[4]),highest[0]+' starts');
  const [fcfs,sjf,nonPreemptive,mean]=questions('scheduling');
  const [a,b]=rows(fcfs);
  assert.equal(key(fcfs),(Number(a[1])+Number(a[2])-b[1])+' units');
  const shortest=rows(sjf).filter(row=>Number(row[1])<=3).sort((a,b)=>a[2]-b[2])[0];
  assert.equal(key(sjf),'Job '+shortest[0]);
  assert.equal(key(nonPreemptive),'P keeps the CPU');
  assert.equal(key(mean),((0+4)/2-(0+2)/2)+' unit');
  const [memory,fault,,last]=questions('paging');
  assert.equal(key(memory),'Frame '+new Map(rows(memory)).get('2')+', offset 5');
  assert.equal(key(fault),'Page fault');
  assert.equal(key(last),(Math.ceil(10/4)*4-10)+' KiB');
});

test('RPN order and search results can be reproduced from the question data',()=>{
  const translation=questions('translation');
  const stack=[];
  for(const token of key(translation[3]).split(' ')){
    if(/[xyz]/.test(token))stack.push(token);
    else{
      const right=stack.pop(),left=stack.pop();
      stack.push('('+left+token+right+')');
    }
  }
  assert.deepEqual(stack,['(x+(y*z))']);
  stack.length=0;
  for(const token of translation[4].code.split(' ')){
    if(/\d/.test(token))stack.push(Number(token));
    else{
      const right=stack.pop(),left=stack.pop();
      stack.push(token==='-'?left-right:left/right);
    }
  }
  assert.deepEqual(stack,[Number(key(translation[4]))]);
  const [astar,distance,estimate,path]=questions('pathfinding');
  const costs=rows(astar).map(([node,g,h])=>[node,Number(g)+Number(h)]);
  assert.equal(key(astar),'Node '+costs.sort((a,b)=>a[1]-b[1])[0][0]);
  assert.equal(Number(key(distance)),Math.min(8,3+2));
  const possible=estimate.choices.filter(option=>{
    const [p,q]=option.match(/\d+/g).map(Number);
    return p<=4&&q<=2;
  });
  assert.equal(possible.length,1);
  assert.equal(key(estimate),possible[0]);
  const previous=new Map(rows(path)),route=['G'];
  while(previous.has(route[0])&&route.length<=previous.size)route.unshift(previous.get(route[0]));
  assert.equal(route[0],'S');
  assert.equal(key(path),route.join(' → '));
});

test('learning scenarios and signed floating-point examples have the intended answers',()=>{
  assert.deepEqual(Array.from(questions('learning').slice(0,4),key),
    ['Supervised learning','Unsupervised clustering','Reinforcement learning','Regression']);
  const [positive,normalised,adjust,,negative]=questions('floating');
  function signed(bits){
    const digits=bits.replace('.','');
    return parseInt(digits,2)-Number(digits[0])*2**digits.length;
  }
  for(const q of [positive,negative]){
    const [m,e]=q.code.split('\n').map(line=>line.split(/\s+/)[1]);
    const value=signed(m)*2**(signed(e)-m.split('.')[1].length);
    assert.equal(Number(key(q).replace('−','-')),value);
  }
  assert.deepEqual(Array.from(normalised.choices).filter(s=>s.startsWith('1.0')),[key(normalised)]);
  assert.equal(0.25*2**3,0.5*2**Number(key(adjust)));
});

test('extra practice preserves the G12 topic mapping and offers fresh answerable checks',()=>{
  const seen=new Set(topics.flatMap(t=>t.items.map(q=>q.prompt)));
  assert.equal(window.RecapExtraG12.length,topics.length);
  for(const [i,t] of window.RecapExtraG12.entries()){
    assert.equal(t.id,topics[i].id+'-extra');
    assert.equal(t.name,topics[i].name);
    assert.equal(t.chapter,topics[i].chapter);
    assert.equal(t.items.length,4);
    assert.equal(new Set(t.items.map(q=>q.answer)).size,3);
    for(const q of t.items){
      assert.ok(!seen.has(q.prompt),q.prompt);
      seen.add(q.prompt);
      assert.ok(key(q)&&q.tip&&q.why&&q.why!==q.tip);
      assert.equal(new Set(q.choices).size,3);
    }
  }
});

test('extra K-map and signed floating-point keys follow the supplied data',()=>{
  const extra=id=>window.RecapExtraG12.find(t=>t.id===id+'-extra').items;
  const [wrap,pair]=extra('gates');
  const columns=q=>q.code.split('\n')[0].split(/\s+/).slice(1);
  for(const [, ...values] of rows(wrap)){
    assert.deepEqual(values,columns(wrap).map(ab=>ab[1]==='0'?'1':'0'));
  }
  assert.equal(key(wrap),'NOT B');
  const neighbours=[];
  for(const [c,...values] of rows(pair))columns(pair).forEach((ab,i)=>{
    const distance=[...ab+c].filter((bit,j)=>bit!=='010'[j]).length;
    if(values[i]==='1'&&distance===1)neighbours.push('AB = '+ab+', C = '+c);
  });
  assert.deepEqual(neighbours,[key(pair)]);
  const [pos,neg,adjust]=extra('floating');
  for(const q of [pos,neg]){
    const [m,e]=q.code.split('\n').map(s=>s.split(/\s+/)[1].replace('.',''));
    const signed=bits=>parseInt(bits,2)-Number(bits[0])*2**bits.length;
    assert.equal(Number(key(q).replace('−','-')),signed(m)*2**(signed(e)-m.length+1));
  }
  assert.equal(0.25*2**2,0.5*2**Number(key(adjust)));
});
