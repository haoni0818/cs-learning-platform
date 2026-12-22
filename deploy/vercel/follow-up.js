'use strict';

// A follow-up belongs to a particular homework field, even when two fields
// share a practice skill. Only the scheduler and missed variants are stored.
((root) => {
  const skills = [0, 2, 3, 1, 5, 4, 6, 6];
  const gaps = [1, 3, 7];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const shanghaiDay = stamp => Math.floor((Date.parse(stamp) + 8 * 3600000) / 86400000);

  // The start version distinguishes two misses separated by a correction,
  // including resubmissions on the same day. A draft has no effect here.
  function sources(state) {
    const week = root.WeekOne, work = state?.homework;
    if (!week || work?.id !== week.id || !Array.isArray(work.versions) ||
        !work.versions.length || work.versions.length > 100) return [];
    const fields = week.items.map(({id}, i) => ({
      id, number:i + 1, skill:skills[i], start:0, corrected:true,
    }));
    for (const [i, v] of work.versions.entries()) {
      if (v?.version !== i + 1 || !map(v.answers) || typeof v.submitted !== 'string') return [];
      const day = shanghaiDay(v.submitted);
      if (!natural(day)) return [];
      for (const field of fields) {
        const answer = v.answers[field.id];
        if (week.validate(field.id, answer)) return [];
        const correct = week.check(field.id, answer);
        if (!correct && field.corrected) {
          field.start = v.version;
          field.day = day;
        }
        field.corrected = correct;
      }
    }
    return fields.filter(f => f.start && root.GuestTransfer?.items[f.id]?.length);
  }

  function progress(state, source, today) {
    const {id, number, skill, start, corrected} = source;
    const count = root.GuestTransfer.items[id].length;
    const prior = state.followUps?.[id];
    const active = prior?.start === start && natural(prior.day) && prior.day >= source.day &&
      natural(prior.stage) && prior.stage <= gaps.length;
    const day = active ? prior.day : source.day;
    const stage = active ? prior.stage : 0;
    const due = stage === gaps.length ? null : day + gaps[stage];
    const status = due === null ? 'kept' : due <= today ? 'due' : 'waiting';
    const valid = i => natural(i) && i < count;
    const index = valid(prior?.index) ? prior.index : 0;
    // Keep specific misses through a new cycle. Never return storage references.
    const misses = [];
    if (Array.isArray(prior?.misses)) {
      for (const m of prior.misses) {
        if (valid(m?.index) && typeof m.corrected === 'boolean' && !misses.some(p => p.index === m.index)) {
          misses.push({index:m.index, corrected:m.corrected});
        }
      }
    }
    return {day, row:{id, number, skill, stage, due, status, index, corrected, misses}};
  }

  function rows(state, today) {
    if (!natural(today)) return [];
    return sources(state).map(source => progress(state, source, today).row)
      .sort((a,b) => (a.due ?? Infinity) - (b.due ?? Infinity) ||
        Number(a.corrected) - Number(b.corrected) || a.number - b.number);
  }

  function record(state, id, index, today, correct, scheduled = false) {
    if (!map(state) || !natural(today) || !natural(index) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean') return false;
    const source = sources(state).find(f => f.id === id);
    if (!source) return false;
    const count = root.GuestTransfer.items[id].length;
    if (index >= count) return false;
    const {day, row} = progress(state, source, today);
    if (today < day || (scheduled && row.status !== 'due')) return false;

    const misses = row.misses.filter(m => m.index !== index);
    if (!correct) misses.unshift({index, corrected:false});
    else if (misses.length < row.misses.length) misses.push({index, corrected:true});
    const next = {start:source.start, day, stage:row.stage, index:row.index, misses};
    if (scheduled) {
      next.day = today;
      next.stage = correct ? row.stage + 1 : 0;
      if (next.stage < gaps.length && !natural(today + gaps[next.stage])) return false;
      next.index = (index + 1) % count;
    }
    if (!map(state.followUps)) state.followUps = {};
    state.followUps[id] = next;
    return true;
  }

  root.GuestFollowUp = Object.freeze({rows, record});
})(window);
