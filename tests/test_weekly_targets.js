'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),{webcrypto}=require('node:crypto');
const root=join(__dirname,'..');
const source=name=>readFileSync(join(root,'deploy/vercel',name+'.js'),'utf8');
function load(files,crypto=webcrypto){
  const window={};
  for(const name of files)vm.runInNewContext(source(name),{window,crypto,TextEncoder},{filename:name+'.js'});
  return window;
}
const teacher=load(['weekly','weekly-examples','oop-tasks','weekly-python','weekly-bank','weekly-code-bank']);
const client=load(['weekly','oop-tasks','weekly-python','weekly-targets']);
const T=client.WeeklyTargets,B=teacher.WeeklyBank,C=teacher.WeeklyCodeBank;
const supported={
  g11:['signed1','fifo1','stack1'],
  g12:['keep1','limits1','objects1','py-bookmark','py-counter','py-constructor','py-setter','py-aggregation']
};

test('every guided lesson matches its exact returned prompt, grade and maximum independently of Daily',async()=>{
  for(const course of ['g11','g12']){
    const other=course==='g11'?'g12':'g11';
    for(const key of B.topics(course)){
      const {prompt,marks}=B.get(course,key);
      assert.equal(await T.guided(course,prompt,marks),key,key);
      assert.equal(await T.guided(course,prompt,marks+1),null,key);
      assert.equal(await T.guided(course,prompt+' ',marks),null,key);
      assert.equal(await T.guided(other,prompt,marks),null,key);
    }
  }
});
test('Python traces reuse only the prescribed public focus with the correct maximum',async()=>{
  for(const {key,prompt,marks,focus} of C.list('g12')){
    assert.equal(await T.guided('g12',prompt,marks),focus||null,key);
    assert.equal(await T.guided('g12',prompt+' ',marks),null,key);
    assert.equal(await T.guided('g12',prompt,marks-1),null,key);
    assert.equal(await T.guided('g11',prompt,marks),null,key);
  }
});
test('after the programming bank is installed all Python tasks have exact Daily targets',async()=>{
  const w=load(['weekly','oop-tasks','weekly-python','weekly-targets']);
  const p=w.WeeklyTargets;
  const traces={'py-walk':352,'py-binary':353,'py-recursive':354,'py-queue':356,'py-stack':357,
    'py-collection':360,'py-inheritance':361,'py-polymorphism':362,links1:352,search1:353,recur1:354};
  const groups={19:[352,353,354,356,357],20:[360,361,362]};
  for(const key of Object.keys(traces))assert.equal(p.supports('g12',key),false);
  w.GuestNetworks={examSkills:ch=>groups[ch],variantCount:id=>id>=352?3:4};
  for(const [key,id] of Object.entries(traces)){
    const {prompt,marks}=C.get('g12',key);
    assert.equal(await p.identify('g12',prompt),key);
    assert.equal(p.expectedMarks('g12',key),marks);
    assert.equal(await p.identify('g12',prompt+' '),null);
    assert.equal(await p.identify('g11',prompt),null);
    assert.deepEqual(JSON.parse(JSON.stringify(p.targets('g12',key))),[{id,indices:[0,1,2]}]);
  }
  for(const {prompt,marks} of C.list('g12')){
    const key=await p.identify('g12',prompt);
    assert.ok(key&&p.supports('g12',key));
    assert.equal(p.expectedMarks('g12',key),marks);
  }
  w.GuestNetworks.variantCount=()=>2;
  assert.equal(p.supports('g12','py-queue'),false);
  w.GuestNetworks={examSkills:ch=>groups[ch===19?20:19],variantCount:()=>3};
  assert.equal(p.supports('g12','py-queue'),false);
});
test('only exact, same-course presets qualify, with the published maximum and canonical Python aliases',async()=>{
  assert.equal(client.WeeklyBank,undefined);
  assert.equal(client.WeeklyCodeBank,undefined);
  for(const [course,keys] of Object.entries(supported)){
    const all=[...B.topics(course),...C.list(course).map(item=>item.key)];
    const other=course==='g11'?'g12':'g11';
    for(const key of all){
      const q=C.get(course,key),ok=keys.includes(key);
      const canonical=key==='py-bookmark'?'keep1':key==='py-counter'?'objects1':key;
      assert.equal(T.supports(course,key),ok,key);
      assert.equal(T.expectedMarks(course,key),ok?q.marks:null,key);
      assert.equal(await T.identify(course,q.prompt),ok?canonical:null,key);
      assert.equal(await T.identify(course,q.prompt+' '),null,key);
      assert.equal(await T.identify(other,q.prompt),null,key);
      assert.equal(T.targets(other,key).length,0);
      assert.equal(T.expectedMarks(other,key),null);
      assert.deepEqual(T.targets(course,key),T.targets(course,canonical));
      assert(!source('weekly-targets').includes(q.prompt));
    }
  }
  for(const key of ['__proto__','constructor','toString',null,['stack1']]){
    assert.equal(T.supports('g11',key),false);
    assert.equal(await T.identify('g11',key),null);
  }
  assert.equal(await load(['weekly-targets'],null).WeeklyTargets.identify('g11',B.get('g11','stack1').prompt),null);
});

test('each variant exists in the built Daily bank and tests the selected operation',()=>{
  const [first,advanced]=JSON.parse(execFileSync(process.platform==='win32'?'python':'python3',
    ['-B','-c','from scripts.build_vercel import bank, public_topics; import json; print(json.dumps([bank()["topics"],public_topics()]))'],
    {cwd:root,encoding:'utf8',maxBuffer:12*1024*1024}));
  const window=load(['as-hardware-bank','as-processor-bank','g11-theory','g11-algorithms','g11-extension','weekly-targets']);
  vm.runInNewContext(source('networks').replace('/*NETWORK_TOPICS*/[]',()=>JSON.stringify(advanced)),{window});
  const topics=first.concat(window.GuestNetworks.topics);
  const reserved=[B.get('g11','signed1').prompt,B.get('g11','signed1').cards];
  for(let n=0;n<18;n++)for(const late of [false,true]){
    reserved.push(B.generate('signed1',n,late).prompt);
    for(const solo of [false,true])reserved.push(teacher.WeeklyExamples.lesson('signed1',n,solo,late).prompt);
  }
  const used=new Set(reserved.join(' ').match(/\b[01]{8}\b/g));
  for(const [course,keys] of Object.entries(supported))for(const key of keys){
    const groups=window.WeeklyTargets.targets(course,key);
    assert(groups.length,key);
    const expected=T.targets(course,key);
    for(const group of expected){
      const count=window.GuestNetworks.variantCount(group.id);
      if(course==='g12'&&window.GuestNetworks.programmingOperation){
        const first=group.indices.slice();
        for(let i=4;i<count;i++)if(first.includes(i%4))group.indices.push(i);
      }
      if(count!==8)continue;
      if(key==='stack1')group.indices.push(4,5);
      if(key==='fifo1')group.indices.push(6,7);
    }
    assert.equal(JSON.stringify(groups),JSON.stringify(expected));
    for(const {id,indices} of groups){
      const topic=Math.floor(id/4);
      assert.equal(window.GuestNetworks.notesChapter(null,topic),course==='g12'?20:key==='signed1'?1:10);
      for(const index of indices){
        const {prompt,parallelOf}=topics[topic].skills[id%4].items[index];
        assert.notEqual(prompt,C.get(course,key).prompt);
        if(course==='g12'&&index>=8){
          assert.equal(parallelOf,index%4);
          assert(T.targets(course,key).some(t=>t.id===id&&t.indices.includes(parallelOf)));
          continue;
        }
        if(key==='signed1'){
          assert.match(prompt,/two.s complement/i);
          assert(!used.has(prompt.match(/\b[01]{8}\b/)[0]));
        }else if(key==='fifo1')assert.match(prompt,/queue/i);
        else if(key==='stack1')assert.match(prompt,/stack|push/i);
        else if(key==='objects1'||key==='py-counter')assert.match(prompt,index===6?/b = Box\(6\)/:/b = Lamp\(\)/);
        else if(key==='py-aggregation')assert.match(prompt,index===7?/q = p\b/:/s = r\b/);
        else if(key==='py-constructor')assert.match(prompt,index===4?/self\.__mass.*get_mass/:/getter/);
        else if(key==='limits1')assert.match(prompt,index===7?/2 < n <= 8/:/1 <= n < 5/);
        else assert.match(prompt,index===5?/set_zoom/:/setter/i);
      }
    }
  }
});

test('only a registered parallel example extends a G12 homework operation',()=>{
  const window=load(['weekly-targets']);
  const groups=key=>Array.from(window.WeeklyTargets.targets('g12',key),g=>[g.id,...g.indices]);
  const originals={
    keep1:[86,0,1,2,3],'py-bookmark':[86,0,1,2,3],'py-setter':[86,0,1,2,3],
    objects1:[84,2],'py-counter':[84,2],'py-aggregation':[84,3],
    'py-constructor':[85,0],limits1:[86,3]
  };
  window.GuestNetworks={variantCount:()=>16};
  for(const [key,row] of Object.entries(originals))assert.deepEqual(groups(key),[row]);
  window.GuestNetworks.programmingOperation=(id,i)=>{
    assert([84,85,86].includes(id));
    return i%4;
  };
  for(const [key,[id,...indices]] of Object.entries(originals)){
    assert.deepEqual(groups(key),[[id,...[0,4,8,12].flatMap(n=>indices.map(i=>i+n))]],key);
  }
  assert.deepEqual(Array.from(window.WeeklyTargets.targets('g11','signed1')[0].indices),[6,10,11,12,15]);
  window.GuestNetworks.programmingOperation=(id,i)=>id===86&&i===5?1:undefined;
  assert.deepEqual(groups('py-setter'),[[86,0,1,2,3,5]]);
  assert.deepEqual(groups('limits1'),[[86,3]]);
  window.GuestNetworks.variantCount=()=>4;
  for(const [key,row] of Object.entries(originals))assert.deepEqual(groups(key),[row]);
});

test('file calculations use the returned unit and only a complete installed practice set',async()=>{
  const window=load(['weekly','weekly-targets']);
  const planner=window.WeeklyTargets,counts={0:9,14:16};
  window.GuestRecall={size:id=>counts[id]};
  for(const [key,id,first] of [['kib1',0,9],['pixels1',14,16],['bits1',14,20]]){
    const item=B.get('g11',key);
    assert.equal(await planner.guided('g11',item.prompt,item.marks),key);
    assert.equal(await planner.identify('g11',item.prompt),null);
    counts[id]=first+3;
    assert.equal(planner.supports('g11',key),false);
    counts[id]++;
    assert.equal(await planner.identify('g11',item.prompt),key);
    assert.equal(await planner.identify('g11',item.prompt+' '),null);
    assert.equal(await planner.identify('g12',item.prompt),null);
    assert.equal(planner.expectedMarks('g11',key),item.marks);
    assert.deepEqual(JSON.parse(JSON.stringify(planner.targets('g11',key))),
      [{id,indices:[first,first+1,first+2,first+3]}]);
  }
});
test('expanded storage sets keep units separate and exclude the original worksheet value',()=>{
  const window=load(['weekly-targets']);
  const targets=key=>Array.from(window.WeeklyTargets.targets('g11',key)[0].indices);
  assert.match(B.get('g11','kib1').prompt,/7168/);
  for(const [key,id,size,base,extra] of [
    ['kib1',0,17,[9,10,11,12],[13,14,16]],
    ['pixels1',14,32,[16,17,18,19],[24,25,26,27]],
    ['bits1',14,32,[20,21,22,23],[28,29,30,31]]
  ]){
    for(const count of [size-1,size,size+1]){
      window.GuestRecall={size:n=>n===id?count:0};
      assert.deepEqual(targets(key),count===size?[...base,...extra]:base);
    }
    window.GuestRecall={size:()=>size,sameOperation:(n,source,i)=>n===id&&source===base[0]&&i!==extra[0]};
    assert.deepEqual(targets(key),[...base,...extra.slice(1)]);
  }
});
test('the expanded bank adds only traces for the assigned operation, per installed skill',()=>{
  const window=load(['weekly-targets']);
  const indices=key=>Array.from(window.WeeklyTargets.targets('g11',key),t=>[t.id,...t.indices]);
  const stack=[[232,1,3],[233,0,3],[234,0,2]],queue=[[232,0,2],[233,1,2],[234,1,3]];
  for(const count of [4,6,8,9]){
    window.GuestNetworks={variantCount:()=>count};
    assert.deepEqual(indices('stack1'),count===8?stack.map(row=>[...row,4,5]):stack);
    assert.deepEqual(indices('fifo1'),count===8?queue.map(row=>[...row,6,7]):queue);
  }
  window.GuestNetworks={variantCount:id=>id===232?8:4};
  assert.deepEqual(indices('stack1'),[[232,1,3,4,5],stack[1],stack[2]]);
  assert.deepEqual(indices('fifo1'),[[232,0,2,6,7],queue[1],queue[2]]);
});

test('no mutation of a future plan or substitution of a missing variant',()=>{
  const first=T.targets('g11','fifo1');
  first[0].indices.push(1);
  assert.equal(T.targets('g11','fifo1')[0].indices.includes(1),false);
  const window=load(['weekly-targets']);
  window.GuestNetworks={variantCount:id=>id===232?1:undefined};
  assert.equal(window.WeeklyTargets.supports('g11','stack1'),false);
  assert.equal(JSON.stringify(window.WeeklyTargets.targets('g11','fifo1')),'[{"id":232,"indices":[0]}]');
});
