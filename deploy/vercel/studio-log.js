'use strict';

// Authored questions and attempts are independent. Both use the same public
// codes as shared links, without any author, answer text or receiver details.
window.StudioLog = (() => {
  const mineLimit = 24, playLimit = 64;
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const own = (v,k) => map(v) && Object.hasOwn(v,k) ? v[k] : undefined;
  const day = value => Number.isSafeInteger(value) && value >= 0 && value < 3000000;
  const rating = value => Number.isInteger(value) && value >= 1 && value <= 5;
  const valid = id => typeof id === 'string' && !!window.StudioCodes?.parse(id);

  function list(state) {
    const raw = own(state,'studio'), mine = [], plays = [];
    const created = own(raw,'mine'), attempts = own(raw,'plays');
    if (Array.isArray(created)) {
      for (const id of created) {
        if (!mine.includes(id) && valid(id)) mine.push(id);
        if (mine.length === mineLimit) break;
      }
    }
    if (Array.isArray(attempts)) {
      const seen = new Set();
      for (const row of attempts) {
        const id = own(row,'id'), stamp = own(row,'day');
        const first = own(row,'first'), correct = own(row,'correct'), missed = own(row,'missed');
        if (seen.has(id) || !day(stamp) || typeof first !== 'boolean' || typeof correct !== 'boolean' ||
            typeof missed !== 'boolean' || !valid(id)) continue;
        const attempt = {id,day:stamp,first,correct,missed:missed || !first || !correct};
        const stars = own(row,'stars');
        if (rating(stars)) attempt.stars = stars;
        plays.push(attempt);
        seen.add(id);
        if (plays.length === playLimit) break;
      }
    }
    return {mine,plays};
  }

  function update(state,action,code,value,today,save) {
    if (!map(state) || typeof save !== 'function' || !day(today) || !valid(code)) return false;
    const data = list(state), {mine,plays} = data;
    if (action === 'keep') {
      if (mine.includes(code)) return true;
      if (mine.length === mineLimit) return false;
      mine.unshift(code);
    } else if (action === 'remove') {
      const index = mine.indexOf(code);
      if (index < 0) return false;
      mine.splice(index,1);
    } else if (action === 'rate') {
      // Clarity belongs to the completed attempt. Editing it must not
      // move the question in history or change the day it was answered.
      const attempt = plays.find(row => row.id === code);
      if (!attempt || attempt.day > today || !rating(value)) return false;
      if (attempt.stars === value) return true;
      attempt.stars = value;
    } else if (action === 'play') {
      const correct = value;
      if (typeof correct !== 'boolean') return false;
      const index = plays.findIndex(r => r.id === code);
      const old = plays[index];
      if (old && old.day > today) return false;
      if (old) plays.splice(index,1);
      if (plays.length === playLimit) {
        // Prefer replacing the oldest successful attempt. If all of them
        // still need work, remove the oldest to keep the current result.
        let victim = plays.length-1;
        while (victim >= 0 && !plays[victim].correct) victim--;
        plays.splice(victim < 0 ? plays.length-1 : victim,1);
      }
      const attempt = {id:code,day:today,first:old?.first ?? correct,correct,missed:!correct || old?.missed===true};
      if (old?.stars !== undefined) attempt.stars = old.stars;
      plays.unshift(attempt);
    } else return false;
    const previous = own(state,'studio');
    if (mine.length || plays.length) state.studio = data;
    else delete state.studio;
    try { if (save() === true) return true; } catch {}
    if (previous === undefined) delete state.studio;
    else state.studio = previous;
    return false;
  }

  return Object.freeze({mineLimit,playLimit,valid,list,update});
})();
