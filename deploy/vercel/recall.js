'use strict';

// The caller owns the Shanghai calendar day, attempt counters and persistence.
// Only an actual miss starts a schedule. Existing progress cannot imply a miss.
((root) => {
  const intervals = [1, 3, 7]; // legacy rows only; see nextWeekDue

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
  // Keep unused slots in all existing topics reserved. New topics may use
  // up to four skills, with one flashcard per exam point.
  const firstSkills = Array.from({length:24},(_,i)=>i);
  function extension(length, registered) {
    const topics = Array.from({length},(_,i)=>i+6);
    const groups=topics.map((i,j)=>Array.from({length:registered?.[j]?.skills?.length??3},(_,n)=>4*i+n));
    return Object.freeze({
      paper3:length>=15,
      skills:Object.freeze(groups.flat()),
      cards:Object.freeze(topics.flatMap((i,j)=>Array.from({length:registered?.[j]?.cards?.length??4},(_,n)=>10*i+n))),
      complete:passed=>groups.some(ids=>ids.length>0&&ids.every(id=>passed?.[id]===true)),
    });
  }
  // The bank can load after this module. Only known releases have stable IDs.
  const banks = new Map([9,15,18,24,30].map(n=>[n,extension(n)]));
  if(root.G11Extension&&root.GuestNetworks?.course?.(13)){
    const length=root.GuestNetworks.topics.length;
    const base=30+root.G11Extension.reduce((n,b)=>n+b.topics.length,0);
    if(length===base+(root.ExamPoints?.length||0))banks.set(length,extension(length,root.GuestNetworks.topics));
  }
  const networks = () => banks.get(root.GuestNetworks?.topics?.length) ?? null;
  const skillIds = () => firstSkills.concat(networks()?.skills ?? []);
  const skill = id => natural(id) && (id<24 || networks()?.skills.includes(id));
  const size = id => id>=24 ? (root.GuestNetworks?.variantCount?.(id)??4) : id===0 || id===16 ? 9 : 16;
  const variant = (id,index) => natural(index) && index<size(id);
  const map = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const verified = row => natural(row?.independent) && row.independent <= row.stage ? row.independent : undefined;

  function entry(state, id) {
    const rows = state?.reviews;
    if (!map(rows) || !Object.hasOwn(rows, id)) return null;
    const row = rows[id];
    if (!map(row) || !natural(row.stage) || row.stage > intervals.length ||
        !variant(id,row.lastItem) || !variant(id,row.sourceItem) || !natural(row.day)) return null;
    const due = row.stage === intervals.length ? null : row.assisted === true ? deferHoliday(row.day + 1) : nextWeekDue(row.day);
    const legacy = row.stage === intervals.length ? null : row.day + (row.assisted === true ? 1 : intervals[row.stage]);
    return due === row.due || legacy === row.due ? row : null; // legacy rows keep their stored date
  }

  // Least recent first. Keep only public variant indices. Older rows know
  // only the last review and the original miss, which is never a new test.
  function rotation(id, row) {
    if (!skill(id) || !map(row) || !variant(id,row.lastItem) || !variant(id,row.sourceItem)) return [];
    const list = Array.isArray(row.used) && row.used.length < size(id) ? row.used : [];
    const used = new Set(list.filter(i=>variant(id,i) && i!==row.sourceItem && i!==row.lastItem));
    if (row.lastItem!==row.sourceItem) used.add(row.lastItem);
    return [...used];
  }

  // An omitted hint flag is unknown on older clients. Only explicit false
  // gives evidence of an independent pass. Never infer it from the stage.
  function record(state, id, itemIndex, day, correct, scheduled = false, assisted) {
    if (!map(state) || !skill(id) || !variant(id,itemIndex) || !natural(day) ||
        typeof correct !== 'boolean' || typeof scheduled !== 'boolean' ||
        (assisted !== undefined && typeof assisted !== 'boolean')) return false;
    const prior = entry(state, id);
    if (prior && prior.day > day) return false;
    if (scheduled) {
      // Includes duplicate submissions and a paused review superseded by a new miss.
      if (!prior || prior.due === null || prior.due > day || inHoliday(day)) return false;
    } else if (correct) {
      return false;
    }

    // A correct answer with help keeps earlier passes. Move to a fresh
    // variant tomorrow, even if the current interval is three or seven days.
    const helped = correct && assisted === true;
    const stage = correct ? prior.stage + Number(!helped) : 0;
    const due = stage === intervals.length ? null : helped ? deferHoliday(day + 1) : nextWeekDue(day);
    if (due !== null && !natural(due)) return false;
    if (!map(state.reviews)) state.reviews = {};
    const next = {
      day, stage, due, lastItem: itemIndex,
      sourceItem: scheduled ? prior.sourceItem : itemIndex,
    };
    if (scheduled) {
      const used = rotation(id, prior).filter(i=>i!==itemIndex);
      if (itemIndex!==next.sourceItem) used.push(itemIndex);
      if (used.length) next.used = used;
    }
    if (helped) next.assisted = true;
    const passed = verified(prior);
    if (assisted !== undefined || passed !== undefined) {
      next.independent = correct ? (passed ?? 0) + Number(assisted === false) : 0;
    }
    state.reviews[id] = next;
    return true;
  }

  function queue(state, day) {
    const rows = [];
    if (!natural(day)) return rows;
    for (const id of skillIds()) {
      const row = entry(state, id);
      if (!row) continue;
      const {due, stage, lastItem} = row;
      const status = due === null ? 'kept' : due <= day && !inHoliday(day) ? 'due' : 'waiting';
      const item = {id, due, stage, lastItem, status, day: row.day};
      if (row.assisted === true && due !== null) item.assisted = true;
      if (verified(row) !== undefined) item.independent = row.independent;
      rows.push(item);
    }
    return rows.sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.id - b.id);
  }

  // A skill is a particular operation within a topic, not the whole topic.
  // Store only distinct variant numbers, never responses or a derived grade.
  const target = 3;
  function wins(state, id) {
    if (!skill(id)) return [];
    const ids = state?.skillWins?.[id];
    if (ids !== undefined) {
      return Array.isArray(ids) && ids.length<=target && new Set(ids).size===ids.length &&
        ids.every(i=>variant(id,i)) ? ids.slice() : [];
    }
    // A legacy check-in, pass flag or visit count cannot prove mastery.
    // Only take a legacy rotation when every distinct item is accounted
    // for by an independently passed stage, with no extra assisted tries.
    const review = entry(state,id);
    const passed = verified(review);
    const used = passed ? rotation(id,review) : [];
    return used.length===passed ? used : [];
  }
  const mastered = (state,id) => wins(state,id).length===target;

  function assess(state,id,index,correct,assisted) {
    if (!map(state) || !skill(id) || !variant(id,index) || typeof correct!=='boolean') return;
    const prior = wins(state,id);
    if (correct && (assisted!==false || prior.includes(index) || prior.length===target)) return;
    if (!map(state.skillWins)) state.skillWins = {};
    state.skillWins[id] = correct ? prior.concat(index) : [];
  }

  // Keep the chapter's rotation as the tie-break. Spread practice across
  // topics and prefer less attempted skills before another numerical variant.
  function mix(state,cycle,day,reserved=[],skip) {
    const ids = reserved.slice();
    const log=state.logs?.[day-1];
    const yesterday = new Set(Array.isArray(log) ? log.map(r=>r?.id) : []);
    const pool = [...new Set(cycle)].filter(id=>skill(id) && id!==skip && !ids.includes(id) && !mastered(state,id));
    const attempts = id=>natural(state.tries?.[id]) ? state.tries[id] : 0;
    const repeated = id=>ids.some(n=>Math.floor(n/4)===Math.floor(id/4));
    while (pool.length && ids.length<3) {
      pool.sort((a,b)=>repeated(a)-repeated(b) || yesterday.has(a)-yesterday.has(b) || attempts(a)-attempts(b));
      ids.push(pool.shift());
    }
    return ids;
  }

  function pick(state, id, day, count) {
    if (!skill(id) || !natural(day) || !natural(count) || !count || count>size(id)) return null;
    const row = entry(state, id);
    const tries = state?.tries?.[id];
    let choices = Array.from({length:count},(_,i)=>i);
    // A three-item skill needs the original miss for the last independent
    // pass. Only revisit it once both alternative applications have passed.
    if(row&&count===3&&size(id)===count&&row.sourceItem!==row.lastItem){
      const passed=wins(state,id);
      if(passed.length===2&&!passed.includes(row.sourceItem))return row.sourceItem;
    }
    // Last review, source and optional practice are separate exclusions.
    // For a restricted set keep at least one choice, in that priority order.
    for (const skip of [row?.lastItem, row?.sourceItem, state?.recent?.[id]]) {
      if (choices.length>1) choices = choices.filter(i=>i!==skip);
    }
    // Rotation tracks the full skill bank. Try all eligible variants once
    // before reusing the oldest, including after a hint or a failed review.
    if (row && count===size(id)) {
      const used = rotation(id, row);
      const fresh = choices.filter(i=>!used.includes(i));
      if (!fresh.length) return used.find(i=>choices.includes(i));
      choices = fresh;
    }
    const passed = wins(state,id);
    const untested = choices.filter(i=>!passed.includes(i));
    if (untested.length) choices = untested;
    return choices[(day + id + (natural(tries) ? tries : 0)) % choices.length];
  }

  // Keep one reference per missed question, independent of the schedule.
  // This also covers extra practice. No free text goes into the book.
  function remember(state, id, index, correct, origin, repair) {
    if (!map(state) || !skill(id) || !variant(id,index) ||
        typeof correct !== 'boolean' || ![1, 2, 4, 8].includes(origin)) return;
    const saved = state.skillMisses?.[id];
    const previous = Array.isArray(saved) ? saved : [];
    const before = previous.find(m => m?.index === index);
    if (correct && !before) return;
    if (!map(state.skillMisses)) state.skillMisses = {};
    const via = (before?.via || 0) | (correct ? 0 : origin);
    const row = {index, via, corrected: correct};
    // Keep only a closed coaching code for the latest actual miss. An
    // unrecognised new miss clears the previous advice for this variant.
    const code = correct ? before?.repair : repair;
    if (id<24 && root.RepairCoach?.valid(id,index,code)) row.repair = code;
    const others = previous.filter(m => m?.index !== index);
    state.skillMisses[id] = correct ? others.concat(row) : [row, ...others];
  }

  function book(state, day) {
    const rows = queue(state, day);
    for (const id of skillIds()) {
      const history = state.skillMisses?.[id];
      if (!Array.isArray(history) || !history.length) continue;
      if (rows.some(r => r.id === id)) continue;
      const misses = history.filter(m=>variant(id,m?.index));
      if (misses.length) rows.push({id, status:'extra', corrected:misses.every(m => m.corrected===true)});
    }
    return rows;
  }

  root.GuestRecall = Object.freeze({record, queue, pick, remember, book, rotation, needsBank,
    dueFor:(day,stage,assisted)=>stage>=intervals.length?null:assisted===true?deferHoliday(day+1):nextWeekDue(day),
    legacyDueFor:(day,stage,assisted)=>stage>=intervals.length?null:day+(assisted===true?1:intervals[stage]),
    assess, wins, mastered, mix, target, get networks(){return networks();}});

  // Guest cards have stable topic * 10 + position IDs. Skill IDs overlap,
  // so a self-rating must never update the exercise queue or daily check-in.
  const cardIds = new Set([
    0, 1, 2, 3, 10, 11, 12, 13, 20, 21, 22,
    30, 31, 32, 33, 34, 40, 41, 42, 43, 50, 51, 52, 53,
  ]);
  const decks = new Map([...banks.values()].map(bank=>[bank,new Set([...cardIds,...bank.cards])]));
  const deck = () => decks.get(networks()) ?? cardIds;
  const cardIntervals = [1, 1, 3, 7, 14]; // Again, then four levels of Got it.

  // An older tab can receive newer saved work before its own bundle
  // updates. Do this check before filtering IDs or rebuilding the calendar.
  // Only inspect numbered learning records. Homework IDs are strings.
  function needsBank(state) {
    if (!map(state) || !Array.isArray(state.days)) return false;
    const validId = id => natural(id) && id<4096;
    const variantId = index => natural(index) && index<256;
    const numbered = (rows,test) => map(rows) && Object.entries(rows).some(([key,value]) =>
      String(Number(key))===key && validId(Number(key)) && test(Number(key),value));
    const missing = (id,index) => validId(id) &&
      (!skill(id) || (variantId(index) && index>=size(id)));
    const missingCard = id => validId(id) && !deck().has(id);
    const history = rows => Array.isArray(rows) && rows.some(r=>
      typeof r?.correct==='boolean' && missing(r.id,r.index));
    if (numbered(state.cards,(id,v)=>typeof v==='boolean'&&missingCard(id)) ||
        numbered(state.passed,(id,v)=>v===true&&!skill(id)) ||
        numbered(state.tries,(id,v)=>natural(v)&&v>0&&!skill(id)) ||
        numbered(state.recent,(id,v)=>variantId(v)&&missing(id,v)) ||
        numbered(state.skillWins,(id,rows)=>Array.isArray(rows)&&rows.some(v=>variantId(v)&&missing(id,v))) ||
        numbered(state.skillMisses,(id,rows)=>Array.isArray(rows)&&
          rows.some(r=>typeof r?.corrected==='boolean'&&variantId(r.index)&&missing(id,r.index)))) return true;
    if (map(state.sessions) && Object.values(state.sessions).some(r=>
        natural(r?.day) && Array.isArray(r.results) && Array.isArray(r.ids) &&
        r.ids.length<=5 && natural(r.pos) && r.pos<=r.ids.length &&
        (history(r.history) || r.ids.some((id,i)=>r.cards===true ? missingCard(id) :
          missing(id,r.variants?.[id]) || (i===r.pos && missing(id,r.item)))))) return true;
    if (Array.isArray(state.marks) && state.marks.some(r=>
        r?.kind==='card' ? missingCard(r.id) : r?.kind==='practice' && missing(r.id,r.index))) return true;
    if (numbered(state.chapterChecks,(_,row)=>[row?.first,row?.retry].some(run=>
        Array.isArray(run?.items)&&run.items.some(q=>variantId(q?.variant)&&missing(q.skill,q.variant))))) return true;
    return state.days.slice(-7).some(d=>history(state.logs?.[d]));
  }

  function cardEntry(state, id) {
    const rows = state?.cardReviews, ratings = state?.cards;
    if (!deck().has(id) || !map(rows) || !Object.hasOwn(rows, id) ||
        !map(ratings) || !Object.hasOwn(ratings, id) || !map(rows[id])) return null;
    const {stage, day, due} = rows[id], known = ratings[id];
    // Early practice can leave less than a full interval until the due date.
    if (!natural(stage) || stage >= cardIntervals.length || known !== (stage > 0) ||
        !natural(day) || !natural(due) || due <= day || due - day > cardIntervals[stage]) return null;
    return {id, stage, due, day, known};
  }

  function rateCard(state, id, day, known) {
    if (!map(state) || !deck().has(id) || !natural(day) || typeof known !== 'boolean') return false;
    const prior = cardEntry(state, id);
    if (prior && day < prior.day) return false;
    let stage = 0;
    if (known) {
      // Only a successful recall on or after the due day earns a longer gap.
      // Recalling a missed card on the same day still schedules it for tomorrow.
      stage = prior?.known ? Math.min(prior.stage + Number(day >= prior.due), cardIntervals.length - 1) : 1;
    }
    const due = known && prior && day < prior.due ? prior.due : day + cardIntervals[stage];
    if (!natural(due)) return false;
    if (!map(state.cards)) state.cards = {};
    if (!map(state.cardReviews)) state.cardReviews = {};
    state.cards[id] = known;
    state.cardReviews[id] = {day, stage, due};
    return true;
  }

  function cardQueue(state, day) {
    const rows = [];
    if (!natural(day)) return rows;
    for (const id of deck()) {
      const row = cardEntry(state, id);
      if (row) rows.push({...row, status: row.due <= day ? 'due' : 'waiting'});
    }
    return rows.sort((a, b) => a.due - b.due || a.id - b.id);
  }

  // Keep one real card reference per study day. Previous clients retained
  // only the most recent rating on each card. A due date or an undated
  // self-rating is never evidence that the student studied on that date.
  function calendar(state, today) {
    const days = {};
    const saved = state?.goalCards;
    const valid = d => natural(d) && d >= today - 89 && d <= today;
    if (map(saved)) {
      for (const [key, id] of Object.entries(saved)) {
        if (String(+key) !== key || !valid(+key)) continue;
        const last = cardEntry(state, id);
        if (last && last.day >= +key) days[key] = id;
      }
    }
    for (const id of deck()) {
      const row = cardEntry(state, id);
      if (row && valid(row.day)) days[row.day] ??= id;
    }
    return days;
  }

  // Confidence is picked before the answer is shown, then paired with the
  // self-rating. Only lifetime tallies are kept: no card IDs and no dates,
  // and a tally never changes scheduling, marks or mastery evidence.
  const confidenceLevels = Object.freeze(['guess', 'unsure', 'sure']);
  const tally = value => Array.isArray(value) && value.length === 2 &&
    natural(value[0]) && natural(value[1]) && value[1] <= value[0] && value[0] <= 1000000
    ? [value[0], value[1]] : null;
  function calibration(state) {
    const saved = state?.cardConfidence;
    if (!map(saved)) return null;
    const rows = {};
    for (const level of confidenceLevels) {
      if (!Object.hasOwn(saved, level)) continue;
      const row = tally(saved[level]);
      if (!row) return null;
      if (row[0]) rows[level] = row;
    }
    return Object.keys(rows).length ? rows : null;
  }
  function recordConfidence(state, level, known) {
    if (!map(state) || !confidenceLevels.includes(level) || typeof known !== 'boolean') return false;
    const rows = calibration(state) ?? {};
    const [tried, recalled] = rows[level] ?? [0, 0];
    if (tried >= 1000000) return false;
    rows[level] = [tried + 1, recalled + Number(known)];
    state.cardConfidence = rows;
    return true;
  }

  // Forced output (Phase 2): a high-value card asks for a written attempt
  // before the confidence pick, so "looks familiar" cannot pass as recall.
  // High value is deliberately narrow until Aaron confirms a wider rule:
  // the card is due for review, or its last rating was Again. A first
  // encounter is never forced (nothing has been taught yet), and neither
  // is a known card that is not due. Cards carry only front/back text --
  // no keyword or option fields -- so checkable terms are derived from
  // the back, excluding stopwords and anything already visible on the
  // front (copying the prompt proves nothing). A card with too few such
  // terms is not forced at all rather than judged unreliably.
  // The attempt text is never stored, and the check is feedback only:
  // matched terms are reported, but no match is NOT a wrong verdict
  // (synonyms are valid recall), and nothing here touches scheduling,
  // marks, mastery evidence or the confidence tally.
  const stopwords = new Set(('the a an and or of to in is are was were be been being it its this that these those ' +
    'with without for from by on at as into than then so such each every any all both one two first second ' +
    'can could will would may might must should do does did done has have had having not no yes if when while ' +
    'which who whom what where why how more most other some same only also over under between through during ' +
    'before after above below up down out off again further once here there their they them he she we you i ' +
    'your yours our ours his her hers him us me my mine').split(' '));
  const stem = word => word.replace(/(ing|edly|ed|es|s)$/, '');
  const tokens = text => typeof text === 'string'
    ? (text.toLowerCase().match(/[a-z][a-z-]*[a-z]|[a-z]|\d[\d,]*/g) ?? [])
        .map(w => w.replace(/,/g, '')) : [];
  const contentWords = text => tokens(text).filter(w =>
    !stopwords.has(w) && (w.length >= 4 || /^\d+$/.test(w)));
  function outputTerms(card) {
    if (!map(card) || typeof card.front !== 'string' || typeof card.back !== 'string') return [];
    const visible = new Set(tokens(card.front).map(stem));
    const terms = [];
    for (const word of contentWords(card.back)) {
      if (visible.has(stem(word)) || terms.some(t => stem(t) === stem(word))) continue;
      terms.push(word);
      if (terms.length >= 12) break;
    }
    return terms;
  }
  function forcedOutput(state, id, day, card) {
    if (!map(state) || !deck().has(id) || !natural(day)) return null;
    const row = cardEntry(state, id);
    const reason = row && row.due <= day ? 'due'
      : state.cards?.[id] === false ? 'again' : null;
    if (!reason) return null;
    const terms = outputTerms(card);
    return terms.length >= 3 ? {reason, terms} : null;
  }
  function checkOutput(card, text) {
    const terms = outputTerms(card);
    const written = new Set(tokens(text).map(stem));
    const matched = terms.filter(t => written.has(stem(t)));
    const words = new Set(contentWords(text).map(stem));
    // Production means a real attempt: one matched key term, or at least
    // two distinct content words. Correctness is never decided here.
    return {matched, produced: matched.length > 0 || words.size >= 2};
  }

  root.GuestCards = Object.freeze({record: rateCard, queue: cardQueue, entry: cardEntry, calendar,
    confidenceLevels, calibration, recordConfidence, outputTerms, forcedOutput, checkOutput});
})(typeof window === 'undefined' ? globalThis : window);
