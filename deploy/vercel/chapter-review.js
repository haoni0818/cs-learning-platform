'use strict';

// A later Daily question can check a quick-check mistake. The planner owns
// the slot. Nothing here creates a review, a grade or a mastery win.
window.ChapterReview=(()=>{
  const list=a=>Array.isArray(a)?a:[];
  const index=(n,limit)=>Number.isSafeInteger(n)&&n>=0&&n<limit;
  const day=n=>index(n,3000000);
  const key=q=>typeof q?.prompt==='string'?
    q.prompt.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase():'';

  function eligible(state,id,today,topics){
    const recall=window.GuestRecall;
    if(!index(id,4096)||!day(today)||!Array.isArray(topics)||recall?.inHoliday?.(today)!==false||
        typeof recall.dueFor!=='function'||typeof recall.pick!=='function')return;
    const bank=skill=>index(skill,4096)?list(topics[Math.floor(skill/4)]?.skills?.[skill%4]?.items):[];
    const items=bank(id);
    if(items.length<2||items.length>256)return;
    // Correcting the exact question does not demonstrate delayed recall.
    // Wait a full calendar boundary after the latest miss on this skill.
    const pending=list(state?.skillMisses?.[id]).slice(0,items.length).filter(m=>
      m?.quickCheck===true&&index(m.via,16)&&(m.via&4)&&typeof m.corrected==='boolean'&&
      day(m.quickDay)&&m.quickPassed===undefined&&index(m.index,items.length)&&key(items[m.index]));
    if(!pending.length)return;
    const latest=Math.max(...pending.map(m=>m.quickDay));
    const due=recall.dueFor(latest,0,false);
    if(!day(due)||due<=latest||today<due)return;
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
    if(fresh.length)return {fresh,pending,due,preferred};
  }

  function pick(state,id,today,topics){
    const options=eligible(state,id,today,topics);
    if(!options)return null;
    const {fresh,due,preferred}=options;
    const index=fresh.includes(preferred)?preferred:fresh[(today+id)%fresh.length];
    return {id,index,due};
  }

  // Call before the ordinary Daily recorder updates recent and wins.
  // A scheduled question can use its own rotation if it is also fresh.
  function confirm(state,id,index,today,right,used,topics){
    if(right!==true||used!==false)return false;
    const options=eligible(state,id,today,topics);
    if(!options?.fresh.includes(index))return false;
    for(const miss of options.pending)miss.quickPassed=today;
    return true;
  }
  return Object.freeze({pick,confirm});
})();
