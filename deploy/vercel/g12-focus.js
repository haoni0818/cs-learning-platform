'use strict';
// Each library question covers more than one step. A mark identifies a topic
// for another example. It does not identify a particular student error.
window.G12Focus=(()=>{
  const related=new Map([
    ['book',[84,85]],['log',[86]],['clauses',[88]],['rules',[89,90]],
    ['trace',[93,92]],['program',[94]]
  ]);
  const topic=id=>Math.floor(id/4);
  const legacy=id=>id>=60&&id<96;
  // The Week 1 targets are stable, but a G12 round also contains appended
  // exam skills. Check membership in the installed course, including gaps.
  const enabled=id=>Number.isInteger(id)&&window.GuestRecall.networks?.skills.includes(id)&&
    (window.GuestNetworks?.inChapter?.({chapter:3},topic(id))??legacy(id));
  const validRound=ids=>Array.isArray(ids)&&ids.length===3&&new Set(ids).size===3&&[...ids].every(enabled);
  const programming=id=>window.GuestNetworks?.isProgramming?.(topic(id))??id>=84;
  const eligible=(record,today)=>{
    const {version,graded,marks,returnedDay}=record||{};
    return Number.isInteger(version)&&version>=1&&version<=10&&graded===version&&
      Number.isInteger(returnedDay)&&returnedDay>=0&&Number.isInteger(today)&&today>returnedDay&&
      today-returnedDay<=7&&marks&&window.G12Week.items.every(q=>
        Number.isInteger(marks[q.id])&&marks[q.id]>=0&&marks[q.id]<=q.marks);
  };
  function pick(record,state,today,ids,due=[]){
    if(!eligible(record,today)||state.chapter!==3||state.days.includes(today)||
        state.sessions.daily?.day===today||!validRound(ids))return null;
    const {marks,returnedDay}=record;
    const free=id=>enabled(id)&&!due.includes(id)&&state.reviews?.[id]?.due==null;
    const cardSkill=window.GuestNetworks?.links?.get(state.goalCards?.[today]);
    const choices=[];
    for(const [i,q] of window.G12Week.items.entries()){
      if(marks[q.id]===q.marks)continue;
      for(const id of related.get(q.id)||[]){
        if(!free(id)||id===cardSkill||window.GuestRecall.mastered?.(state,id))continue;
        const prior=window.PaperFocus.recall(state,id,returnedDay,today);
        if(!prior||prior.status==='retained')continue;
        // A same-day study log has no time. It may predate the teacher's
        // return, but still counts when avoiding back-to-back repetition.
        if(state.logs?.[today-1]?.some(r=>r?.id===id))continue;
        if(prior.status==='independent'&&today-prior.day<3)continue;
        choices.push({id,number:i+1,mark:marks[q.id],last:prior.day||0,tries:state.tries?.[id]||0});
      }
    }
    // Start with an unvisited concept and the largest gap. Leave scheduled
    // items intact. When replacing one item keep a Paper 3 question too.
    choices.sort((a,b)=>a.last-b.last||a.mark-b.mark||a.tries-b.tries);
    for(const {id,number} of choices){
      let slot=ids.indexOf(id);
      if(slot<0){
        const sameTopic=other=>topic(other)===topic(id);
        if(ids.some(other=>sameTopic(other)&&!free(other)))continue;
        slot=ids.findIndex(other=>sameTopic(other)&&free(other));
        // Prefer the original programming slot. Never displace an added
        // Paper 3 topic, the only theory question or the only exam point.
        if(slot<0)slot=ids.findIndex(other=>legacy(other)&&programming(other)&&free(other));
        if(slot<0&&ids.filter(other=>!programming(other)).length>1)
          slot=ids.findLastIndex(other=>legacy(other)&&free(other));
        if(slot<0&&ids.filter(other=>!legacy(other)).length>1)
          slot=ids.findIndex(other=>programming(other)&&free(other));
        if(slot<0)continue;
      }
      return {id,slot,number};
    }
    return null;
  }
  // Daily three pins an example when it chooses a homework follow-up.
  // Recheck the latest return on resume without storing a grade or a tag.
  function resume(record,round,today){
    if(!eligible(record,today)||round?.day!==today||!validRound(round.ids)||
       round.cards||round.optional||round.weeklySkill!=null||!Array.isArray(round.scheduled??[])||
       !round.variants||typeof round.variants!=='object'||Array.isArray(round.variants))return null;
    for(const [i,q] of window.G12Week.items.entries()){
      if(record.marks[q.id]===q.marks)continue;
      const id=related.get(q.id)?.find(id=>round.ids.includes(id)&&!round.scheduled?.includes(id)&&
        Object.hasOwn(round.variants,id)&&Number.isInteger(round.variants[id])&&round.variants[id]>=0&&
        round.variants[id]<(window.GuestNetworks?.variantCount?.(id)??4));
      if(id!=null)return {id,number:i+1,returnedDay:record.returnedDay};
    }
    return null;
  }
  function recent(record,q,state,today){
    if(!eligible(record,today)||record.marks[q.id]>=q.marks)return null;
    return (related.get(q.id)||[]).map(id=>({id,report:window.PaperFocus.recall(state,id,record.returnedDay,today)}))
      .filter(row=>row.report?.day).sort((a,b)=>b.report.day-a.report.day)[0]?.id??null;
  }
  // Both the public example link and private practice use these stable IDs.
  // The teacher bundle needs only the mapping, never a learner profile.
  return Object.freeze({pick,resume,recent,related:id=>[...(related.get(id)||[])]});
})();
