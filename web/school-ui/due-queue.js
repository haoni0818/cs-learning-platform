'use strict';

// Daily presentation cap for due queues (P0-8), shared by the school and
// public surfaces and by TodayTask (which should read CAPS.mistake instead
// of its DUE_CAP placeholder). Presentation pacing only: due dates and
// interval stages never move, nothing is dropped, and teacher-assigned or
// follow-up items are always presented today without consuming the cap.
// Defaults pending review: mistake verifications <= 3/day, flashcards
// <= 10/day, counted separately from Daily three. Day numbers are Shanghai
// calendar days, matching the rest of the client.
window.DueQueue = (() => {
  const CAPS = Object.freeze({mistake:3,card:10});
  // Date supports ±100 million days from the Unix epoch.
  const lastDay = 100000000;
  const validDay = d => Number.isInteger(d) && Math.abs(d)<=lastDay;

  function plan(items,today,options={}) {
    if(!options||typeof options!=='object')options={};
    if (!validDay(today)) throw new RangeError('Invalid due-queue day');
    const caps = {...CAPS,...(options.caps||{})};
    if (items==null || typeof items[Symbol.iterator]!=='function')
      throw new Error('Unknown due-queue item kind or cap');
    const ordered = [...items];
    // An unknown kind or a non-positive cap could never be presented, so
    // the pacing loop below would spin forever instead of failing fast.
    if (Object.values(caps).some(cap=>!Number.isInteger(cap)||cap<1) ||
        ordered.some(item=>!item||typeof item.kind!=='string'||!Object.hasOwn(caps,item.kind))) {
      throw new Error('Unknown due-queue item kind or cap');
    }
    if (ordered.some(item=>item.due!=null&&!validDay(item.due))) throw new RangeError('Invalid due-queue day');
    ordered.sort((a,b)=>
      Number(!(a.due<today && a.highFrequency)) - Number(!(b.due<today && b.highFrequency)) ||
      Number(!a.teacher) - Number(!b.teacher) ||
      (a.due ?? Infinity) - (b.due ?? Infinity) ||
      (Number.isInteger(a.id) && Number.isInteger(b.id) ? a.id-b.id :
        String(a.id ?? '').localeCompare(String(b.id ?? ''))));
    if (options.extra) return {today:ordered,deferred:[],deferredCount:0,nextOn:null};
    const perDay = new Map();
    const presented = [], deferred = [];
    for (const item of ordered) {
      let day = today;
      for (;;) {
        if (!perDay.has(day)) perDay.set(day,{counts:Object.create(null),skills:new Set()});
        const slot = perDay.get(day);
        const capped = !item.teacher && (slot.counts[item.kind]||0) >= (caps[item.kind] ?? 0);
        if (capped || (item.skill != null && slot.skills.has(item.skill))) {
          if (day===lastDay) throw new RangeError('Deferred date exceeds the calendar');
          day++;
          continue;
        }
        slot.skills.add(item.skill);
        if (!item.teacher) slot.counts[item.kind] = (slot.counts[item.kind]||0)+1;
        break;
      }
      if (day===today) presented.push(item);
      else deferred.push({item,presentOn:day});
    }
    return {today:presented,deferred,deferredCount:deferred.length,
      nextOn:deferred.length ? deferred.reduce((m,d)=>Math.min(m,d.presentOn),Infinity) : null};
  }

  function deferralCopy(count,nextOn) {
    if (!Number.isFinite(count)||count<1) return '';
    count=Math.floor(count);
    const when = !validDay(nextOn) ? ' over the next few days' :
      ' from '+new Date(nextOn*86400000).toLocaleDateString('en-GB',
        {day:'numeric',month:'short',timeZone:'UTC'});
    return count+' more '+(count===1?'is':'are')+' paced'+when+
      ' so today stays doable — nothing is overdue-penalised.';
  }

  return Object.freeze({CAPS,plan,deferralCopy});
})();
