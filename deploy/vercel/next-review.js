'use strict';

// Optional work after the two daily goals. The same recommendation powers
// Today and Your week. Existing activities own marking and persistence.
window.NextReview=(()=>{
  const count=(n,word)=>n+' '+word+(n===1?'':'s');
  const byDay=(a,b)=>a.due-b.due;
  function choices(state,today){
    if(state.chapter>=4)return [];
    // A retry becomes an extra suggestion the next study day. Same-day
    // attempts can still be retried directly from Mistakes.
    if(state.chapter===2||state.chapter===3){
      const network=state.chapter===2;
      const item=(network?window.NetworkExplain:window.G12Recall)?.ready(state,today);
      return item?[{type:network?'network':'example',item,due:item.day+1,
        label:network?'Explain it again':'Retry one short answer',name:item.name}]:[];
    }
    // Only dated, local Chapter 1 exercises have enough information for
    // this recommendation. A class post must be checked before use.
    const rows=[];
    for(const item of window.CasePractice.misses(state)){
      if(item.corrected||item.day>=today)continue;
      const ref=window.CasePractice.describe({kind:item.mode,id:item.id});
      rows.push({type:'case',item,due:item.day+1,label:'Retry '+ref.type,name:ref.topic});
    }
    for(const item of window.CSLab.misses(state)){
      if(item.correct||item.day>=today)continue;
      const ref=window.CSLab.describe({kind:'lab',id:item.id});
      rows.push({type:'lab',item,due:item.day+1,label:'Revisit CS Lab',name:ref.topic});
    }
    return rows.sort(byDay);
  }

  function pick({state,today,current,scheduled=current,skills,deck,skillName,cardName,course}){
    const sessions=state.sessions||{};
    // One shared slot per activity. Never displace a scheduled set containing
    // another course. It can still be completed from the account-wide book.
    // An optional round has its own slot, so it can wait for a due check.
    if(!sessions.scheduled&&skills.length){
      return {type:'scheduled',label:'Review '+count(skills.length,'question'),name:skillName(skills[0])};
    }
    for(const type of ['scheduled','review','extra']){
      const p=sessions[type];
      if(p?.day!==today||!p.ids?.length||!p.ids.every(type==='scheduled'?scheduled:current))continue;
      const id=p.ids[p.pos];
      if(id===undefined)continue;
      const label=type==='extra'?'Resume extra practice':'Resume review';
      return {type,label,name:skillName(id)};
    }
    const {paused,ready,apply}=deck;
    if(paused){
      const remaining=paused.ids.length-paused.pos;
      return {type:'cards',label:'Resume '+count(remaining,'flashcard'),name:cardName(paused.ids[paused.pos])};
    }
    if(apply&&apply.day===today&&!apply.results.length){
      return {type:'apply',label:'Finish one question',name:skillName(apply.ids[0])};
    }
    const options=choices(state,today);
    const review=window.ReviewSets?.ready(state,today,course);
    if(review)options.push(review);
    if(ready.length){
      const id=ready[0];
      // Legacy Again ratings have no date. Keep them available without
      // claiming to know when a student first missed them.
      const due=window.GuestCards.entry(state,id)?.due??today;
      options.push({type:'cards',due,label:'Review '+count(Math.min(ready.length,4),'flashcard'),name:cardName(id)});
    }
    return options.sort(byDay)[0]??null;
  }
  return Object.freeze({pick});
})();
