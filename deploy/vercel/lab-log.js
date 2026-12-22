'use strict';

// The four public labs use stable numeric IDs. A prediction is only needed
// until the learner finishes the check. Only the check can count as a miss.
window.LabLog = (() => {
  const size = 4;
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const own = (obj,key) => map(obj) && Object.hasOwn(obj,key) ? obj[key] : undefined;
  const int = (value,limit) => Number.isSafeInteger(value) && value >= 0 && value < limit;
  const bool = value => typeof value === 'boolean';

  function entry(state,id) {
    if (!int(id,size)) return;
    const raw = own(own(state,'labs'),id);
    const day = own(raw,'day');
    if (!int(day,3000000)) return;
    const prediction = own(raw,'prediction'), first = own(raw,'first'), correct = own(raw,'correct');
    const row = {day};
    if (int(prediction,3)) {
      row.prediction = prediction;
      row.compared = own(raw,'compared') === true;
    }
    if (bool(first) && bool(correct)) {
      row.first = first;
      row.correct = correct;
      row.missed = !first || !correct || own(raw,'missed') === true;
    }
    if (row.prediction !== undefined || row.correct !== undefined) return row;
  }

  function read(state,id) {
    return {day:0,prediction:undefined,compared:false,first:undefined,correct:undefined,missed:false,
      ...entry(state,id)};
  }

  function copy(state) {
    let clean;
    for (let id=0; id<size; id++) {
      const row = entry(state,id);
      if (row) (clean ??= {})[id] = row;
    }
    return clean;
  }

  function update(state,id,action,value,today,save) {
    if (!map(state) || !int(id,size) || !int(today,3000000) || typeof save !== 'function') return false;
    const labs = copy(state) ?? {};
    const row = labs[id] ??= {day:today};
    if (today < row.day) return false;
    if (action === 'predict') {
      if (row.prediction !== undefined || !int(value,3)) return false;
      row.prediction = value;
      row.compared = false;
    } else if (action === 'compare') {
      if (row.prediction === undefined || value !== true) return false;
      if (row.compared) return true;
      row.compared = true;
    } else if (action === 'finish') {
      if (!row.compared || !bool(value)) return false;
      row.first ??= value;
      row.correct = value;
      row.missed = row.missed === true || !value;
      delete row.prediction;
      delete row.compared;
    } else return false;
    row.day = today;
    const previous = own(state,'labs');
    state.labs = labs;
    try { if (save() === true) return true; } catch {}
    if (previous === undefined) delete state.labs;
    else state.labs = previous;
    return false;
  }
  return Object.freeze({read,copy,update});
})();
