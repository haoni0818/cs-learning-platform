'use strict';

// Live Week 1 accepts later revisions. This is a receipt display only.
// Never use the device clock, the draft time or the date of a teacher return.
window.WeekOneStudent=(()=>{
  const due='Due Wed 30 Dec · 23:59 Shanghai';
  const end=Date.parse('2026-12-31T00:00:00+08:00');
  const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',
    month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const time=iso=>typeof iso==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(iso)?Date.parse(iso):NaN;
  function receipt(iso){
    const ms=time(iso);
    if(!Number.isFinite(ms))return 'Received · Server time unavailable';
    return 'Received '+fmt.format(ms)+' Shanghai · '+(ms<end?'On time':'Late');
  }
  function notice(course,rows){
    if(!['g11','g12'].includes(course)||!rows?.length)return '';
    if(rows.some((v,i)=>v.version!==i+1||!Number.isFinite(time(v.received))))
      return 'The deadline check needs a complete receipt history. Ask your teacher to check it.';
    if(time(rows.at(-1).received)<end)return '';
    const prior=rows.filter(v=>time(v.received)<end).at(-1);
    if(prior)return 'V'+prior.version+' still counts as on time. V'+rows.at(-1).version+' is a later revision.';
    return rows.length>1?'All submitted versions arrived after the deadline.':'';
  }
  return Object.freeze({due,receipt,notice});
})();
