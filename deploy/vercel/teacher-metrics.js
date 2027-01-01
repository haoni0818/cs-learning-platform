'use strict';

// Daily reports give only the most recent completion per goal. The separate
// topic report contains voluntary, anonymous shares, one per learner/topic.
// Never correlate the rows in the two lists, even when their lengths match.
window.TeacherMetrics=(()=>{
  const today=()=>Math.floor((Date.now()+28800000)/86400000);
  const day=n=>Number.isSafeInteger(n)&&n>0&&n<3000000;
  const grade=course=>course==='g11'||course==='g12';
  const valid=code=>typeof code==='string'&&/^CS-[A-Z0-9]{8}$/.test(code);
  const counts=()=>({first:0,corrected:0,retry:0,total:0});

  function checkIn(row,key,end){
    // Older callers have only today's flags. If dates are available they
    // remain authoritative across a Shanghai midnight or a delayed refresh.
    const name=key+'Day';
    if(!Object.hasOwn(row,name))return row[key]?end:null;
    return day(row[name])&&row[name]<=end?row[name]:null;
  }

  function aggregate(shares,course,end){
    const topics=new Map();
    const trend=Array.from({length:7},(_,i)=>({day:end-6+i,...counts()}));
    let shared=0;
    for(const report of shares){
      if(!grade(report?.course)||(course!=='all'&&course!==report.course))continue;
      const catalog=window.TopicCatalog?.[report.course];
      if(!Array.isArray(catalog))throw Error('Topic list unavailable.');
      let reported=false;
      for(const {id,name} of catalog){
        const value=report.topics?.[id];
        if(!day(value?.day)||value.day<end-6||value.day>end||
          !['first','corrected','retry'].includes(value.result))continue;
        const key=report.course+'/'+id;
        if(!topics.has(key))topics.set(key,{course:report.course,id,name,...counts()});
        for(const item of [topics.get(key),trend[value.day-end+6]]){
          item[value.result]++;
          item.total++;
        }
        reported=true;
      }
      if(reported)shared++;
    }
    // A day without a surviving share has unknown outcomes. A day with
    // shares but no first-try successes genuinely has zero first tries.
    for(const item of trend)if(!item.total)item.first=item.corrected=item.retry=item.total=null;
    return {shared,trend,topics:[...topics.values()].sort((a,b)=>
      b.retry-a.retry||b.corrected-a.corrected||b.total-a.total||a.id.localeCompare(b.id))};
  }

  function summary({goals,shares=null,today:end=today(),course='all',code=null}){
    if(!day(end)||!Array.isArray(goals)||(course!=='all'&&!grade(course))||
      (code!=null&&code!==''&&!valid(code)))throw Error('Invalid class selection.');
    const rows=[],roster=[],seen=new Set();
    for(const r of goals){
      if(!valid(r?.code)||seen.has(r.code)||!grade(r.course)||
        typeof r.daily!=='boolean'||typeof r.card!=='boolean')throw Error('Invalid class report.');
      seen.add(r.code);
      if(course!=='all'&&r.course!==course)continue;
      const member={code:r.code,course:r.course};
      roster.push(member);
      if(code&&code!==r.code)continue;
      const dailyDay=checkIn(r,'daily',end),cardDay=checkIn(r,'card',end);
      const s=r.steps;
      const partial=dailyDay!==end&&s?.day===end&&[2,3].includes(s.total)&&Number.isInteger(s.answered)&&
        s.answered>0&&s.answered<s.total?{progress:s.answered+' / '+s.total}:{};
      rows.push({...member,...partial,daily:dailyDay===end,card:cardDay===end,dailyDay,cardDay,
        lastDay:Math.max(dailyDay??0,cardDay??0)||null});
    }
    const byCode=(a,b)=>a.course.localeCompare(b.course)||a.code.localeCompare(b.code);
    const daily=rows.filter(r=>r.daily).length,card=rows.filter(r=>r.card).length;
    const both=rows.filter(r=>r.daily&&r.card).length;
    const topics=!code&&Array.isArray(shares)?aggregate(shares,course,end):
      {topics:null,trend:null,shared:null};
    return {today:end,roster:roster.sort(byCode),rows:rows.sort(byCode),size:rows.length,
      daily,card,both,any:daily+card-both,...topics};
  }
  // Rank only anonymous, voluntarily shared results. A correction counts
  // as an initial miss but never as an unresolved one.
  function rankTopics(topics,mode='rate',minimum=1){
    const rows=topics.filter(t=>t.total>=minimum).map(t=>{
      const misses=t.retry+(mode==='initial'?t.corrected:0);
      return {...t,misses,rate:misses/t.total};
    });
    return rows.sort((a,b)=>
      (mode==='count'?b.misses-a.misses:b.rate-a.rate)||
      b.misses-a.misses||b.rate-a.rate||b.total-a.total||a.id.localeCompare(b.id));
  }
  return Object.freeze({summary,today,rankTopics});
})();
