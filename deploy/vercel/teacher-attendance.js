'use strict';

// Only confirmed dates enter the register. The legacy last-report fields
// cannot reconstruct a history of check-ins or make-ups.
window.TeacherAttendance=(()=>{
  const settings=Object.freeze({target:5,pilot:false});
  const cap=2,days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const monday=day=>day-(day+3)%7;
  const valid=n=>Number.isSafeInteger(n)&&n>0&&n<3000000;
  const weekday=day=>days[day-monday(day)];
  const date=(day,year=false)=>new Date(day*86400000).toLocaleDateString('en-GB',
    {day:'numeric',month:'short',year:year?'numeric':undefined,timeZone:'UTC'});
  function requireValid(ok){if(!ok)throw Error('Check-in report unavailable.');}
  function summary(report,course,week){
    const {today,startsAt}=report;
    requireValid(['g11','g12'].includes(course)&&valid(today)&&valid(week)&&valid(startsAt)&&
      report.week===week&&monday(week)===week&&week<=today&&Array.isArray(report.rows));
    const byCode=new Map();
    for(const r of report.rows){
      if(r.course!==course||r.preview===true)continue;
      requireValid(typeof r.code==='string'&&/^CS-[A-Z0-9]{8}$/.test(r.code)&&!byCode.has(r.code)&&Array.isArray(r.days));
      const receipts=new Map();
      let madeUp=0;
      for(const {day,kind,completedDay} of r.days){
        requireValid(valid(day)&&valid(completedDay)&&monday(day)===week&&monday(completedDay)===week&&
          day>=startsAt&&completedDay<=today&&!receipts.has(day));
        if(kind==='makeup'){
          madeUp++;
          requireValid(completedDay>day&&completedDay-day<=2&&madeUp<=cap);
        }else requireValid(kind==='normal'&&day===completedDay);
        receipts.set(day,{day,kind,completedDay});
      }
      for(const r of receipts.values())if(r.kind==='makeup')requireValid(receipts.get(r.completedDay)?.kind==='normal');
      const dates=days.map((_,i)=>{
        const day=week+i;
        return receipts.get(day)||{day,kind:day<startsAt?'inactive':day>today?'future':day===today?'today':'empty'};
      });
      const onTime=receipts.size-madeUp;
      const eligible=dates.filter(d=>d.kind==='empty'&&today<week+7&&today-d.day<=2&&madeUp<cap).map(d=>d.day);
      byCode.set(r.code,{code:r.code,dates,onTime,madeUp,eligible,doneToday:receipts.has(today),
        count:receipts.size,remaining:Math.max(0,settings.target-receipts.size)});
    }
    const rows=[...byCode.values()].sort((a,b)=>a.code.localeCompare(b.code));
    return {week,today,startsAt,rows,byCode,met:rows.filter(r=>!r.remaining).length,
      makes:rows.reduce((sum,r)=>sum+r.madeUp,0)};
  }
  async function read(course,week=monday(window.TeacherMetrics.today())){
    const result=await window.ClassCloud.readAttendance({course,week,classOnly:true});
    return summary(result,course,week);
  }
  function add(parent,tag,name,text){
    const el=document.createElement(tag);
    if(name)el.className=name;
    if(text!=null)el.textContent=text;
    parent.append(el);
    return el;
  }
  function button(parent,cls,label,action){
    const b=add(parent,'button',cls,label);
    b.type='button';b.onclick=action;return b;
  }
  function compact(cell,row){
    if(!row){add(cell,'span','td-quiet','—');return;}
    add(cell,'span',row.remaining?'td-num':'td-done',row.count+' / '+settings.target);
    if(row.madeUp)add(cell,'small','ta-compact',row.madeUp+' made up');
  }
  function mark(host,kind,text){
    const n=add(host,'span','ta-mark ta-'+kind,text);
    n.setAttribute('aria-hidden','true');
    if(kind==='normal'){
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
      svg.setAttribute('viewBox','0 0 20 20');
      const p=document.createElementNS(ns,'path');
      p.setAttribute('d','M4 10l4 4 8-8');svg.append(p);n.append(svg);
    }
  }
  function calendarCell(row,d,today){
    const cell=add(row,'td','ta-day'+(d.day===today?' ta-current':''));
    const made=d.kind==='makeup',actual=made?weekday(d.completedDay):'';
    const key={normal:'On time',makeup:'Made up on '+actual+(made?' '+date(d.completedDay):''),
      future:'Upcoming',today:'No report yet',empty:'No report',inactive:'Before tracking began'};
    const desc=weekday(d.day)+' '+date(d.day)+' · '+key[d.kind];
    cell.title=desc;cell.setAttribute('aria-label',desc);
    cell.dataset.day=weekday(d.day);
    const text=made?actual:d.kind==='empty'||d.kind==='today'?'—':d.kind==='inactive'?'·':'';
    mark(cell,d.kind,text);
  }
  function grid(card,record,code,choose,view){
    const {week,today}=record;
    const rows=code?record.rows.filter(row=>row.code===code):record.rows;
    if(!rows.length){
      add(card,'p','td-hint',code?'No register for this student.':'No students in this class.');
      return;
    }
    const done=today>week+6;
    if(!code){
      const line=add(card,'div','ta-totals');
      add(line,'strong','',record.met+' / '+rows.length+' reached '+settings.target+' days');
      add(line,'span','',record.makes+' make-up'+(record.makes===1?'':'s')+' recorded');
      if(!done){
        const eligible=rows.filter(r=>r.eligible.length);
        const label=add(line,'label');
        const input=add(label,'input');
        input.type='checkbox';
        input.checked=view.makeupWeek===week;
        add(label,'span','',' Show only students with make-up options ('+eligible.length+')');
        const results=add(card,'div');
        input.onchange=()=>{
          view.makeupWeek=input.checked?week:null;
          results.replaceChildren();
          calendar(results,record,code,choose,input.checked?eligible:rows);
        };
        return calendar(results,record,code,choose,input.checked?eligible:rows);
      }
    }
    calendar(card,record,code,choose,rows);
  }
  function calendar(card,record,code,choose,rows){
    if(!rows.length)return add(card,'p','td-hint','No make-up options today.');
    const {week,today,startsAt}=record;
    const done=today>week+6;
    const table=add(card,'table','ta-calendar');
    table.setAttribute('aria-label','Weekly check-ins · '+date(week,true));
    const head=add(add(table,'thead'),'tr');
    add(head,'th','','Student').scope='col';
    for(let i=0;i<7;i++){
      const day=week+i;
      const th=add(head,'th',day===today?'ta-current':'',days[i]);
      th.scope='col';
      add(th,'small','',day===today?'Today':date(day));
    }
    add(head,'th','','Goal').scope='col';
    add(head,'th','','Make-ups').scope='col';
    const body=add(table,'tbody');
    for(const r of rows){
      const tr=add(body,'tr');
      const name=add(tr,'th','ta-name');
      name.scope='row';
      const label=code?add(name,'strong','',r.code):button(name,'student-link',r.code,()=>choose(r.code));
      window.TeacherAliases?.mark(label,r.code);
      add(name,'small','',r.onTime+' on time');
      for(const d of r.dates)calendarCell(tr,d,today);
      const goal=add(tr,'td','ta-goal');
      add(goal,'strong',!r.remaining?'td-done':'',r.count+' / '+settings.target);
      add(goal,'small','',!r.remaining?'Goal met':done?'Recorded':r.remaining+' to go');
      const makes=add(tr,'td','ta-makes');
      const used=add(makes,'strong',r.madeUp?'ta-used':'',r.madeUp+' / '+cap);
      add(used,'span','ta-inline',' make-ups');
      used.append(' used');
      if(r.eligible.length){
        const condition=r.doneToday?'Open':'After today’s goals';
        add(makes,'small','',condition+' · '+r.eligible.map(weekday).join(', '));
      }
    }
    const key=add(card,'div','ta-key');
    const labels=[['normal','','On time'],['makeup','Wed','Made up on the day shown'],['empty','—','No report']];
    if(week+6>today)labels.push(['future','','Upcoming']);
    if(week<startsAt)labels.push(['inactive','·','Before tracking']);
    for(const [kind,text,title] of labels){
      const item=add(key,'span');mark(item,kind,text);add(item,'span','',title);
    }
    add(card,'p','td-hint','Each day requires one flashcard and daily practice. After both, students can make up the previous two days within this week, up to two in total. Unsynced work may be missing.');
  }
  function mount(host,{report,course,code,choose,view}){
    const card=add(host,'section','td-box ta-report');
    const header=add(card,'div','td-row');
    const title=add(header,'h2','','Weekly check-ins');
    if(!report){
      add(card,'p','td-hint','Weekly reports unavailable. Refresh class to try again.');
      return;
    }
    const current=report.week;
    if(current+6<report.startsAt){
      add(card,'p','td-hint','Weekly reports begin '+date(report.startsAt,true)+'.');
      return;
    }
    const nav=add(header,'div','ta-nav');
    const body=add(card,'div');
    const back=button(nav,'ta-prev','',()=>show((view.week??current)-7));
    back.setAttribute('aria-label','Previous week');
    const now=button(nav,'','This week',()=>show(current));
    const next=button(nav,'ta-next','',()=>show((view.week??current)+7));
    next.setAttribute('aria-label','Next week');
    // Reuse history within this view only. Refreshing the class mounts a new report.
    let recent;
    async function show(week){
      if(week<monday(report.startsAt)||week>current)return;
      view.week=week===current?null:week;
      body.replaceChildren();
      const thisWeek=week===current;
      back.disabled=week<=monday(report.startsAt);
      now.hidden=thisWeek;next.disabled=thisWeek;
      title.textContent=date(week)+' – '+date(week+6,true);
      if(code)title.textContent='Check-ins · '+title.textContent;
      add(title,'small','ta-zone','Shanghai'+(settings.pilot?' · Pilot':''));
      let record=thisWeek?report:recent?.week===week?recent:null;
      if(!record){
        const note=add(body,'p','td-hint','Reading check-ins…');
        note.setAttribute('role','status');
        try{record=await read(course,week);}
        catch{
          if(note.isConnected)note.textContent='Could not check this week. Refresh class to try again.';
          return;
        }
        if(!note.isConnected||view.week!==week)return;
        note.remove();recent=record;
      }
      grid(body,record,code,choose,view);
    }
    show(view.week>=monday(report.startsAt)&&view.week<=current?view.week:current);
  }
  return Object.freeze({read,summary,monday,mount,compact,settings});
})();
