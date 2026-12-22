'use strict';

// The caller owns the Shanghai calendar day, attempt counters and persistence.
// Only an actual miss starts a schedule. Existing progress cannot imply a miss.
((root) => {
  const intervals = [1, 3, 7];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const skill = id => natural(id) && id < 24;
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function entry(state, id) {
    const rows = state?.reviews;
    if (!map(rows) || !Object.hasOwn(rows, id)) return null;
    const row = rows[id];
    if (!map(row) || !natural(row.stage) || row.stage > intervals.length ||
        !natural(row.lastItem) || !natural(row.sourceItem) || !natural(row.day)) return null;
    const due = row.stage === intervals.length ? null : row.day + intervals[row.stage];
    return due === row.due ? row : null;
  }

  function record(state, id, itemIndex, day, correct, scheduled = false) {
    if (!map(state) || !skill(id) || !natural(itemIndex) || !natural(day) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean') return false;
    const prior = entry(state, id);
    if (prior && prior.day > day) return false;
    if (scheduled) {
      // Includes duplicate submissions and a paused review superseded by a new miss.
      if (!prior || prior.due === null || prior.due > day) return false;
    } else if (correct) {
      return false;
    }

    const stage = correct ? prior.stage + 1 : 0;
    const due = stage === intervals.length ? null : day + intervals[stage];
    if (due !== null && !natural(due)) return false;
    if (!map(state.reviews)) state.reviews = {};
    state.reviews[id] = {
      day, stage, due, lastItem: itemIndex,
      sourceItem: scheduled ? prior.sourceItem : itemIndex,
    };
    return true;
  }

  function queue(state, day) {
    const rows = [];
    if (!natural(day)) return rows;
    for (let id = 0; id < 24; id++) {
      const row = entry(state, id);
      if (!row) continue;
      const {due, stage, lastItem} = row;
      const status = due === null ? 'kept' : due <= day ? 'due' : 'waiting';
      rows.push({id, due, stage, lastItem, status});
    }
    return rows.sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.id - b.id);
  }

  function pick(state, id, day, count) {
    if (!skill(id) || !natural(day) || !natural(count) || !count) return null;
    const row = entry(state, id);
    const tries = state?.tries?.[id];
    const skip = [];
    // With just two items, avoiding an immediate repeat takes priority.
    if (row) {
      for (const i of [row.lastItem, row.sourceItem]) {
        if (skip.length < count - 1 && i < count && !skip.includes(i)) skip.push(i);
      }
    }
    // Rotate through the allowed indices. Skipping *after* selection could
    // give the same exercise on consecutive attempts around a blocked index.
    let index = (day + id + (natural(tries) ? tries : 0)) % (count - skip.length);
    for (const i of skip.sort((a, b) => a - b)) if (index >= i) index++;
    return index;
  }

  root.GuestRecall = Object.freeze({record, queue, pick});
})(typeof window === 'undefined' ? globalThis : window);
