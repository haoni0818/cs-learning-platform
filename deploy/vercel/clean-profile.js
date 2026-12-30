'use strict';

// Construct a new, bounded record from the public study client. In particular,
// profile labels, local feedback, comments and future fields never cross over.
window.CleanProfile = (() => {
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const own = (v,k) => map(v) && Object.hasOwn(v,k) ? v[k] : undefined;
  const bool = v => typeof v === 'boolean';
  const int = (v,limit) => Number.isSafeInteger(v) && v >= 0 && v < limit;
  const day = d => int(d,3000000);
  const stamp = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
  const firstTopics = ['Number systems','Signed integers','Character encoding','Images','Sound sampling','Data compression'];
  const cardSizes = [4,4,3,5,4,4];
  const firstCards = cardSizes.flatMap((n,i)=>Array.from({length:n},(_,j)=>10*i+j));
  const card = id => firstCards.includes(id) || window.GuestRecall?.networks?.cards.includes(id);
  const skill = id => int(id,24) || window.GuestRecall?.networks?.skills.includes(id);
  const size = id => skill(id) ? (id>=24 ? (window.GuestNetworks?.variantCount?.(id)??4) : id === 0 || id === 16 ? 9 : 16) : window.GuestTransfer?.items[id]?.length;
  const set = (obj,key,value) => { if (value !== undefined) obj[key] = value; };

  // A task may be named "constructor". Read only own data properties and
  // derive the bounds from the same published tests that grade the task.
  function pythonProgress(raw) {
    const plain = value => {
      if (!map(value)) return false;
      const proto = Object.getPrototypeOf(value);
      return proto === null || (Object.getPrototypeOf(proto) === null && Object.hasOwn(proto,'constructor'));
    };
    if (!plain(raw)) return;
    const scores = {};
    for (const {id,tests} of window.OOPTasks || []) {
      const row = Object.getOwnPropertyDescriptor(raw,id)?.value;
      if (!plain(row)) continue;
      const best = Object.getOwnPropertyDescriptor(row,'best')?.value;
      if (int(best,tests.length+1)) scores[id] = {best};
    }
    if (Object.keys(scores).length) return scores;
  }

  function homework(source,week) {
    const fail = () => { throw new Error('Invalid homework history.'); };
    if (!map(source) || source.id !== week.id || !Array.isArray(source.versions) || source.versions.length > 100) fail();
    const versions = [];
    for (const row of source.versions) {
      if (!map(row) || row.version !== versions.length+1 || !stamp(row.submitted)) fail();
      const answers = {};
      for (const {id} of week.items) {
        const raw = own(row.answers,id);
        if (typeof raw !== 'string' || week.validate(id,raw)) fail();
        answers[id] = raw;
      }
      versions.push({version:row.version,submitted:row.submitted,answers});
    }
    const result = {id:week.id,versions,draft:null};
    const d = source.draft;
    if (map(d) && d.base === versions.length && versions.length < 100 && map(d.answers) &&
        week.items.some(q => q.id === d.current) && bool(d.reviewing) && stamp(d.updated)) {
      const answers = {};
      for (const {id} of week.items) {
        const raw = own(d.answers,id);
        if (raw !== undefined && (typeof raw !== 'string' || !week.safeDraft(id,raw))) return result;
        answers[id] = raw ?? '';
      }
      result.draft = {base:d.base,answers,current:d.current,reviewing:d.reviewing,updated:d.updated};
    }
    return result;
  }

  function misses(values,id,practice) {
    const result = [];
    if (!Array.isArray(values)) return result;
    for (const m of values.slice(0,size(id))) {
      if (!map(m) || !int(m.index,size(id)) || !bool(m.corrected) || result.some(r=>r.index===m.index)) continue;
      if (practice && (!int(m.via,16) || !m.via)) continue;
      const row = {index:m.index,corrected:m.corrected};
      if (practice) row.via = m.via;
      if (practice && (m.via & 4) && own(m,'quickCheck')===true) {
        row.quickCheck=true;
        if (day(own(m,'quickDay'))) {
          row.quickDay=m.quickDay;
          if (day(own(m,'quickPassed')) && m.quickPassed>=window.GuestRecall?.dueFor?.(m.quickDay,0,false)
              && window.GuestRecall?.inHoliday?.(m.quickPassed)===false) row.quickPassed=m.quickPassed;
        }
      }
      if (practice && id<24 && window.RepairCoach?.valid(id,m.index,own(m,'repair'))) row.repair=m.repair;
      result.push(row);
    }
    return result;
  }

  function history(values,validId) {
    if (!Array.isArray(values) || values.length > 3) return;
    const rows = [];
    for (const r of values) {
      if (!map(r) || !validId(r.id) || !int(r.index,size(r.id)) || !bool(r.correct)) return;
      const row = {id:r.id,index:r.index,correct:r.correct,scheduled:r.scheduled===true};
      if (!rows.length && values.length<3 && r.total===values.length) row.total=values.length;
      if (bool(r.hintUsed)) row.hintUsed = r.hintUsed;
      rows.push(row);
    }
    return rows;
  }

  function session(raw,key,title,validId,topics) {
    if (!map(raw) || !day(raw.day) || !Array.isArray(raw.ids) || !raw.ids.length || raw.ids.length > 5 ||
        !Array.isArray(raw.results) || raw.results.length > raw.ids.length ||
        !int(raw.pos,raw.ids.length+1) || ![raw.pos,raw.pos+1].includes(raw.results.length)) return;
    const ids = [...raw.ids], results = [...raw.results];
    const saved = key==='saved';
    const cards = key.startsWith('card') || (saved && raw.cards===true);
    if (!results.every(bool) || new Set(ids).size !== ids.length || !ids.every(cards ? card : validId)) return;
    if (raw.cards!==undefined && raw.cards!==cards) return;
    // Topic slots must not resume a different topic's (or chapter's) work.
    // Daily and scheduled sets can legitimately span more than one chapter.
    if (key.startsWith('skills-') && !ids.every(id=>skill(id) && key==='skills-'+Math.floor(id/4))) return;
    if (key.startsWith('cards-') && !ids.every(id=>key==='cards-'+Math.floor(id/10))) return;
    if (saved && ids.length!==1) return;
    if (key === 'daily' && ids.length !== 3) {
      if (ids.length>3 || raw.target!==ids.length) return;
      title='Daily practice';
    }
    const scheduled = saved ? [] : ids.filter(id => Array.isArray(raw.scheduled) && raw.scheduled.includes(id));
    if (!saved && raw.title === 'Review') title = 'Review';
    else if (key === 'single' && ['Homework review','Retry','Extra practice'].includes(raw.title)) title = raw.title;
    else if (key === 'single' && raw.title === 'Chapter check' && raw.optional === true &&
             ids.length===1 && skill(ids[0]) && !scheduled.length) title = raw.title;
    const optional = saved || raw.optional === true || key === 'extra' || (!cards && title === 'Review');
    if (key === 'focus') {
      const topic = Math.floor(ids[0]/4);
      if (raw.cards || optional || raw.scheduled?.length || !ids.every(id=>skill(id) && Math.floor(id/4)===topic)) return;
      title = topics[topic];
    }
    const clean = {day:raw.day,ids,cards,pos:raw.pos,results,title,scheduled,optional};
    if (key==='daily' && ids.length<3) clean.target=ids.length;
    if (cards) return clean;
    const current = ids[raw.pos];
    if (current !== undefined && int(raw.item,size(current))) clean.item = raw.item;
    if (clean.item !== undefined && bool(raw.hintUsed)) clean.hintUsed = raw.hintUsed;
    if (results.length > raw.pos && scheduled.includes(current) && raw.reviewed === true) clean.reviewed = true;
    // A saved result without its question would show feedback for a different item.
    if (results.length > raw.pos && clean.item === undefined) return;
    for (const id of ids) {
      const index = own(raw.variants,id);
      if (int(index,size(id))) (clean.variants ??= {})[id] = index;
    }
    if (key === 'daily') {
      // A chapter check reserves a variant independently of homework follow-ups.
      const q=own(raw,'quick');
      if (!optional && map(q) && skill(q.id) && ids.includes(q.id) &&
          int(q.index,size(q.id)) && !scheduled.includes(q.id) && clean.variants?.[q.id]===undefined &&
          (current!==q.id || clean.item===undefined || clean.item===q.index)) {
        clean.quick={id:q.id,index:q.index};
      }
      const rows = history(raw.history,validId);
      if (rows && rows.length === results.length && rows.every((r,i) => r.id===ids[i] && r.correct===results[i])) {
        clean.history = rows;
      }
    }
    return clean;
  }

  function evidence(target,source) {
    if (source.assisted === true && target.stage < 3) target.assisted = true;
    if (int(source.independent,target.stage+1)) target.independent = source.independent;
  }

  function copy(state) {
    if (!map(state)) throw new Error('Invalid local profile.');
    const week = window.WeekOne;
    const clean = {days:[],passed:{},cards:{},cardReviews:{},tries:{},sessions:{},reviews:{},recent:{},logs:{}};
    const networks = window.GuestRecall?.networks;
    const topics = networks ? firstTopics.concat(window.GuestNetworks.topics.map(t=>t.name)) : firstTopics;
    const skills = [...Array(24).keys(),...(networks?.skills || [])];
    if (networks && own(state,'chapter')===2) clean.chapter = 2;
    if (networks?.paper3 && own(state,'chapter')===3) clean.chapter = 3;
    const chapter=own(state,'chapter');
    if (Number.isInteger(chapter) && chapter>=4 && chapter<=13 && networks && window.GuestNetworks.labelFor?.(chapter)) clean.chapter=chapter;
    // Self-assessments carry only the question ID and most recent score.
    // Never copy a response, a file name or the marking material.
    const past=own(state,'pastScores');
    if(map(past)){
      const scores={};
      let count=0;
      for(const id of Object.keys(past)){
        if(!/^9618_(?:[sw]2[1-5]|s26)_[1-4][1-3]_q[1-9]\d?$/.test(id))continue;
        const pair=past[id];
        if(!Array.isArray(pair)||pair.length!==2||!int(pair[1],76)||!pair[1]||!int(pair[0],pair[1]+1))continue;
        scores[id]=[pair[0],pair[1]];
        if(++count===970)break;
      }
      if(count)clean.pastScores=scores;
      // Keep only dated numeric skill links for a matching score. Feedback,
      // students' free text and the marking material stay out of the profile.
      const focus=window.PersonalReview?.clean?.(own(state,'pastFocus'));
      if(focus){
        for(const [id,[,score,max]] of Object.entries(focus)){
          if(scores[id]?.[0]!==score||scores[id]?.[1]!==max)delete focus[id];
        }
        if(Object.keys(focus).length)clean.pastFocus=focus;
      }
    }
    if (['daily','skip'].includes(own(state,'guide'))) clean.guide = state.guide;
    const marks = window.StudyMarks?.list(state);
    if (marks?.length) clean.marks = marks;
    set(clean,'reasoning',window.ReasoningLog?.copy(state));
    set(clean,'labs',window.LabLog?.copy(state));
    const studio = window.StudioLog?.list(state);
    if (studio && (studio.mine.length || studio.plays.length)) clean.studio = studio;
    const rounds=window.ReviewSets?.clean(state);
    if(rounds&&Object.keys(rounds).length)clean.topicRounds=rounds;
    set(clean,'pythonProgress',pythonProgress(own(state,'pythonProgress')));
    set(clean,'chapterChecks',window.ChapterRound?.clean?.(own(state,'chapterChecks')));
    // A confirmed first choice stays locked while the follow-up is open.
    // Accept only the two canonical case prefixes and a bounded option.
    const pending = own(state,'reasoningPending');
    if (map(pending)) {
      for (const prefix of ['b','e']) {
        for (let id=0; id<18; id++) {
          const choice = own(pending,prefix+id);
          if (int(choice,4)) (clean.reasoningPending ??= {})[prefix+id] = choice;
        }
      }
    }
    // Warm-up v1 has four variants per topic. Look up only the exact keys
    // 0 through 31, so strings like "01" never become a different attempt.
    const warmups = own(state,'warmupMisses');
    for (let key=0; key<32; key++) {
      const corrected = own(warmups,key);
      if (bool(corrected)) (clean.warmupMisses ??= {})[key] = corrected;
    }
    if (own(state,'homework') != null) clean.homework = homework(state.homework,week);
    const versions = clean.homework?.versions || [];
    const fields = new Set();
    for (const {id} of week.items) {
      if (!versions.some(v => !week.check(id,v.answers[id]))) continue;
      fields.add(id);
      const retry = own(state.hwRetry,id), progress = own(state.followUps,id);
      const submitted = v => int(v,versions.length+1) && v > 0;
      if (map(retry) && submitted(retry.version) && bool(retry.correct) && day(retry.day)) {
        (clean.hwRetry ??= {})[id] = {version:retry.version,correct:retry.correct,day:retry.day};
      }
      if (map(progress) && submitted(progress.start) && day(progress.day) && int(progress.stage,4) &&
          int(progress.index,size(id))) {
        (clean.followUps ??= {})[id] = {start:progress.start,day:progress.day,stage:progress.stage,
          index:progress.index,misses:misses(progress.misses,id,false)};
        evidence(clean.followUps[id],progress);
      }
    }
    const validId = id => skill(id) || fields.has(id);
    // One in-progress hinted prompt per skill. Never retain hint text.
    for (const id of [...skills,...fields]) {
      const marked = own(state.reviewHints,id);
      if (map(marked) && day(marked.day) && int(marked.index,size(id))) {
        (clean.reviewHints ??= {})[id] = {day:marked.day,index:marked.index};
      }
    }
    if (Array.isArray(state.days)) {
      clean.days = [...new Set(state.days.filter(day))].slice(-90);
      for (const d of clean.days.slice(-7)) {
        const rows = history(own(state.logs,d),validId);
        if (rows?.length===3 || (rows?.length && rows[0].total===rows.length)) clean.logs[d] = rows;
      }
    }
    for (const id of skills) {
      const wins = own(state.skillWins,id);
      if (Array.isArray(wins) && wins.length<=3 && new Set(wins).size===wins.length &&
          wins.every(i=>int(i,size(id)))) (clean.skillWins ??= {})[id] = wins.slice();
      const recent = own(state.recent,id), tries = own(state.tries,id), r = own(state.reviews,id);
      if (own(state.passed,id) === true) clean.passed[id] = true;
      if (int(recent,size(id))) clean.recent[id] = recent;
      if (int(tries,10000000)) clean.tries[id] = tries;
      if (map(r) && day(r.day) && int(r.stage,4) && int(r.lastItem,size(id)) && int(r.sourceItem,size(id)) &&
          (r.due === window.GuestRecall?.dueFor(r.day,r.stage,r.assisted) ||
           r.due === window.GuestRecall?.legacyDueFor(r.day,r.stage,r.assisted))) {
        clean.reviews[id] = {day:r.day,stage:r.stage,due:r.due,lastItem:r.lastItem,sourceItem:r.sourceItem};
        const pin = own(r,'paused');
        if (map(pin) && r.due!==null && day(pin.day) && pin.day>=r.due && int(pin.index,size(id))) {
          const paused = clean.reviews[id].paused = {day:pin.day,index:pin.index};
          if (bool(pin.hintUsed)) paused.hintUsed = pin.hintUsed;
        }
        if (Array.isArray(own(r,'used'))) {
          const used = window.GuestRecall.rotation(id,r);
          if (used.length) clean.reviews[id].used = used;
        }
        evidence(clean.reviews[id],r);
      }
      const previous = misses(own(state.skillMisses,id),id,true);
      if (previous.length) (clean.skillMisses ??= {})[id] = previous;
      const seen = own(state.checkSeen,id);
      if (Array.isArray(seen) && previous.some(m=>m.quickDay!==undefined && m.quickPassed===undefined)) {
        const indices = [...new Set(seen.slice(0,size(id)).filter(i=>int(i,size(id))))];
        if (indices.length) (clean.checkSeen ??= {})[id] = indices;
      }
    }
    if (int(own(state.tries,'bonus'),10000000)) clean.tries.bonus = state.tries.bonus;
    for (const id of [...firstCards,...(networks?.cards || [])]) {
      const known = own(state.cards,id), r = own(state.cardReviews,id);
      if (bool(known)) clean.cards[id] = known;
      if (own(state.cardMisses,id) === true) (clean.cardMisses ??= {})[id] = true;
      if (map(r) && day(r.day) && day(r.due) && int(r.stage,5) && known === (r.stage > 0) &&
          r.due > r.day && r.due - r.day <= [1,1,3,7,14][r.stage]) {
        clean.cardReviews[id] = {day:r.day,stage:r.stage,due:r.due};
      }
    }
    // Only numeric day → known card IDs may cross the profile boundary.
    // Use validated ratings as the upper bound even on a device with a
    // different clock. Local profile names or arbitrary metadata stay local.
    if (map(state.goalCards)) {
      const last = Math.max(0,...Object.values(clean.cardReviews).map(r=>r.day));
      const saved = window.GuestCards.calendar({...clean,goalCards:state.goalCards},last);
      if (Object.keys(saved).length) clean.goalCards = saved;
    }
    // Confidence tallies are bounded counts only. Which cards were rated,
    // and when, stays out of the profile.
    const confidence = window.GuestCards?.calibration(state);
    if (confidence) clean.cardConfidence = confidence;
    // Optional class decks use stable PR IDs, separate from numbered goals.
    // Retain a withdrawn card's dates for a possible later republication.
    if (map(state.paperCards) && window.ClassCloud?.g12) {
      for (const id of window.PaperCardPack?.ids || []) {
        const r = own(state.paperCards,id);
        if (!map(r) || !day(r.day) || !day(r.due) || !int(r.stage,5) ||
            r.due <= r.day || r.due-r.day > [1,1,3,7,14][r.stage]) continue;
        (clean.paperCards ??= {})[id] = {day:r.day, stage:r.stage, due:r.due};
      }
    }
    if (map(state.paperRound) && window.ClassCloud?.g12) {
      const round=window.P3Round?.clean(state.paperRound);
      if (round && Object.keys(round).length) clean.paperRound=round;
    }
    // Similar examples store practice outcomes only. A response, a draft or
    // a teacher comment must never enter the progress payload through here.
    if (map(state.g12Recall)) {
      const entries=window.G12Recall?.clean(state.g12Recall);
      if (entries && Object.keys(entries).length) clean.g12Recall=entries;
    }
    if (map(state.networkChecks)) {
      const entries=window.NetworkExplain?.clean(state.networkChecks);
      if (entries && Object.keys(entries).length) clean.networkChecks=entries;
    }
    // Scene unlocks are cosmetic. Never copy an asset URL,
    // profile name or arbitrary nested fields from a browser.
    if (map(state.scenes)) {
      const scenes = state.scenes;
      const run = [3,7].includes(scenes.run) ? scenes.run : 0;
      const available = ['meadow'];
      if (firstTopics.some((_,i)=>[0,1,2,3].every(j=>clean.passed[4*i+j])) ||
          networks?.complete(clean.passed)) available.push('coast');
      if (run>=3) available.push('grove');
      if (run>=7) available.push('starlight');
      const choice = available.includes(scenes.choice) ? scenes.choice : 'meadow';
      const seen = available.filter(id=>id!=='meadow' && Array.isArray(scenes.seen) && scenes.seen.includes(id));
      if (available.length>1) clean.scenes = {choice,run,seen};
    }
    const titles = {daily:'Daily three',extra:'Extra practice',scheduled:'Mistake review',review:'Review',focus:'Practice',saved:'Saved',
      single:'Mistake review',apply:'Apply it',cardReview:'Card review',cardMistake:'Flashcard',cardGoal:'One flashcard'};
    topics.forEach((title,i) => { titles['skills-'+i] = titles['cards-'+i] = title; });
    for (const [key,title] of Object.entries(titles)) {
      set(clean.sessions,key,session(own(state.sessions,key),key,title,validId,topics));
    }
    return clean;
  }
  return Object.freeze({copy,pythonProgress});
})();
