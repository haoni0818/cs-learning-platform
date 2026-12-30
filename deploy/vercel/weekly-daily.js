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
  // A stack and a queue can share a skill number. Match the variant too.
  // Count at most one example per day and reset on a miss or assistance.
  function summarise(rounds,groups){
    const independent=new Set();
    let report={status:'none',day:null};
    for(const {day,rows} of rounds){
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
  // Only complete Daily first attempts on later Shanghai dates count.
  function followUp(course,key,state,after,today){
    if(!Number.isSafeInteger(after)||after<0||!Number.isSafeInteger(today)||today<=after||
        today-after>7||!Array.isArray(state?.days))return null;
    const groups=bank.targets(course,key);
    if(!groups.length)return null;
    const rounds=[],gaps=new Map();
    const operation=course==='g12'&&window.GuestNetworks?.programmingOperation;
    for(let day=after+1;day<=today;day++){
      if(!state.days.includes(day))continue;
      const rows=state.logs?.[day];
      if(!window.PaperFocus.complete(rows))return null;
      rounds.push({day,rows});
      if(!operation)continue;
      // A setter task covers several operations. Once a boundary check
      // needs help, tracing a call cannot repair it. Only narrow a mixed
      // target when the installed bank identifies parallel examples.
      for(const {id,index,correct,hintUsed} of rows){
        if(correct&&hintUsed!==true)continue;
        const group=groups.find(g=>g.id===id&&g.indices.includes(index));
        if(!group)continue;
        const op=operation(id,index);
        if(!Number.isInteger(op))continue;
        const indices=group.indices.filter(i=>operation(id,i)===op);
        if(indices.length>1&&indices.length<group.indices.length)gaps.set(id+'/'+op,[{id,indices}]);
      }
    }
    // Keep separate misses open until each has two independent examples.
    // A new gap takes priority over a delayed second check.
    const open=Array.from(gaps.values(),subset=>({groups:subset,report:summarise(rounds,subset)}))
      .filter(({report})=>report.status!=='retained');
    open.sort((a,b)=>Number(a.report.status==='independent')-Number(b.report.status==='independent')||
      b.report.day-a.report.day);
    if(!open.length)return {groups,report:summarise(rounds,groups)};
    const gap=open[0],{id,indices}=gap.groups[0];
    const title=window.GuestNetworks.choiceLabel?.(id,indices[0]);
    if(title)gap.report.title=title;
    return gap;
  }
  function evidence(course,key,state,after,today){
    return followUp(course,key,state,after,today)?.report??null;
  }
  // A teacher can return old work after the learner has already improved.
  // Require a newer submission and a dated, completed set of independent
  // passes on the same task. An undated wins list alone cannot show this.
  function newerLoss(course,row,state,id,indices,today){
    const prior=state.reviews?.[id],target=window.GuestRecall.target;
    if(!Number.isInteger(row.submittedDay)||row.submittedDay>row.returnedDay||
       !Number.isInteger(prior?.day)||prior.day<0||prior.day>=row.submittedDay||
       prior.due!==null||prior.stage!==target||prior.independent!==target||
       !indices.includes(prior.sourceItem)||!indices.includes(prior.lastItem))return false;
    const passes=prior.passes??prior.used;
    if(!Array.isArray(passes)||passes.length!==target||new Set(passes).size!==target||
       passes.includes(prior.sourceItem)||!passes.includes(prior.lastItem)||
       !passes.every(i=>indices.includes(i)))return false;
    if(Object.values(state.sessions||{}).some(run=>!run?.cards&&
       run?.ids?.slice(run.results?.length??0).includes(id)))return false;
    // One check only. Count even the submission date for this exclusion,
    // since a Daily date alone cannot establish the order of the attempts.
    const start=Math.max(today-6,row.submittedDay);
    return evidence(course,row.key,state,start-1,today)?.status==='none';
  }
  function recent(state,id,indices,after,today,wins){
    const recall=window.GuestRecall;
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
      if(Array.isArray(prior.used))for(const i of prior.used)seen.add(i);
      if(Array.isArray(prior.passes))for(const i of prior.passes)seen.add(i);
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
      const {report,groups}=followUp(course,row.key,state,row.returnedDay,today)??{};
      if(!report||report.status==='retained'||report.day===today-1||
          report.status==='independent'&&today-report.day<3)continue;
      ready.push({row,groups,recheck:report.status==='independent'});
    }
    ready.sort((a,b)=>Number(a.recheck)-Number(b.recheck));
    let confirmation=null;
    for(const {row,groups} of ready){
      for(const {id,indices} of groups){
        const items=topics[topic(id)]?.skills[id%4]?.items;
        if(!items||!free(id)||!net.inChapter(scope,topic(id))||
            state.reviews?.[id]?.due!=null||
            (Number.isInteger(held)&&window.GoalCard.cardsFor(id).includes(held)))continue;
        if(planned?.weekPoints?.includes(id)&&!lesson.includes(id))continue;
        const recall=window.GuestRecall,wins=recall.wins(state,id);
        const mastered=id<24?recall.mastered(state,id,indices[0]):
          wins.length===recall.target&&wins.every(i=>indices.includes(i));
        if(mastered&&(confirmation||!newerLoss(course,row,state,id,indices,today)))continue;
        // This suggestion pins the item before the player rotates variants.
        // Leave the final unseen prompt for its delayed chapter check. An
        // already seen substitute would not be a fresh homework example.
        const available=recent(state,id,indices,row.returnedDay,today,wins).filter(i=>items[i]?.prompt&&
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
        const choice={id,index,slot,reason:'Week '+row.week+' · Q'+row.number+' · Homework review'};
        if(!mastered)return choice;
        confirmation=choice;
      }
    }
    return confirmation;
  }
  return Object.freeze({choose,eligible,evidence,identify:bank.identify,supports:bank.supports,expectedMarks:bank.expectedMarks});
})();
