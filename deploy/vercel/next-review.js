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
    const cases=window.CasePractice?.misses(state);
    for(const item of Array.isArray(cases)?cases:[]){
      if(!item||typeof item!=='object'||item.corrected||item.day>=today)continue;
      const ref=window.CasePractice.describe({kind:item.mode,id:item.id});
      rows.push({type:'case',item,due:item.day+1,label:'Retry '+ref.type,name:ref.topic});
    }
    const labs=window.CSLab?.misses(state);
    for(const item of Array.isArray(labs)?labs:[]){
      if(!item||typeof item!=='object'||item.correct||item.day>=today)continue;
      const ref=window.CSLab.describe({kind:'lab',id:item.id});
      rows.push({type:'lab',item,due:item.day+1,label:'Revisit CS Lab',name:ref.topic});
    }
    return rows.sort(byDay);
  }

  function pick({state,today,current,skills,deck,skillName,cardName,course}){
    state=state&&typeof state==='object'?state:{};
    skills=Array.isArray(skills)?skills:[];
    const sessions=state.sessions&&typeof state.sessions==='object'?state.sessions:{};
    // One shared slot per activity. Never displace a scheduled set containing
    // another course. It can still be completed from the account-wide book.
    for(const type of ['scheduled','review','extra']){
      const p=sessions[type];
      if(p?.day!==today||!Array.isArray(p.ids)||!p.ids.length||!p.ids.every(current))continue;
      const id=p.ids[p.pos];
      if(id===undefined)continue;
      const label=type==='extra'?'Resume extra practice':'Resume review';
      return {type,label,name:skillName(id)};
    }
    if(!sessions.scheduled&&skills.length){
      return {type:'scheduled',label:'Review '+count(skills.length,'question'),name:skillName(skills[0])};
    }
    const {paused,apply}=deck&&typeof deck==='object'?deck:{};
    const ready=Array.isArray(deck?.ready)?deck.ready:[];
    // A damaged paused deck (position past the end or NaN) must not offer
    // "Resume -3 flashcards" for a card that does not exist.
    if(paused&&Array.isArray(paused.ids)&&Number.isInteger(paused.pos)
        &&paused.pos>=0&&paused.pos<paused.ids.length){
      const remaining=paused.ids.length-paused.pos;
      return {type:'cards',label:'Resume '+count(remaining,'flashcard'),name:cardName(paused.ids[paused.pos])};
    }
    if(apply&&apply.day===today&&Array.isArray(apply.ids)&&apply.ids.length
        &&Array.isArray(apply.results)&&!apply.results.length){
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
