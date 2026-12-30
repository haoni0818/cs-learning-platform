'use strict';

// One optional continuation for Today and Progress. A paused question is
// never a new assignment. Keep AS and A Level suggestions separate.
window.StudyResume=(()=>{
  const validDay=d=>Number.isSafeInteger(d)&&d>=0&&d<3000000;
  const pending=(state,topics,today)=>window.TopicPlan?.pending(state,topics,today);
  // A similar-question review can be a subset in the original miss order.
  // Only the topic slot can reopen it. Never promote it to a focus plan.
  function review(s,unit,topic,today){
    if(s?.optional!==true||s.title!=='Review'||s.cards!==undefined&&s.cards!==false||s.catchUp||
        !validDay(s.day)||s.day>today||s.scheduled!==undefined&&(!Array.isArray(s.scheduled)||s.scheduled.length)||
        !Array.isArray(unit?.skills))return false;
    const {ids,pos,item,results}=s;
    if(!Array.isArray(ids)||!ids.length||ids.length>Math.min(4,unit.skills.length)||new Set(ids).size!==ids.length||
        !Number.isSafeInteger(pos)||pos<0||pos>=ids.length||!Array.isArray(results)||
        ![pos,pos+1].includes(results.length)||!Array.from(results).every(v=>typeof v==='boolean'))return false;
    // The initial save precedes rendering. A pinned variant identifies an
    // unanswered prompt and its tab-local draft even before item is saved.
    if(results.length>pos&&item===undefined)return false;
    for(const id of ids){
      if(!Number.isSafeInteger(id)||Math.floor(id/4)!==topic)return false;
      const items=unit.skills[id%4]?.items;
      if(!Array.isArray(items)||!items.length)return false;
      const pinned=s.variants?.[id];
      if(id===ids[pos]&&item!==undefined&&pinned!==undefined&&item!==pinned)return false;
      const index=id===ids[pos]&&item!==undefined?item:pinned;
      if(id!==ids[pos]&&index===undefined)continue;
      if(!Number.isSafeInteger(index)||index<0||typeof items[index]?.prompt!=='string'||!items[index].prompt.trim())return false;
    }
    return true;
  }
  function topicKey(state,topics,topic,today){
    const key='skills-'+topic;
    if(pending(state,topics,today)?.topic!==topic)return key;
    const ordinary=state.sessions?.[key];
    const focus=state.sessions.focus;
    if(ordinary?.optional||ordinary?.title==='Review'){
      if(!review(ordinary,topics[topic],topic,today))return 'focus';
      if(focus.pos>=focus.ids.length)return key;
      if(!ordinary.results.length&&!ordinary.hintUsed&&(focus.results.length||focus.hintUsed))return 'focus';
      return focus.day>ordinary.day?'focus':key;
    }
    // Older links could create an empty duplicate of an in-progress focus
    // session. Do not let that hide feedback, hint use or a checked answer.
    if(!ordinary||!ordinary.results?.length&&!ordinary.hintUsed)return 'focus';
    return focus.day>ordinary.day?'focus':key;
  }
  // The current check may be different from the most recently used
  // chapter. Resolve every eligible round before choosing one for Today.
  function checks(state,topics,today){
    if(!validDay(today)||!Array.isArray(topics))return [];
    const net=window.GuestNetworks;
    const chapterOf=i=>net.notesChapter(null,i);
    const sameLevel=chapter=>(state.chapter===3)===(chapter>=13);
    const list=[];
    for(const [c,saved] of Object.entries(window.ChapterRound?.clean(state.chapterChecks)||{})){
      const chapter=Number(c),run=saved.retry||saved.first;
      if(!sameLevel(chapter)||saved.day>today||run.results.length===run.items.length&&!run.feedback)continue;
      const keys=new Set();
      const valid=q=>{
        const {skill,variant}=q;
        const i=Math.floor(skill/4),item=topics[i]?.skills?.[skill%4]?.items?.[variant];
        if(typeof item?.prompt!=='string'||chapterOf(i)!==chapter)return false;
        const key=item.prompt.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
        if(!key||keys.has(key))return false;
        keys.add(key);return true;
      };
      // A follow-up also needs the original check to be resolvable.
      if(!saved.first.items.every(valid)||saved.retry&&!saved.retry.items.every(valid))continue;
      const source=state.chapterChecks[c];
      list.push({chapter,day:saved.day??0,seq:saved.seq,run,
        source:saved.retry?source.retry:source.first,name:'Ch '+chapter+(saved.retry?' follow-up':' quick check')});
    }
    return list;
  }
  function find(state,topics,today){
    if(!validDay(today)||!Array.isArray(topics))return null;
    const net=window.GuestNetworks;
    const chapterOf=i=>net.notesChapter(null,i);
    const sameLevel=chapter=>(state.chapter===3)===(chapter>=13);
    const list=checks(state,topics,today).map(({chapter,day,name,run})=>({
      chapter,day,kind:'check',name,total:run.items.length,answered:run.results.length,feedback:!!run.feedback
    }));
    const focus=pending(state,topics,today);
    const candidates=new Set(focus?[focus.topic]:[]);
    for(const key of Object.keys(state.sessions||{})){
      if(/^skills-(0|[1-9]\d{0,3})$/.test(key))candidates.add(Number(key.slice(7)));
    }
    for(const topic of candidates){
      const unit=topics[topic];
      if(!unit||!sameLevel(chapterOf(topic)))continue;
      const key=topicKey(state,topics,topic,today),s=state.sessions?.[key];
      const retry=key==='skills-'+topic&&review(s,unit,topic,today);
      if(!retry&&(!window.TopicPlan.resumable(s,topics,topic,today,key==='focus',state)||s.pos>=s.ids.length))continue;
      const item=unit.skills[s.ids[s.pos]%4]?.items;
      if(!item?.length||s.item!==undefined&&(!Number.isInteger(s.item)||!item[s.item]))continue;
      list.push({chapter:chapterOf(topic),topic,key,day:s.day,kind:'practice',name:retry?unit.name+' review':unit.name,
        total:s.ids.length,answered:s.results.length,feedback:s.results.length>s.pos});
    }
    const preferred=c=>state.chapter===3||net.notesChapter(state.chapter)===c.chapter;
    // A final Quick check explanation remains accessible when there is no
    // unfinished work. A saved slot with no displayed prompt is a fallback.
    const active=r=>r.kind==='check'?r.answered<r.total:
      !!r.answered||state.sessions[r.key].item!==undefined||state.sessions[r.key].optional===true;
    list.sort((a,b)=>Number(active(b))-Number(active(a))||b.day-a.day||Number(preferred(b))-Number(preferred(a))||
      b.answered/b.total-a.answered/a.total||a.chapter-b.chapter);
    const row=list[0];
    if(!row)return null;
    const position=row.feedback?'Feedback for question '+row.answered:'Question '+(row.answered+1);
    return {...row,label:'Continue '+row.name,note:position+' of '+row.total};
  }
  return Object.freeze({find,topicKey,checks});
})();
