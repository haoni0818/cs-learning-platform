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
    const length = streak(today,days,cardDays);
    const week = add(host,'section','goal-week');
    week.setAttribute('aria-label','Last 7 days of daily goals');
    const summary = add(week,'div','goal-week-summary');
    const heading = add(summary,openWeek?'button':'strong',openWeek?'goal-run open-week':'goal-run');
    if (length) icon(heading,'flame');
    add(heading,'span','',length>=90 ? '90+ day streak' : length ? length+'-day streak' : 'Last 7 days');
    if (openWeek) {
      heading.type = 'button';
      heading.title = 'View your week';
      heading.setAttribute('aria-label',heading.textContent+' · View your week');
      heading.setAttribute('aria-haspopup','dialog');
      heading.onclick = openWeek;
    }
    if(scenes) scenes(summary);
    else add(summary,'span','goal-rule',length ? 'Either goal counts' : 'Either goal starts a streak');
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
  return Object.freeze({render,streak});
})();
