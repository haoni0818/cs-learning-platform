'use strict';

// Only edits not yet acknowledged by the account. A pending answer never
// becomes a submission, and is never part of a guest profile or import.
window.G12Pending=(()=>{
  const week=window.G12Week;
  const key=code=>'cs-pending-draft:'+new URL('./',location.href).pathname+':'+week.id+':'+code;
  const owner=code=>!!code&&window.ClassCloud?.g12&&window.ClassCloud.code===code;
  function clear(code){
    if(!code)return;
    try{sessionStorage.removeItem(key(code));}catch{}
  }
  function checked(data){
    if(!Number.isInteger(data?.version)||data.version<1||data.version>10||
      !(data.stamp===null||typeof data.stamp==='string'&&data.stamp.length>0&&data.stamp.length<=64)||
      !data.edits||typeof data.edits!=='object'||Array.isArray(data.edits))return null;
    const edits={};
    for(const q of week.items){
      if(!Object.hasOwn(data.edits,q.id))continue;
      if(!week.safeDraft(q.id,data.edits[q.id]))return null;
      edits[q.id]=data.edits[q.id];
    }
    if(!Object.hasOwn(edits,data.last)||typeof data.last!=='string')return null;
    const copy={version:data.version,stamp:data.stamp,edits,last:data.last};
    if(typeof data.writer==='string'&&/^[a-z0-9]{1,32}$/.test(data.writer)&&
        week.items.some(q=>q.task&&Object.hasOwn(edits,q.id)))copy.writer=data.writer;
    return copy;
  }
  function read(code){
    if(!owner(code))return null;
    try{
      const raw=sessionStorage.getItem(key(code));
      if(!raw)return null;
      const copy=raw.length<=240000&&checked(JSON.parse(raw));
      if(copy)return copy;
    }catch{}
    clear(code);
    return null;
  }
  function save(code,data){
    if(!owner(code))return false;
    try{
      const copy=checked(data);
      if(!copy)return false;
      sessionStorage.setItem(key(code),JSON.stringify(copy));
      return true;
    }catch{return false;}
  }
  // Check immutable receipts as well as the current draft. A lost response
  // must never turn an acknowledged submission into a new edit.
  function compare(copy,versions,stamp,answers){
    const submitted=versions[copy.version-1]?.answers;
    const changed=week.items.filter(({id})=>Object.hasOwn(copy.edits,id)&&
      copy.edits[id]!==answers[id]&&copy.edits[id]!==submitted?.[id]);
    return {changed,stale:copy.version!==versions.length+1||copy.stamp!==stamp};
  }
  return Object.freeze({read,save,clear,compare});
})();
