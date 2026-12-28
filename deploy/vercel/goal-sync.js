'use strict';

// A teacher sees only completion days for goals performed while signed in.
// An imported profile is a baseline, never a batch of class check-ins.
window.GoalSync=(()=>{
  const day=()=>Math.floor((Date.now()+28800000)/86400000);
  const flags=(state,d)=>Number(state?.days?.includes(d)===true)+
    (Number.isInteger(state?.goalCards?.[d])?2:0);
  let syncing=()=>false;
  function start(api,key,confirmed){
    const account=api.code;
    let stamp=day(),pending=0,busy=false,stopped=false,timer;
    syncing=()=>!stopped&&stamp===day()&&api.code===account&&!!pending;
    try{
      const old=JSON.parse(sessionStorage.getItem(key));
      if(old?.day===stamp&&[1,2,3].includes(old.flags))pending=old.flags;
      else sessionStorage.removeItem(key);
    }catch{}
    function persist(){
      try{
        if(pending)sessionStorage.setItem(key,JSON.stringify({day:stamp,flags:pending}));
        else sessionStorage.removeItem(key);
      }catch{} // A storage limit must not prevent the main progress sync.
    }
    function rollover(){
      if(day()===stamp)return;
      stamp=day();pending=0;clearTimeout(timer);persist();
    }
    // Called only for new student edits. Login, imports and remote refresh
    // bypass this hook. Never compare by card truthiness, as card 0 is valid.
    function capture(before,after){
      if(stopped||api.code!==account)return;
      rollover();
      const next=flags(after,stamp);
      if(!next)return;
      const added=next&~flags(before,stamp);
      if(added){pending|=added;persist();}
    }
    async function flush(){
      if(stopped||api.code!==account||busy||!pending)return;
      rollover();
      const d=stamp,send=pending&flags(confirmed(),d);
      if(!send)return;
      busy=true;
      clearTimeout(timer);
      let ok=false;
      try{await api.writeGoals(d,!!(send&1),!!(send&2));ok=true;}
      catch{} // A missing report must never undo a saved lesson or assignment.
      finally{busy=false;}
      if(stopped||api.code!==account)return;
      if(ok&&d===stamp){pending&=~send;persist();window.WeeklyGoal?.refresh();}
      if(pending){
        if(ok)flush();
        else timer=setTimeout(flush,60000);
      }
    }
    function stop(){
      stopped=true;clearTimeout(timer);pending=0;persist();
      if(api.code===account)window.WeeklyGoal?.forget?.();
    }
    return Object.freeze({capture,flush,stop});
  }
  return Object.freeze({start,pending:()=>syncing()});
})();
