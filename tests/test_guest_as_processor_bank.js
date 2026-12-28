'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=readFileSync(path.join(__dirname,'../deploy/vercel/as-processor-bank.js'),'utf8');
function bank(){
  const window={};
  vm.runInNewContext(source,{window});
  return JSON.parse(JSON.stringify(window.ASProcessorBank));
}
const {topics,links}=bank();

test('six ordered Chapter 4 topics fit the existing card and practice slots',()=>{
  assert.deepEqual(bank(),{topics,links});
  assert.deepEqual(topics.map(t=>t.name),[
    'CPU and registers','Buses, performance and ports','Fetch and interrupts',
    'Assembly and addressing','Tracing assembly','Shifts and masks'
  ]);
  const seen=new Set(),positions=[0,0,0];
  assert.equal(links.length,6);
  for(const [index,topic] of topics.entries()){
    assert.equal(topic.cards.length,4);
    assert.equal(topic.skills.length,3);
    assert.equal(links[index].length,4);
    assert.deepEqual([...new Set(links[index])].sort(),[0,1,2]);
    for(const c of topic.cards){
      assert.ok(!seen.has(c.front)&&c.front.endsWith('?'));
      assert.ok(c.back.trim()&&c.back.length<=170,c.back);
      seen.add(c.front);
    }
    for(const skill of topic.skills){
      assert.equal(skill.items.length,4);
      assert.deepEqual([...new Set(skill.items.map(q=>q.key))].sort(),[0,1,2]);
      for(const q of skill.items){
        assert.equal(q.format,'choice');
        assert.equal(q.unit,'');
        assert.equal(q.options.length,3);
        assert.equal(new Set(q.options).size,3);
        assert.equal(q.answer,q.options[q.key]);
        assert.equal(q.tips.length,3);
        assert.equal(q.tips[q.key],null);
        assert.equal(new Set(q.tips).size,3);
        assert.ok(q.prompt.length<=160&&q.prompt.includes('?'),q.prompt);
        assert.ok(!seen.has(q.prompt));
        seen.add(q.prompt);
        for(const text of [...q.options,q.hint,q.explanation,...q.tips.filter((_,n)=>n!==q.key)]){
          assert.ok(text.trim()&&text===text.trim()&&text.length<=165,text);
        }
        positions[q.key]++;
      }
    }
  }
  assert.equal(seen.size,96);
  assert.deepEqual(positions,[24,24,24]);
  assert.doesNotMatch(JSON.stringify(topics),/[\u3400-\u9fff]|<script|https?:|@|CS-[A-Z0-9]{8}|question_id|mark_scheme/i);
});

test('direct, indirect, indexed and relative addresses have distinct, reproducible outcomes',()=>{
  const [assembly,loads,index]=topics[3].skills.map(s=>s.items);
  const memory={5:8,8:3,20:4,21:6,22:9};
  assert.equal(loads[0].answer,'5');
  assert.equal(+loads[1].answer,memory[5]);
  assert.equal(+loads[2].answer,memory[memory[5]]);
  assert.equal(loads[3].answer,'LDI 12');
  assert.equal(+index[0].answer,memory[20+2]);
  assert.equal(+index[1].answer,30+1+1);
  assert.equal(+index[2].answer,24-3);
  assert.match(index[3].answer,/Relative addressing/);
  const instructions=assembly[2].prompt.split('\n').slice(1);
  assert.equal(+assembly[2].answer,40+instructions.findIndex(line=>line.startsWith('LOOP:')));
  assert.equal(assembly[3].answer,'18');
});

// Execute the tiny examples directly from the displayed instruction lines.
// The register and memory changes are independent of the stored solutions.
function run(item,{ACC=0,memory={},input=''}={}){
  const lines=item.prompt.split('\n').slice(1),registers={ACC,IX:0};
  const labels=new Map();
  const code=lines.map((line,i)=>{
    const split=line.split(': ');
    if(split.length===2)labels.set(split[0],i);
    return split.at(-1).split(' ');
  });
  let pc=0,equal=false,output='',branch=null;
  const value=operand=>operand.startsWith('#')?Number(operand.slice(1)):memory[operand];
  let steps=0;
  while(pc<code.length){
    assert.ok(++steps<16);
    const [op,arg]=code[pc++];
    switch(op){
      case 'LDM':case 'LDD':registers.ACC=value(arg);break;
      case 'ADD':registers.ACC+=value(arg);break;
      case 'SUB':registers.ACC-=value(arg);break;
      case 'INC':registers[arg]++;break;
      case 'DEC':registers[arg]--;break;
      case 'MOV':registers[arg]=registers.ACC;break;
      case 'STO':memory[arg]=registers.ACC;break;
      case 'CMP':equal=registers.ACC===value(arg);break;
      case 'CMI':equal=registers.ACC===memory[memory[arg]];break;
      case 'JMP':case 'JPE':case 'JPN':
        if(op==='JMP'||(op==='JPE')===equal){
          branch=arg;
          pc=labels.get(arg)??code.length;
        }
        break;
      case 'IN':registers.ACC=input.charCodeAt(0);break;
      case 'OUT':output+=String.fromCharCode(registers.ACC);break;
      case 'END':pc=code.length;break;
      default:assert.fail(op);
    }
    assert.ok(Number.isInteger(registers.ACC));
  }
  return {...registers,memory,output,branch};
}

test('program traces distinguish the accumulator, index, memory, comparisons and ASCII output',()=>{
  const [ops,jump,io]=topics[4].skills.map(s=>s.items);
  assert.equal(+ops[0].answer,run(ops[0],{memory:{10:3}}).memory[11]);
  assert.equal(+ops[1].answer,run(ops[1],{memory:{8:6}}).ACC);
  const {IX,ACC}=run(ops[2]);
  assert.equal(ops[2].answer,'IX = '+IX+', ACC = '+ACC);
  assert.equal(+ops[3].answer,run(ops[3],{memory:{9:1}}).memory[9]);
  assert.equal(+jump[0].answer,run(jump[0]).ACC);
  assert.equal(+jump[1].answer,run(jump[1],{memory:{6:9}}).ACC);
  assert.equal(jump[2].answer,'The CPU jumps to '+run(jump[2],{ACC:2,memory:{7:9,9:2}}).branch+'.');
  const label=run(jump[3]).branch;
  assert.ok(jump[3].prompt.includes(label+': '+jump[3].answer));
  assert.equal(+io[0].answer,'A'.charCodeAt(0));
  assert.equal(io[1].answer,run(io[1]).output);
  assert.equal(io[2].answer,run(io[2],{input:'3'}).output);
  for(const option of io[3].options){
    const {output}=run({prompt:'\n'+option.split(' → ').join('\n')},{input:'?'});
    assert.equal(output==='XX',option===io[3].answer);
  }
});

test('short shift exercises retain their printed register width, sign and rotation semantics',()=>{
  const [logical,other]=topics[5].skills.map(s=>s.items);
  for(const q of logical.concat(other)){
    const [intro,bits,operation]=q.prompt.split('\n');
    assert.match(intro,/^A register contains the following (?:four|8)-bit/);
    assert.ok(q.options.every(o=>/^[01]+$/.test(o)&&o.length===bits.length));
    assert.equal(bits.length,intro.includes('four-bit')?4:8);
    const n=Number(operation.match(/#(\d)/)?.[1]??1);
    if(/LSL|left shift/.test(operation)){
      const suffix=operation.includes('cyclic')?bits.slice(0,n):'0'.repeat(n);
      assert.equal(q.answer,bits.slice(n)+suffix);
    }else{
      assert.match(operation,/LSR|right shift/);
      const prefix=operation.includes('cyclic')?bits.slice(-n):
        operation.includes('arithmetic')?bits[0].repeat(n):'0'.repeat(n);
      assert.equal(q.answer,prefix+bits.slice(0,-n));
    }
  }
});

test('each proposed mask is checked against every possible starting word',()=>{
  const [isolate,set,toggle,read]=topics[5].skills[2].items;
  const words=Array.from({length:16},(_,n)=>n);
  for(const q of [isolate,set])for(const instruction of q.options){
    const [,op,bits]=instruction.match(/^(AND|OR|XOR) B([01]{4})$/);
    const mask=parseInt(bits,2);
    const works=words.every(x=>(op==='AND'?x&mask:op==='OR'?x|mask:x^mask)===(q===isolate?x&4:x|2));
    assert.equal(works,instruction===q.answer);
  }
  assert.equal(parseInt(toggle.answer,2),0b1010^0b0100);
  assert.equal(parseInt(read.answer,2),0b1011&0b1000);
});
