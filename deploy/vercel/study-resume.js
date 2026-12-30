'use strict';

// One optional continuation for Today and Progress. A paused question is
// never a new assignment. Keep AS and A Level suggestions separate.
window.StudyResume=(()=>{
  const validDay=d=>Number.isSafeInteger(d)&&d>=0&&d<3000000;
  const pending=(state,topics,today)=>window.TopicPlan?.pending(state,topics,today);
  function topicKey(state,topics,topic,today){
    const key='skills-'+topic;
    if(pending(state,topics,today)?.topic!==topic)return key;
    const ordinary=state.sessions?.[key];
    // Older links could create an empty duplicate of an in-progress focus
    // session. Do not let that hide feedback, hint use or a checked answer.
    if(!ordinary||!ordinary.results?.length&&!ordinary.hintUsed)return 'focus';
    const focus=state.sessions.focus;
    return focus.day>ordinary.day?'focus':key;
  }
  function find(state,topics,today){
    if(!validDay(today)||!Array.isArray(topics))return null;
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
      list.push({chapter,day:saved.day??0,kind:'check',name:'Ch '+chapter+(saved.retry?' follow-up':' quick check'),
        total:run.items.length,answered:run.results.length,feedback:run.feedback});
    }
    const focus=pending(state,topics,today);
    const candidates=new Set(focus?[focus.topic]:[]);
    for(const key of Object.keys(state.sessions||{})){
      if(/^skills-(0|[1-9]\d{0,3})$/.test(key))candidates.add(Number(key.slice(7)));
    }
    for(const topic of candidates){
      const unit=topics[topic];
      if(!unit||!sameLevel(chapterOf(topic)))continue;
      const key=topicKey(state,topics,topic,today),s=state.sessions?.[key];
      if(!window.TopicPlan.resumable(s,topics,topic,today,key==='focus',state)||s.pos>=s.ids.length)continue;
      const item=unit.skills[s.ids[s.pos]%4]?.items;
      if(!item?.length||s.item!==undefined&&(!Number.isInteger(s.item)||!item[s.item]))continue;
      list.push({chapter:chapterOf(topic),topic,key,day:s.day,kind:'practice',name:unit.name,
        total:s.ids.length,answered:s.results.length,feedback:s.results.length>s.pos});
    }
    const preferred=c=>state.chapter===3||net.notesChapter(state.chapter)===c.chapter;
    list.sort((a,b)=>b.day-a.day||Number(preferred(b))-Number(preferred(a))||
      b.answered/b.total-a.answered/a.total||a.chapter-b.chapter);
    const row=list[0];
    if(!row)return null;
    const position=row.feedback?'Feedback for question '+row.answered:'Question '+(row.answered+1);
    return {...row,label:'Continue '+row.name,note:position+' of '+row.total};
  }
  return Object.freeze({find,topicKey});
})();
