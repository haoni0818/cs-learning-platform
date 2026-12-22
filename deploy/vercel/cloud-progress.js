'use strict';
// This adapter replaces LocalProfiles only in a signed-in Pages tab.
// Never write the account's working copy into a guest profile.
window.CloudProgress=(()=>{
  const api=window.ClassCloud;
  const display=(msg,warning=false)=>window.StudentLogin.status(msg,warning);
  const clean=value=>window.CleanProfile.copy(value);
  let head=null,current=null,busy=null,timer,blocked=false;
  const pendingKey=()=> 'cs-pending:'+new URL('./',location.href).pathname+':'+api.code;
  const encode=value=>JSON.stringify(clean(value));
  const latest=()=>head?.version||0;
  const dirty=()=>current!==null&&current!==head?.payload;
  function pending(payload){
    sessionStorage.setItem(pendingKey(),JSON.stringify({revision:head?.revision||0,payload}));
    current=payload;
  }
  async function drain(){
    if(blocked)throw Error('Conflict');
    clearTimeout(timer);
    if(busy)return busy;
    busy=(async()=>{
      while(dirty()){
        const data=JSON.parse(current),versions=data.homework?.versions||[];
        if(versions.length<latest())throw Error('Inconsistent history');
        const receipt=versions[latest()];
        // A guest import may contain multiple versions. Each immutable receipt
        // is committed with its own matching, recoverable snapshot.
        const last=versions.length<=latest()+1;
        if(!last){
          data.homework.versions=versions.slice(0,latest()+1);
          data.homework.draft=null;
        }
        const sent=last?current:JSON.stringify(data);
        const prior=head;
        display('Syncing…');
        try{
          head=await api.commit(prior,sent,receipt);
        }catch(e){
          // A lost response may mean the write already succeeded. Resolve
          // that exact snapshot before retrying or reporting a stale device.
          const actual=await api.snapshot();
          if(actual?.payload===sent&&actual.revision===(prior?.revision||0)+1){
            head=actual;
          }else{
            if(actual?.stamp!==prior?.stamp)blocked=true;
            throw e;
          }
        }
        if(dirty())pending(current);
        else sessionStorage.removeItem(pendingKey());
      }
      display('Synced with your account');
    })();
    try{await busy;}
    catch(e){
      if(blocked)document.querySelector('#app').inert=true;
      display(blocked?'New work on another device. Reload the cloud copy before editing.':
        'Not synced yet. Keep this tab open and retry.',true);
      throw e;
    }finally{busy=null;}
  }
  function save(state){
    if(blocked)return false;
    try{
      const value=encode(state);
      if(current===value)return true;
      pending(value);
      display('Syncing…');clearTimeout(timer);
      const immediate=(state.homework?.versions?.length||0)>latest();
      timer=setTimeout(()=>drain().catch(()=>{}),immediate?0:500);
      return true;
    }catch{display('Could not save in this tab. Check browser storage.',true);return false;}
  }
  function leave(){
    if(dirty()&&!window.confirm('This tab has unsynced changes. Sign out and discard these changes?'))return;
    clearTimeout(timer);sessionStorage.removeItem(pendingKey());current=null;
    api.logout();location.reload();
  }
  function retry(){
    if(blocked){
      if(window.confirm('Discard unsynced changes in this tab and load the latest account copy?')){
        sessionStorage.removeItem(pendingKey());current=null;location.reload();
      }
      return;
    }
    return drain();
  }
  function mount(code,login){
    window.StudentLogin.mount({code,login,logout:leave,retry});
  }
  async function open(local,fresh){
    const code=api.resume();
    if(!code){
      mount('',async(code,password)=>{
        try{
          await api.studentLogin(code,password);
          const existing=await api.snapshot();
          if(!document.querySelector('#profiles').open)throw Error('Cancelled');
          if(!existing){
            const options=local.candidates();
            const candidates=options.map(({state,id,current})=>({
              id,current,days:state.days.length,version:state.homework?.versions?.length||0,
              attempts:Object.values(state.tries).reduce((sum,n)=>sum+n,0),
              cards:Object.keys(state.cards).length,draft:!!state.homework?.draft
            }));
            const id=candidates.length?await window.ProfileImport.choose({code,candidates}):null;
            const chosen=id&&options.find(o=>o.id===id);
            if(id&&!chosen)throw Error('Cancelled');
            if(chosen&&!chosen.unchanged())throw Error('Profile changed. Sign in again.');
            // Only a confirmed selection crosses the boundary. If another
            // device wins the first write, the transaction refuses to replace it.
            // Visiting from a new browser alone must not close the import
            // opportunity on the device where the student actually practised.
            if(candidates.length)pending(encode(chosen?chosen.state:fresh()));
          }
          api.persist();
          location.reload();
        }catch(e){
          api.logout();
          if(e.message==='Cancelled')throw Error('Sign-in cancelled. No local progress was copied.');
          throw Error(e.message.startsWith('Check your code')?e.message:'Unable to open your account. Check your connection and try again.');
        }
      });
      return local;
    }
    head=await api.snapshot();
    const copy=JSON.parse(sessionStorage.getItem(pendingKey()));
    if(copy?.payload!==undefined&&copy.payload!==head?.payload){
      current=copy.payload;
      blocked=copy.revision!==(head?.revision||0);
    }else{
      sessionStorage.removeItem(pendingKey());
      current=head?.payload??null;
    }
    if(current!==null){
      const safe=encode(JSON.parse(current));
      if(head?.payload===current)head.payload=safe;
      current=safe;
    }
    mount(code);
    if(!dirty())display('Synced with your account');
    else if(blocked){
      document.querySelector('#app').inert=true;
      display('Another device has newer progress. Reload the cloud copy before editing.',true);
    }
    else drain().catch(()=>{});
    window.addEventListener('online',()=>{if(dirty())drain().catch(()=>{});});
    window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=true;}});
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&dirty())drain().catch(()=>{});
    });
    return {id:code,cloud:true,save,read:()=>current,peek:()=>current,stale:()=>false,
      alert:local.alert,received:latest,flush:drain};
  }
  return {open};
})();
