'use strict';
// Local preferences only. Calendar files contain the public page URL and
// the chosen schedule, never a profile identifier, work or progress.
window.StudyReminders=(()=>{
  const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const labels={daily:'Daily check-in',weekly:'Weekly homework'};
  const minute=60000,dayMs=86400000,offset=8*3600000;
  const valid=time=>typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
  function read(key){
    let raw;
    try{raw=JSON.parse(localStorage.getItem(key));}catch{}
    const items={};
    for(const type of Object.keys(labels)){
      const d=raw?.[type];
      items[type]={
        enabled:d?.enabled===true&&valid(d.time),
        time:valid(d?.time)?d.time:'19:00',
        weekday:Number.isInteger(d?.weekday)&&days[d.weekday]?d.weekday:5,
        dismissed:Number.isInteger(d?.dismissed)?d.dismissed:null
      };
    }
    return items;
  }
  function calendar(type,settings){
    const weekly=type==='weekly',now=Date.now(),local=new Date(now+offset);
    const {time,weekday}=settings;
    let next=Math.floor(local.getTime()/dayMs);
    if(weekly)next+=(weekday-local.getUTCDay()+7)%7;
    if(next*dayMs+minutes(time)*minute<local.getTime())next+=weekly?7:1;
    const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15);
    if(!weekly)while(window.GoalWeek.optional(next))next++;
    const at=day=>stamp(day*dayMs+minutes(time)*minute);
    const start=at(next);
    const skipped=weekly?[]:window.GoalWeek.optionalDays.filter(day=>day>next)
      .map(day=>'EXDATE;TZID=Asia/Shanghai:'+at(day));
    const title='CS 9618 - '+labels[type];
    const url='https://learn9618.web.app/'+(weekly?'#homework':'#today');
    const rule=weekly?'WEEKLY;BYDAY='+days[weekday].slice(0,2).toUpperCase():'DAILY';
    const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    // All content lines are ASCII and shorter than 75 octets.
    return [
      'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CS Learning//Study reminders//EN',
      'BEGIN:VTIMEZONE','TZID:Asia/Shanghai','BEGIN:STANDARD','DTSTART:19700101T000000',
      'TZOFFSETFROM:+0800','TZOFFSETTO:+0800','TZNAME:CST','END:STANDARD','END:VTIMEZONE',
      'BEGIN:VEVENT','UID:'+id+'@learn9618.web.app','DTSTAMP:'+stamp(now)+'Z',
      'DTSTART;TZID=Asia/Shanghai:'+start,'DURATION:PT10M','RRULE:FREQ='+rule,...skipped,
      'SUMMARY:'+title,'DESCRIPTION:'+url,'URL:'+url,'TRANSP:TRANSPARENT',
      'BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:'+title,
      'END:VALARM','END:VEVENT','END:VCALENDAR',''
    ].join('\r\n');
  }
  function download(type,settings){
    const file=new Blob([calendar(type,settings)],{type:'text/calendar;charset=utf-8'});
    const link=document.createElement('a');
    link.download=type==='daily'?'cs-daily-check-in.ics':'cs-weekly-homework.ics';
    link.href=URL.createObjectURL(file);
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function add(parent,tag,cls='',text=''){
    const el=document.createElement(tag);
    el.className=cls;el.textContent=text;parent.append(el);
    return el;
  }
  function button(parent,cls,text,action){
    const b=add(parent,'button',cls,text);
    b.type='button';b.onclick=action;
    return b;
  }
  function icon(parent,shape){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',shape);svg.append(path);parent.prepend(svg);
  }
  function closeButton(parent,label,action){
    const b=button(parent,'reminder-close','',action);
    b.setAttribute('aria-label',label);b.title=label;
    icon(b,'M6 6l12 12M6 18L18 6');
  }
  let stopCurrent,report;
  function stop(){stopCurrent?.();stopCurrent=report=null;}
  function checkIn(account,today,covered){report?.(account,today,covered);}
  function mount(host,{profile,day,complete}){
    stop();
    const key=profile()+':study-reminders-v1';
    const owner=window.ClassCloud?.code;
    let items=read(key),dialog,timer,coveredDay;
    // Give the existing weekly read a moment to answer before announcing a
    // missed goal. A slow or failed read must not silence a local reminder.
    let waitUntil=owner&&window.WeeklyGoal?Date.now()+2500:0;
    const live=()=>host.isConnected&&profile()+':study-reminders-v1'===key;
    report=(account,today,covered)=>{
      if(!live()||!owner||owner!==account||owner!==window.ClassCloud?.code||today!==day())return;
      waitUntil=0;
      if(covered)coveredDay=today; // Receipts only accumulate within the day.
      update();
    };
    const launch=button(host.querySelector('.course-line')||host,'reminder-open','',open);
    launch.title='Reminders';launch.setAttribute('aria-label','Reminders');
    launch.setAttribute('aria-haspopup','dialog');
    add(launch,'span','','Reminders');
    icon(launch,'M18 9a6 6 0 1 0-12 0c0 5-2 6-2 8h16c0-2-2-3-2-8M10 20a2.5 2.5 0 0 0 4 0');
    const notices=add(host,'div','reminder-notices');
    notices.setAttribute('role','status');
    const error=add(host,'p','reminder-error');
    error.setAttribute('role','alert');
    function save(type,change){
      if(!live())return;
      const fresh=read(key);
      items[type]={...items[type],...change};
      fresh[type]=items[type];
      try{
        localStorage.setItem(key,JSON.stringify(fresh));
        items=fresh;warning('');
      }catch{warning('Could not save reminders on this device. Changes last until you leave Today.');}
      update();
    }
    function warning(msg){
      error.textContent=msg;
      if(dialog)dialog.querySelector('.reminder-error').textContent=msg;
    }
    function update(){
      clearTimeout(timer);
      if(!live())return stop();
      const now=new Date(Date.now()+offset),today=day();
      const clock=now.getUTCHours()*60+now.getUTCMinutes();
      let next=1440;
      launch.classList.toggle('reminder-enabled',items.daily.enabled||items.weekly.enabled);
      for(const type of Object.keys(labels)){
        const {enabled,time,dismissed,weekday}=items[type];
        const active=enabled&&dismissed!==today&&
          (type==='daily'?coveredDay!==today&&!window.GoalWeek.optional(today)&&!complete():now.getUTCDay()===weekday);
        let row=notices.querySelector('.reminder-'+type);
        if(active&&minutes(time)>clock)next=Math.min(next,minutes(time));
        if(!active||minutes(time)>clock||type==='daily'&&waitUntil>Date.now()){row?.remove();continue;}
        if(row)continue;
        row=add(notices,'div','reminder-row reminder-'+type);
        if(type==='daily')add(row,'strong','','Your daily check-in is still open.');
        else add(row,'a','','Weekly reminder · Check homework').href='#homework';
        closeButton(row,'Dismiss '+labels[type].toLowerCase()+' reminder for today',()=>{
          save(type,{dismissed:today});launch.focus({preventScroll:true});
        });
      }
      if(items.daily.enabled||items.weekly.enabled){
        let delay=next*minute-now.getTime()%dayMs+100;
        const wait=waitUntil-Date.now();
        if(wait>0&&items.daily.enabled)delay=Math.min(delay,wait);
        timer=setTimeout(update,delay);
      }
    }
    function open(){
      if(!live()||dialog)return;
      dialog=add(host,'dialog','reminder-sheet');
      dialog.setAttribute('aria-labelledby','reminder-title');
      const head=add(dialog,'div','reminder-heading');
      add(head,'h2','','Reminders').id='reminder-title';
      closeButton(head,'Close reminders',()=>dialog.close());
      add(dialog,'p','reminder-caption','Shown on Today in Shanghai time. Daily reminders skip school holidays and weeks with no goal. Saved on this device.');
      const choices=add(dialog,'div','reminder-choices');
      const note=add(dialog,'p','reminder-caption',
        'For alerts outside this site, import the .ics file into your calendar. Calendar alerts repeat even after you finish. Edit or remove them in your calendar.');
      add(dialog,'p','reminder-error',error.textContent).setAttribute('role','alert');
      const showHint=()=>{note.hidden=!items.daily.enabled&&!items.weekly.enabled;};
      for(const type of Object.keys(labels)){
        const current=items[type],label=labels[type];
        const group=add(choices,'div','reminder-setting');
        const toggle=add(group,'label','reminder-toggle');
        add(toggle,'span','',label);
        const check=add(toggle,'input');
        check.type='checkbox';check.checked=current.enabled;
        const schedule=add(group,'div','reminder-schedule');
        schedule.hidden=!check.checked;
        check.onchange=()=>{
          save(type,{enabled:check.checked,dismissed:null});
          schedule.hidden=!check.checked;showHint();
        };
        if(type==='weekly'){
          const select=add(schedule,'select');
          select.setAttribute('aria-label','Homework reminder day');
          for(const i of [1,2,3,4,5,6,0])add(select,'option','',days[i]).value=String(i);
          select.value=String(current.weekday);
          select.onchange=()=>save(type,{weekday:Number(select.value),dismissed:null});
        }
        const time=add(schedule,'input');
        time.type='time';time.required=true;time.value=current.time;
        time.setAttribute('aria-label',label+' time (Shanghai)');
        time.onchange=()=>{
          if(valid(time.value))save(type,{time:time.value,dismissed:null});
          else time.value=items[type].time;
        };
        const file=button(schedule,'reminder-export','Download .ics',()=>{
          if(!live()||!items[type].enabled||!time.reportValidity())return;
          try{download(type,items[type]);}
          catch{warning('Calendar file unavailable. Try again in your browser.');}
        });
        file.setAttribute('aria-label','Download '+label.toLowerCase()+' .ics');
      }
      showHint();
      dialog.onclose=()=>{dialog.remove();dialog=null;if(live())launch.focus({preventScroll:true});};
      dialog.showModal();
    }
    function resume(){
      if(document.hidden)return;
      if(!dialog&&!error.textContent)items=read(key);
      update();
    }
    function changed(e){if((!e.key||e.key===key)&&!dialog)resume();}
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('storage',changed);
    const observer=new MutationObserver(()=>{if(!host.isConnected)stop();});
    if(host.parentNode)observer.observe(host.parentNode,{childList:true});
    stopCurrent=()=>{
      clearTimeout(timer);observer.disconnect();
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('storage',changed);
      dialog?.remove();launch.remove();notices.remove();error.remove();
    };
    update();
    return stopCurrent;
  }
  return Object.freeze({mount,stop,checkIn});
})();
