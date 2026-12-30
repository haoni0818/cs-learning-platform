'use strict';
// Anonymous browser profiles. A code labels a local folder. It is not a secret
// or an authentication token and is never part of a URL or a server request.
window.LocalProfiles=(()=>{
  const valid=code=>typeof code==='string'&&/^CS-[A-F0-9]{8}$/.test(code);
  const code=()=> 'CS-'+Array.from(crypto.getRandomValues(new Uint8Array(4)),
    n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  const select=document.querySelector('#profile');
  const warning=document.querySelector('#save-warning');
  const panel=document.querySelector('#profiles');
  const list=panel.querySelector('.profile-list');
  const body=document.querySelector('#app');
  let base,identity='',expected=null,blocked=false,firstKey,available=true;
  function index(){
    const result=JSON.parse(localStorage.getItem(base+':directory'));
    if(result===null)return null;
    if(typeof result!=='object'||Array.isArray(result))throw Error('Invalid directory');
    if(!Array.isArray(result.ids)||!result.ids.length||!result.ids.every(valid)||
      !result.ids.includes(result.current)||new Set(result.ids).size!==result.ids.length)throw Error('Invalid directory');
    return result;
  }
  function set(row){
    localStorage.setItem(base+':directory',JSON.stringify(row));
    try{sessionStorage.setItem(base+':selected',row.current);}catch{}
    load(row.current,row.ids[0]);
  }
  function load(id,first){
    identity=id;firstKey=first;
    select.textContent=id;
    select.setAttribute('aria-label','Local profile '+id+' · Switch profile');
    panel.querySelector('.active-code').textContent=id;
  }
  function storageKey(){return identity===firstKey?base:base+':'+identity;}
  function alert(text,reload=false){
    warning.replaceChildren();
    const msg=document.createElement('span');msg.textContent=text;warning.append(msg);
    if(reload){
      blocked=true;
      body.inert=true;
      document.querySelector('#clear').disabled=true;
      const b=document.createElement('button');
      b.type='button';b.textContent='Load latest';
      b.onclick=()=>location.reload();warning.append(b);
    }
    warning.hidden=false;
  }
  function open(namespace){
    base=namespace;
    try{
      let row=index();
      if(!row){
        const id=code();
        row={current:id,ids:[id]};
        set(row);
      }else{
        let previous;
        try{previous=sessionStorage.getItem(base+':selected');}catch{}
        load(row.ids.includes(previous)?previous:row.current,row.ids[0]);
      }
    }catch{
      available=false;select.disabled=true;
      select.textContent='Guest';
      alert('Browser storage unavailable. Practice is temporary. Enable local storage to submit homework.');
    }
    return available;
  }
  function read(){
    if(!available)return null;
    expected=localStorage.getItem(storageKey());
    // Class pages also have a local guest mode. Keep the unmodified bytes
    // for the stale-tab check, but restore only recognised task scores.
    if(expected && window.CleanProfile?.pythonProgress){
      try{
        const state=JSON.parse(expected);
        if(state?.pythonProgress!==undefined)return JSON.stringify(withScores(state));
      }catch{/* Corrupt bytes go back untouched; the caller alerts. */}
    }
    return expected;
  }
  function withScores(state){
    if(state?.pythonProgress===undefined||!window.CleanProfile?.pythonProgress)return state;
    return {...state,pythonProgress:window.CleanProfile.pythonProgress(state.pythonProgress)};
  }
  function conflict(){
    alert('This profile changed in another tab. Reload before editing to protect the latest work.',true);
  }
  function save(state){
    if(blocked||!available)return false;
    try{
      if(localStorage.getItem(storageKey())!==expected||!index()?.ids.includes(identity)){
        conflict();return false;
      }
      const value=JSON.stringify(withScores(state));
      localStorage.setItem(storageKey(),value);expected=value;
      warning.hidden=true;return true;
    }catch{
      alert('Changes could not be saved. Free some browser storage and retry before leaving.');
      return false;
    }
  }
  function stale(e){
    if(!available||(e.key!==null&&e.key!==storageKey()))return false;
    try{return localStorage.getItem(storageKey())!==expected;}
    catch{return true;}
  }
  function switchTo(id){
    try{
      const row=index();
      if(id===null){
        do{id=code();}while(row.ids.includes(id));
        row.ids.push(id);
      }
      if(!row.ids.includes(id))throw Error();
      row.current=id;set(row);
      window.PromptDraft?.clear();
      window.StudioDrafts?.clearWording?.();
      // A fresh document clears input, timers and previous profile state.
      body.inert=true;body.hidden=true;
      panel.close();location.reload();
    }catch{
      panel.querySelector('.profile-note').textContent='Could not switch profiles. Please try again.';
    }
  }
  select.onclick=()=>{
    try{
      list.replaceChildren();
      for(const id of index().ids){
        const b=document.createElement('button');
        b.type='button';b.textContent=id;
        if(id===identity){b.disabled=true;b.textContent+='   ·   Current';}
        else b.onclick=()=>switchTo(id);
        list.append(b);
      }
      panel.showModal();
    }catch{alert('Could not open your profiles. Check browser storage.');}
  };
  panel.querySelector('.create-profile').onclick=()=>switchTo(null);
  panel.querySelector('.close-profiles').onclick=()=>panel.close();
  function candidates(){
    if(!available)return [];
    try{
      const options=[];
      for(const id of index().ids){
        const name=id===firstKey?base:base+':'+id;
        const raw=localStorage.getItem(name);
        if(!raw)continue;
        try{
          const saved=JSON.parse(raw);
          if(window.GuestRecall?.needsBank?.(saved))continue;
          const state=window.CleanProfile.copy(saved);
          if(!state.chapterChecks&&!state.pythonProgress&&!state.marks?.length&&!state.warmupMisses&&!state.reasoning&&!state.reasoningPending&&!state.labs&&!state.studio&&!state.g12Recall&&!state.networkChecks&&!state.topicRounds&&!state.days.length&&
             !Object.keys(state.tries).length&&!Object.keys(state.cards).length&&
             !Object.keys(state.sessions).length&&!state.homework?.draft&&!state.homework?.versions?.length)continue;
          options.push({id,current:id===identity,state,unchanged:()=>localStorage.getItem(name)===raw});
        }catch{} // Inconsistent local data is never uploaded.
      }
      return options;
    }catch{return [];}
  }
  return {open,read,candidates,peek:()=>localStorage.getItem(storageKey()),save,alert,stale,conflict,get id(){return identity;}};
})();
