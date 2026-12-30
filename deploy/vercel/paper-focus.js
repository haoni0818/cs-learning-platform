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
  // Each row identifies the operation on the printed paper, its first
  // stable variant index and an optional separate step-by-step example.
  // Use the question ID, not its position in the assigned paper.
  const operations=new Map([
    ['9618_s24_13_q1/0',[0,'Binary and decimal prefixes']],
    ['9618_w23_12_q3/0',[0,'Binary and decimal prefixes']],
    ['9618_s22_11_q1/0',[0,'Binary and decimal prefixes']],
    ['9618_w22_13_q9/2',[0,'8-bit binary to hex',1]],
    ['9618_w23_12_q3/5',[16,'Write 12-bit two’s complement']],
    ['9618_w23_12_q3/3',[16,'BCD to denary',2]],
    ['9618_s25_12_q2/1',[16,'Write unsigned 12-bit binary',3]],
    ['9618_s25_12_q2/6',[0,'Read signed 8-bit values']],
    ['9618_s22_11_q1/5',[0,'Write 8-bit two’s complement',4]],
    ['9618_s26_13_q6/6',[16,'Read positive 12-bit values',6]],
    ['9618_w25_11_q1/2',[16,'12-bit binary to hex']],
    ['9618_w25_11_q1/3',[20,'Denary to 12-bit BCD']],
    ['9618_w25_11_q1/6',[20,'Read negative 12-bit values',7]]
  ]);
  const operation=(paper,id)=>typeof paper==='string'&&skill(id)?operations.get(paper+'/'+id):undefined;
  const label=(paper,id)=>operation(paper,id)?.[1]??name(id);
  // Projection links carry public skill and task indices only. An older
  // link without a suffix starts at the original task (source zero).
  function projection(paper,id){
    return {id,source:operation(paper,id)?.[0],label:label(paper,id)};
  }
  function projectedSkill(id,source,bank){
    if(!bank?.items?.length)return;
    if(!skill(id))return source===undefined?bank:undefined;
    const anchor=source??0;
    const task=[...operations].find(([key,op])=>key.endsWith('/'+id)&&op[0]===anchor);
    if(!task)return source===undefined?bank:undefined;
    if(!bank.items[anchor])return;
    // Filter once so Try another example stays in this direction and
    // width. The preview never needs a learner profile or paper reference.
    const items=bank.items.filter((_,i)=>window.GuestRecall.sameOperation(id,anchor,i));
    return items.length?{name:task[1][1],items}:undefined;
  }
  // Mistakes and chapter checks have a variant reference but no paper ID.
  const labels={
    0:['Compare KiB and kB','Bytes to KiB'],
    1:['Write 8-bit binary','Write 12-bit binary'],
    2:['8-bit binary to hex','12-bit binary to hex'],
    3:['Denary to 8-bit BCD','BCD to denary','Denary to 12-bit BCD'],
    5:['Write 8-bit two’s complement','Write 12-bit two’s complement'],
    6:['Read signed 8-bit values','Read positive 12-bit values','Read negative 12-bit values'],
    14:['Bitmap with header','Pixel data in bits','Pixel data in bytes']
  };
  function variantLabel(id,index){
    const choice=window.GuestNetworks?.choiceLabel?.(id,index);
    if(choice)return choice;
    const kind=window.GuestNetworks?.traceKind?.(id,index);
    if(kind==='stack')return 'Stack operations';
    if(kind==='queue')return 'Queue operations';
    if(skill(id)&&labels[id]&&Number.isInteger(index)&&index>=0&&index<window.GuestRecall.size(id))
      return labels[id][window.GuestRecall.operationGroup(id,index)];
  }
  // An optional practice button can outlive the schedule. Honour the
  // operation named on the button even after the last scheduled review.
  function practice(state,id,index,today){
    if(!variantLabel(id,index))return;
    const operation=window.GuestNetworks?.choiceOperation?.(id,index);
    const r=window.GuestRecall,count=r.size(id);
    const start=r.pick(state,id,today,count);
    if(!Number.isInteger(start))return;
    const seen=new Set([state.recent?.[id],...r.wins(state,id),
      ...(state.skillMisses?.[id]||[]).map(m=>m.index)]);
    let fallback;
    for(let n=0;n<count;n++){
      const next=(start+n)%count;
      if(next===index||!r.sameOperation(id,index,next))continue;
      if(operation!==undefined&&window.GuestNetworks.choiceOperation(id,next)!==operation)continue;
      if(!seen.has(next))return next;
      if(next!==state.recent?.[id])fallback??=next;
    }
    return fallback;
  }
  const walkthrough=(paper,id)=>operation(paper,id)?.[2];
  function matches(paper,id,index){
    const row=operation(paper,id);
    return !row||window.GuestRecall.sameOperation(id,row[0],index);
  }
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
  // A printed submark is evidence only if the entire set fits this paper
  // and the total, unless the teacher has yet to select a mark.
  function feedback(id,mark,max,comment='',preview=false){
    if(typeof id!=='string'||typeof comment!=='string'||comment.length>400||
       (!preview&&(!Number.isInteger(mark)||mark<0||mark>max)))return;
    const layout=Object.hasOwn(parts,id)?parts[id]:null;
    const known=layout&&Object.values(layout).reduce((n,[m])=>n+m,0)===max;
    const graded=new Map(),printed=id.split('_').at(-1),lines=[];
    let earned=0,missed=0;
    for(const line of comment.split(/\r\n?|\n/)){
      const match=/^\s*((q\d{1,2})?\s*\(([a-z])\)(?:\s*\((i{1,3})\))?)\s+(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*[-–—:]\s*(.*))?\s*$/i.exec(line);
      if(!match){
        if(/^\s*(?:q\d+\s*)?\(.*\d\s*\/\s*\d/i.test(line))return;
        lines.push({text:line});
        continue;
      }
      const [,label,question,letter,numeral='',score,outOf,note='']=match;
      const part=(letter+numeral).toLowerCase();
      if(!known||question&&question.toLowerCase()!==printed||graded.has(part)||
         layout[part]?.[0]!==Number(outOf)||Number(score)>Number(outOf))return;
      graded.set(part,{score:Number(score),note});
      lines.push({key:part,part:label.trim(),score:Number(score),max:Number(outOf),text:note});
      earned+=Number(score);missed+=Number(outOf)-Number(score);
    }
    if(preview||!known)return {lines};
    if(earned>mark||missed>max-mark)return;
    const bcd=(id==='9618_w23_12_q3'||id==='9618_s25_12_q2')&&graded.get('c')?.score<2;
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
    return {lines,missed,bcd,skill:best};
  }
  function recommend(id,mark,max,comment=''){
    return feedback(id,mark,max,comment)?.skill;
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
    if(skill(id))return row.index<window.GuestRecall.size(id);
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
      const row=rows.find(r=>r.id===id&&matches(paper,id,r.index)&&(!accept||accept(r.index)));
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
  function lastAttempt(state,id,today,returnedDay,paper){
    for(let d=today-1;d>=returnedDay;d--){
      const rows=state.logs?.[d];
      if(!state.days?.includes(d)||!complete(rows))continue;
      const row=rows.find(r=>r.id===id);
      if(!row)continue;
      if(d===today-1)return null;
      if(!matches(paper,id,row.index))continue;
      if(d>returnedDay&&row.correct&&row.hintUsed===false){
        // Leave two full days before a second independent check. Retire it
        // once the learner succeeds on different examples on separate days.
        const report=recall(state,id,returnedDay,today,paper);
        if(today-d<3||report?.status!=='independent')return null;
      }
      return d;
    }
    return -1;
  }

  // Returning an old submission late must not undo subsequent practice.
  // Require a newer receipt and three dated, independent examples of the
  // same operation before spending a spare Daily slot on one confirmation.
  function confirmationIndex(status,state,today,{paper,id}){
    const bank=window.GuestRecall,source=operation(paper,id)?.[0];
    if(source===undefined||typeof status.received!=='string'||!Array.isArray(state.days))return;
    const stamp=Date.parse(status.received);
    if(!Number.isFinite(stamp)||new Date(stamp).toISOString()!==status.received)return;
    const submitted=Math.floor((stamp+8*3600000)/86400000);
    if(submitted>status.returnedDay||submitted<today-6)return;
    const count=bank.size(id),same=i=>Number.isInteger(i)&&i>=0&&i<count&&matches(paper,id,i);
    const head=state.reviews?.[id];
    const prior=[head,...(Array.isArray(head?.others)?head.others:[])].find(r=>same(r?.sourceItem));
    if(!validDay(prior?.day)||prior.day>=submitted||prior.due!==null||
        prior.stage!==bank.target||prior.independent!==bank.target)return;
    const passes=prior.passes??prior.used;
    if(!Array.isArray(passes)||passes.length!==bank.target||new Set(passes).size!==bank.target||
        !passes.every(same)||passes.includes(prior.sourceItem)||!passes.includes(prior.lastItem))return;
    if(Object.values(state.sessions||{}).some(run=>!run?.cards&&Array.isArray(run?.ids)&&
        run.ids.slice(run.results?.length??0).includes(id)))return;
    const seen=new Set([prior.sourceItem,...passes,state.recent?.[id],...bank.wins(state,id),
      ...(bank.chapterHolds?.(state,id,today)??[])]);
    for(let day=today-6;day<=today;day++){
      if(!state.days.includes(day))continue;
      const rows=state.logs?.[day];
      if(!complete(rows)){if(day>=submitted)return;continue;}
      const row=rows.find(r=>r.id===id);
      if(!row)continue;
      // A check on the submission date may already be newer than the paper.
      if(day===today-1||day>=submitted&&same(row.index))return;
      seen.add(row.index);
    }
    const first=bank.pick(state,id,today,count);
    for(let step=0;step<count;step++){
      const i=(first+step)%count;
      if(same(i)&&!seen.has(i))return i;
    }
  }
  function target(status,state,today,ids,due=[],blocked=new Set()){
    const {version,returnedDay,gaps}=status||{};
    if(!Number.isInteger(version)||version<1||version>10||!Number.isSafeInteger(returnedDay)||returnedDay<0||
        !Number.isSafeInteger(today)||today<returnedDay||today-returnedDay>6||
        !Array.isArray(gaps)||!gaps.length||gaps.length>8||!state||(state.chapter||1)!==1||
        state.days?.includes(today)||state.sessions?.daily?.day===today||
        !Array.isArray(ids)||ids.length!==3||new Set(ids).size!==3)return null;
    // Use only skills on returned losses. A draft never changes a live round.
    const assigned=new Map();
    for(const gap of gaps){
      if(!Number.isInteger(gap?.mark)||!Number.isInteger(gap.max)||gap.mark<0||gap.mark>=gap.max)continue;
      // A pre-existing return may have no link. Only use deductions that
      // its score alone proves, without fetching comments or changing history.
      const target=Object.hasOwn(gap,'skill')?gap.skill:recommend(gap.id,gap.mark,gap.max);
      if(skill(target)){
        const key=target+'/'+(operation(gap.id,target)?.[0]??'any');
        if(!assigned.has(key))assigned.set(key,{id:target,paper:gap.id});
      }
    }
    const order=[...assigned.values()],canInsert=slot(state,ids,due,blocked)>=0;
    let next=null,oldest=today,confirmation=null;
    for(let i=0;i<order.length;i++){
      const candidate=order[(today-returnedDay+i)%order.length],{id,paper}=candidate;
      if(!free(id,state,due,blocked))continue;
      if(window.GuestRecall.mastered(state,id,operation(paper,id)?.[0])){
        if(!confirmation&&(canInsert||ids.includes(id))){
          const index=confirmationIndex(status,state,today,candidate);
          if(index!==undefined)confirmation={...candidate,index};
        }
        continue;
      }
      const last=lastAttempt(state,id,today,returnedDay,paper);
      if(last===null)continue;
      // A natural match needs no substitution, even with two scheduled reviews.
      if(ids.includes(id))return candidate;
      if(canInsert&&last<oldest){next=candidate;oldest=last;}
    }
    return next??confirmation;
  }
  const choose=(...args)=>target(...args)?.id??null;
  // A fresh Today summary can restore a label without storing a grade or a
  // paper reference in the profile. Do not infer one from a skill alone.
  function resume(status,round,today){
    const {version,gaps,returnedDay}=status||{};
    if(!Number.isInteger(version)||version<1||version>10||!Array.isArray(gaps)||gaps.length>8||
       !validDay(today)||!validDay(returnedDay)||today<returnedDay||today-returnedDay>6||
       round?.day!==today||round.weeklySkill!=null||round.catchUp||round.optional||
       !Array.isArray(round.ids)||round.ids.length!==3||Object.keys(round.variants||{}).length!==1)return null;
    const found=[];
    for(const gap of gaps){
      if(!Number.isInteger(gap?.mark)||!Number.isInteger(gap.max)||gap.mark<0||gap.mark>=gap.max)continue;
      const paper=gap.id,id=Object.hasOwn(gap,'skill')?gap.skill:recommend(paper,gap.mark,gap.max);
      if(!operation(paper,id)||!round.ids.includes(id)||round.scheduled?.includes(id))continue;
      const index=round.variants[id];
      if(Number.isInteger(index)&&index>=0&&index<window.GuestRecall.size(id)&&matches(paper,id,index))
        found.push({id,paper,returnedDay});
    }
    return found.length===1?found[0]:null;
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
      if(!matches(paper,id,index)||held?.has(index)||accept&&!accept(index))continue;
      if(index!==state.recent?.[id])fallback??=index;
      if(!seen.has(index))return index;
    }
    return accept||operation(paper,id)?fallback??null:first;
  }
  return Object.freeze({groups,name,label,projection,projectedSkill,variantLabel,practice,walkthrough,matches,feedback,recommend,choose,target,resume,slot,recall,example,complete});
})();
