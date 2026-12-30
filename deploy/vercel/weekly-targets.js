'use strict';

// Match the exact published preset, never an answer, topic label or keyword.
// Values are the question maximum and an allowlist of Daily skill / variant IDs.
window.WeeklyTargets=(()=>{
  const setter=[86,0,1,2,3];
  // Last row: installed skill size and the new examples of this operation.
  // KiB index 15 repeats the worksheet's 7168 bytes, so it cannot provide
  // an independent transfer. The two bitmap units have separate blocks.
  const storage={
    kib1:[2,[0,9,10,11,12],[17,13,14,16]],
    pixels1:[2,[14,16,17,18,19],[32,24,25,26,27]],
    bits1:[3,[14,20,21,22,23],[32,28,29,30,31]]
  };
  // Each of these checks has a dedicated skill, so its three examples
  // can be used without borrowing a different operation in the chapter.
  // These numbers are append-only in the exam bank. Retain the original
  // maximum for written traces even when the matching Python task is /5.
  const traces={
    'py-walk':[5,352],'py-binary':[5,353],'py-recursive':[5,354],
    'py-queue':[5,356],'py-stack':[5,357],
    'py-collection':[5,360],'py-inheritance':[5,361],'py-polymorphism':[5,362],
    links1:[3,352],search1:[3,353],recur1:[3,354]
  };
  const presets={
    g11:{
      // Avoid the inputs used by the signed-number checks and worked examples.
      signed1:[2,[6,6,10,11,12,15]],
      // These three skills mix queue and stack questions. Never pool variants.
      stack1:[3,[232,1,3],[233,0,3],[234,0,2]],
      fifo1:[3,[232,0,2],[233,1,2],[234,1,3]]
    },
    g12:{
      keep1:[5,setter],
      limits1:[2,[86,3]],
      objects1:[4,[84,2]],
      'py-setter':[5,setter],
      'py-constructor':[5,[85,0]],
      'py-aggregation':[5,[84,3]]
    }
  };
  // Both older written presets also have a Python editor with identical text.
  const canonical=key=>key==='py-bookmark'?'keep1':key==='py-counter'?'objects1':key;
  function preset(course,key){
    if((course!=='g11'&&course!=='g12')||typeof key!=='string')return null;
    key=canonical(key);
    if(course==='g12'&&Object.hasOwn(traces,key)){
      const [marks,id]=traces[key],net=window.GuestNetworks;
      if(net?.variantCount?.(id)!==3||!net.examSkills?.(id<360?19:20)?.includes(id))return null;
      return [marks,[id,0,1,2]];
    }
    if(course==='g11'&&Object.hasOwn(storage,key)){
      const [marks,[id,...indices],[expanded,...extra]]=storage[key];
      const recall=window.GuestRecall,count=recall?.size?.(id);
      if(!Number.isInteger(count)||indices.some(i=>i>=count))return null;
      if(count===expanded)indices.push(...extra.filter(i=>!recall.sameOperation||recall.sameOperation(id,indices[0],i)));
      return [marks,[id,...indices]];
    }
    return Object.hasOwn(presets[course],key)?presets[course][key]:null;
  }
  function targets(course,key){
    const row=preset(course,key);
    if(!row)return [];
    const bank=window.GuestNetworks;
    return row.slice(1).map(([id,...indices])=>{
      // Chapter 1 comes from bank.json, other chapters from the installed bank.
      if(id>=24&&bank?.variantCount){
        const count=bank.variantCount(id);
        // One skill can contain different operations. Expand only those
        // explicitly assessed by this particular homework question.
        if(course==='g12'&&bank.programmingOperation){
          const allowed=new Set(indices);
          for(let i=4;i<count;i++)if(allowed.has(bank.programmingOperation(id,i)))indices.push(i);
        }
        // The eight-item ADT bank appends two stack then two queue traces.
        // Check each skill independently so an older bank keeps its own IDs.
        if(count===8&&id>=232&&id<=234){
          if(key==='stack1')indices.push(4,5);
          if(key==='fifo1')indices.push(6,7);
        }
        indices=indices.filter(i=>i<count);
      }
      return {id,indices};
    }).filter(t=>t.indices.length);
  }
  const supports=(course,key)=>targets(course,key).length>0;
  const expectedMarks=(course,key)=>preset(course,key)?.[0]??null;

  // SHA-256 of the exact UTF-8 WeeklyBank prompts. The teacher-only source is
  // checked in tests and never imported by this module.
  const fingerprints=new Map([
    ['81720c263c385bdc1ba11bc28415ef96f925853276ad05a74281ce8a9eea1f9f',['signed1',2]],
    ['e7e79f142a9f491dc3fc751a0191102d0101046e82e503365b8f46acd5e7614d',['transfer1',2]],
    ['77d3047c4788569281687fad49090de6602a14272b8a2bb1e4ab9be9e16f490a',['loop1',3]],
    ['2e431932f357865a20c1ea78fe217bf4a9d70740d94350da6dcaca294c84393b',['stack1',3]],
    ['b195151a08841836d927adaa7e53fc7672877d6b9b5349a53d01f32695d7a73c',['kib1',2]],
    ['ec14e9129b0aded343eb5dd847a0a2bdba59822f6a4602ef2cc68f5b42f219bb',['bits1',3]],
    ['5e4dc9143147c773cc84616a682d4c4925c75bc2c8abb25d5345f9f1da323f94',['pixels1',2]],
    ['a02e077a94c65ff4b0b19ae9f19ac3333603408a7de7ac85efc9903df93e7353',['fifo1',3]],
    ['3a426e8786739fcd84e470a91fb0361ceedd9c171b63cd2a796ceae841460eb6',['override1',2]],
    ['b64788ebebd5b1b927a216a2ffa8fa2befed385d1fb5db9cf2ef801e21834c36',['recur1',3]],
    ['cdff82428c35b4fa926b7a4001ed8d01ae2b6f68f82860ef73e2b12e8dd2c7e9',['search1',3]],
    ['63ae0b4cb295013678b005cfcdcd8ca1bb92fe66f7519c8f6c3bc05a7d30e9dd',['links1',3]],
    ['a5f430a38f9a0c8e82afaf6c5f3ca74664bfd86639c5efb9d360472cc34de677',['keep1',5]],
    ['a07224a15418cad325fd38a0047bec3d92d7603094c28daf73812456e410b51b',['limits1',2]],
    ['f02414d686ce5c752471d2fdb3eab3b181ae9416f631f6c527701b4ec60eb80c',['objects1',4]],
    ['c4740e4c2fd47e4206d043ce0c2085489b84e1cf192771fc70ba15c2acce2d0d',['add1',3]]
  ]);
  async function matchPrompt(text){
    if(typeof text!=='string'||!text||text.length>1800)return null;
    try{
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
      const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
      return fingerprints.get(hex)??null;
    }catch{return null;}
  }
  // A private walkthrough exists for every verified starter. Daily needs
  // a separately checked pool of short variants and keeps its own subset.
  const codeFocus=new Map([
    ['walk','links1'],['binary','search1'],['recursive','recur1'],
    ['polymorphism','override1'],['setter','keep1']
  ]);
  async function guided(course,text,marks){
    if(course==='g12'&&marks===5){
      const task=window.WeeklyPython?.match(course,text);
      const key=codeFocus.get(task?.id);
      if(key&&window.Weekly?.focusOK(course,key))return key;
    }
    const pair=await matchPrompt(text);
    return pair&&pair[1]===marks&&window.Weekly?.focusOK(course,pair[0])?pair[0]:null;
  }
  async function identify(course,text){
    if((course!=='g11'&&course!=='g12')||typeof text!=='string'||!text||text.length>1800)return null;
    const task=course==='g12'&&window.WeeklyPython?.match(course,text);
    if(task){
      const key=canonical('py-'+task.id);
      return supports(course,key)?key:null;
    }
    const key=(await matchPrompt(text))?.[0];
    return supports(course,key)?key:null;
  }
  return Object.freeze({supports,targets,expectedMarks,identify,guided});
})();
