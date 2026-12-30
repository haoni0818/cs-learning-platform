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
  // Week 1, indexed by the printed question and part, never by display order.
  // Values are [marks, Daily 3 skill]. A missing second value means the
  // exercise bank cannot test that task directly (e.g. describing BCD uses).
  const parts={
    '9618_s24_13_q1':{a:[4,0],b:[1],c:[1,7],di:[1],dii:[2]},
    '9618_w22_13_q9':{ai:[1,2],aii:[1],b:[2]},
    '9618_w23_12_q3':{a:[1,0],bi:[1,5],bii:[1,3],biii:[1],c:[2]},
    '9618_s25_12_q2':{a:[2],bi:[1,6],bii:[2],c:[2]},
    '9618_s22_11_q1':{a:[1,0],b:[1,5],c:[2],d:[1]},
    '9618_s23_12_q4':{a:[1],b:[2,4],c:[2],d:[1]},
    '9618_s26_13_q6':{a:[4],b:[2],c:[1,6],d:[1]},
    '9618_w25_11_q1':{ai:[1,2],aii:[1,3],aiii:[2,6],bi:[1],bii:[2,7]}
  };
  function recommend(id,mark,max,comment=''){
    if(typeof id!=='string'||!Object.hasOwn(parts,id)||!Number.isInteger(mark)||mark<0||mark>=max||
       typeof comment!=='string'||comment.length>400)return;
    const layout=parts[id];
    if(Object.values(layout).reduce((n,[m])=>n+m,0)!==max)return;
    const graded=new Map(),printed=id.split('_').at(-1);
    let earned=0,missed=0;
    for(const line of comment.split(/\r\n?|\n/)){
      const match=/^\s*(q\d{1,2})?\s*\(([a-z])\)(?:\s*\((i{1,3})\))?\s+(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*[-–—:]\s*(.*))?\s*$/i.exec(line);
      if(!match)continue;
      const [,question,letter,numeral='',score,outOf,note='']=match;
      const part=(letter+numeral).toLowerCase();
      if(question&&question.toLowerCase()!==printed||graded.has(part)||
         layout[part]?.[0]!==Number(outOf)||Number(score)>Number(outOf))return;
      graded.set(part,{score:Number(score),note});
      earned+=Number(score);missed+=Number(outOf)-Number(score);
    }
    if(earned>mark||missed>max-mark)return;
    let best,loss=0;
    for(const [part,[points,topic]] of Object.entries(layout)){
      // Without a submark only count a loss that is mathematically certain:
      // even awarding ALL remaining credit to this part would not fill it.
      const row=graded.get(part),shortfall=points-(row?.score??(mark-earned));
      if(shortfall<=loss)continue;
      let target=topic;
      if(id==='9618_s25_12_q2'&&part==='a'){
        // Two independent outputs. One lost mark alone does not identify one.
        const note=row?.note||'';
        const binaryMiss=/\b(?:missing|wrong|incorrect)\s+(?:12-bit\s+)?binary\b|\bbinary(?:\s+answer)?\s+(?:is\s+|was\s+)?(?:missing|wrong|incorrect)\b/i.test(note);
        if(shortfall===2||binaryMiss&&!/\bhex(?:adecimal)?\b/i.test(note))target=1;
      }
      if(skill(target)){best=target;loss=shortfall;}
    }
    return best;
  }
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
    if(window.GuestRecall?.networks?.skills.includes(id))return row.index<(window.GuestNetworks?.variantCount?.(id)??4);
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
  function recall(state,id,returnedDay,today,paper,accept){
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
      const row=rows.find(r=>r.id===id&&(!accept||accept(r.index)));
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
    // Use only skills on returned losses. A draft never changes a live round.
    const assigned=new Set();
    for(const gap of gaps){
      if(!Number.isInteger(gap?.mark)||!Number.isInteger(gap.max)||gap.mark<0||gap.mark>=gap.max)continue;
      // A pre-existing return may have no link. Only use deductions that
      // its score alone proves, without fetching comments or changing history.
      const target=Object.hasOwn(gap,'skill')?gap.skill:recommend(gap.id,gap.mark,gap.max);
      if(skill(target))assigned.add(target);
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
  function example(state,id,today,count,paper,accept){
    const first=window.GuestRecall.pick(state,id,today,count);
    if(!reviewable(id)||!Number.isInteger(first))return first;
    const seen=new Set([state.recent?.[id],...(accept?window.GuestRecall.wins(state,id):[])]);
    for(let d=today-6;d<today;d++){
      const rows=state.logs?.[d];
      if(complete(rows))seen.add(rows.find(r=>r.id===id)?.index);
    }
    const held=window.GuestRecall.chapterHolds?.(state,id,today);
    let fallback;
    for(let step=0;step<count;step++){
      const index=(first+step)%count;
      if(held?.has(index)||accept&&!accept(index))continue;
      if(index!==state.recent?.[id])fallback??=index;
      if(!seen.has(index))return index;
    }
    return accept?fallback??null:first;
  }
  return Object.freeze({groups,name,recommend,choose,slot,recall,example,complete});
})();
