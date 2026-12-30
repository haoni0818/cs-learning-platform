'use strict';
// Class insights uses only the teacher's roster and verification snapshot.
// Weekly event counts cannot establish distinct students for a given card.
// Never select another source to fill a missing or suppressed value.
window.AggregateStats=(()=>{
  const MIN_SAMPLE=5;
  const OPEN_STATES=['failed','overdue','due'];
  const KNOWN_STATES=[...OPEN_STATES,'scheduled','passed'];
  const distinct=rows=>new Set(rows.map(row=>row.view)).size;

  function median(values){
    const sorted=[...values].sort((a,b)=>a-b);
    if(!sorted.length)return null;
    const mid=Math.floor(sorted.length/2);
    return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
  }
  // Use the server's Shanghai calendar dates, independent of browser timezone.
  function weekStart(day){
    if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
    const date=new Date(day+'T00:00:00Z');
    if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==day)return null;
    date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
    return date.toISOString().slice(0,10);
  }

  function card(key,label,sample,value,detail,format=String){
    const result={key,label,source:'Verification snapshot',value:null,sample:null,
      display:'—',detail,available:false,suppressed:false};
    if(value==null)return result;
    if(sample<MIN_SAMPLE)return {...result,suppressed:true,display:'Sample too small',
      detail:'At least five different students are needed for this figure.'};
    return {...result,sample,value,display:format(value),available:true};
  }

  function compute(input){
    const roster=new Set((Array.isArray(input?.members)?input.members:[])
      .map(m=>typeof m==='string'?m:m?.view).filter(v=>typeof v==='string'&&v.trim()));
    const raw=input?.queueRows;
    const loaded=Array.isArray(raw)&&!input.queueFailed;
    const rows=loaded?raw.filter(r=>r&&roster.has(r.view)):[];
    // A malformed response or a populated queue for a different roster
    // cannot establish that this class has zero open checks.
    const available=!!(loaded&&roster.size&&(!raw.length||rows.length)&&
      rows.every(r=>KNOWN_STATES.includes(r.state)));
    const day=weekStart(input?.day)?input.day:null;
    const start=weekStart(day);
    const results=rows.filter(r=>r.state==='passed'||r.state==='failed');
    const datesKnown=day&&results.every(r=>weekStart(r.last_on)&&r.last_on<=day);
    const recent=datesKnown?results.filter(r=>r.last_on>=start):[];
    const recentStudents=distinct(recent);
    const passed=list=>list.filter(r=>r.state==='passed').length;
    const open=rows.filter(r=>OPEN_STATES.includes(r.state));
    const perStudent=new Map([...roster].map(view=>[view,0]));
    for(const r of open)perStudent.set(r.view,perStudent.get(r.view)+1);
    // Protect both backlog cards together. Including zeroes in the median
    // must not expose a small group through a second result.
    const openSample=distinct(open)||distinct(rows)||roster.size;
    const cards=[
      card('northStar','Passes per student this week',recentStudents,
        available&&recentStudents?passed(recent)/recentStudents:null,
        recentStudents?'Currently passed checks per student with a result since Monday.':
          'No dated results available for this week.',v=>String(Math.round(v*100)/100)),
      card('delayedPass','Current pass rate',distinct(results),
        available&&results.length?passed(results)/results.length:null,
        results.length?'Passed checks as a share of all checks currently marked passed or failed.':
          'No independent checks have a result yet.',v=>Math.round(v*100)+'%'),
      card('openChecks','Open checks',openSample,available?open.length:null,
        'Checks currently marked failed, overdue or due. Scheduled checks are excluded.'),
      card('backlogMedian','Open checks per student (median)',openSample,
        available?median([...perStudent.values()]):null,
        'Across the whole class, including students with no open checks.')
    ];
    if(!available)for(const c of cards)c.detail='The class snapshot is unavailable.';
    return {available,day:available?day:null,cards};
  }
  return Object.freeze({MIN_SAMPLE,compute,median,weekStart});
})();
