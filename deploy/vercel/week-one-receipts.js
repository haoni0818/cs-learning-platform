'use strict';
// Only uses the already validated, submitted histories on the teacher page.
// Device clocks, assignment drafts and later revisions never replace a receipt.
window.WeekOneReceipts=(()=>{
  const dates={g11:'2026-12-30',g12:'2026-12-30'};
  const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',month:'short',
    day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  function summary(course,rows){
    const end=Date.parse(dates[course]+'T00:00:00+08:00')+86400000;
    const groups={onTime:[],late:[],missing:[],check:[]};
    for(const {code,versions} of rows){
      if(!Array.isArray(versions)||versions.some(v=>!Number.isFinite(Date.parse(v.received)))){
        groups.check.push(code);continue;
      }
      if(!versions.length){groups.missing.push(code);continue;}
      const eligible=versions.filter(v=>Date.parse(v.received)<end);
      const last=versions.at(-1);
      const included=eligible.at(-1)||last;
      const stamp=v=>'V'+v.version+' · '+fmt.format(Date.parse(v.received));
      let note=code+' · '+stamp(included);
      if(included!==last)note+=' · Later revision '+stamp(last);
      groups[eligible.length?'onTime':'late'].push(note);
    }
    return groups;
  }
  function render(host,course,rows){
    if(!host)return;
    host.replaceChildren();host.hidden=rows===null;
    if(!rows){host.open=false;return;}
    const counts=summary(course,rows);
    function add(tag,label){
      const node=document.createElement(tag);
      node.textContent=label;host.append(node);return node;
    }
    add('summary','Deadline check · '+dates[course]+' at 23:59 Shanghai');
    add('p','Use Refresh class to check the latest receipts. Only submitted versions count. A later revision leaves the last on-time version in this list.');
    for(const [key,label] of [['onTime','On time'],['late','Late only'],['missing','Not submitted'],['check','Check history']]){
      if(key==='check'&&!counts.check.length)continue;
      add('h4',label+' · '+counts[key].length);
      for(const line of counts[key].sort())add('p',line);
    }
  }
  return {render,summary,dueFor:course=>dates[course]};
})();
