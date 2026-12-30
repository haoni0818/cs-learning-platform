'use strict';
// This adapter replaces LocalProfiles only in a signed-in Pages tab.
// Never write the account's working copy into a guest profile.
window.CloudProgress=(()=>{
  const api=window.ClassCloud;
  const display=(msg,warning=false)=>window.StudentLogin.status(msg,warning);
  const clean=value=>window.CleanProfile.copy(value);
  let head=null,current=null,busy=null,timer,blocked=false;
  let sending=null,checking=false,refresh,expired=false,goals,ended=false;
  let otherGoal,owner;
  const pendingKey=()=> 'cs-pending:'+new URL('./',location.href).pathname+':'+api.code;
  const encode=value=>JSON.stringify(clean(value));
  // Do not accept the revision stamp for a snapshot this bundle would
  // truncate. A later, otherwise valid compare-and-set would erase it.
  function checkBank(state){
    if(window.GuestRecall?.needsBank?.(state)){
      throw Object.assign(Error('Reload to open your saved questions.'),{code:'bank-update'});
    }
  }
  const latest=()=>head?.version||0;
  const dirty=()=>current!==null&&(sending!==null||current!==head?.payload);
  const reporting=()=>!!window.GoalSync?.pending();
  let retryCount=0,unconfirmed=false;
  // Progress and dailyStatus are separate receipts. The second can still
  // fail after the first succeeds, including while another edit is saving.
  function progressStatus(ok){
    if(ok!==undefined)unconfirmed=!ok;
    if(ended||expired||blocked||dirty())return;
    if(!reporting())display('Synced with your account');
    else if(unconfirmed)display('Progress saved. Your daily report is still pending. We’ll retry automatically while this tab stays open.',true);
    else display('Confirming your daily report…');
  }
  // The cloud layer has already revoked this tab. Hide account details
  // immediately and retain any unacknowledged snapshot for the same code.
  window.addEventListener?.('cs-session-ended',event=>{
    if(event.detail?.role!=='student'||ended)return;
    window.PromptDraft?.clear();
    ended=expired=true;
    clearTimeout(timer);current=null;
    document.body?.replaceChildren();
    window.WeeklyStudent?.stop();
    window.PaperPack?.stop();
    window.PastPapers?.stop();
    window.G12Homework?.stop?.();
    location.reload();
  });
  function basis(prior,payload){
    if(!prior||!payload||!window.GoalSync?.basis)return;
    const before=JSON.parse(prior.payload),after=JSON.parse(payload);
    if(!before?.sessions||!after?.sessions||before.homework?.versions?.length!==after.homework?.versions?.length)return;
    return window.GoalSync.basis(before,after);
  }
  function pending(payload,prior=head,flight=sending){
    // A second answer may arrive before the first write is acknowledged.
    // Remember the exact in-flight snapshot only while it differs from the
    // newest one. Both are already filtered, tab-local account data.
    const sent=flight!==null&&flight!==payload?flight:undefined;
    const record={revision:prior?.revision||0,payload,sent};
    const pair=basis(prior,payload);
    try{sessionStorage.setItem(pendingKey(),JSON.stringify({...record,pair}));}
    catch(error){
      if(!pair)throw error;
      // On a tight storage budget prefer a recoverable draft over auto-merge.
      sessionStorage.setItem(pendingKey(),JSON.stringify(record));
    }
    current=payload;
  }
  // A stale revision can advance without losing a local goal only when we
  // can identify both independent edits. The new write still uses the
  // server stamp. Never replay the earlier, incomplete in-flight payload.
  function adopt(next,proof,{opening=false,visible=false}={}){
    if(ended||expired||!owner||owner!==api.code||!current||!next?.stamp||
        !window.GoalSync?.companion||(!opening&&!otherGoal)||(!visible&&!proof))return false;
    let applied=false;
    try{
      const remote=JSON.parse(next.payload),local=JSON.parse(current);
      checkBank(remote);
      if(encode(remote)!==next.payload||next.version!==(local.homework?.versions?.length||0))return false;
      const sync=window.GoalSync;
      const incoming=visible?sync.basis(local,remote)?.slot:sync.companion(local,remote,proof);
      if(!incoming)return false;
      sync.applyOther(local,remote,incoming,proof);
      if(visible&&!sync.sameView(clean(local),remote))return false;
      const combined=visible?next.payload:encode(local);
      function accept(live,slot){
        if(applied||slot===incoming||(!opening&&(!live||!sync.sameView(clean(live),JSON.parse(current)))))return false;
        if(!visible)pending(combined,next,null);
        else current=combined;
        head=next;sending=null;
        if(live)sync.applyOther(live,remote,incoming,proof);
        applied=true;
        return true;
      }
      if(opening)accept();
      else otherGoal(accept);
    }catch{} // Keep the ordinary conflict path on any uncertainty.
    return applied;
  }
  function reconcile(next,revision,proof,flight,opening=false){
    if(!proof||!revision||!next||next.revision<=revision)return false;
    try{
      // A lost acknowledgement may be followed by a successful save of
      // the other goal. Require the exact local goal in that newer copy.
      if(flight&&next.revision>revision+1){
        const extra=basis({payload:flight},next.payload);
        if(extra&&extra.day===proof.day&&extra.slot!==proof.slot){
          if(current===flight)return adopt(next,null,{opening,visible:true});
          const later=basis({payload:flight},current);
          if(later?.slot===proof.slot)return adopt(next,later,{opening});
        }
      }
      return adopt(next,proof,{opening});
    }catch{return false;}
  }
  async function drain(){
    if(blocked||expired)throw Error('Cannot sync this tab');
    clearTimeout(timer);
    if(busy)return busy;
    busy=(async()=>{
      let retries=0;
      while(dirty()){
        const source=sending??current;
        const data=JSON.parse(source),versions=data.homework?.versions||[];
        if(versions.length<latest())throw Error('Inconsistent history');
        const receipt=versions[latest()];
        // A guest import may contain multiple versions. Each immutable receipt
        // is committed with its own matching, recoverable snapshot.
        const last=versions.length<=latest()+1;
        if(!last){
          data.homework.versions=versions.slice(0,latest()+1);
          data.homework.draft=null;
        }
        const sent=last?source:JSON.stringify(data);
        sending=sent;
        if(sent!==current)pending(current);
        const prior=head;
        display('Syncing…');
        try{
          head=await api.commit(prior,sent,receipt);
        }catch(e){
          if(e.message==='Please sign in again.')throw e;
          // A lost response may mean the write already succeeded. Resolve
          // that exact snapshot before retrying or reporting a stale device.
          const actual=await api.snapshot();
          if(actual?.payload===sent&&actual.revision===(prior?.revision||0)+1){
            head=actual;
          }else if(prior&&!receipt&&actual?.stamp!==prior.stamp&&actual?.version===prior.version&&
              retries<2&&reconcile(actual,prior.revision,basis(prior,current),sent)){
            if(dirty()){retries++;continue;}
          }else{
            if(actual?.stamp!==prior?.stamp)blocked=true;
            throw e;
          }
        }
        sending=null;
        if(current===null)return;
        goals?.flush();
        if(dirty())pending(current);
        else sessionStorage.removeItem(pendingKey());
      }
      retryCount=0;
      progressStatus();
    })();
    try{await busy;}
    catch(e){
      if(e.message==='Please sign in again.'){
        expired=true;
        document.querySelector('#app').hidden=true;
        display('Session ended. Select Retry, then sign in with the same code in this tab to sync your changes.',true);
        throw e;
      }
      if(blocked)document.querySelector('#app').inert=true;
      // A brief failed request does not necessarily fire an online event.
      // Keep the same compare-and-set revision and never retry a conflict.
      const retryable=!blocked&&!expired&&dirty()&&e.message!=='Inconsistent history'&&
        (!e.status||e.status>=500||[408,429].includes(e.status));
      if(retryable){
        const delay=[2000,8000,20000][retryCount]??60000;
        retryCount++;
        clearTimeout(timer);
        timer=setTimeout(()=>drain().catch(()=>{}),delay);
      }
      display(blocked?'New work on another device. Reload the cloud copy before editing.':
        retryable?'Progress is pending. We’ll retry automatically while this tab stays open.':
        'Not synced yet. Keep this tab open and retry.',true);
      throw e;
    }finally{busy=null;}
  }
  // Commit checked answers and rated cards right away. Keep the short
  // debounce for navigation, hints and draft edits that change no outcome.
  function answered(before,after){
    if(Object.entries(after.sessions).some(([id,round])=>
      round.results.length>(before?.sessions?.[id]?.results.length||0)))return true;
    return ['tries','cardReviews','paperCards','paperRound','g12Recall','pythonProgress','chapterChecks'].some(key=>
      JSON.stringify(after[key]??{})!==JSON.stringify(before?.[key]??{}));
  }
  function save(state){
    if(blocked||expired)return false;
    try{
      const value=encode(state);
      if(current===value)return true;
      const before=current?JSON.parse(current):null,after=JSON.parse(value);
      pending(value);
      const report=goals?.capture(before,after);
      display('Syncing…');clearTimeout(timer);
      if(report||answered(before,after)){
        retryCount=0;
        drain().catch(()=>{});
      }else{
        const immediate=(state.homework?.versions?.length||0)>latest();
        timer=setTimeout(()=>drain().catch(()=>{}),immediate?0:500);
      }
      return true;
    }catch{display('Could not save in this tab. Check browser storage.',true);return false;}
  }
  async function signOut(){
    if(ended)return;
    window.PromptDraft?.clear();
    ended=expired=true;
    try{await api.logout('student');}
    finally{location.reload();}
  }
  async function leave(){
    if(window.WeeklyStudent?.prepareLeave()===false)return;
    if(window.G12Homework?.active&&!await window.G12Homework.prepareLeave(true))return;
    if(window.G12Homework?.hasPending?.(api.code)&&
        !window.confirm('Signing out will discard unsynced G12 answers in this tab. Sign out anyway?'))return;
    if((dirty()||reporting())&&!window.confirm('This tab has unsynced changes or daily check-ins. Sign out and discard them?'))return;
    if(window.PaperPack?.prepareLeave?.()===false)return;
    clearTimeout(timer);sessionStorage.removeItem(pendingKey());current=null;
    goals?.stop();
    window.WeeklyStudent?.stop();
    window.PaperPack?.stop();
    window.G12Homework?.stop?.();
    window.G12Homework?.clearPending?.(api.code);
    return signOut();
  }
  function retry(){
    if(expired){
      // The tab already holds the pending snapshot under the account code.
      // A guest or a different signed-in student cannot load it via this UI.
      clearTimeout(timer);current=null;
      return signOut();
    }
    if(blocked){
      if(!dirty()||window.confirm('Discard unsynced changes in this tab and load the latest account copy?')){
        goals?.stop();
        sessionStorage.removeItem(pendingKey());current=null;location.reload();
      }
      return;
    }
    if(!dirty()&&reporting())return goals.flush();
    return drain();
  }
  function mount(code,login){
    window.StudentLogin.mount({code,login,logout:leave,retry,classSite:api.classSite,
      canRemember:api.canRemember===true,remembered:api.remembered===true});
  }
  async function connected(read,signOut){
    for(;;){
      try{return await read();}
      catch(error){
        // A rejected account or an invalid profile must never be treated
        // as an intermittent connection or silently converted to a guest.
        const network=error?.code==='restore-unavailable'||
          ['TypeError','AbortError','TimeoutError','NetworkError'].includes(error?.name)||
          [408,429].includes(error?.status)||error?.status>=500;
        if(ended||!network||!window.StudentLogin.retryConnection)throw error;
        if(!await window.StudentLogin.retryConnection(signOut))throw Error('Cancelled');
      }
    }
  }
  function signOutWhileOpening(){
    // A failed restore may leave the saved credentials intact without
    // exposing the account code. Signing out is always an explicit action.
    if(!api.code)return signOut();
    if(sessionStorage.getItem(pendingKey())&&
      !window.confirm('This tab has unsynced changes. Sign out and discard these changes?'))return;
    return leave();
  }
  async function refreshVisible(){
    // Recheck a clean tab once when the student returns. Never replace an
    // edit begun during the request, or a lesson still open on this device.
    if(!refresh||checking||blocked||busy||dirty()||!api.code||document.hidden||window.G12Homework?.active)return;
    const prior=head;
    checking=true;
    try{
      let next,raw;
      try{
        next=await api.snapshot();
        if(!next||next.revision<=(prior?.revision||0)||next.version<(prior?.version||0))return;
        raw=JSON.parse(next.payload);
      }catch{return;} // A failed background read must never interrupt practice.
      if(blocked||busy||dirty()||!api.code||document.hidden||head!==prior||window.G12Homework?.active)return;
      if(window.GuestRecall?.needsBank?.(raw)){
        blocked=true;
        document.querySelector('#app').inert=true;
        display('Your saved questions need a newer version. Select Retry to reload this page.',true);
        return;
      }
      if(head&&next.version===head.version&&adopt(next,null,{visible:true}))return;
      try{next={...next,payload:encode(raw)};}catch{return;}
      const previous=current;
      head=next;current=next.payload;
      try{if(current===previous||refresh())return;}
      catch{} // Fail closed if the view could not adopt this revision.
      head=prior;current=previous;
      blocked=true;
      document.querySelector('#app').inert=true;
      display('Another device has newer progress. Retry to load it before editing.',true);
    }finally{checking=false;}
  }
  async function open(local,fresh){
    const ready=window.StudentLogin.checking?.();
    let code;
    try{
      code=await connected(()=>api.restore?api.restore('student'):api.resume(),signOutWhileOpening);
      if(code)head=await connected(()=>api.snapshot(),signOutWhileOpening);
    }finally{ready?.();}
    if(!code){
      mount('',async(code,password,remember=false)=>{
        try{
          await api.studentLogin(code,password);
          if(!document.querySelector('#profiles').open)throw Error('Cancelled');
          // Only a potential local import needs an existence check now.
          // The reloaded tab always authorises its own full progress read.
          const options=sessionStorage.getItem(pendingKey())?[]:
            local.candidates().filter(o=>!api.g12||!o.state.homework);
          const [existing,reminder]=await Promise.all([
            options.length?connected(()=>api.snapshot({revisionOnly:true})):null,
            window.StudentPassword?.needed?.()
          ]);
          if(!document.querySelector('#profiles').open)throw Error('Cancelled');
          await window.StudentPassword?.offer(value=>value===password,reminder);
          password=null;
          if(!document.querySelector('#profiles').open)throw Error('Cancelled');
          if(options.length&&!existing&&!sessionStorage.getItem(pendingKey())){
            const candidates=options.map(({state,id,current})=>({
              id,current,days:state.days.length,version:state.homework?.versions?.length||0,
              attempts:Object.values(state.tries).reduce((sum,n)=>sum+n,0)+Object.keys(state.pythonProgress||{}).length+
                Object.values(state.chapterChecks||{}).reduce((n,r)=>n+r.first.results.length+(r.retry?.results.length||0),0),
              cards:Object.keys(state.cards).length,draft:!!state.homework?.draft,marks:state.marks?.length||0,
              warmups:Object.keys(state.warmupMisses||{}).length,
              labs:Object.keys(state.labs||{}).length,
              topics:Object.keys(state.topicRounds||{}).length,
              examples:Object.values(state.g12Recall||{}).reduce((sum,rows)=>sum+rows.length,0)+
                Object.keys(state.networkChecks||{}).length,
              studioCreated:state.studio?.mine?.length||0,studioPlayed:state.studio?.plays?.length||0,
              cases:Object.values(state.reasoning||{}).reduce((sum,rows)=>sum+Object.keys(rows).length,0),
              unfinished:Object.keys(state.reasoningPending||{}).length
            }));
            const id=await window.ProfileImport.choose({code,candidates});
            const chosen=id&&options.find(o=>o.id===id);
            if(id&&!chosen)throw Error('Cancelled');
            if(chosen&&!chosen.unchanged())throw Error('Profile changed. Sign in again.');
            // Only a confirmed selection crosses the boundary. If another
            // device wins the first write, the transaction refuses to replace it.
            // Visiting from a new browser alone must not close the import
            // opportunity on the device where the student actually practised.
            const start=chosen?chosen.state:fresh();
            pending(encode(api.g12?{...start,chapter:3}:start));
          }
          const keep=remember===true&&api.canRemember===true;
          const saved=await api.persist(keep);
          if(keep&&saved===false)window.alert?.('This browser could only keep you signed in for this tab.');
          location.reload();
        }catch(e){
          if(api.code)await api.logout();
          if(e.message==='Cancelled')throw Error('Sign-in cancelled. No local progress was copied.');
          throw Error(e.message.startsWith('Check your code')||e.message.startsWith('Browser storage')?e.message:'Unable to open your account. Check your connection and try again.');
        }
      });
      return local;
    }
    owner=code;
    if(head)checkBank(JSON.parse(head.payload));
    // Every snapshot written by pending() has a days array, even before
    // the first check-in. An unrelated JSON object would otherwise clean
    // to an empty profile and could replace real progress.
    function pendingProfile(raw){
      if(typeof raw!=='string')return null;
      let value;
      try{value=JSON.parse(raw);}catch{return null;}
      if(!Array.isArray(value?.days))return null;
      checkBank(value);
      try{return encode(value);}catch{return null;}
    }
    let copy=null,profile=null;
    try{copy=JSON.parse(sessionStorage.getItem(pendingKey()));}catch{}
    if(Number.isSafeInteger(copy?.revision)&&copy.revision>=0)profile=pendingProfile(copy.payload);
    // sent is optional evidence of an earlier write, never the latest draft.
    // Without a valid exact match we cannot acknowledge a changed revision.
    const replay=profile?pendingProfile(copy.sent):null;
    const same=copy?.revision===(head?.revision||0);
    let acknowledged=false;
    if(profile&&(copy.payload!==head?.payload||(same&&replay!==null))){
      current=copy.payload;
      acknowledged=head&&replay!==null&&copy.revision+1===head.revision&&copy.sent===head.payload;
      blocked=!same&&!acknowledged;
      if(same)sending=replay;
    }else{
      try{sessionStorage.removeItem(pendingKey());}catch{}
      current=head?.payload??null;
    }
    if(current!==null){
      const safe=profile??encode(JSON.parse(current));
      if(head?.payload===current)head.payload=safe;
      current=safe;
      if(acknowledged)pending(current);
      if(blocked&&copy.payload===safe&&reconcile(head,copy.revision,copy.pair,replay??safe,true)){
        blocked=false;
        if(!dirty())sessionStorage.removeItem(pendingKey());
      }
    }
    mount(code);
    goals=window.GoalSync?.start(api,pendingKey()+':goals',()=>head?JSON.parse(head.payload):null,progressStatus);
    if(!dirty()){
      progressStatus();
      goals?.flush();
    }
    else if(blocked){
      document.querySelector('#app').inert=true;
      display('Another device has newer progress. Reload the cloud copy before editing.',true);
    }
    else drain().catch(()=>{});
    window.addEventListener('online',()=>{if(dirty())drain().catch(()=>{});else goals?.flush();});
    window.addEventListener('beforeunload',e=>{if(dirty()||reporting()){e.preventDefault();e.returnValue=true;}});
    document.addEventListener('visibilitychange',()=>{
      if(dirty())drain().catch(()=>{});
      else if(reporting())goals.flush();
      else if(!document.hidden)refreshVisible();
    });
    return {id:code,cloud:true,save,read:()=>current,peek:()=>current,stale:()=>false,
      alert:local.alert,received:latest,flush:drain,onRefresh:fn=>{refresh=fn;},onOtherGoal:fn=>{otherGoal=fn;}};
  }
  return {open};
})();
