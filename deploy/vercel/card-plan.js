'use strict';

// Choose a single memory prompt. Nothing here marks a question, rates a card
// or moves a review date. The deck view still offers all scheduled cards.
((root) => {
  // Practice skill -> concept cards, most direct first. Exercise numbers
  // and card IDs refer to different things. No card covers bit packing or
  // percentage saved closely enough to claim a link to these mistakes.
  const concepts = [
    [0], [1], [2], [3],              // storage, binary, hex, BCD
    [10], [10,12], [11], [13],       // signs and arithmetic
    [20], [20], [22], [],            // character codes
    [30], [33], [31], [31,30],       // images
    [42,40], [41], [43], [41],       // audio
    [51,52], [51], [50], [],         // compression
  ];
  for(const [card,id] of root.GuestNetworks?.links||[])(concepts[id]??=[]).push(card);

  const inTrack = (state,i) => root.GuestNetworks?.inChapter?.(state,i) ?? i < 6;

  // The same prompt can be rated from Today, Saved or Mistakes while a
  // scheduled round is paused. Retain the answered prefix for the summary.
  function resume(state, today, topics, ready, eligible = id => inTrack(state,Math.floor(id/10))) {
    const round = state.sessions?.cardReview;
    if (!round || round.day !== today || round.cards !== true) return null;
    const {ids,pos,results} = round;
    if (!Array.isArray(ids) || ids.length > 4 || !Number.isInteger(pos) || pos < 0 || pos >= ids.length ||
        !Array.isArray(results) || results.length !== pos || !results.every(r => typeof r === 'boolean') ||
        new Set(ids).size !== ids.length || !ids.every(id => {
          if (!Number.isInteger(id) || id < 0) return false;
          const i = Math.floor(id / 10);
          return topics[i]?.cards?.[id % 10] && eligible(id);
        })) return null;
    // An explicitly requested second pass on Again cards is allowed today,
    // even though those cards have already been scheduled for tomorrow.
    const pending = ids.slice(pos).filter(id => round.title === 'Review' ?
      state.cards?.[id] === false : ready.includes(id));
    if (!pending.length) return null;
    if (pos + pending.length === ids.length) return round;
    return {...round, ids:ids.slice(0,pos).concat(pending), results:results.slice()};
  }

  // Only an explicit resume link can cross chapters. A recommendation after
  // a deck must still belong to the selected chapter.
  function application(state, topics, {acrossChapters=false}={}) {
    const round = state.sessions?.apply;
    if (!round || round.cards || round.pos !== 0 || !Array.isArray(round.ids) || round.ids.length !== 1 ||
        !Array.isArray(round.results) || round.results.length > 1 ||
        !round.results.every(r => typeof r === 'boolean')) return null;
    const id = round.ids[0];
    if (!Number.isInteger(id) || id < 0) return null;
    const i = Math.floor(id / 4);
    const items = topics[i]?.skills?.[id % 4]?.items;
    if (!items?.length || (!acrossChapters && !inTrack(state,i))) return null;
    // A completed response can resume its feedback only on the same prompt.
    if (round.results.length || round.item !== undefined) {
      if (!Number.isInteger(round.item) || !items[round.item]) return null;
    }
    return round;
  }

  // An unmarked application must not reveal an answer for a pending
  // independent check. A resumed application keeps its original draft.
  function applicationIndex(state,id,today,items,pinned){
    if(!items?.length)return null;
    const key=i=>items[i]?.prompt?.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase()||i;
    const held=new Set();
    const hold=i=>{if(Number.isInteger(i)&&items[i])held.add(key(i));};
    for(const [slot,run] of Object.entries(state.sessions||{})){
      if(slot==='apply'||!run||run.cards||!Array.isArray(run.ids))continue;
      if(['daily','scheduled','single'].includes(slot)&&run.day!==today)continue;
      const pos=run.ids.indexOf(id);
      if(pos<0||pos<(run.results?.length??0))continue;
      if(run.pos===pos)hold(run.item);
      hold(run.variants?.[id]);
      if(run.quick?.id===id)hold(run.quick.index);
    }
    const row=state.reviews?.[id],recall=root.GuestRecall;
    for(const r of [row,...(Array.isArray(row?.others)?row.others:[])])if(r?.paused?.day===today)hold(r.paused.index);
    for(const index of recall.chapterHolds?.(state,id,today)||[])hold(index);
    const available=i=>Number.isInteger(i)&&items[i]&&!held.has(key(i));
    if(pinned!==undefined)return available(pinned)?pinned:null;
    const preferred=recall.pick(state,id,today,items.length);
    if(!Number.isInteger(preferred))return null;
    // Rehearse a previous miss instead of spending the next scheduled
    // question, even if the learner hasn't opened that question yet.
    const due=row?.due!=null;
    if(due)hold(preferred);
    const options=due?[row.sourceItem,row.lastItem]:[preferred];
    return [...options,...items.keys()].find(i=>available(i)&&recall.sameOperation?.(id,preferred,i)!==false)??null;
  }

  function pick(state, today, topics, pendingIds) {
    const homework = root.GuestFollowUp.rows(state, today);
    const planned = state.sessions?.daily;
    const pending = pendingIds ?? (planned?.day === today && Array.isArray(planned.ids)
      ? planned.ids.slice(planned.results?.length || 0, 3) : []);
    const avoid = new Set();
    for (const id of pending) {
      const skill = Number.isInteger(id) ? id : homework.find(row => row.id === id)?.skill;
      for (const card of concepts[skill] || []) avoid.add(card);
      if (skill === 6) avoid.add(10); // decoding a negative value can use negation
    }

    // A draft supplies no evidence. Wait until at least the next Shanghai
    // day after submission. A practice miss can also inform the card after
    // the student has answered that question today.
    const links = new Map();
    function link(row, skill, reason) {
      if (row.stage !== 0 || row.due < today - 6) return;
      for (const id of concepts[skill] || []) {
        if (!links.has(id)) links.set(id, reason);
      }
    }
    // A failed Daily three transfer has already moved its next due date to
    // next week. It is still eligible once the scheduled attempt is recorded.
    const log = state.logs?.[today] ?? (planned?.day === today ? planned.history : null);
    for (const row of homework) {
      const missed = row.due > today && row.due <= today + 14 && Array.isArray(log) && log.slice(0,3).some(r =>
        r?.id === row.id && r.scheduled === true && r.correct === false);
      if (missed || (row.due <= today && (!row.corrected || row.misses.some(m => !m.corrected)))) {
        link(row, row.skill, 'From homework');
      }
    }
    const practice = root.GuestRecall.queue(state, today);
    for (const row of practice) {
      if (row.due !== null && row.due <= today + 14) link(row, row.id, 'From a missed question');
    }

    const entries = new Map(root.GuestCards.queue(state, today).map(r => [r.id, r]));
    const ids = topics.flatMap((topic, i) => inTrack(state,i) ?
      topic.cards.map((_, j) => 10 * i + j) : []);
    const seen = id => typeof state.cards?.[id] === 'boolean';
    const calendar = root.GuestCards.calendar(state, today);
    const history = Object.keys(calendar).map(Number).filter(day => day < today)
      .sort((a,b) => b-a).map(day => calendar[day]).filter(id=>inTrack(state,Math.floor(id/10)));
    const available = ids.filter(id => id !== calendar[today] &&
      (!entries.has(id) || entries.get(id).day < today));
    const safe = available.filter(id => !avoid.has(id));
    const pool = safe.length ? safe : available;
    const ready = pool.filter(id => !entries.has(id) || entries.get(id).status === 'due');
    const due = ready.filter(id => entries.has(id) || state.cards?.[id] === false)
      .sort((a, b) => (entries.get(a)?.due ?? 0) - (entries.get(b)?.due ?? 0));
    const fresh = ready.filter(id => !seen(id));
    const linked = [...links.keys()];

    // Reserve space for new material after two repeat picks, including a
    // card rated Again on consecutive visits. Use study days, not weekdays.
    const repeated = history.length >= 2 && (history[0] === history[1] ||
      (history.includes(history[0], 1) && history.includes(history[1], 2)));
    if (!fresh.length || !repeated) {
      // A stubborn Again should not indefinitely crowd out older reviews.
      // After a week overdue they share the same oldest-first priority.
      const urgent = due.find(id => !state.cards[id] || entries.get(id).due <= today - 7);
      if (urgent !== undefined) {
        return {id:urgent, reason:state.cards[urgent] ? 'Due for review' : 'Marked Again'};
      }
      const match = linked.find(id => ready.includes(id));
      if (match !== undefined) return {id:match, reason:links.get(match)};
      if (due.length) return {id:due[0], reason:'Due for review'};
    }
    if (fresh.length) {
      const match = linked.find(id => fresh.includes(id));
      if (match !== undefined) return {id:match, reason:links.get(match)};
      // Move to a different topic before introducing another card from
      // the same deck. Keep the original teaching order inside each deck.
      const firstVisits = [...new Set(history.reverse())];
      const previous = Math.floor((firstVisits.at(-1) ?? -1) / 10);
      if (state.chapter === 3 && topics.length >= 24 && firstVisits.length) {
        // Introduce a programming concept between Paper 3 topics. Only
        // change new-card order after all review and transfer priorities.
        const legacy = [15,21,16,17,22,18,19,23,20];
        const exam = topics.flatMap((topic,i)=>topic.examChapter>=13 ? [i] : []);
        // Keep the relative order of the original decks. Interleave new
        // decks so neither the second Chapter 18 set nor 19/20 has to wait
        // for every original card to be seen.
        const order = legacy.slice(0,2);
        const coding=exam.filter(i=>topics[i].examChapter>=19);
        const theory=exam.filter(i=>topics[i].examChapter<19);
        for(let i=2;i<legacy.length;i++){
          const next=(i===3||i===6?coding:theory).shift();
          if(next!==undefined)order.push(next);
          order.push(legacy[i]);
        }
        order.push(...theory,...coding);
        const start = order.indexOf(previous) + 1;
        for (let i=0; i<order.length; i++) {
          const topic = order[(start+i)%order.length];
          const id = fresh.find(n=>Math.floor(n/10)===topic);
          if (id !== undefined) return {id, reason:'New card'};
        }
      }
      return {id:fresh.find(id => Math.floor(id / 10) > previous) ?? fresh[0], reason:'New card'};
    }
    // A fully rated bank may be between due dates. Pick the nearest review
    // without treating this early recall as a successful scheduled review.
    const id = pool.slice().sort((a, b) => (entries.get(a)?.due ?? 0) - (entries.get(b)?.due ?? 0))[0];
    return {id:id ?? ids[0], reason:'Recall practice'};
  }

  root.GoalCard = Object.freeze({pick,resume,application,applicationIndex,cardsFor:id=>[...(concepts[id]||[])]});
})(window);
