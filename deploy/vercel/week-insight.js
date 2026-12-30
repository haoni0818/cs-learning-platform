'use strict';

window.WeekInsight = (() => {
  const date = (day,format) => new Date(day*86400000).toLocaleDateString('en-GB',{...format,timeZone:'UTC'});
  const stamp = day => date(day,{day:'numeric',month:'short'});
  const weekday = day => date(day,{weekday:'short'});

  function skillName(row,topics) {
    if (!Number.isInteger(row?.index) || row.index<0 || typeof row.correct!=='boolean') return;
    if (Number.isInteger(row.id) && row.id>=0) {
      const skill = topics[Math.floor(row.id/4)]?.skills[row.id%4];
      if (skill?.items[row.index]) return skill.name;
    } else if (typeof row.id==='string' && window.GuestTransfer?.items[row.id]?.[row.index]) {
      return window.WeekOne?.items.find(q=>q.id===row.id)?.topic;
    }
  }

  // Use the same seven Shanghai dates as the calendar. A completed day
  // without a saved round counts for attendance only, never as a zero.
  function summary({state,today,topics}) {
    const days = [], attempts = [];
    const latest = new Map();
    let rounds=0, gain=null;
    for (let day=today-6; day<=today; day++) {
      const daily = state.days.includes(day);
      const id = state.goalCards?.[day];
      const card = Number.isInteger(id) && id>=0 && !!topics[Math.floor(id/10)]?.cards[id%10];
      const entry={day,daily,card};
      days.push(entry);
      const log = state.logs?.[day];
      if (!daily || !Array.isArray(log) || !log.length || log.length>3 ||
          (log.length<3 && log[0]?.total!==log.length) || new Set(log.map(r=>r?.id)).size!==log.length ||
          !log.every(r=>skillName(r,topics))) continue;
      rounds++;
      entry.score=log.filter(r=>r.correct).length;
      entry.total=log.length;
      for (const row of log) {
        // A single skill can contain different operations. A later win in
        // one operation says nothing about a miss in another.
        const history=latest.get(row.id)||[];
        const prior=history.find(r=>typeof row.id==='string'||
          window.GuestRecall?.sameOperation?.(row.id,r.index,row.index)!==false);
        // Do not infer independent recall from a missing flag on legacy records.
        if (prior && prior.index!==row.index && row.correct && row.hintUsed===false &&
            (!prior.correct || prior.hintUsed===true)) {
          gain={skill:skillName(row,topics),from:prior.day,to:day,helped:prior.correct};
        }
        history.unshift({...row,day});
        latest.set(row.id,history);
        attempts.push(row);
      }
    }
    const right = attempts.filter(r=>r.correct);
    const solo = right.filter(r=>r.hintUsed===false).length;
    const helped = right.filter(r=>r.hintUsed===true).length;
    return {days,active:days.filter(d=>d.daily||d.card).length,rounds,attempts:attempts.length,
      missing:days.filter(d=>d.daily).length-rounds,correct:right.length,solo,helped,
      unknown:right.length-solo-helped,gain};
  }

  // Only complete, validated Daily logs can supply questions. Take the
  // latest attempt at each exact prompt, then spread up to three retries
  // across skills before repeating one. No scores or answers are copied.
  function corrections(options,days=summary(options).days) {
    const {state,pending,corrected}=options;
    const seen=new Map(),skills=new Set(),first=[],rest=[];
    let fixed=0;
    for (const {day,total} of days.slice().reverse()) {
      if (!total) continue;
      for (const {id,index,correct} of state.logs[day]) {
        if (!seen.has(id)) seen.set(id,new Set());
        if (seen.get(id).has(index)) continue;
        seen.get(id).add(index);
        if (correct) continue;
        if (corrected?.({id,index})) { fixed++; continue; }
        if (!pending(id,index)) continue;
        (skills.has(id)?rest:first).push({day,id,index});
        skills.add(id);
      }
    }
    return {batch:first.concat(rest).slice(0,3),fixed};
  }

  function next({state,today,topics,upcoming,daily,card,review,practice,suggestion,change,resume}) {
    const first = upcoming?.find(row=>Number.isInteger(row.due));
    if (daily && !state.days.includes(today)) {
      return {label:state.sessions?.daily?.day===today?'Continue daily three':'Start daily three',go:daily};
    }
    if (card) return {label:'Review one flashcard',go:card};
    if (suggestion) return suggestion;
    if (resume && !(first && first.due<=today && review)) return resume;
    if (first && review) {
      const when = first.due<=today?'Ready now':first.due===today+1?'Tomorrow':stamp(first.due);
      return {note:when+' · '+first.name,label:'Open Mistakes',go:review};
    }
    // Attendance spans the whole profile. Suggest practice only from
    // the selected track, preserving absolute topic IDs on return.
    const inTrack = i => window.GuestNetworks?.inChapter?.(state,i) ??
      (i<6 ? 1 : i<15 ? 2 : 3) === (state.chapter || 1);
    const topic = topics.findIndex((t,i)=>inTrack(i) && t.skills.some((_,j)=>!state.passed?.[i*4+j]&&
      !window.GuestRecall?.mastered?.(state,i*4+j)));
    const active=topics.findIndex((t,i)=>inTrack(i)&&t.skills.some((_,j)=>!window.GuestRecall?.mastered?.(state,i*4+j)));
    if (active<0 && change) return {label:'Choose a topic',go:change};
    const index = topic<0 ? Math.max(0,active) : topic;
    return {label:'Practise '+topics[index].name,go:()=>practice(index)};
  }

  function add(host,tag,cls,text) {
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    if (text!==undefined) node.textContent=text;
    host.append(node);
    return node;
  }

  function plant(host,{day,daily,card,score,total},today,inspect) {
    const ready=!!(inspect&&(total||card));
    const slot=add(host,ready?'button':'div','insight-plant');
    const status=daily&&card?'Both goals':daily?'Daily practice':card?'Flashcard':'No goals';
    const label=weekday(day)+' '+stamp(day)+', '+status+
      (total?', first try '+score+' of '+total:daily?', questions unavailable':'');
    if(ready){
      slot.type='button';
      slot.dataset.day=day;
      slot.setAttribute('aria-haspopup','dialog');
      slot.onclick=()=>inspect(day);
    }else slot.setAttribute('role','img');
    if(day===today)slot.setAttribute('aria-current','date');
    slot.setAttribute('aria-label',(ready?'Review ':'')+label);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 48 60');
    svg.setAttribute('aria-hidden','true');
    slot.append(svg);
    function path(d,fill) {
      const shape=document.createElementNS(svg.namespaceURI,'path');
      shape.setAttribute('fill',fill);
      shape.setAttribute('d',d);
      svg.append(shape);
    }
    const bloom=daily&&card;
    if (daily||card) {
      path(bloom?'M22 51V16h4v35Z':'M22 51V35h4v16Z','#166b4e');
      path('M24 43Q7 43 5 26Q21 24 24 43','#47a16c');
      path('M24 39Q23 22 43 21Q41 37 24 39','#23885b');
      if (bloom) {
        path('M18 10a6 6 0 1 1 12 0a6 6 0 1 1 4 11a6 6 0 1 1-10 6a6 6 0 1 1-10-6a6 6 0 1 1 4-11Z','#ffb73d');
        path('M18 17a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z','#fff7cc');
      }
    }
    path('M5 54Q8 44 18 46Q31 37 43 54Z',daily||card?'#9b6944':'#c2d9c7');
    path('M5 54Q8 44 18 46Q24 46 28 54Z',daily||card?'#c99160':'#d2e3d3');
    add(slot,'span','',day===today?'Today':weekday(day));
    if(total)add(slot,'span','insight-result',score+'/'+total);
  }

  function open(options) {
    const info=summary(options), {today}=options;
    const {batch,fixed}=options.retry?corrections(options,info.days):{batch:[],fixed:0};
    const fix=batch.length?{
      label:'Retry '+batch.length+' missed question'+(batch.length===1?'':'s'),
      go:()=>options.retry(batch)
    }:null;
    const action=next(options);
    const retryFirst=fix&&action===options.suggestion&&action.retryToday;
    const dialog=add(document.body,'dialog','week-insight');
    const head=add(dialog,'div','insight-head');
    const title=add(head,'div');
    add(title,'h2','','Last 7 days').id='insight-title';
    dialog.setAttribute('aria-labelledby','insight-title');
    add(title,'span','',stamp(today-6)+' – '+stamp(today));
    const done=add(head,'button','small-btn','Done');
    done.type='button';
    done.autofocus=true;
    done.onclick=()=>dialog.close();
    const body=add(dialog,'div','insight-body');
    const garden=add(body,'div','insight-garden');
    add(garden,'strong','',info.active?'Active on '+info.active+' of 7 days':'Grow a new sprout');
    const strip=add(garden,'div','insight-strip');
    info.days.forEach(d=>plant(strip,d,today,options.inspect));
    add(garden,'p','',options.inspect&&info.days.some(d=>d.total||d.card)?
      'Choose a plant to review that day.':'One goal to sprout. Two to bloom.');
    if (info.rounds) {
      const score=add(body,'div','insight-score');
      add(score,'strong','',info.attempts===info.rounds*3?'Daily three':'Daily practice');
      add(score,'strong','',info.correct+' / '+info.attempts+' correct');
      const detail=[];
      if (info.solo) detail.push(info.solo+(info.solo===1?' without a hint':' without hints'));
      if (info.helped) detail.push(info.helped+(info.helped===1?' with a hint':' with hints'));
      add(body,'p','',['First tries',...detail].join(' · '));
      if (fixed) add(body,'p','insight-fixed',fixed+' missed question'+(fixed===1?'':'s')+' corrected');
      if (fix&&!retryFirst) {
        const retry=add(body,'button','insight-retry',fix.label);
        retry.type='button';
        retry.setAttribute('aria-haspopup','dialog');
        retry.onclick=fix.go;
      }
      if (info.unknown) add(body,'p','','Hint use unknown for '+info.unknown+' correct '+(info.unknown===1?'answer.':'answers.'));
    }
    if (info.missing) {
      add(body,'p','',info.missing+(info.missing===1?' round has':' rounds have')+' no saved results.');
    } else if (!info.rounds) {
      add(body,'p','','Finish Daily three to see your first attempts here.');
    }
    if (info.gain) {
      const {skill,from,to,helped}=info.gain;
      const gain=add(body,'div','insight-gain');
      add(gain,'strong','',skill);
      add(gain,'p','','You '+(helped?'used a hint':'missed one')+' on '+weekday(from)+'. '+
        (to===today?'Today':'On '+weekday(to))+' you solved a new question without '+(helped?'one.':'a hint.'));
    }
    const cta=add(body,'div','insight-next');
    if (action.note&&!retryFirst) add(cta,'strong','',action.note);
    const go=add(cta,'button','primary',retryFirst?fix.label:action.label);
    go.type='button';
    if(retryFirst){
      go.classList.add('insight-retry');
      go.setAttribute('aria-haspopup','dialog');
    }
    go.onclick=()=>{
      if (!dialog.open) return;
      if (retryFirst) return fix.go();
      dialog.close();
      action.go();
    };
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
    return dialog;
  }
  return Object.freeze({open,summary,next,corrections});
})();
