'use strict';

// In-memory references only. Render the selected item from the original
// topics array. Never copy answers, learner input or hints into a plan.
window.ChapterBank=(()=>{
  const list=value=>Array.isArray(value)?value:[];
  const index=n=>Number.isSafeInteger(n)&&n>=0;
  const keyOf=item=>typeof item?.prompt==='string'?
    item.prompt.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase():'';

  function build({topics=[],state={},chapter,day,daily}={}){
    const items=[],exclude=new Set(),seen=new Set(),weak=new Set();
    const result=()=>({items,exclude:[...exclude],seen:[...seen],weak:[...weak]});
    if(!index(chapter)||chapter<1||chapter>20||!Array.isArray(topics))return result();
    const net=window.GuestNetworks,recall=window.GuestRecall;
    const skills=new Set(),keys=new Set();
    // GuestNetworks uses course key 3 for all G12 and shifts later AS
    // course keys by one. Resolve by topic, including appended exam points.
    topics.forEach((topic,i)=>{
      if((net?.notesChapter?.(null,i)??(i<6?1:null))!==chapter||
          typeof topic?.name!=='string'||!topic.name.trim())return;
      list(topic.skills).slice(0,4).forEach((entry,j)=>{
        const skill=i*4+j;
        list(entry?.items).forEach((item,variant)=>{
          const key=keyOf(item);
          if(!key)return;
          // Preserve shared keys across skills so ChapterCheck can choose
          // the best combination without presenting a prompt twice.
          items.push({chapter,topic:topic.name,skill,variant,key});
          skills.add(skill);keys.add(key);
        });
      });
    });
    if(!items.length)return result();
    const bank=id=>index(id)?list(topics[Math.floor(id/4)]?.skills?.[id%4]?.items):[];
    function mark(set,id,variant){
      if(!index(variant))return;
      const key=keyOf(bank(id)[variant]);
      if(keys.has(key))set.add(key);
    }
    const today=d=>index(day)&&d===day;
    for(const id of skills){
      mark(seen,id,state.recent?.[id]);
      for(const v of list(state.skillWins?.[id]))mark(seen,id,v);
      for(const miss of list(state.skillMisses?.[id])){
        if(!index(miss?.index)||!bank(id)[miss.index])continue;
        mark(seen,id,miss.index);
        if(!miss.corrected&&!recall?.resolvedCheck?.(miss,day))weak.add(id);
      }
      const hint=state.reviewHints?.[id];
      if(today(hint?.day))mark(exclude,id,hint.index);
      const review=state.reviews?.[id];
      if(!review)continue;
      mark(seen,id,review.sourceItem);
      mark(seen,id,review.lastItem);
      for(const v of list(review.used))mark(seen,id,v);
      if(today(review.day))mark(exclude,id,review.lastItem);
      if(index(review.due))weak.add(id);
    }
    for(const [d,rows] of Object.entries(state.logs||{})){
      for(const row of list(rows)){
        mark(seen,row?.id,row?.index);
        if(today(Number(d)))mark(exclude,row?.id,row?.index);
      }
    }
    function reserve(id,variant,teacher=false,paper){
      const size=bank(id).length;
      if(!size)return;
      if(!index(variant)&&index(day)){
        if(teacher)variant=window.PaperFocus?.example?.(state,id,day,size,paper);
        variant??=recall?.pick?.(state,id,day,size);
      }
      mark(exclude,id,variant);
    }
    for(const row of recall?.queue?.(state,day)||[]){
      if(row.status==='due')reserve(row.id);
    }
    // The daily preview has no saved session yet. The live player uses
    // the teacher's example only for its designated skill.
    const sessions=Object.values(state.sessions||{});
    if(daily&&!sessions.includes(daily))sessions.push(daily);
    for(const run of sessions){
      if(!run||run.cards||run.day!=null&&!today(run.day))continue;
      for(const row of list(run.history)){
        mark(seen,row?.id,row?.index);mark(exclude,row?.id,row?.index);
      }
      const pos=index(run.pos)?run.pos:0;
      list(run.ids).forEach((id,i)=>{
        if(!index(id))return; // Homework transfer IDs live in a separate bank.
        const v=(i===pos?run.item:undefined)??run.variants?.[id]??
          (id===run.pick?run.index:undefined)??(id===run.quick?.id?run.quick.index:undefined);
        if(i<pos)mark(exclude,id,v);
        else reserve(id,v,id===run.pick,run.paper);
      });
    }
    return result();
  }
  return Object.freeze({build});
})();
