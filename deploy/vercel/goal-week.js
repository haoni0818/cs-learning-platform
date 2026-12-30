'use strict';

window.GoalWeek = (() => {
  // Day numbers already follow the Shanghai calendar. Use UTC only to
  // format the corresponding date, even when the device is elsewhere.
  const weekday = new Intl.DateTimeFormat('en-GB',{weekday:'short',timeZone:'UTC'});
  const dateLabel = new Intl.DateTimeFormat('en-GB',{
    weekday:'long',day:'numeric',month:'long',timeZone:'UTC'
  });

  function streak(today,days,cardDays) {
    const active = new Set([...days,...cardDays]);
    // Yesterday's run stays alive until today's opportunity has passed.
    const end = active.has(today) ? today : today-1;
    let length = 0;
    while (active.has(end-length)) length++;
    return length;
  }

  // Rolling consistency (P0-7): the headline rhythm is how many of the last
  // 28 Shanghai days had study, plus this week's progress toward the 5-day
  // goal. A gap lowers the rolling count gradually instead of resetting a
  // streak to zero, and make-up days count exactly like any study day
  // because they are already recorded in `days`/`cardDays`. The consecutive
  // run is kept only as secondary detail. Day numbers are Shanghai calendar
  // days, so plain integer arithmetic is exact across month/year/leap edges.
  // School holidays (Aaron: edit to actual dates): 2027-02-05..2027-02-13
  // Spring Festival break, epoch day numbers. The weekly goal shrinks by
  // the holiday days in the current Mon-Sun week so a break week can never
  // fail the goal; a full holiday week has no goal at all.
  const HOLIDAYS = [[20854, 20862]];
  const holidayDaysInWeek = monday => HOLIDAYS.reduce((n,[s,e]) =>
    n + Math.max(0, Math.min(e, monday + 6) - Math.max(s, monday) + 1), 0);
  const mondayOf = day => day-((day+3)%7);
  // The target is shared. Attendance still requires confirmed receipts,
  // whereas the local study rhythm below counts either activity.
  const targetFor = day => Math.max(0,5-holidayDaysInWeek(mondayOf(day)));
  // Include the rest of a zero-goal week in daily reminder exclusions.
  // The calendar export needs the same finite list as the in-page reminder.
  const optionalDays = new Set();
  for (const [start,end] of HOLIDAYS) {
    for (let d=mondayOf(start); d<=mondayOf(end)+6; d++) {
      if ((d>=start && d<=end) || targetFor(d)===0) optionalDays.add(d);
    }
  }
  const optional = day => optionalDays.has(day);

  function consistency(today,days,cardDays) {
    const active = new Set([...days,...cardDays]
      .filter(d=>Number.isSafeInteger(d) && d>=0 && d<=today));
    // Day 0 (1970-01-01) was a Thursday; Monday is offset 0 here.
    const monday = mondayOf(today);
    let last28 = 0, weekDone = 0, lastDay = null;
    for (const d of active) {
      if (d>today-28) last28++;
      if (d>=monday) weekDone++;
      if (lastDay===null || d>lastDay) lastDay = d;
    }
    return {last28,weekDone,weekGoal:targetFor(today),totalDays:active.size,
      run:streak(today,[...active],[]),doneToday:active.has(today),
      daysSinceLast:lastDay===null ? null : today-lastDay};
  }

  function add(parent,tag,cls,label) {
    const node = document.createElement(tag);
    node.className = cls;
    if (label !== undefined) node.textContent = label;
    parent.append(node);
    return node;
  }

  function icon(parent,kind) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path = (d,fill) => {
      const p = document.createElementNS(ns,'path');
      p.setAttribute('d',d);
      p.setAttribute('fill',fill);
      svg.append(p);
    };
    if (kind === 'flame') {
      path('M12 23a9 9 0 0 1-9-9c0-3 1.6-5.6 3.5-7.4 0 2 .7 3.2 1.6 3.9C9 7 12 6 11 1c4 1.5 6 5.5 5.7 9.6 1-.6 1.8-1.7 2.1-3C20.5 10 21 12 21 14a9 9 0 0 1-9 9Z','#ed6c28');
      path('M12 22a4.5 4.5 0 0 1-4.5-4.5c0-2.8 3.3-4.6 4.6-7.4.2 3.2 4.4 4.6 4.4 7.4A4.5 4.5 0 0 1 12 22Z','#ffd063');
    } else {
      path('M4 12L9.4 17.5 20 6.5','none');
    }
    parent.append(svg);
  }

  function render(host,{today,days,cardDays,openDay,scenes,openWeek}) {
    const daily = new Set(days),cards = new Set(cardDays);
    const rhythm = consistency(today,days,cardDays);
    const week = add(host,'section','goal-week');
    week.setAttribute('aria-label','Your study rhythm: this week and the last 28 days');
    const summary = add(week,'div','goal-week-summary');
    const heading = add(summary,openWeek?'button':'strong',openWeek?'goal-run open-week':'goal-run');
    if (rhythm.weekDone) icon(heading,'flame');
    add(heading,'span','',
      rhythm.weekGoal===0 ? 'Holiday week — no goal · '+rhythm.last28+' of last 28 days' :
      rhythm.totalDays ? 'This week '+rhythm.weekDone+'/'+rhythm.weekGoal+' · '+rhythm.last28+' of last 28 days' :
      'Last 7 days');
    if (openWeek) {
      heading.type = 'button';
      heading.title = 'View your week';
      heading.setAttribute('aria-label',heading.textContent+' · View your week');
      heading.setAttribute('aria-haspopup','dialog');
      heading.onclick = openWeek;
    }
    if(scenes) scenes(summary);
    else add(summary,'span','goal-rule',
      optional(today) ? 'Practice is optional today' :
      // Returning after a gap: name what is kept, never a reset to zero.
      !rhythm.doneToday && rhythm.daysSinceLast>1 && rhythm.last28 ?
        'One question today picks the rhythm back up — your history is kept' :
      rhythm.run>=2 ? rhythm.run+'-day run · either goal counts' :
      rhythm.totalDays ? 'Either goal counts' : 'Either goal starts your rhythm');
    const strip = add(week,'div','goal-dates');
    for (let d=today-6; d<=today; d++) {
      const count = Number(daily.has(d))+Number(cards.has(d));
      const stamp = new Date(d*86400000);
      const day = add(strip,count ? 'button' : 'div','goal-day');
      const when = (d===today ? 'Today, ' : '')+dateLabel.format(stamp);
      if (count) {
        const progress = count===2 ? 'Both goals complete' :
          (daily.has(d) ? 'Daily three' : 'One flashcard')+' complete, 1 of 2 goals';
        day.type = 'button';
        day.title = when+' · '+progress;
        day.setAttribute('aria-label',day.title+'. View details');
        day.setAttribute('aria-haspopup','dialog');
        day.onclick = () => openDay(d);
      } else {
        day.setAttribute('role','img');
        day.setAttribute('aria-label',when+', no goals recorded');
      }
      if (d===today) day.setAttribute('aria-current','date');
      add(day,'span','goal-weekday',d===today ? 'Today' : weekday.format(stamp));
      const mark = add(day,'span','goal-stamp '+['empty','partial','full'][count]);
      if (count===2) icon(mark,'check');
      else mark.textContent = stamp.getUTCDate();
    }
  }
  return Object.freeze({render,streak,consistency,targetFor,optional,optionalDays:Object.freeze([...optionalDays])});
})();
