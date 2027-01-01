'use strict';

window.LearningDashboard=(()=>{
  const lengths=[15,25,45],schoolDay=ms=>Math.floor((ms+28800000)/86400000);
  const date=d=>new Date(d*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  let account,pending=[],refresh;

  // The class timer can restore before CloudProgress has finished opening.
  // Queue only the matching signed-in account, never a guest or school log.
  function store(owner,entries,importing){
    if(!window.ClassCloud?.code||owner!=='account:'+window.ClassCloud.code)return;
    if(!account){
      pending.push({owner,entries,importing});
      return;
    }
    if(account.owner!==owner)return;
    const state=account.read();
    if(importing&&state.focusDays)return;
    const today=schoolDay(Date.now()),days={};
    for(const [key,counts] of Object.entries(state.focusDays||{})){
      if(+key>today-30&&+key<=today)days[key]=counts.slice();
    }
    let changed=false;
    for(const {day,minutes} of entries){
      const slot=lengths.indexOf(minutes);
      if(slot<0||!Number.isInteger(day)||day<=today-30||day>today)continue;
      const counts=days[day]??=[0,0,0];
      if(counts[slot]<96){counts[slot]++;changed=true;}
    }
    if(!changed)return;
    state.focusDays=days;
    try{account.unsaved=!account.save();}catch{account.unsaved=true;}
    refresh?.();
  }
  function connect(code,read,save,show){
    account={owner:'account:'+code,read,save,show};
    const queue=pending;pending=[];
    for(const item of queue)store(item.owner,item.entries,item.importing);
    window.FocusBlock?.refreshHistory?.();
  }
  const current=owner=>account&&owner===account.owner&&owner==='account:'+window.ClassCloud?.code;
  function focusWeek(owner){
    if(!current(owner))return;
    const today=schoolDay(Date.now()),saved=account.read().focusDays;
    return Array.from({length:7},(_,i)=>{
      const day=today-6+i,counts=saved?.[day]||[0,0,0];
      return {date:new Date(day*86400000).toISOString().slice(0,10),
        blocks:counts.reduce((a,b)=>a+b,0),minutes:counts.reduce((n,c,j)=>n+c*lengths[j],0)};
    });
  }
  function restore(owner,sessions){
    if(!sessions.length)return;
    store(owner,sessions.map(r=>({day:Date.parse(r.day+'T00:00:00Z')/86400000,minutes:r.minutes})),true);
  }
  function complete(owner,deadline,minutes){
    store(owner,[{day:schoolDay(deadline),minutes}],false);
  }
  function round(state,day,topics){
    if(!state.logs?.[day])return;
    const info=window.WeekInsight.summary({state:{...state,days:[day]},today:day,topics});
    if(info.attempts)return [info.attempts,info.correct,info.solo];
  }
  // Preserve totals before the existing seven-day question log is pruned.
  function retain(state,today,topics){
    const totals={};
    for(const day of state.days){
      if(day<=today-30||day>today)continue;
      const result=round(state,day,topics)||state.dailyCounts?.[day];
      if(result)totals[day]=result;
    }
    if(Object.keys(totals).length)state.dailyCounts=totals;
    else delete state.dailyCounts;
  }
  function summary({state,today,cardDays,topics},span){
    const daily=new Set(state.days),cards=new Set(cardDays);
    const days=[],lengthCounts=[0,0,0];
    let minutes=0,blocks=0,attempts=0,correct=0,solo=0,missing=0;
    for(let day=today-span+1;day<=today;day++){
      const counts=state.focusDays?.[day]||[0,0,0];
      const duration=counts.reduce((sum,n,i)=>sum+n*lengths[i],0);
      counts.forEach((n,i)=>{lengthCounts[i]+=n;blocks+=n;});
      minutes+=duration;
      const result=daily.has(day)&&(round(state,day,topics)||state.dailyCounts?.[day]);
      if(result){attempts+=result[0];correct+=result[1];solo+=result[2];}
      else if(daily.has(day))missing++;
      days.push({day,minutes:duration,counts,daily:daily.has(day),card:cards.has(day),result});
    }
    const active=days.filter(d=>d.daily||d.card).length;
    return {days,minutes,blocks,lengthCounts,attempts,correct,solo,missing,active,
      daily:days.filter(d=>d.daily).length,cards:days.filter(d=>d.card).length};
  }
  function add(parent,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    if(tag==='button')node.type='button';
    parent.append(node);return node;
  }
  function open(options){
    const {state,today,review}=options;
    const dialog=add(document.body,'dialog','learn-panel');
    dialog.setAttribute('aria-labelledby','learn-title');
    const header=add(dialog,'div','learn-head');
    add(header,'h2','','My learning').id='learn-title';
    const close=add(header,'button','small-btn','Done');
    close.onclick=()=>dialog.close();
    const view=add(dialog,'div','learn-view');
    const ranges=add(view,'div','learn-range');
    const stamp=add(view,'span');
    const body=add(dialog,'div','learn-body');
    let span=7,selected=today;
    for(const n of [7,30]){
      const b=add(ranges,'button','',n+' days');
      b.onclick=()=>{span=n;selected=today;render();};
    }
    function render(){
      const info=summary(options,span);
      stamp.textContent=date(today-span+1)+' – '+date(today)+' · Shanghai';
      [...ranges.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(span===[7,30][i])));
      body.replaceChildren();
      const tiles=add(body,'div','learn-tiles');
      for(const [title,value,caption] of [
        ['Goal days',info.active+' / '+span,'At least one goal'],
        ['Daily accuracy',info.attempts?Math.round(100*info.correct/info.attempts)+'%':'—',info.attempts?info.correct+' / '+info.attempts+' first tries':'No saved rounds'],
        ['Flashcards',info.cards+' days','Card goal reached'],
        ['Focus time',info.minutes+' min',info.blocks+' completed blocks']
      ]){
        const tile=add(tiles,'div');
        add(tile,'span','',title);add(tile,'strong','',value);add(tile,'small','',caption);
      }
      add(body,'p','learn-note','Daily practice on '+info.daily+' days · '+info.solo+' correct without hints.'+
        (info.missing?' Missing results excluded from accuracy · '+info.missing+' days.':''));
      const chart=add(body,'section','learn-chart');
      add(chart,'h3','','Focus history');
      add(chart,'p','learn-note',lengths.map((n,i)=>n+' min × '+info.lengthCounts[i]).join('   ·   '));
      const bars=add(chart,'div','learn-bars');
      const peak=Math.max(1,...info.days.map(d=>d.minutes));
      const detail=add(chart,'p','learn-detail');
      detail.setAttribute('role','status');
      function choose(row){
        selected=row.day;
        [...bars.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(info.days[i].day===selected)));
        const presets=lengths.map((n,i)=>row.counts[i]?n+' min × '+row.counts[i]:'').filter(Boolean);
        detail.textContent=date(row.day)+' · '+(row.minutes?row.minutes+' min ('+presets.join(', ')+')':'No completed blocks')+
          (row.result?' · Daily '+row.result[1]+'/'+row.result[0]:row.daily?' · Daily practice':'')+(row.card?' · Flashcard':'');
      }
      for(const row of info.days){
        const b=add(bars,'button');
        b.title=date(row.day)+' · '+row.minutes+' min';
        b.setAttribute('aria-label',b.title);
        const meter=add(b,'progress');meter.max=peak;meter.value=row.minutes;
        add(b,'span','',new Date(row.day*86400000).getUTCDate());
        b.onclick=()=>choose(row);
      }
      choose(info.days.find(d=>d.day===selected)||info.days.at(-1));
      bars.scrollLeft=bars.scrollWidth;
      if(!info.blocks)add(chart,'p','learn-note','Finish a focus block to start your history. Breaks and stopped timers do not count.');
      add(chart,'p','learn-note',account?.unsaved?'Focus history could not be saved. Keep this tab open.':
        'Completed blocks are saved by date in your private progress. Teachers do not see focus time.');
      const papers=add(body,'section','learn-papers');
      const copy=add(papers,'div');
      add(copy,'h3','','Past paper mistakes · Current');
      const counts=window.PastReview.create(state,()=>today).counts();
      add(copy,'p','learn-note',counts.retry+' to retry · '+counts.due+' due · '+counts.learning+' upcoming · '+counts.mastered+' mastered');
      if(review&&counts.total)add(papers,'button','small-btn','Open mistakes').onclick=()=>{dialog.close();review();};
    }
    refresh=render;
    dialog.onclose=()=>{if(refresh===render)refresh=null;dialog.remove();};
    render();dialog.showModal();
    const bars=body.querySelector('.learn-bars');bars.scrollLeft=bars.scrollWidth;
  }
  return Object.freeze({connect,restore,complete,summary,open,focusWeek,retain,
    show:owner=>current(owner)&&account.show?.()});
})();
