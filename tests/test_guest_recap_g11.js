'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const window={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../deploy/vercel/recap-g11.js'),'utf8'),{window});
const bank=structuredClone(window.RecapG11);
const questions=Object.fromEntries(bank.map(t=>[t.id,t.items]));
const correct=q=>q.choices[q.answer];

test('the optional Paper 2 bank has separate IDs and four new, bounded variants per topic',()=>{
  const extras=structuredClone(window.RecapExtraG11);
  const prompts=new Set(bank.flatMap(t=>t.items.map(q=>q.prompt)));
  assert.equal(extras.length,bank.length);
  for(const [i,t] of extras.entries()){
    assert.deepEqual([t.id,t.name,t.chapter],[bank[i].id+'-extra',bank[i].name,bank[i].chapter]);
    assert.equal(bank[i].items.length,4);
    assert.equal(t.items.length,4);
    assert.equal(new Set(t.items.map(q=>q.answer)).size,3);
    for(const q of t.items){
      assert.ok(!prompts.has(q.prompt));
      prompts.add(q.prompt);
      assert.equal(q.choices.length,3);
      assert.equal(new Set(q.choices).size,3);
      assert.ok(Number.isInteger(q.answer)&&correct(q));
      assert.ok(q.tip.trim()&&q.why.trim()&&q.tip!==q.why);
      if(q.code)assert.ok(q.code.split('\n').every(line=>line.length<=36),q.prompt);
    }
  }
  const answers=Object.fromEntries(extras.map(t=>[t.id,t.items.map(correct)]));
  assert.deepEqual(answers['trace-extra'],['2, 5, 9','5, 1','2','5']);
  assert.deepEqual(answers['parameters-extra'],['5, 3','4, 4','CALL Inc(Score[3])','RETURN N * 6']);
  assert.deepEqual(answers['records-extra'],['DECLARE Code : STRING','READFILE F, Stock[I].Name','OPENFILE F FOR APPEND','West']);
  assert.deepEqual(answers['testing-extra'],['9 and 10','Return the integer 5','0','"B4X"']);
  assert.deepEqual(answers['linked-extra'],['Q, R, P','Link[5] ← Head\nHead ← 5','Link[4] ← Link[1]','-1']);
  assert.deepEqual(answers['queue-extra'].slice(0,3),['M, N','0','2']);
  assert.deepEqual(answers['array-extra'],['6','2 TO 4','5','Slot[2] ← Slot[3]']);
  assert.deepEqual(answers['stack-extra'],['B','V ← S[TOS]\nTOS ← TOS - 1','TOS = 4','Map']);
});

test('G11 recap keeps stable topic order, unique stems and three distinct choices',()=>{
  assert.deepEqual(bank.map(t=>t.id),['array','stack','queue','linked','records','trace','parameters','testing']);
  assert.deepEqual(bank.map(t=>t.chapter),[10,10,10,10,10,9,11,12]);
  const prompts=new Set();
  for(const {id,name,items} of bank){
    assert(name.trim()&&items.length>=4,id);
    for(const q of items){
      for(const text of [q.prompt,q.why,q.tip,...q.choices])assert(typeof text==='string'&&text.trim(),id);
      assert.equal(prompts.has(q.prompt),false,q.prompt);
      prompts.add(q.prompt);
      assert.equal(q.choices.length,3,q.prompt);
      assert.equal(new Set(q.choices.map(s=>s.trim().toLowerCase())).size,3,q.prompt);
      assert(Number.isInteger(q.answer)&&q.answer>=0&&q.answer<3,q.prompt);
      assert.notEqual(q.tip,q.why);
      if(q.code!==undefined)assert(q.code.trim()&&q.code.split('\n').every(line=>line.length<=36),q.prompt);
    }
  }
});

test('array and record answers use declared bounds and preserve fields',()=>{
  const [second,cell,swap,shift]=questions.array;
  const [,low]=second.code.match(/ARRAY\[(\d+):/);
  assert.equal(correct(second),String(Number(low)+1));
  const [,lastColumn]=cell.code.match(/,\s*\d+:(\d+)\]/);
  assert.equal(correct(cell),'Grid[2, '+lastColumn+']');
  const key={};
  for(const statement of swap.code.split('\n')){
    const [target,value]=statement.split(' ← ');
    key[target]=key[value]??value;
  }
  assert.equal(correct(swap),[key['Key[1]'],key['Key[2]']].join(', '));
  assert.equal(correct(shift),'Slot[5] ← Slot[4]');
  assert.deepEqual(questions.records.slice(0,4).map(correct),[
    'STRING','Shelf[3].Copies ← 4','Red, 5','An array of 12 stop records'
  ]);
});

test('stack, queue and linked-list traces follow the supplied operations and links',()=>{
  const [pops,push,full,peek]=questions.stack;
  const stack=[];
  let removed;
  for(const line of pops.code.split('\n')){
    if(line==='POP')removed=stack.pop();
    else stack.push(line.split(' ')[1]);
  }
  assert.equal(correct(pops),removed);
  assert.equal(correct(push),'Increase Top, then write 9 at Top');
  assert.equal(correct(full),String(1+4));
  assert.equal(correct(peek),'Peek at the top item');
  const [front,wrap,capacity,empty]=questions.queue;
  const [initial,...events]=front.code.split('\n');
  const jobs=initial.split(': ')[1].split(', ');
  for(const event of events){
    if(event==='Remove one job')jobs.shift();
    else jobs.push(event.split(' ')[1]);
  }
  assert.equal(correct(front),jobs[0]);
  assert.equal(correct(wrap),'Slot '+(5%5+1));
  assert.equal(correct(capacity),'Removing only');
  assert.equal(correct(empty),'Report an empty queue');
  const [walk,insert,unlink,reserve]=questions.linked;
  const [head,,...rows]=walk.code.split('\n');
  const nodes={};
  for(const row of rows){
    const [i,data,link]=row.trim().split(/\s+/);
    nodes[i]={data,link};
  }
  assert.equal(correct(walk),nodes[nodes[head.split(' = ')[1]].link].data);
  assert.equal(correct(insert),'7, 5');
  assert.equal(correct(unlink),'Head ← Link[Head]');
  assert.equal(correct(reserve),'Take 6, Free becomes 3');
});

test('control flow, parameter modes and testing distinguish the intended outcomes',()=>{
  let sum=0,n=4,x=2,y=5;
  for(let i=1;i<=3;i++)if(i>=2)sum+=i;
  do{n+=2;}while(n<4);
  if(x<y)x=y;
  if(x===y)y++;
  const reads=[3,7,0,9].indexOf(0)+1;
  assert.deepEqual(questions.trace.slice(0,4).map(correct),[String(sum),String(n),[x,y].join(', '),String(reads)]);
  assert.deepEqual(questions.parameters.slice(0,4).map(correct),[
    '4','5, 2','CALL Reset(Count)','A function that returns an integer'
  ]);
  const [boundary,stub,integration,pin]=questions.testing;
  const failures=boundary.choices.filter(n=>(n>=3&&n<=12)!==(n>=3&&n<12));
  assert.deepEqual(failures,[correct(boundary)]);
  assert.equal(correct(stub),'Accept Zone and return a known fee');
  assert.equal(correct(integration),'Connect both modules and check a known duration');
  const invalidLength=pin.choices.filter(s=>/^\d+$/.test(JSON.parse(s))&&JSON.parse(s).length!==4);
  assert.deepEqual(invalidLength,[correct(pin)]);
});
