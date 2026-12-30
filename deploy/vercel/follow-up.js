'use strict';

// A follow-up belongs to a particular homework field, even when two fields
// share a practice skill. Only the scheduler and missed variants are stored.
((root) => {
  const skills = [0, 2, 3, 1, 5, 4, 6, 6];
  const gaps = [1, 3, 7]; // stage count only; due dates are natural-week

  // Natural-week rhythm (Aaron, trial operation): an independent check
  // appears in the next calendar week (Mon-Sun, Asia/Shanghai day numbers),
  // not on a 1/3/7-day count. School holidays: no checks fall due, nothing
  // is overdue during the break. Aaron: edit these dates to the school's
  // actual holiday. [startDay, endDay] inclusive, epoch day numbers:
  // 2027-02-05 .. 2027-02-13 (Spring Festival break).
  const HOLIDAYS = [[20854, 20862]];
  const mondayOf = d => d - ((d + 3) % 7);
  const inHoliday = d => HOLIDAYS.some(([s, e]) => d >= s && d <= e);
  const deferHoliday = d => {
    for (const [s, e] of HOLIDAYS) if (d >= s && d <= e) {
      d = e + 1; d += (7 - ((d + 3) % 7)) % 7; // first Monday after break
    }
    return d;
  };
  const nextWeekDue = day => deferHoliday(mondayOf(day) + 7);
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
    const helped = active && prior.assisted === true && stage < gaps.length;
    const due = stage === gaps.length ? null : helped ? deferHoliday(day + 1) : nextWeekDue(day);
    const status = due === null ? 'kept' : due <= today && !inHoliday(today) ? 'due' : 'waiting';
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
    const row = {id, number, skill, stage, due, status, index, corrected, misses, day};
    if (helped) row.assisted = true;
    if (active && natural(prior.independent) && prior.independent <= stage) row.independent = prior.independent;
    return {day, row};
  }

  function rows(state, today) {
    if (!natural(today)) return [];
    return sources(state).map(source => progress(state, source, today).row)
      .sort((a,b) => (a.due ?? Infinity) - (b.due ?? Infinity) ||
        Number(a.corrected) - Number(b.corrected) || a.number - b.number);
  }

  function record(state, id, index, today, correct, scheduled = false, assisted) {
    if (!map(state) || !natural(today) || !natural(index) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean' ||
        (assisted !== undefined && typeof assisted !== 'boolean')) return false;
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
      const helped = correct && assisted === true;
      if (helped) next.assisted = true;
      next.stage = correct ? row.stage + Number(!helped) : 0;
      if (next.stage < gaps.length && !natural(helped ? deferHoliday(today + 1) : nextWeekDue(today))) return false;
      // Old passes still count towards the schedule. Only a recorded
      // unassisted answer is evidence of an independent check.
      if (assisted !== undefined || row.independent !== undefined) {
        next.independent = correct ? (row.independent ?? 0) + Number(assisted === false) : 0;
      }
      next.index = (index + 1) % count;
    } else {
      // An optional retry updates the exact miss only.
      if (row.assisted) next.assisted = true;
      if (row.independent !== undefined) next.independent = row.independent;
    }
    if (!map(state.followUps)) state.followUps = {};
    state.followUps[id] = next;
    return true;
  }

  root.GuestFollowUp = Object.freeze({rows, record});
})(window);
