'use strict';

// Weekly marks can suggest one short transfer. Existing Daily progress owns
// scoring and scheduling. The lookup never needs a learner's written answer.
window.WeeklyDaily=(()=>{
  const bank=window.WeeklyTargets;
  const topic=id=>Math.floor(id/4);
  function eligible(course,state,planned){
    if(course==='g12')return state.chapter===3;
    if(course!=='g11')return false;
    // AS Chapter 10 uses course key 11. Key 3 belongs to A Level.
    return planned?[1,10].includes(planned.chapter):[1,11].includes(state.chapter||1);
  }
  // Only complete Daily first attempts on later Shanghai dates count.
  // A stack and a queue can share a skill number. Match the variant too.
  // Count at most one example per day and reset on a miss or assistance.
  function evidence(course,key,state,after,today){
    if(!Number.isSafeInteger(after)||after<0||!Number.isSafeInteger(today)||today<=after||
        today-after>7||!Array.isArray(state?.days))return null;
    const groups=bank.targets(course,key);
    if(!groups.length)return null;
    const independent=new Set();
    let report={status:'none',day:null};
    for(let day=after+1;day<=today;day++){
      if(!state.days.includes(day))continue;
      const rows=state.logs?.[day];
      if(!window.PaperFocus.complete(rows))return null;
      const matches=rows.filter(r=>groups.some(g=>g.id===r.id&&g.indices.includes(r.index)));
      if(!matches.length)continue;
      const status=matches.some(r=>!r.correct)?'miss':
        matches.some(r=>r.hintUsed===true)?'helped':matches.some(r=>r.hintUsed!==false)?'unknown':'independent';
      if(status==='independent'){
        const row=matches.find(r=>!independent.has(r.id+'/'+r.index));
        if(row)independent.add(row.id+'/'+row.index);
      }else independent.clear();
      report={day,status:independent.size>=2?'retained':status};
    }
    return report;
  }
  function recent(state,id,indices,after,today){
    const recall=window.GuestRecall,wins=recall.wins(state,id);
    // The signed-number transfer is an 8-bit operation. In the other
    // banks only the allowlisted variants test this particular task.
    if(id<24?recall.mastered(state,id,indices[0]):
       wins.length===recall.target&&wins.every(i=>indices.includes(i)))return [];
    const held=recall.chapterHolds?.(state,id,today)??[];
    const seen=new Set([state.recent?.[id],...wins,...held]);
    const checked=state.checkSeen?.[id];
    if(Array.isArray(checked))for(const i of checked)seen.add(i);
    for(let d=Math.max(today-6,after);d<today;d++){
      if(!state.days.includes(d))continue;
      const rows=state.logs?.[d];
      if(!window.PaperFocus.complete(rows))return [];
      const row=rows.find(r=>r.id===id);
      if(!row)continue;
      // A different operation from the same mixed stack/queue skill does
      // not prove this one. Still avoid the same skill on consecutive days.
      if(d===today-1)return [];
      seen.add(row.index);
    }
    const prior=state.reviews?.[id];
    if(prior){
      seen.add(prior.sourceItem);
      seen.add(prior.lastItem);
    }
    for(const m of state.skillMisses?.[id]||[])if(!m.corrected)seen.add(m.index);
    for(const run of Object.values(state.sessions||{})){
      if(!run||run.cards||!run.ids?.includes(id))continue;
      if(run.ids[run.pos]===id)seen.add(run.item);
      seen.add(run.variants?.[id]);
    }
    return indices.filter(i=>!seen.has(i));
  }
  function choose({course,rows,state,today,topics,plan,planned}){
    const {ids,due,pick,quick,focus}=plan;
    if(!eligible(course,state,planned)||!Array.isArray(rows)||!rows.length||!Number.isInteger(today)||
        state.sessions?.daily?.day===today||state.days.includes(today)||ids.length!==3||
        new Set(ids).size!==3||!ids.every(Number.isInteger)||due.length>1||pick!=null||quick||
        (focus&&!due.includes(focus.id)))return null;
    const scope=planned?.scope||state,net=window.GuestNetworks;
    // The first due review can hide a second, independently chosen weak
    // skill in plan.focus. Preserve that choice as well as the due slot.
    if(due.length&&window.PersonalReview?.focus(scope,today,ids.filter(id=>!due.includes(id))))return null;
    const free=other=>!due.includes(other)&&other!==planned?.point&&other!==focus?.id;
    const isCode=id=>net.isProgramming(topic(id));
    const exam=id=>!!topics[topic(id)]?.examChapter;
    const lesson=planned?.ids||[];
    const held=scope.goalCards?.[today];
    const fresh=rows.filter(row=>Number.isInteger(row?.returnedDay)&&row.returnedDay>=0&&
      row.returnedDay<today&&today-row.returnedDay<=7&&Number.isInteger(row.week)&&row.week>=2&&row.week<=53&&
      Number.isInteger(row.number)&&row.number>=1&&row.number<=8&&bank.supports(course,row.key));
    // Recheck a single independent success after two clear days, as in
    // Week 1. Give an unchecked gap or a later miss the first available slot.
    const ready=[];
    for(const row of fresh){
      const report=evidence(course,row.key,state,row.returnedDay,today);
      if(!report||report.status==='retained'||report.day===today-1||
          report.status==='independent'&&today-report.day<3)continue;
      ready.push({row,recheck:report.status==='independent'});
    }
    ready.sort((a,b)=>Number(a.recheck)-Number(b.recheck));
    for(const {row} of ready){
      for(const {id,indices} of bank.targets(course,row.key)){
        const items=topics[topic(id)]?.skills[id%4]?.items;
        if(!items||!free(id)||!net.inChapter(scope,topic(id))||
            state.reviews?.[id]?.due!=null||
            (Number.isInteger(held)&&window.GoalCard.cardsFor(id).includes(held)))continue;
        if(planned?.weekPoints?.includes(id)&&!lesson.includes(id))continue;
        // This suggestion pins the item before the player rotates variants.
        // Leave the final unseen prompt for its delayed chapter check. An
        // already seen substitute would not be a fresh homework example.
        const available=recent(state,id,indices,row.returnedDay,today).filter(i=>items[i]?.prompt&&
          (window.ChapterReview?.practiceIndex?.(state,id,today,topics,i,{daily:true})??i)===i);
        if(!available.length)continue;
        const matches=other=>topic(other)===topic(id);
        // Keep the last lesson objective and both strands of a G12 round.
        // A reserved slot in the same topic cannot be bypassed by using
        // another topic's place in the set.
        const ok=other=>free(other)&&isCode(other)===isCode(id)&&
          (!exam(other)||exam(id)||ids.filter(exam).length>1)&&
          (!lesson.includes(other)||lesson.includes(id)||ids.filter(v=>lesson.includes(v)).length>1);
        const slot=ids.includes(id)?ids.indexOf(id):ids.some(matches)?
          ids.findLastIndex(n=>matches(n)&&ok(n)):ids.findLastIndex(ok);
        if(slot<0||!ok(ids[slot]))continue;
        const index=available[(today+id+(state.tries?.[id]||0))%available.length];
        return {id,index,slot,reason:'Week '+row.week+' · Q'+row.number+' · Homework review'};
      }
    }
    return null;
  }
  return Object.freeze({choose,eligible,evidence,identify:bank.identify,supports:bank.supports,expectedMarks:bank.expectedMarks});
})();
