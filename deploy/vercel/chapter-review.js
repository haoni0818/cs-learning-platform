'use strict';

// A later Daily or Practice question can check a quick-check mistake.
// Nothing here creates a review, a grade or a mastery win.
window.ChapterReview=(()=>{
  const list=a=>Array.isArray(a)?a:[];
  const index=(n,limit)=>Number.isSafeInteger(n)&&n>=0&&n<limit;
  const day=n=>index(n,3000000);
  const key=q=>typeof q?.prompt==='string'?
    q.prompt.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase():'';

  // Older banks have one operation per skill. Newer banks can distinguish
  // conversions in opposite directions within a single skill.
  const same=(id,a,b)=>window.GuestRecall.sameOperation?.(id,a,b)??true;
  function tracks(state,id){
    const stored=state?.reviews?.[id];
    if(!stored?.others)return stored?[stored]:[];
    // Where available, use the scheduler's validation and ordering.
    const head=window.GuestRecall?.cleanReview?.(state,id)??stored;
    return head?[head,...list(head.others).slice(0,3).filter(Boolean)]:[];
  }

  // Only a pending chapter check needs longer memory than recent and the
  // three wins. Snapshot the outgoing evidence before another answer can
  // replace it. The values are public variant numbers, never answer text.
  function note(state,id,variant){
    const recall=window.GuestRecall;
    if(!recall?.pendingCheck?.(state,id)||!recall.variant(id,variant))return;
    const seen=new Set();
    function add(i){if(recall.variant(id,i))seen.add(i);}
    for(const i of list(state.checkSeen?.[id]).slice(0,256))add(i);
    for(const i of list(state.skillWins?.[id]))add(i);
    for(const row of tracks(state,id)){
      add(row?.sourceItem);add(row?.lastItem);
      for(const i of list(row?.used))add(i);
    }
    for(const log of Object.values(state.logs||{})){
      for(const q of list(log))if(q?.id===id)add(q.index);
    }
    for(const review of Object.values(state.chapterChecks||{})){
      for(const run of [review?.first,review?.retry]){
        if(!Array.isArray(run?.results))continue;
        for(const q of list(run.items).slice(0,run.results.length+Number(!run.feedback))){
          if(q?.skill===id)add(q.variant);
        }
      }
    }
    add(state.reviewHints?.[id]?.index);
    add(state.recent?.[id]);add(variant);
    (state.checkSeen??={})[id]=[...seen];
  }

  function eligible(state,id,today,topics,manual=false,source,allowRepeat=false){
    const recall=window.GuestRecall;
    if(!index(id,4096)||!day(today)||!Array.isArray(topics)||!recall||(!manual&&recall.inHoliday?.(today)!==false)||
        typeof recall.dueFor!=='function'||typeof recall.pick!=='function')return;
    const bank=skill=>index(skill,4096)?list(topics[Math.floor(skill/4)]?.skills?.[skill%4]?.items):[];
    const items=bank(id);
    if(items.length<2||items.length>256||(source!==undefined&&!index(source,items.length)))return;
    // Correcting the exact question does not demonstrate delayed recall.
    // Each operation has its own clock, measured from its latest miss.
    const groups=[];
    for(const m of list(state?.skillMisses?.[id]).slice(0,items.length)){
      if(m?.quickCheck!==true||!index(m.via,16)||!(m.via&4)||typeof m.corrected!=='boolean'||
          !day(m.quickDay)||m.quickPassed!==undefined||!index(m.index,items.length)||!key(items[m.index])||
          (source!==undefined&&!same(id,source,m.index)))continue;
      const group=groups.find(g=>same(id,g[0].index,m.index));
      if(group)group.push(m);
      else groups.push([m]);
    }
    const prior=tracks(state,id),ready=[];
    for(const pending of groups){
      // A future scheduled check owns only its operation. Older schedules
      // without an operation identifier retain the whole skill.
      if(!manual&&prior.some(row=>row.due>today&&(!index(row.sourceItem,items.length)||
          same(id,row.sourceItem,pending[0].index))))continue;
      const latest=Math.max(...pending.map(m=>m.quickDay));
      const due=recall.dueFor(latest,0,false);
      if(day(due)&&due>latest&&today>=latest&&(manual||today>=due)){
        ready.push({pending,due,first:Math.min(...pending.map(m=>m.quickDay))});
      }
    }
    if(!ready.length)return;
    const preferred=recall.pick(state,id,today,items.length);
    if(!index(preferred,items.length))return;

    // Prompts can be shared across skills. Compare the words, not just
    // variant numbers. No answer, learner text or prompt goes into storage.
    const seen=new Set();
    function avoid(skill,variant){
      if(index(variant,256))seen.add(key(bank(skill)[variant]));
    }
    for(const [skill,rows] of Object.entries(state.skillMisses)){
      for(const m of list(rows))avoid(Number(skill),m?.index);
    }
    for(const [skill,variant] of Object.entries(state.recent||{}))avoid(Number(skill),variant);
    for(const [skill,wins] of Object.entries(state.skillWins||{})){
      for(const variant of list(wins))avoid(Number(skill),variant);
    }
    for(const [skill,variants] of Object.entries(state.checkSeen||{})){
      for(const variant of list(variants))avoid(Number(skill),variant);
    }
    for(const review of Object.values(state.chapterChecks||{})){
      for(const run of [review?.first,review?.retry]){
        // When paused on a question, its prompt is already visible. While
        // feedback is open, the next planned prompt has not been shown yet.
        if(!Array.isArray(run?.results))continue;
        const shown=run.results.length+Number(!run.feedback);
        for(const q of list(run.items).slice(0,shown))avoid(q?.skill,q?.variant);
      }
    }
    for(const log of Object.values(state.logs||{})){
      for(const row of list(log))avoid(row?.id,row?.index);
    }
    for(const row of prior){
      avoid(id,row.sourceItem);
      avoid(id,row.lastItem);
      for(const variant of list(row.used))avoid(id,variant);
    }
    avoid(id,state.reviewHints?.[id]?.index);
    // Reservations are not evidence of seeing a question. An active
    // session must still be able to confirm its own pinned prompt.
    const held=new Set();
    if(!manual&&source===undefined){
      for(const q of unfinished(state,today)){
        if(q.id!==id&&index(q.variant,256))held.add(key(bank(q.id)[q.variant]));
      }
    }
    const fresh=[];
    items.forEach((q,i)=>{
      const prompt=key(q);
      if(prompt&&!seen.has(prompt)&&!held.has(prompt))fresh.push(i);
    });
    let repeat;
    for(const {pending,due} of ready.sort((a,b)=>a.due-b.due||a.first-b.first)){
      const choices=fresh.filter(i=>same(id,pending[0].index,i));
      if(choices.length)return {fresh:choices,pending,due,preferred};
      if(allowRepeat&&!repeat){
        const source=pending[0].index;
        const others=items.map((_,i)=>i).filter(i=>key(items[i])&&!held.has(key(items[i]))&&
          same(id,source,i)&&key(items[i])!==key(items[source]));
        if(others.length){
          const last=others.indexOf(state.recent?.[id]);
          repeat={id,index:others[(last+1)%others.length],due,repeat:true};
        }
      }
    }
    return repeat;
  }

  function exhausted(state,id,variant,today,topics){
    return !!state.skillMisses?.[id]&&eligible(state,id,today,topics,true,variant,true)?.repeat===true;
  }

  function pick(state,id,today,topics){
    const options=eligible(state,id,today,topics);
    return options?selection(id,today,options):null;
  }
  function selection(id,today,options){
    const {fresh,due,preferred}=options;
    const index=fresh.includes(preferred)?preferred:fresh[(today+id)%fresh.length];
    return {id,index,due};
  }

  function* unfinished(state,today){
    for(const [slot,run] of Object.entries(state.sessions||{})){
      if(!run||run.cards)continue;
      if(['daily','single','scheduled'].includes(slot)&&run.day!==today)continue;
      const ids=list(run.ids),done=list(run.results).length;
      for(let i=done;i<ids.length;i++){
        const id=ids[i];
        const variant=(i===(run.pos??done)?run.item:undefined)??run.variants?.[id]??
          (run.quick?.id===id?run.quick.index:undefined);
        yield {id,variant};
      }
    }
    for(const check of Object.values(state.chapterChecks||{})){
      for(const run of [check?.first,check?.retry]){
        for(const q of list(run?.items).slice(list(run?.results).length))yield {id:q?.skill,variant:q?.variant};
      }
    }
  }

  function reserved(state,id,today,delayed=false){
    if(tracks(state,id).some(row=>row.due!=null&&(!delayed||!day(row.due)||row.due<=today)))return true;
    for(const q of unfinished(state,today))if(q.id===id)return true;
    return false;
  }

  function dailyPick(state,id,today,topics){
    if(!state?.skillMisses?.[id]||reserved(state,id,today,true))return null;
    return pick(state,id,today,topics);
  }

  // A corrected original or a newer chapter round can hide a pending check
  // from the immediate practice list. Use the same due clock as Daily.
  function duePractice(state,topic,topics,today,allowRepeat=false){
    if(!state||!index(topic,1024)||!day(today)||!Array.isArray(topics))return;
    const sessions=state.sessions||{};
    if(sessions['skills-'+topic]||Math.floor(sessions.focus?.ids?.[0]/4)===topic)return;
    const skills=list(topics[topic]?.skills);
    let first,repeat;
    for(let j=0;j<Math.min(skills.length,4);j++){
      const id=topic*4+j;
      if(!state.skillMisses?.[id]||reserved(state,id,today,true))continue;
      const options=eligible(state,id,today,topics,false,undefined,allowRepeat);
      if(options?.repeat){
        if(!repeat||options.due<repeat.due)repeat={...options,name:skills[j].name};
      }else if(options&&(!first||options.due<first.due)){
        first={...selection(id,today,options),name:skills[j].name};
      }
    }
    return first??repeat;
  }

  // Ordinary practice must leave a different question for the delayed
  // check. Two variant numbers with the same wording count as one prompt.
  function practiceIndex(state,id,today,topics,preferred,{daily=false,options}={}){
    if(!state?.skillMisses?.[id]||state.reviews?.[id]?.due!=null)return preferred;
    const items=list(topics?.[Math.floor(id/4)]?.skills?.[id%4]?.items);
    if(!index(preferred,items.length))return preferred;
    options??=eligible(state,id,today,topics,true,preferred);
    if(!options||!options.fresh.includes(preferred))return preferred;
    // A due Daily answer can itself confirm the check. Before then keep
    // the final distinct prompt, without treating this Daily as a rival.
    if(daily&&today>=options.due&&!window.GuestRecall.inHoliday(today))return preferred;
    const run=state.sessions?.daily;
    const held=!daily&&run?.day===today&&list(run.ids).slice(list(run.results).length).includes(id);
    const pinned=held&&((run.ids[run.pos]===id?run.item:undefined)??run.variants?.[id]??
      (run.quick?.id===id?run.quick.index:options.preferred));
    const other=options.fresh.find(i=>key(items[i])!==key(items[preferred]));
    if(other!==undefined)return held&&key(items[pinned])===key(items[preferred])?other:preferred;
    const seen=items.map((_,i)=>i).filter(i=>key(items[i])&&same(id,preferred,i)&&!options.fresh.includes(i));
    // Prefer a prior example over the missed original. With just two
    // questions the original itself is the only safe practice item.
    return seen.find(i=>!options.pending.some(m=>key(items[m.index])===key(items[i])))??seen[0]??preferred;
  }

  // A learner may choose practice immediately. Lead with another example
  // of a current gap, without awarding or bringing forward a delayed check.
  function practice(state,topic,topics,today){
    const net=window.GuestNetworks,recall=window.GuestRecall;
    if(!index(topic,1024)||!topics?.[topic]||!day(today)||!net||!recall)return;
    const chapter=net.notesChapter(null,topic);
    const saved=state.chapterChecks?.[chapter],session=state.sessions||{};
    if(!saved||session['skills-'+topic]||Math.floor(session.focus?.ids?.[0]/4)===topic)return;
    let ready=[];
    for(const run of [saved.first,saved.retry]){
      if(!Array.isArray(run?.results))continue;
      list(run.items).slice(0,5).forEach((item,pos)=>{
        const {skill,variant}=item||{};
        if(!index(skill,4096)||Math.floor(skill/4)!==topic||
            !index(variant,list(topics[topic].skills?.[skill%4]?.items).length))return;
        if(run.results[pos]===true)ready=ready.filter(q=>q.skill!==skill||!same(skill,q.variant,variant));
        if(run.results[pos]===false&&list(state.skillMisses?.[skill]).some(m=>
          m?.index===variant&&m.quickCheck===true&&m.corrected===false&&day(m.quickDay)&&
          m.quickDay<=today&&m.quickPassed===undefined))ready.push({skill,variant});
      });
    }
    for(const {skill:id,variant} of ready){
      if(reserved(state,id,today))continue;
      // A fresh win can end immediate practice. A prior win on the very
      // item just missed cannot dismiss it or count as delayed recall.
      const recent=state.recent?.[id];
      if(recent!==variant&&index(recent,256)&&same(id,variant,recent)&&recall.wins(state,id).includes(recent))continue;
      const options=eligible(state,id,today,topics,true,variant);
      if(!options)continue;
      const {preferred,fresh}=options;
      const next=practiceIndex(state,id,today,topics,fresh.includes(preferred)?preferred:fresh[0],{options});
      if(key(topics[topic].skills[id%4].items[next])===key(topics[topic].skills[id%4].items[variant]))continue;
      return {id,index:next,name:topics[topic].skills[id%4].name};
    }
    // A correction can close the original mistake before the independent
    // check is due. Keep early practice on that operation and reserve the
    // last unused example, even if the normal rotation prefers another task.
    const skills=list(topics[topic].skills);
    for(let j=0;j<skills.length;j++){
      const id=topic*4+j;
      if(!state.skillMisses?.[id]||reserved(state,id,today))continue;
      const options=eligible(state,id,today,topics,true);
      if(!options||options.due<=today||!options.pending.some(m=>m.corrected))continue;
      const next=practiceIndex(state,id,today,topics,options.fresh[0],{options});
      if(options.pending.some(m=>key(skills[j].items[next])===key(skills[j].items[m.index])))continue;
      return {id,index:next,name:skills[j].name};
    }
  }

  // Call before the ordinary recorder updates recent and wins.
  // A scheduled question can use its own rotation if it is also fresh.
  function confirm(state,id,index,today,right,used,topics){
    if(right!==true||used!==false)return false;
    const options=eligible(state,id,today,topics,false,index);
    if(!options?.fresh.includes(index))return false;
    for(const miss of options.pending)miss.quickPassed=today;
    if(state.checkSeen&&!window.GuestRecall.pendingCheck(state,id))delete state.checkSeen[id];
    return true;
  }
  // A new practice batch must not repeat the original wording, even if
  // two bank entries have different variant numbers. Keep the normal
  // rotation preference whenever it supplies a different question.
  function similar(state,topics,rows,today){
    const recall=window.GuestRecall,variants={};
    const avoid=new Set(rows.map(row=>key(row.item)));
    for(const {id,index:source} of rows){
      const items=topics[Math.floor(id/4)]?.skills?.[id%4]?.items;
      if(!Array.isArray(items)||!index(source,items.length))continue;
      const preferred=recall.pick(state,id,today,items.length);
      const usable=(q,i)=>key(q)&&!avoid.has(key(q))&&same(id,source,i);
      const candidate=usable(items[preferred],preferred)?preferred:items.findIndex(usable);
      const next=practiceIndex(state,id,today,topics,candidate);
      if(!index(next,items.length)||!usable(items[next],next))continue;
      variants[id]=next;
      avoid.add(key(items[next]));
    }
    return variants;
  }
  return Object.freeze({pick,dailyPick,confirm,note,exhausted,duePractice,practice,practiceIndex,similar});
})();
