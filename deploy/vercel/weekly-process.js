'use strict';

// A receipt may carry one fixed-format summary per answer. Counters live
// only in the current editor. No event list, text or timestamps cross this
// boundary. A missing or unfamiliar summary leaves the homework readable.
window.WeeklyProcess=(()=>{
  const flow=['','I can explain it','Not sure yet','I need help'];
  const difficulty=['','Reading the question','Choosing a method','Following the steps','Checking my result','No difficulty'];
  const trace=['','First try correct','Correct after retry','Explanation shown','Tried, not solved'];
  const shape=/^1:[0-9]{1,3}:[0-3]:[0-5]:[0-9]{1,2}:[0-9]{1,2}:[0-9]{1,2}:(-|[01]{5}):(-|[01]{5}):[01]:[01]:[0-4]:[0-2]$/;
  const full='11111';
  const passed=mask=>mask.split('1').length-1;
  function encode(r){
    return [1,r.time,r.ready,r.hard,r.runs,r.errors,r.checks,r.first,r.last,r.retry,r.hint,r.trace,r.review].join(':');
  }
  function decode(code){
    if(typeof code!=='string'||!shape.test(code))return null;
    const a=code.split(':');
    const r={time:+a[1],ready:+a[2],hard:+a[3],runs:+a[4],errors:+a[5],checks:+a[6],
      first:a[7],last:a[8],retry:+a[9],hint:+a[10],trace:+a[11],review:+a[12]};
    if(encode(r)!==code||r.time>240||r.errors>r.runs||r.checks>r.runs||
      (r.runs<99&&r.errors+r.checks>r.runs)||!!r.checks!==(r.first!=='-')||
      (r.last!=='-'&&(!r.checks||(r.checks===1&&r.last!==r.first)))||
      (r.retry&&r.checks<2))return null;
    return r;
  }
  function valid(s,codes){
    return Array.isArray(codes)&&s.questions.length===codes.length&&s.questions.every((q,i)=>{
      const r=decode(codes[i]);
      if(!r)return false;
      const task=window.WeeklyPython?.match(s.course,q);
      if(!task&&(r.checks||r.hint||r.trace))return false;
      return !r.runs||!!task||s.course==='g12'&&q.startsWith('Python · ');
    });
  }
  function collector(n,clock=()=>Date.now()){
    let prior=-1,at=0;
    const rows=Array.from({length:n},()=>({time:0,ready:0,hard:0,runs:0,errors:0,checks:0,
      first:'-',last:'-',retry:0,hint:0,trace:0,review:0}));
    const changed=new Set(),elapsed=rows.map(()=>0);
    const count=(r,key)=>{r[key]=Math.min(99,r[key]+1);};
    function touch(i){
      const now=clock(),gap=now-at;
      if(prior===i&&gap>0&&gap<=60000){
        elapsed[i]+=gap;
        rows[i].time=Math.min(240,Math.floor(elapsed[i]/15000));
      }
      at=now;prior=i;
    }
    function event(i,type,value){
      const r=rows[i];
      if(type!=='result')touch(i);
      switch(type){
        case 'edit':
          if(r.review)r.review=2;
          if(r.checks){r.last='-';changed.add(i);}
          break;
        case 'review':if(!r.review)r.review=1;break;
        case 'ready':if(flow[value])r.ready=r.ready===value?0:value;break;
        case 'hard':if(difficulty[value])r.hard=r.hard===value?0:value;break;
        case 'hint':r.hint=1;break;
        case 'trace':
          if(!r.trace||r.trace===4)r.trace=value==='reveal'?3:value==='correct'?(r.trace?2:1):4;
          break;
        case 'result':{
          // Only the five Boolean outcomes of a completed, non-starter
          // check enter the comparison. Failed loads and stops never do.
          if(value==='error'){count(r,'runs');count(r,'errors');break;}
          if(value==='run'){count(r,'runs');break;}
          if(typeof value!=='string'||!/^[01]{5}$/.test(value))break;
          count(r,'runs');count(r,'checks');
          if(!r.retry&&changed.has(i))r.retry=1;
          if(r.first==='-')r.first=value;
          r.last=value;changed.delete(i);
          break;
        }
      }
    }
    return {event,touch,snapshot:()=>rows.map(encode)};
  }
  const duration=t=>t===240?'60+ min':(t/4)+' min';
  function describe(r,task){
    const parts=[];
    if(r.time)parts.push('Active estimate '+duration(r.time));
    if(r.runs)parts.push('Runs '+r.runs+' · Errors '+r.errors);
    if(r.checks){
      parts.push('Checks '+r.checks+' · First '+passed(r.first)+'/5 · Submitted code '+
        (r.last==='-'?'not rechecked':passed(r.last)+'/5')+(r.retry?' · Rechecked after editing':''));
      if(task)for(const [mask,title] of [[r.first,'First misses'],[r.last,'Final misses']]){
        if(mask!=='-'&&mask!==full)parts.push(title+' · '+task.tests.filter((_,j)=>mask[j]==='0').map(t=>t.name).join(', '));
      }
    }
    if(r.hint)parts.push('Chinese hint opened');
    if(r.trace)parts.push('Trace · '+trace[r.trace]);
    if(r.review)parts.push(r.review===2?'Edited after opening review':'Opened review');
    if(r.hard)parts.push(difficulty[r.hard]);
    if(r.ready)parts.push(flow[r.ready]);
    return parts.join('  /  ')||'No activity to summarise on this visit.';
  }
  return Object.freeze({collector,valid,encode,decode,describe,full,passed,flow,difficulty,duration});
})();
