'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=readFileSync(path.join(__dirname,'../deploy/vercel/as-hardware-bank.js'),'utf8');
function load(){
  const window={};
  vm.runInNewContext(source,{window});
  return JSON.parse(JSON.stringify(window.ASHardwareBank));
}
const {topics,links}=load();

test('Chapter 3 positions, card links and four distinct short variants are stable',()=>{
  assert.deepEqual(load(),{topics,links});
  assert.deepEqual(topics.map(t=>t.name),[
    'Memory and components','Storage devices','Input and output','Monitoring and control','Logic gates','Logic circuits'
  ]);
  const prompts=new Set(),totals=[0,0,0];
  assert.equal(links.length,topics.length);
  for(const [i,t] of topics.entries()){
    assert.equal(t.cards.length,4);
    assert.equal(t.skills.length,3);
    assert.equal(links[i].length,4);
    assert.deepEqual([...new Set(links[i])].sort(),[0,1,2]);
    for(const {front,back} of t.cards){
      assert.ok(front.endsWith('?')&&front.length<=110&&back.length<=165);
      assert.ok(!prompts.has(front));
      prompts.add(front);
    }
    for(const s of t.skills){
      assert.equal(s.items.length,4);
      assert.deepEqual([...new Set(s.items.map(q=>q.key))].sort(),[0,1,2]);
      for(const q of s.items){
        assert.ok(!prompts.has(q.prompt));
        prompts.add(q.prompt);
        assert.equal(q.format,'choice');
        assert.equal(q.unit,'');
        assert.equal(q.options.length,3);
        assert.equal(new Set(q.options).size,3);
        assert.equal(q.options[q.key],q.answer);
        assert.equal(q.tips.length,3);
        assert.equal(q.tips[q.key],null);
        assert.equal(new Set(q.tips).size,3);
        assert.ok(q.prompt.length<=160&&q.prompt.endsWith('?'),q.prompt);
        assert.ok(q.hint.length<=100&&q.explanation.length<=165);
        for(const text of [...q.options,q.hint,q.explanation,...q.tips.filter((_,n)=>n!==q.key)]){
          assert.ok(text.trim()&&text===text.trim());
        }
        totals[q.key]++;
      }
    }
  }
  assert.equal(prompts.size,96);
  assert.deepEqual(totals,[24,24,24]);
  assert.doesNotMatch(JSON.stringify(topics),/[\u3400-\u9fff]|<script|https?:|@|CS-[A-Z0-9]{8}|question_id|mark_scheme/i);
});

test('memory, secondary storage, peripheral operation, embedded systems and feedback are represented',()=>{
  const text=JSON.stringify(topics.slice(0,4));
  for(const concept of ['buffer','secondary storage','SRAM','DRAM','PROM','EPROM','EEPROM',
    'magnetic','flash','optical','laser printer','3D printer','microphone','loudspeaker',
    'touchscreen','virtual reality','embedded system','monitoring','feedback','actuator',
    'temperature','pressure sensor','infra-red','sound sensor']){
    assert.match(text,new RegExp('\\b'+concept+'\\b','i'),concept);
  }
});

const pairs=[[0,0],[0,1],[1,0],[1,1]];
const column=fn=>pairs.map(([a,b])=>Number(fn(a,b))).join(' ');
const ops={
  NOT:a=>1-a,
  AND:(a,b)=>a&&b,
  OR:(a,b)=>a||b,
  NAND:(a,b)=>!(a&&b),
  NOR:(a,b)=>!(a||b),
  XOR:(a,b)=>a!==b,
};
test('the truth-table stems state row order and the answers follow all four input pairs',()=>{
  const [,invert,xor]=topics[4].skills;
  const match=topics[5].skills[2];
  const tables=[invert.items[0],invert.items[1],xor.items[0],...match.items];
  for(const item of tables)assert.match(item.prompt,/AB = 00, 01, 10, 11 in that order/);
  assert.equal(invert.items[0].answer,column(ops.NAND));
  assert.equal(invert.items[1].answer,column(ops.NOR));
  assert.equal(xor.items[0].answer,column(ops.XOR));
  const [single,wire,expr,equal]=match.items;
  assert.equal(single.answer,'(NOT A) AND B');
  assert.ok(single.prompt.includes(column((a,b)=>!a&&b).replaceAll(' ', ', ')));
  assert.equal(wire.answer,'Invert B, then OR the result with A.');
  assert.ok(wire.prompt.includes(column((a,b)=>a||!b).replaceAll(' ', ', ')));
  assert.equal(expr.answer,column((a,b)=>(a||b)&&!a));
  assert.equal(equal.answer,column((a,b)=>a===b));
  assert.deepEqual(pairs.filter(([a,b])=>Number(ops.XOR(a,b))!==ops.OR(a,b)),[[1,1]]);
  assert.equal(xor.items[2].answer,'Set both inputs to 1.');
});

test('each intermediate and final output can be recomputed from only the visible gate descriptions',()=>{
  for(const q of topics[5].skills[0].items){
    const inputs=Object.fromEntries([...q.prompt.matchAll(/([ABC]) = ([01])/g)].map(m=>[m[1],Number(m[2])]));
    const [,first,last]=q.prompt.match(/P = ([A-Z ]+), then X = ([A-Z ]+)\./);
    function value(wire){
      const args=wire.split(' ');
      const gate=args.length===2?args[0]:args[1];
      const signals=(args.length===2?[args[1]]:[args[0],args[2]]).map(label=>inputs[label]);
      assert.ok(signals.every(bit=>bit===0||bit===1));
      return Number(ops[gate](...signals));
    }
    inputs.P=value(first);
    assert.equal(q.answer,'P = '+inputs.P+', X = '+value(last));
  }
});
