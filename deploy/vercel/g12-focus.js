'use strict';
// Each library question covers more than one step. A mark identifies a topic
// for another example. It does not identify a particular student error.
window.G12Focus=(()=>{
  // [skill, ...permitted variants]. A skill alone covers the whole set.
  // The first skill also supplies variant zero for the teacher's example.
  const targets=new Map([
    ['book',[[84,0,1,2],[85,0,1,3]]], // No object aliasing or name mangling.
    ['log',[[86]]],
    ['clauses',[[88,0,1,2],[89,0,1]]], // Facts, predicates and clause counts.
    ['rules',[[90],[89,2,3]]], // Goals, matching and composing a rule.
    ['trace',[[93,0,1,3],[92,2,3]]], // Indexed loads, comparison and running total.
    ['program',[[94]]]
  ]);
  const related=key=>(targets.get(key)||[]).map(([id])=>id);
  const count=id=>window.GuestNetworks?.variantCount?.(id)??4;
  // The original four positions define the operations. An appended exercise
  // belongs to one of them only when this bank explicitly pairs the prompts.
  function operation(id,index){
    if(!Number.isInteger(index)||index<0||index>=count(id))return;
    if(index<4)return index;
    const base=window.GuestNetworks?.programmingOperation?.(id,index);
    if(Number.isInteger(base)&&base>=0&&base<4)return base;
  }
  function accept(number,id,index){
    if(!Number.isInteger(number))return false;
    const row=targets.get(window.G12Week.items[number-1]?.id)?.find(([skill])=>skill===id);
    const base=operation(id,index);
    return !!row&&base!==undefined&&(row.length===1||row.includes(base,1));
  }
  // A homework total only indicates a topic. A dated miss or hint on a
  // Daily example can identify a specific operation within that topic.
  function evidence(state,id,returnedDay,today,number){
    const read=op=>window.PaperFocus.recall(state,id,returnedDay,today,undefined,
      i=>accept(number,id,i)&&(op===undefined||operation(id,i)===op));
    const all=read();
    if(!all?.day||!window.GuestNetworks?.programmingOperation)return all;
    const gaps=new Set();
    for(let d=Math.max(today-6,returnedDay+1);d<=today;d++){
      const rows=state.logs[d];
      if(!state.days.includes(d)||!window.PaperFocus.complete(rows))continue;
      const row=rows.find(r=>r.id===id&&accept(number,id,r.index));
      if(!row||row.correct&&row.hintUsed!==true)continue;
      const op=operation(id,row.index);
      // A bank with only one example cannot support a parallel check.
      for(let i=4;i<count(id);i++)if(operation(id,i)===op){gaps.add(op);break;}
    }
    const open=[];
    for(const op of gaps){
      const report=read(op);
      if(!report)return null;
      if(report.status!=='retained')open.push({...report,operation:op});
    }
    // A new miss comes before the delayed second independent check.
    return open.sort((a,b)=>Number(a.status==='independent')-Number(b.status==='independent')||
      b.day-a.day)[0]??all;
  }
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
    const {marks}=record;
    const free=id=>enabled(id)&&!due.includes(id)&&state.reviews?.[id]?.due==null;
    const cardSkill=window.GuestNetworks?.links?.get(state.goalCards?.[today]);
    const choices=[];
    for(const [i,q] of window.G12Week.items.entries()){
      if(marks[q.id]===q.marks)continue;
      for(const [id,...indices] of targets.get(q.id)||[]){
        if(!free(id)||id===cardSkill)continue;
        // Three passes across a mixed skill can still leave one of the
        // operations in this question untested.
        const recall=window.GuestRecall;
        const prior=evidence(state,id,record.returnedDay,today,i+1);
        if(!prior||prior.status==='retained')continue;
        let missing;
        if(prior.operation!==undefined)missing=[prior.operation];
        else if(recall.mastered?.(state,id)){
          if(!indices.length)continue;
          const won=new Set(recall.wins(state,id).map(index=>operation(id,index)));
          missing=indices.filter(index=>!won.has(index));
          if(!missing.length)continue;
        }
        // A same-day study log has no time. It may predate the teacher's
        // return, but still counts when avoiding back-to-back repetition.
        if(state.logs?.[today-1]?.some(r=>r?.id===id))continue;
        if(prior.status==='independent'&&today-prior.day<3)continue;
        choices.push({id,number:i+1,narrow:indices.length>0,missing,mark:marks[q.id],last:prior.day||0,tries:state.tries?.[id]||0});
      }
    }
    // Start with an unvisited concept and the largest gap. Leave scheduled
    // items intact. When replacing one item keep a Paper 3 question too.
    choices.sort((a,b)=>a.last-b.last||a.mark-b.mark||a.tries-b.tries);
    for(const {id,number,narrow,missing,last} of choices){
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
      if(!narrow&&count(id)<=4&&!window.GuestRecall.chapterHolds?.(state,id,today)?.size)return {id,slot,number};
      const allowed=i=>accept(number,id,i)&&(!missing||missing.includes(operation(id,i)));
      // Only a matching, post-return Daily row identifies the exact operation.
      // The mark alone never tells us which part of the task was missed.
      const previous=last?state.logs[last].find(r=>r.id===id)?.index:undefined;
      const target=allowed(previous)?window.GuestNetworks?.programmingOperation?.(id,previous):undefined;
      const choose=target===undefined?allowed:i=>i!==previous&&allowed(i)&&operation(id,i)===target;
      const index=window.PaperFocus.example(state,id,today,count(id),undefined,choose);
      if(choose(index))return {id,slot,number,index};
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
      const id=related(q.id).find(id=>round.ids.includes(id)&&!round.scheduled?.includes(id)&&
        Object.hasOwn(round.variants,id)&&accept(i+1,id,round.variants[id])&&
        (round.ids[round.pos]!==id||round.item===undefined||round.item===round.variants[id]));
      if(id!=null)return {id,number:i+1,returnedDay:record.returnedDay};
    }
    return null;
  }
  function recent(record,q,state,today){
    if(!eligible(record,today)||record.marks[q.id]>=q.marks)return null;
    const number=window.G12Week.items.findIndex(item=>item.id===q.id)+1;
    return related(q.id).map(id=>({id,report:evidence(state,id,record.returnedDay,today,number)}))
      .filter(row=>row.report?.day).sort((a,b)=>
        Number(b.report.operation!==undefined)-Number(a.report.operation!==undefined)||
        b.report.day-a.report.day)[0]?.id??null;
  }
  // An optional practice example must not reveal the next assessed prompt.
  // Only dated evidence can narrow the operation. A mark alone never can.
  function examples(state,id,number,report,today,items){
    const op=report?.operation,n=count(id),bank=window.GuestRecall;
    if(!Number.isInteger(op)||!accept(number,id,op)||items?.length!==n)return [];
    const prior=state.logs?.[report.day]?.find(r=>r.id===id)?.index;
    if(operation(id,prior)!==op)return [];
    const reserved=new Set([prior,state.recent?.[id],...bank.wins(state,id),
      ...(bank.chapterHolds?.(state,id,today)??[]),...(state.checkSeen?.[id]||[])]);
    for(const row of state.skillMisses?.[id]||[])reserved.add(row.index);
    for(let d=today-6;d<=today;d++)reserved.add(state.logs?.[d]?.find(r=>r.id===id)?.index);
    for(const round of Object.values(state.sessions||{})){
      if(!round||round.cards)continue;
      if(round.ids?.[round.pos]===id)reserved.add(round.item);
      reserved.add(round.variants?.[id]);
    }
    // The next allowed homework check may follow a cooldown or a completed day.
    const next=Math.max(today+Number(state.days.includes(today)),report.day+(report.status==='independent'?3:2));
    for(const d of new Set([today,next])){
      reserved.add(bank.pick(state,id,d,n));
      reserved.add(window.PaperFocus.example(state,id,d,n,undefined,i=>i!==prior&&operation(id,i)===op));
    }
    const review=state.reviews?.[id];
    if(review){
      reserved.add(review.sourceItem);reserved.add(review.lastItem);
      for(const i of review.used||[])reserved.add(i);
      if(Number.isInteger(review.due))reserved.add(bank.pick(state,id,Math.max(review.due,today),n));
    }
    const key=item=>item?.prompt?.replace(/\s+/g,' ').trim();
    const seen=new Set(Array.from(reserved,i=>key(items[i])));
    return items.filter((item,i)=>{
      if(item.format!=='choice'||operation(id,i)!==op||!key(item)||seen.has(key(item)))return false;
      seen.add(key(item));
      return true;
    });
  }
  // Both the public example link and private practice use these stable IDs.
  // The teacher bundle needs only the mapping, never a learner profile.
  return Object.freeze({pick,resume,recent,related,accept,evidence,examples});
})();
