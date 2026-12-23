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

  // The synced log retains seven dates. There is no time of day on an
  // attempt, so a correct answer on the return date might predate marking.
  function lastAttempt(state,id,today,returnedDay){
    for(let d=today-1;d>=returnedDay;d--){
      const rows=state.logs?.[d];
      if(!state.days?.includes(d)||!Array.isArray(rows)||rows.length!==3||
          new Set(rows.map(r=>r?.id)).size!==3)continue;
      const row=rows.find(r=>r?.id===id);
      if(!row||typeof row.correct!=='boolean'||!Number.isInteger(row.index)||
          row.index<0||row.index>=(id===0||id===16?9:16))continue;
      // An independent answer on a later day retires this recommendation.
      // A hint or unknown hint history gets a day off before another try.
      if(d===today-1||(d>returnedDay&&row.correct&&row.hintUsed===false))return null;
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
  return Object.freeze({groups,name,choose,slot});
})();
