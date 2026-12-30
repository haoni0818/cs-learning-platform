'use strict';

// Keep only public item references, newest first. A mark is independent of
// answers, submission versions, review dates and card self-ratings.
window.StudyMarks = (() => {
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const valid = (n,size) => Number.isInteger(n) && n >= 0 && n < size;
  const cardSizes = [4,4,3,5,4,4];
  const studioLimit = 64;

  function reference(value) {
    if (!map(value) || !Object.hasOwn(value,'kind') || !Object.hasOwn(value,'id')) return;
    const {kind,id} = value;
    const index = Object.hasOwn(value,'index') ? value.index : undefined;
    const networks = window.GuestRecall?.networks;
    if (kind === 'card' && ((valid(id,54) && id%10 < cardSizes[Math.floor(id/10)]) ||
        networks?.cards.includes(id))) {
      return {kind,id};
    }
    if (kind === 'practice' && ((valid(id,24) && valid(index,window.GuestRecall?.size?.(id)??(id===0||id===16?9:16))) ||
        (networks?.skills.includes(id) && valid(index,window.GuestNetworks?.variantCount?.(id)??4)))) {
      return {kind,id,index};
    }
    if (kind === 'warmup' && valid(id,8) && valid(index,4)) return {kind,id,index};
    if ((kind === 'beat' || kind === 'exam') && valid(id,18)) return {kind,id};
    if (kind === 'lab' && valid(id,4)) return {kind,id};
    if (kind === 'studio' && window.StudioLog?.valid(id)) return {kind,id};
    if (typeof id !== 'string' || !window.WeekOne?.items.some(q => q.id === id)) return;
    if (kind === 'homework') return {kind,id};
    if (kind === 'follow' && valid(index,window.GuestTransfer?.items[id]?.length)) {
      return {kind,id,index};
    }
  }

  const same = (a,b) => a.kind === b.kind && a.id === b.id && a.index === b.index;
  const saved = state => map(state) && Object.hasOwn(state,'marks') && Array.isArray(state.marks)
    ? state.marks : [];
  function list(state) {
    // Studio has its own cap. It cannot displace a bank item or homework.
    let studio = 0;
    const seen = new Set(), rows = [];
    for (const raw of saved(state)) {
      if (studio === studioLimit && raw?.kind === 'studio') continue;
      const item = reference(raw);
      if (!item) continue;
      const key = item.kind+'/'+item.id+'/'+(item.index ?? '');
      if (seen.has(key)) continue;
      seen.add(key);
      if (item.kind === 'studio') studio++;
      rows.push(item);
    }
    return rows;
  }

  function has(state,ref) {
    const item = reference(ref);
    // Called for each visible row. Do not rebuild the entire list per button.
    const rows = saved(state);
    return !!item && rows.some((raw,i) => {
      if (raw?.kind !== item.kind || raw.id !== item.id) return false;
      const row = reference(raw);
      if (!row || !same(row,item)) return false;
      if (i < studioLimit || item.kind !== 'studio') return true;
      // A malformed local profile may contain more references than will
      // survive import. Do not show an overflow entry as already saved.
      let count = 0;
      for (let j=0; j<i; j++) {
        if (rows[j]?.kind === 'studio' && ++count === studioLimit) {
          return list(state).some(clean=>same(clean,item));
        }
      }
      return true;
    });
  }

  function toggle(state,ref,full) {
    const item = reference(ref);
    if (!map(state) || !item) return false;
    const rows = list(state);
    const pos = rows.findIndex(row => same(row,item));
    if (pos < 0 && item.kind === 'studio' && rows.filter(r=>r.kind==='studio').length === studioLimit) {
      full?.(studioLimit);
      return false;
    }
    if (pos < 0) rows.unshift(item);
    else rows.splice(pos,1);
    if (rows.length) state.marks = rows;
    else delete state.marks;
    return true;
  }

  return Object.freeze({list,has,toggle});
})();
