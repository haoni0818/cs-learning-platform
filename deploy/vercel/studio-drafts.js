'use strict';

window.StudioDrafts=(()=>{
  const {tools,valid,valueOK}=window.StudioCodes;
  const defaults=[[1,11],[7,3],[4,1],[0,0],[0,0],[0,0]];
  function draft(input){
    if(!input||typeof input!=='object'||Array.isArray(input))return null;
    const {kind,a,b,picks,step}=input;
    if(!valid(kind,a,b)||![0,1,2].includes(step)||!Array.isArray(picks)||picks.length>2)return null;
    const answer=tools[kind].make(a,b).answer;
    for(const n of picks)if(!valueOK(kind,n)||n===answer)return null;
    if(new Set(picks).size!==picks.length||step===2&&picks.length!==2)return null;
    return {kind,a,b,picks:[...picks],step};
  }

  // Preserve a separate in-progress design per topic in this tab. Drafts
  // never consume the first-login choice to copy a local profile.
  const memory=new Map();
  function drafts(profile){
    const key=kind=>'cs-studio-v1/'+profile+'/'+kind;
    function read(kind){
      let data=memory.get(key(kind));
      if(data===undefined)try{data=JSON.parse(sessionStorage.getItem(key(kind)));}catch{}
      return data?.kind===kind?draft(data):null;
    }
    function write(item){
      const value=draft(item);
      if(!value)return false;
      memory.set(key(value.kind),value);
      try{sessionStorage.setItem(key(value.kind),JSON.stringify(value));return true;}catch{return false;}
    }
    function drop(kind){
      memory.set(key(kind),null);
      try{sessionStorage.removeItem(key(kind));}catch{}
    }
    return {read,write,drop};
  }
  function fresh(kind){
    const [a,b]=defaults[kind];
    return {kind,a,b,step:0,picks:[]};
  }
  return Object.freeze({drafts,fresh});
})();
