'use strict';

// Stable Chapter 1 IDs shared by the marking form and Daily three.
window.PaperFocus=(()=>{
  const groups=Object.freeze([
    ['Number systems','Storage units','Denary to binary','Binary to hex','BCD'],
    ['Signed integers','Ones’ complement','Two’s complement','Read signed values','Overflow'],
    ['Character encoding','Uppercase codes','Decode a character','UTF-8 storage','Padding'],
    ['Images','Minimum colour depth','Vector file size','Bitmap file size','Calculate colour depth'],
    ['Sound sampling','Quantisation levels','Samples per channel','Two-channel file size','Recording length'],
    ['Data compression','Run-length encoding','Maximum run length','Dictionary coding','Space saved']
  ].map(([name,...skills])=>Object.freeze({name,skills:Object.freeze(skills)})));
  const skill=id=>Number.isInteger(id)&&id>=0&&id<24;
  // G12 uses the same seven-day evidence rules and example rotation.
  // Keep G11 teacher choices limited to the original Chapter 1 skills.
  const reviewable=id=>skill(id)||(id>=84&&id<96&&window.GuestRecall?.networks?.skills.includes(id));
  const name=id=>skill(id)?groups[Math.floor(id/4)].skills[id%4]:'';
  const free=(id,state,due,blocked)=>skill(id)&&!due.includes(id)&&!blocked.has(id)&&
    state.reviews?.[id]?.due==null;

  // Leave at least one ordinary question in the rotation. Follow-ups use
  // string IDs, and waiting or due skills stay with the existing schedule.
  function slot(state,ids,due=[],blocked=new Set()){
    let first=-1,last=-1;
    ids.forEach((id,i)=>{
      if(!free(id,state,due,blocked))return;
      if(first<0)first=i;
      else last=i;
    });
    return last;
  }

  // The whole assigned round must be usable, including any other
  // chapter or homework transfer in the same round. Partial sessions,
  // retries and flashcards cannot establish an independent daily answer.
  const validDay=d=>Number.isSafeInteger(d)&&d>=0&&d<3000000;
  function validRow(row){
    if(!row||!Number.isInteger(row.index)||row.index<0||typeof row.correct!=='boolean'||
        (row.hintUsed!==undefined&&typeof row.hintUsed!=='boolean')||
        (row.scheduled!==undefined&&typeof row.scheduled!=='boolean'))return false;
    const id=row.id;
    if(skill(id))return row.index<(id===0||id===16?9:16);
    if(window.GuestRecall?.networks?.skills.includes(id))return row.index<4;
    const extra=window.GuestTransfer?.items;
    return typeof id==='string'&&extra&&Object.hasOwn(extra,id)&&row.index<extra[id].length;
  }
  function complete(rows){
    return Array.isArray(rows)&&rows.length>0&&rows.length<=3&&
      (rows.length===3||rows[0]?.total===rows.length)&&[...rows].every(validRow)&&
      new Set(rows.map(r=>r.id)).size===rows.length;
  }

  // A check-in has a Shanghai date, not a time. A round on the day marks
  // were returned might precede the feedback. Only later dates qualify.
  function recall(state,id,returnedDay,today){
    if(!reviewable(id)||!validDay(returnedDay)||!validDay(today)||today<returnedDay||
        !Array.isArray(state?.days)||!state.logs||typeof state.logs!=='object'||Array.isArray(state.logs))return null;
    const seen=new Set(),independent=new Set();
    let count=0,result={status:'none',day:null,count,fresh:false};
    for(let day=Math.max(today-6,returnedDay+1);day<=today;day++){
      if(!state.days.includes(day))continue;
      const rows=state.logs[day];
      if(!complete(rows)){
        // An older client may have synced attendance alone. Do not infer
        // either a failure or an unbroken sequence of correct answers.
        result=null;count=0;independent.clear();seen.clear();
        continue;
      }
      const row=rows.find(r=>r.id===id);
      if(!row)continue;
      const fresh=seen.size>0&&!seen.has(row.index);
      seen.add(row.index);
      let status;
      if(row.correct&&row.hintUsed===false){
        count++;
        independent.add(row.index);
        status=independent.size>=2?'retained':'independent';
      }else{
        count=0;independent.clear();
        status=!row.correct?'miss':row.hintUsed===true?'helped':'unknown';
      }
      result={status,day,count,fresh};
    }
    return result;
  }

  // Keep a one-day cooldown even for a round on the return date.
  function lastAttempt(state,id,today,returnedDay){
    for(let d=today-1;d>=returnedDay;d--){
      const rows=state.logs?.[d];
      if(!state.days?.includes(d)||!complete(rows))continue;
      const row=rows.find(r=>r.id===id);
      if(!row)continue;
      if(d===today-1)return null;
      if(d>returnedDay&&row.correct&&row.hintUsed===false){
        // Leave two full days before a second independent check. Retire it
        // once the learner succeeds on different examples on separate days.
        const report=recall(state,id,returnedDay,today);
        if(today-d<3||report?.status!=='independent')return null;
      }
      return d;
    }
    return -1;
  }

  function choose(status,state,today,ids,due=[],blocked=new Set()){
    const {version,returnedDay,gaps}=status||{};
    if(!Number.isInteger(version)||version<1||version>10||!Number.isSafeInteger(returnedDay)||returnedDay<0||
        !Number.isSafeInteger(today)||today<returnedDay||today-returnedDay>6||
        !Array.isArray(gaps)||!gaps.length||gaps.length>8||!state||(state.chapter||1)!==1||
        state.days?.includes(today)||state.sessions?.daily?.day===today||
        !Array.isArray(ids)||ids.length!==3||new Set(ids).size!==3)return null;
    // Only an explicit teacher choice on a partial mark carries meaning.
    // A multi-part question's total alone cannot identify the missed skill.
    const assigned=new Set();
    for(const gap of gaps){
      if(skill(gap?.skill)&&Number.isInteger(gap.mark)&&Number.isInteger(gap.max)&&
          gap.mark>=0&&gap.mark<gap.max)assigned.add(gap.skill);
    }
    const order=[...assigned],canInsert=slot(state,ids,due,blocked)>=0;
    let next=null,oldest=today;
    for(let i=0;i<order.length;i++){
      const id=order[(today-returnedDay+i)%order.length];
      if(!free(id,state,due,blocked))continue;
      const last=lastAttempt(state,id,today,returnedDay);
      if(last===null)continue;
      // A natural match needs no substitution, even with two scheduled reviews.
      if(ids.includes(id))return id;
      if(canInsert&&last<oldest){next=id;oldest=last;}
    }
    return next;
  }
  function example(state,id,today,count){
    const first=window.GuestRecall.pick(state,id,today,count);
    if(!reviewable(id)||!Number.isInteger(first))return first;
    const seen=new Set([state.recent?.[id]]);
    for(let d=today-6;d<today;d++){
      const rows=state.logs?.[d];
      if(complete(rows))seen.add(rows.find(r=>r.id===id)?.index);
    }
    for(let step=0;step<count;step++){
      const index=(first+step)%count;
      if(!seen.has(index))return index;
    }
    return first;
  }
  return Object.freeze({groups,name,choose,slot,recall,example,complete});
})();
