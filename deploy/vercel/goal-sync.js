'use strict';

// Only new signed-in work can produce a daily count or completion day.
// Imported profiles and optional decks never backfill a class check-in.
window.GoalSync=(()=>{
  const day=()=>Math.floor((Date.now()+28800000)/86400000);
  const flags=(state,d)=>Number(state?.days?.includes(d)===true)+
    (Number.isInteger(state?.goalCards?.[d])?2:0);
  const validStep=s=>Number.isInteger(s?.answered)&&Number.isInteger(s.total)&&
    s.answered>0&&s.answered<s.total&&s.total<=3;
  function stepOf(state,d){
    const round=state?.sessions?.daily;
    if(!round||round.day!==d||round.optional||round.cards||state.days?.includes(d))return;
    const step={answered:round.results?.length,total:round.ids?.length};
    if(validStep(step))return step;
  }
  const retryDelay=n=>[2000,8000,20000][n-1]??60000;
  let syncing=()=>false;
  function start(api,key,confirmed,updated=()=>{}){
    const account=api.code;
    let stamp=day(),pending=0,busy=false,stopped=false,timer,failures=0;
    let step,stepBusy=false,stepTimer,stepFailures=0;
    const active=()=>!stopped&&api.code===account;
    syncing=()=>active()&&stamp===day()&&!!(pending||step);
    try{
      const old=JSON.parse(sessionStorage.getItem(key));
      if(old?.day===stamp){
        if([1,2,3].includes(old.flags))pending=old.flags;
        if(api.writeSteps&&!(pending&1)&&validStep(old.step))step=old.step;
      }
      if(!pending&&!step)sessionStorage.removeItem(key);
    }catch{}
    function persist(){
      try{
        if(pending||step)sessionStorage.setItem(key,JSON.stringify({day:stamp,flags:pending,step}));
        else sessionStorage.removeItem(key);
      }catch{} // A storage limit must not prevent the main progress sync.
    }
    function rollover(){
      if(day()===stamp)return;
      stamp=day();pending=failures=stepFailures=0;step=undefined;
      clearTimeout(timer);clearTimeout(stepTimer);persist();
    }
    // Called only for new student edits. Login, imports and remote refresh
    // bypass this hook. Never compare by card truthiness, as card 0 is valid.
    function capture(before,after){
      if(!active())return;
      rollover();
      const added=flags(after,stamp)&~flags(before,stamp);
      const next=api.writeSteps&&stepOf(after,stamp);
      const advanced=next&&next.answered>(stepOf(before,stamp)?.answered||0);
      if(!added&&!advanced)return;
      if(added){pending|=added;failures=0;}
      if(added&1||advanced){
        step=advanced?next:undefined;
        clearTimeout(stepTimer);stepFailures=0;
      }
      persist();return true;
    }
    // Coalesce intermediate counts. A slow 1/3 report must not delay the
    // final goal receipt or the next account save.
    async function flushStep(){
      if(!active()||!step)return;
      rollover();
      if(!step)return;
      const d=stamp,sent=step,saved=confirmed(),ready=stepOf(saved,d);
      // Another device may have advanced while this tab was offline. Retire
      // only the superseded count. Never infer a goal receipt or report the
      // other device's work. A snapshot behind this tab still needs to catch up.
      if(saved?.days?.includes(d)||(ready?.total===sent.total&&ready.answered>sent.answered)){
        clearTimeout(stepTimer);step=undefined;stepFailures=0;persist();
        updated(!failures);return;
      }
      if(stepBusy||ready?.answered!==sent.answered||ready.total!==sent.total)return;
      stepBusy=true;clearTimeout(stepTimer);
      let ok=false;
      try{await api.writeSteps(d,sent.answered,sent.total);ok=true;}
      catch{} // Keep the last unacknowledged count in this tab.
      finally{stepBusy=false;}
      if(!active())return;
      if(step!==sent||d!==stamp){flushStep();return;}
      if(ok){step=undefined;stepFailures=0;persist();}
      else stepTimer=setTimeout(flushStep,retryDelay(++stepFailures));
      updated(!failures&&!stepFailures);
    }
    async function flushGoals(){
      if(!active()||busy||!pending)return;
      rollover();
      const d=stamp,send=pending&flags(confirmed(),d);
      if(!send)return;
      busy=true;clearTimeout(timer);
      let ok=false;
      try{await api.writeGoals(d,!!(send&1),!!(send&2));ok=true;}
      catch{} // A missing report must never undo a saved lesson or assignment.
      finally{busy=false;}
      if(!active())return;
      if(ok&&d===stamp){pending&=~send;persist();window.WeeklyGoal?.refresh();}
      failures=ok?0:failures+1;
      updated(ok&&!stepFailures);
      if(pending){
        if(ok)flushGoals();
        else timer=setTimeout(flushGoals,retryDelay(failures));
      }
    }
    function flush(){return Promise.all([flushGoals(),flushStep()]);}
    function stop(){
      stopped=true;clearTimeout(timer);clearTimeout(stepTimer);step=undefined;pending=0;persist();
      if(api.code===account)window.WeeklyGoal?.forget?.();
    }
    return Object.freeze({capture,flush,stop});
  }
  return Object.freeze({start,pending:()=>syncing()});
})();
