'use strict';

// Practice uses four consecutive skill IDs per topic. Card IDs overlap those
// numbers and homework follow-ups have their own marks and review schedules.
window.TopicPlan = (() => {
  const natural = n => Number.isSafeInteger(n) && n >= 0;

  function plan(state, topics, topic) {
    const unit = topics?.[topic];
    if (!natural(topic) || topic >= 6 || !Array.isArray(unit?.skills) || unit.skills.length !== 4) return null;
    const ids = [0,1,2,3].map(i => 4*topic+i);
    const passed = state?.passed;
    const remaining = ids.filter(id => !passed || !Object.hasOwn(passed,id) || passed[id] !== true);
    return {topic,name:unit.name,passed:4-remaining.length,total:4,remaining,resume:false,key:'focus'};
  }

  function resumable(session, topics, topic, today, focus) {
    if (!session || session.cards || session.optional || session.title === 'Review' ||
        !natural(session.day) || session.day > today) return false;
    if (focus && session.scheduled?.length) return false;
    const {ids,results,pos,item} = session;
    if (!Array.isArray(ids) || !ids.length || ids.length > 4 || new Set(ids).size !== ids.length ||
        !ids.every(id => natural(id) && Math.floor(id/4) === topic) ||
        !Array.isArray(results) || !results.every(value => typeof value === 'boolean') ||
        !natural(pos) || results.length > ids.length || ![pos,pos+1].includes(results.length)) return false;
    // A standard unit always starts with all four skills. Older optional
    // retries used the same slot with just the missed questions.
    if (!focus && (ids.length !== 4 || ids.some((id,i) => id !== 4*topic+i))) return false;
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
    const focus = pending(state,topics,today);
    if (focus && unanswered(state.sessions.focus,focus.remaining)) return focus;
    const due = new Set(window.GuestRecall.queue(state,today).filter(r => r.status === 'due').map(r => r.id));
    const candidates = [];
    for (let topic=0; topic<6; topic++) {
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
