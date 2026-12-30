'use strict';

// Practice reserves four consecutive skill IDs per topic. Card IDs overlap those
// numbers and homework follow-ups have their own marks and review schedules.
window.TopicPlan = (() => {
  const natural = n => Number.isSafeInteger(n) && n >= 0;

  function validTopic(topics, topic) {
    const unit = topics?.[topic];
    if (!natural(topic) || topic >= topics?.length || !Array.isArray(unit?.skills)) return false;
    // Exam topics have two to four registered slots. A chapter can have
    // several exam topics, each with its own four-ID range.
    const chapter = window.GuestNetworks?.topics?.[topic-6]?.examChapter;
    if (chapter === undefined) return unit.skills.length === (topic<6?4:3);
    if (unit.examChapter !== chapter || unit.skills.length < 2 || unit.skills.length > 4) return false;
    const ids = window.GuestNetworks.examSkills?.(chapter);
    return ids?.filter(id=>Math.floor(id/4)===topic).length === unit.skills.length;
  }

  function plan(state, topics, topic) {
    if (!validTopic(topics,topic)) return null;
    const unit = topics[topic];
    const ids = Array.from({length:unit.skills.length},(_,i) => 4*topic+i);
    const passed = state?.passed;
    const remaining = ids.filter(id => (!passed || !Object.hasOwn(passed,id) || passed[id] !== true) &&
      !window.GuestRecall?.mastered?.(state,id));
    return {topic,name:unit.name,passed:ids.length-remaining.length,total:ids.length,remaining,resume:false,key:'focus'};
  }

  // A separate attempt from Mastered skills can reset wins after this topic
  // was opened. Only accept a displayed practice round with its original
  // questions and dated review evidence for every newly reopened skill.
  function reopened(session, unit, missing, state, today) {
    const {ids, results, pos, item, variants, scheduled} = session;
    if (session.title !== unit.name || session.cards !== false || session.optional !== false || session.catchUp ||
        !Array.isArray(scheduled) || scheduled.some(id=>!ids.includes(id)) || pos >= ids.length) return false;
    const valid = (id, index) => natural(index) && !!unit.skills[id%4].items?.[index];
    const current = ids[pos];
    if (!valid(current,item) || (variants?.[current] !== undefined && variants[current] !== item) ||
        !results.every((_,i)=>valid(ids[i],variants?.[ids[i]]))) return false;
    const rows = window.GuestRecall?.queue?.(state,today) ?? [];
    return missing.every(id=>state?.passed?.[id] === true &&
      rows.some(row=>row.id === id && row.day >= session.day && row.day <= today));
  }

  function resumable(session, topics, topic, today, focus, state) {
    if (!session || session.cards || session.optional || session.title === 'Review' ||
        !natural(session.day) || session.day > today || !validTopic(topics,topic)) return false;
    if (focus && session.scheduled?.length) return false;
    const {ids,results,pos,item} = session;
    if (!Array.isArray(ids) || !ids.length || ids.length > 4 || new Set(ids).size !== ids.length ||
        !Array.from(ids).every(id => natural(id) && Math.floor(id/4) === topic && id%4<topics[topic].skills.length) ||
        !Array.isArray(results) || !Array.from(results).every(value => typeof value === 'boolean') ||
        !natural(pos) || results.length > ids.length || ![pos,pos+1].includes(results.length)) return false;
    // A unit can now omit skills that were already mastered at launch.
    // Optional retries are rejected above.
    // A new topic can move one due review or missed chapter skill to the front. Its
    // exact variant is pinned. All remaining skills keep their bank order.
    const promoted=natural(session.variants?.[ids[0]])&&topics[topic].skills[ids[0]%4].items?.[session.variants[ids[0]]];
    if (!focus && ids.some((id,i) => i>(promoted?1:0) && id<=ids[i-1])) return false;
    if (!focus && ids.length < topics[topic].skills.length) {
      const missing = topics[topic].skills.map((_,i)=>topic*4+i)
        .filter(id=>!ids.includes(id) && !window.GuestRecall?.mastered?.(state,id));
      if (missing.length && !reopened(session,topics[topic],missing,state,today)) return false;
    }
    // A feedback screen must retain the exact prompt it was marked against.
    if (results.length > pos) {
      const items = topics[topic].skills[ids[pos]%4]?.items;
      if (!natural(item) || (items && !items[item])) return false;
    }
    return true;
  }

  // A last answer can earn the reward before the learner dismisses its
  // feedback. Keep that screen accessible even when no new practice is due.
  function pending(state, topics, today) {
    const session = state?.sessions?.focus;
    const first = session?.ids?.[0];
    if (!natural(first)) return null;
    const topic = Math.floor(first/4);
    const entry = plan(state,topics,topic);
    if (!entry || !resumable(session,topics,topic,today,true)) return null;
    return {...entry,resume:true};
  }

  function unanswered(session, remaining) {
    return session.ids.slice(session.results.length).some(id => remaining.includes(id));
  }

  function closest(state, topics, today) {
    const inTrack = i => window.GuestNetworks?.inChapter?.(state,i) ?? i < 6;
    const focus = pending(state,topics,today);
    if (focus && inTrack(focus.topic) && unanswered(state.sessions.focus,focus.remaining)) return focus;
    const due = new Set(window.GuestRecall.queue(state,today).filter(r => r.status === 'due').map(r => r.id));
    const candidates = [];
    for (let topic=0; topic<topics.length; topic++) {
      if (!inTrack(topic)) continue;
      const entry = plan(state,topics,topic);
      if (!entry?.remaining.length) continue;
      const key = 'skills-'+topic;
      const session = state?.sessions?.[key];
      if (resumable(session,topics,topic,today,false,state) && unanswered(session,entry.remaining)) {
        entry.key = key;
        entry.resume = true;
      }
      candidates.push(entry);
    }
    const hasDue = entry => entry.remaining.some(id => due.has(id));
    candidates.sort((a,b) => b.resume-a.resume || b.passed-a.passed || hasDue(b)-hasDue(a) || a.topic-b.topic);
    return candidates[0] || null;
  }

  // Historical passes earn rewards. Today's practice also needs to know
  // which skills have a later check, even after three ordinary successes.
  function practice(state,topics,topic,today,rows=window.GuestRecall.queue(state,today)){
    const recall=window.GuestRecall,unit=topics[topic];
    const all=unit.skills.map((_,j)=>topic*4+j);
    const active=rows.filter(r=>all.includes(r.id)&&(r.status==='due'||r.status==='waiting'));
    const pending=new Set(active.map(r=>r.id));
    const chapter=all.filter(id=>recall.pendingCheck?.(state,id));
    for(const id of chapter)pending.add(id);
    const secure=all.filter(id=>!pending.has(id)&&recall.mastered(state,id));
    const due=active.filter(r=>r.status==='due').map(r=>r.id);
    const next=active.find(r=>r.status==='waiting')?.due;
    const remaining=all.filter(id=>!secure.includes(id));
    const lead=!due.length&&chapter.length?window.ChapterReview?.duePractice(state,topic,topics,today,true):undefined;
    const quick=lead?.repeat?undefined:lead;
    const first=due[0]??lead?.id;
    // A check already opened elsewhere has a draft, including hint use.
    // Resume that exact question instead of opening a second attempt.
    let resume;
    if(due.length){
      for(const key of ['daily','single','scheduled']){
        const s=state.sessions?.[key];
        if(s?.day===today&&!s.cards&&!s.optional&&s.scheduled?.includes(first)&&
           s.ids?.[s.pos]===first&&s.results?.length===s.pos&&natural(s.item)&&
           unit.skills[first%4].items?.[s.item]){
          resume=key;break;
        }
      }
    }
    const ids=first===undefined?(remaining.length?remaining:all):[first,...remaining.filter(id=>id!==first)];
    return {ids,due,next,secure,pending,resume,quick,...(lead?.repeat?{repeat:lead}:{})};
  }

  return Object.freeze({closest,pending,practice,resumable});
})();
