'use strict';

// Case numbers refer to the public, ordered Chapter 1 scenarios. Store only
// the original and latest two-decision results, never the student's choices.
window.ReasoningLog = (() => {
  const modes = ['beat','exam'];
  const size = 18;
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const own = (obj,key) => map(obj) && Object.hasOwn(obj,key) ? obj[key] : undefined;
  const int = (value,limit) => Number.isSafeInteger(value) && value >= 0 && value < limit;

  function rows(state,mode) {
    if (!modes.includes(mode)) return [];
    const source = own(own(state,'reasoning'),mode);
    const result = [];
    if (!map(source)) return result;
    for (let id=0; id<size; id++) {
      const entry = own(source,id);
      if (!map(entry)) continue;
      const day = own(entry,'day'), first = own(entry,'first'), score = own(entry,'score');
      const missed = own(entry,'missed');
      if (!int(day,3000000) || !int(first,3) || !int(score,3) || typeof missed!=='boolean') continue;
      result.push({id,day,first,score,missed:missed || first<2 || score<2});
    }
    return result;
  }

  function copy(state) {
    let clean;
    for (const mode of modes) {
      for (const {id,...entry} of rows(state,mode)) {
        clean ??= {};
        (clean[mode] ??= {})[id] = entry;
      }
    }
    return clean;
  }

  function record(state,mode,id,day,firstCorrect,secondCorrect) {
    if (!map(state) || !modes.includes(mode) || !int(id,size) || !int(day,3000000) ||
        typeof firstCorrect!=='boolean' || typeof secondCorrect!=='boolean') return false;
    // Keep the entire previous reference available for rollback if saving fails.
    const clean = copy(state) ?? {};
    const cases = clean[mode] ??= {};
    const prior = cases[id];
    if (prior && day<prior.day) return false;
    const score = Number(firstCorrect) + Number(secondCorrect);
    cases[id] = {day,first:prior?.first ?? score,score,missed:score<2 || prior?.missed===true};
    state.reasoning = clean;
    return true;
  }

  return Object.freeze({record,rows,copy});
})();
