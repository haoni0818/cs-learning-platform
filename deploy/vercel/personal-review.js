'use strict';

// The client already owns the mistake book, hint history and flashcard ratings.
// Choose skills only. GuestRecall owns the 1/3/7-day clock and variant rotation.
window.PersonalReview=(()=>{
  const topic=id=>Math.floor(id/4);
  const current=(state,id)=>Number.isInteger(id)&&id>=0&&
    (id<24||window.GuestRecall.networks?.skills.includes(id))&&
    (window.GuestNetworks?.inChapter(state,topic(id))??id<24);

  function misses(state,id,optional=false){
    const rows=state.skillMisses?.[id];
    if(!Array.isArray(rows))return 0;
    const limit=id>=24?4:id===0||id===16?9:16;
    return new Set(rows.slice(0,limit).filter(m=>m?.corrected===false&&
      Number.isInteger(m.index)&&m.index>=0&&m.index<limit&&
      Number.isInteger(m.via)&&m.via>0&&m.via<16&&(!optional||(m.via&12))).map(m=>m.index)).size;
  }
  const missed=n=>n>1?n+' open mistakes':'Missed question';
  function scheduled(state,today,row){
    const {id,due}=row;
    const n=misses(state,id);
    if(row.assisted)return {id,reason:'Used a hint',priority:2};
    if(n&&row.stage===0)return {id,reason:missed(n),priority:Math.min(n,2)};
    return {id,reason:due<today?'Review overdue':'Review due',priority:0};
  }
  function order(state,today,rows){
    // Give a difficult item at most two days' head start. Older reviews
    // eventually take precedence. Keep homework transfers in their own order.
    const work=[],skills=[];
    for(const row of rows){
      if(Number.isInteger(row.id))skills.push({row,rank:row.due-scheduled(state,today,row).priority});
      else work.push(row);
    }
    skills.sort((a,b)=>a.rank-b.rank||a.row.due-b.row.due);
    return work.concat(skills.map(s=>s.row));
  }

  function recent(state,today){
    const last=new Map();
    if(!Array.isArray(state.days))return last;
    for(let day=today;day>=today-6;day--){
      if(!state.days.includes(day))continue;
      const rows=state.logs?.[day];
      if(!window.PaperFocus.complete(rows))break;
      for(const r of rows)if(!last.has(r.id))last.set(r.id,{day,helped:r.correct&&r.hintUsed===true});
    }
    return last;
  }
  function suggestions(state,today,pool){
    const last=recent(state,today),recall=window.GuestRecall;
    const active=new Set(recall.queue(state,today).filter(r=>r.status!=='kept').map(r=>r.id));
    const options=[];
    for(const id of pool){
      if(!current(state,id)||active.has(id)||recall.mastered(state,id))continue;
      const cards=window.GoalCard.cardsFor(id);
      if(cards.includes(state.goalCards?.[today]))continue;
      const attempt=last.get(id);
      if(attempt?.day===today)continue;
      if(attempt?.helped){
        options.push({id,reason:'Used a hint',priority:3,day:attempt.day});
        continue;
      }
      // Extra and shared questions can leave a miss without a dated review.
      // A subsequent independent pass on any variant retires that suggestion.
      const n=misses(state,id,true);
      if(n&&!recall.wins(state,id).length){
        options.push({id,reason:missed(n),priority:Math.min(n,2),day:today});
        continue;
      }
      // Only an explicit, dated Again rating can suggest a matching exercise.
      // A more recent daily attempt supersedes it, even on another variant.
      const again=cards.map(card=>window.GuestCards.entry(state,card))
        .filter(c=>c&&!c.known&&c.due<=today&&(!attempt||c.day>attempt.day))
        .sort((a,b)=>a.due-b.due)[0];
      if(again)options.push({id,reason:'Marked Again',priority:0,day:again.due});
    }
    return options.sort((a,b)=>b.priority-a.priority||a.day-b.day);
  }

  function personalise({state,today,ids,due,pool,pick,skip}){
    // ids is the temporary plan, never the stored daily session. Reserve
    // one ordinary rotation slot and every teacher choice and due review.
    if(ids.length!==3||state.sessions?.daily?.day===today||state.days?.includes(today))return;
    const free=ids.filter(id=>Number.isInteger(id)&&!due.includes(id)&&id!==pick);
    if(free.length<2)return;
    for(const {id} of suggestions(state,today,pool)){
      if(id===skip||id===pick||due.includes(id))continue;
      if(ids.includes(id))return;
      // Preserve the G12 mix of programming and Paper 3. Replace the same
      // topic first to avoid presenting two closely related prompts.
      const match=ids.find(other=>topic(other)===topic(id));
      const replace=match??free.findLast(other=>(other>=84)===(id>=84));
      if(!free.includes(replace))continue;
      ids[ids.indexOf(replace)]=id;
      return;
    }
  }

  function focus(state,today,ids){
    const review=window.GuestRecall.queue(state,today).filter(r=>r.status==='due'&&
      ids.includes(r.id)&&current(state,r.id)&&!window.GuestRecall.mastered(state,r.id));
    const first=order(state,today,review)[0];
    const choice=first?scheduled(state,today,first):suggestions(state,today,ids)[0];
    return choice?{id:choice.id,reason:choice.reason}:null;
  }
  return Object.freeze({order,personalise,focus});
})();
