'use strict';

// Match the exact published preset, never an answer, topic label or keyword.
// Values are the question maximum and an allowlist of Daily skill / variant IDs.
window.WeeklyTargets=(()=>{
  const setter=[86,0,1,2,3];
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
    ['81720c263c385bdc1ba11bc28415ef96f925853276ad05a74281ce8a9eea1f9f','signed1'],
    ['2e431932f357865a20c1ea78fe217bf4a9d70740d94350da6dcaca294c84393b','stack1'],
    ['a02e077a94c65ff4b0b19ae9f19ac3333603408a7de7ac85efc9903df93e7353','fifo1'],
    ['a07224a15418cad325fd38a0047bec3d92d7603094c28daf73812456e410b51b','limits1']
  ]);
  async function identify(course,text){
    if((course!=='g11'&&course!=='g12')||typeof text!=='string'||!text||text.length>1800)return null;
    const task=course==='g12'&&window.WeeklyPython?.match(course,text);
    if(task){
      const key=canonical('py-'+task.id);
      return supports(course,key)?key:null;
    }
    try{
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
      const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
      const key=fingerprints.get(hex);
      return supports(course,key)?key:null;
    }catch{return null;} // Digest unavailable. Keep the normal Daily plan.
  }
  return Object.freeze({supports,targets,expectedMarks,identify});
})();
