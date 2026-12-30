'use strict';

// A later Daily question can check a quick-check mistake. The planner owns
// the slot. Nothing here creates a review, a grade or a mastery win.
window.ChapterReview=(()=>{
  const list=a=>Array.isArray(a)?a:[];
  const index=(n,limit)=>Number.isSafeInteger(n)&&n>=0&&n<limit;
  const day=n=>index(n,3000000);
  const key=q=>typeof q?.prompt==='string'?
    q.prompt.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase():'';

  // Older banks have one operation per skill. Newer banks can distinguish
  // conversions in opposite directions within a single skill.
  const same=(id,a,b)=>window.GuestRecall.sameOperation?.(id,a,b)??true;

  function eligible(state,id,today,topics,manual=false,source){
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
    const ready=[];
    for(const pending of groups){
      const latest=Math.max(...pending.map(m=>m.quickDay));
      const due=recall.dueFor(latest,0,false);
      if(day(due)&&due>latest&&today>=latest&&(manual||today>=due))ready.push({pending,due});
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
    const prior=state.reviews?.[id];
    avoid(id,prior?.sourceItem);
    avoid(id,prior?.lastItem);
    for(const variant of list(prior?.used))avoid(id,variant);
    avoid(id,state.reviewHints?.[id]?.index);
    const fresh=[];
    items.forEach((q,i)=>{
      const prompt=key(q);
      if(prompt&&!seen.has(prompt))fresh.push(i);
    });
    for(const {pending,due} of ready.sort((a,b)=>a.due-b.due)){
      const choices=fresh.filter(i=>same(id,pending[0].index,i));
      if(choices.length)return {fresh:choices,pending,due,preferred};
    }
  }

  function pick(state,id,today,topics){
    const options=eligible(state,id,today,topics);
    if(!options)return null;
    const {fresh,due,preferred}=options;
    const index=fresh.includes(preferred)?preferred:fresh[(today+id)%fresh.length];
    return {id,index,due};
  }

  // A learner may choose practice immediately. Lead with a new variant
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
      if(state.reviews?.[id]?.due!=null||
          Object.values(session).some(s=>!s?.cards&&s?.day===today&&list(s.ids).includes(id)))continue;
      // A fresh win can end immediate practice. A prior win on the very
      // item just missed cannot dismiss it or count as delayed recall.
      const recent=state.recent?.[id];
      if(recent!==variant&&index(recent,256)&&same(id,variant,recent)&&recall.wins(state,id).includes(recent))continue;
      const options=eligible(state,id,today,topics,true,variant);
      if(!options)continue;
      const {preferred,fresh}=options;
      return {id,index:fresh.includes(preferred)?preferred:fresh[0],name:topics[topic].skills[id%4].name};
    }
  }

  // Call before the ordinary Daily recorder updates recent and wins.
  // A scheduled question can use its own rotation if it is also fresh.
  function confirm(state,id,index,today,right,used,topics){
    if(right!==true||used!==false)return false;
    const options=eligible(state,id,today,topics,false,index);
    if(!options?.fresh.includes(index))return false;
    for(const miss of options.pending)miss.quickPassed=today;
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
      const next=usable(items[preferred],preferred)?preferred:items.findIndex(usable);
      if(!index(next,items.length))continue;
      variants[id]=next;
      avoid.add(key(items[next]));
    }
    return variants;
  }
  return Object.freeze({pick,confirm,practice,similar});
})();
