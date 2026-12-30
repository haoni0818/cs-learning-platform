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
  // Private wording never joins a design, profile snapshot or share URL.
  // The tab has one bounded list. Only a digest identifies its owner and
  // editor; a declined proposal is separate from a fresh rewrite.
  const wordsKey='cs-studio-wording-v1',limit=12,openWords=[];
  let epoch=0;
  function clearWording(){
    epoch++;openWords.length=0;
    try{sessionStorage.removeItem(wordsKey);}catch{}
  }
  function endSession(){
    clearWording();
    // Legacy numeric designs use the account code as part of the key.
    // Leave local guest profiles and unrelated storage alone.
    const prefix='cs-studio-v1/account:';
    for(const key of memory.keys())if(key.startsWith(prefix))memory.delete(key);
    try{
      for(let i=sessionStorage.length-1;i>=0;i--){
        const key=sessionStorage.key(i);
        if(key?.startsWith(prefix))sessionStorage.removeItem(key);
      }
    }catch{}
  }
  const validWords=d=>typeof d?.text==='string'&&d.text.length<=360&&(d.style===0||d.style===1);
  function savedWords(){
    try{
      const rows=JSON.parse(sessionStorage.getItem(wordsKey));
      if(Array.isArray(rows))return rows.slice(-limit).filter(r=>validWords(r)&&/^[a-f0-9]{64}$/.test(r.id));
    }catch{}
    return [];
  }
  function wording(profile,{skill,index,original,prior='',revisionId}){
    if(typeof profile!=='string'||!profile||!Number.isInteger(skill)||skill<0||skill>=24||
       !Number.isInteger(index)||index<0||typeof original!=='string'||!original||
       (prior||revisionId)&&!(prior&&typeof revisionId==='string'&&/^[a-f0-9]{32}$/.test(revisionId)))return;
    const identity=JSON.stringify([profile,skill,index,original,prior,revisionId]);
    const existing=openWords.find(row=>row.identity===identity);
    if(existing)return existing.handle;
    const row={identity};
    openWords.push(row);
    if(openWords.length>limit)openWords.shift();
    const live=()=>openWords.includes(row);
    let id,value=null,touched=false,saved=false;
    function persist(){
      if(!id||!live())return false;
      const rows=savedWords().filter(r=>r.id!==id);
      const next=value?[...rows,{id,...value}].slice(-limit):rows;
      try{
        if(next.length)sessionStorage.setItem(wordsKey,JSON.stringify(next));
        else sessionStorage.removeItem(wordsKey);
        return true;
      }catch{
        // Remove the stale copy on a quota failure, retaining other questions.
        try{
          if(rows.length)sessionStorage.setItem(wordsKey,JSON.stringify(rows));
          else sessionStorage.removeItem(wordsKey);
        }catch{}
        return false;
      }
    }
    const ready=(async()=>{
      try{
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity));
        if(!live())return;
        id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      }catch{return;}
      if(touched){saved=persist();return;}
      const prior=savedWords().find(r=>r.id===id);
      if(prior){value={text:prior.text,style:prior.style};saved=true;}
    })();
    function write(text,style){
      if(!live()||!validWords({text,style}))return;
      touched=true;value={text,style};saved=persist();
      return value;
    }
    function drop(ticket){
      // A late acknowledgement must not delete a more recent edit.
      if(!live()||ticket!==value)return;
      touched=true;value=null;saved=false;persist();
    }
    row.handle={ready,write,drop,get value(){return live()?value:null;},get saved(){return live()&&saved;}};
    return row.handle;
  }
  function drafts(profile){
    const version=epoch;
    const key=kind=>'cs-studio-v1/'+profile+'/'+kind;
    function read(kind){
      if(version!==epoch)return null;
      let data=memory.get(key(kind));
      if(data===undefined)try{data=JSON.parse(sessionStorage.getItem(key(kind)));}catch{}
      return data?.kind===kind?draft(data):null;
    }
    function write(item){
      if(version!==epoch)return false;
      const value=draft(item);
      if(!value)return false;
      memory.set(key(value.kind),value);
      try{sessionStorage.setItem(key(value.kind),JSON.stringify(value));return true;}catch{return false;}
    }
    function drop(kind){
      if(version!==epoch)return;
      memory.set(key(kind),null);
      try{sessionStorage.removeItem(key(kind));}catch{}
    }
    return {read,write,drop,wording:context=>version===epoch?wording(profile,context):undefined};
  }
  function fresh(kind){
    const [a,b]=defaults[kind];
    return {kind,a,b,step:0,picks:[]};
  }
  return Object.freeze({drafts,fresh,clearWording,endSession});
})();
