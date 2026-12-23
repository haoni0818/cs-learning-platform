'use strict';

// Practice reserves four consecutive skill IDs per topic. Card IDs overlap those
// numbers and homework follow-ups have their own marks and review schedules.
window.TopicPlan = (() => {
  const natural = n => Number.isSafeInteger(n) && n >= 0;

  function plan(state, topics, topic) {
    const unit = topics?.[topic];
    if (!natural(topic) || topic >= topics?.length || !Array.isArray(unit?.skills) || unit.skills.length !== (topic<6?4:3)) return null;
    const ids = Array.from({length:unit.skills.length},(_,i) => 4*topic+i);
    const passed = state?.passed;
    const remaining = ids.filter(id => !passed || !Object.hasOwn(passed,id) || passed[id] !== true);
    return {topic,name:unit.name,passed:ids.length-remaining.length,total:ids.length,remaining,resume:false,key:'focus'};
  }

  function resumable(session, topics, topic, today, focus) {
    if (!session || session.cards || session.optional || session.title === 'Review' ||
        !natural(session.day) || session.day > today) return false;
    if (focus && session.scheduled?.length) return false;
    const {ids,results,pos,item} = session;
    if (!Array.isArray(ids) || !ids.length || ids.length > 4 || new Set(ids).size !== ids.length ||
        !ids.every(id => natural(id) && Math.floor(id/4) === topic && id%4<topics[topic].skills.length) ||
        !Array.isArray(results) || !results.every(value => typeof value === 'boolean') ||
        !natural(pos) || results.length > ids.length || ![pos,pos+1].includes(results.length)) return false;
    // A standard unit always starts with all its skills. Older optional
    // retries used the same slot with just the missed questions.
    if (!focus && (ids.length !== topics[topic].skills.length || ids.some((id,i) => id !== 4*topic+i))) return false;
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
      if (resumable(session,topics,topic,today,false) && unanswered(session,entry.remaining)) {
        entry.key = key;
        entry.resume = true;
      }
      candidates.push(entry);
    }
    const hasDue = entry => entry.remaining.some(id => due.has(id));
    candidates.sort((a,b) => b.resume-a.resume || b.passed-a.passed || hasDue(b)-hasDue(a) || a.topic-b.topic);
    return candidates[0] || null;
  }

  return Object.freeze({closest,pending});
})();
