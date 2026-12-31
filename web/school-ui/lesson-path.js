'use strict';
// Lesson state arrives with the home snapshot. No local progress or student ID.
window.LessonPath=(()=>{
  const add=(p,tag,cls='',text)=>{
    const n=document.createElement(tag);n.className=cls;
    if(text!=null)n.textContent=window.CSEnglish.text(text);
    p.append(n);return n;
  };
  function icon(p,name){
    const i=add(p,'i','ti ti-'+name);i.setAttribute('aria-hidden','true');
  }
  function btn(p,style,name,fn){
    const b=add(p,'button',style,name);b.type='button';b.onclick=fn;return b;
  }
  const str=v=>typeof v==='string'&&v.trim()?v:'';
  function reviewCard(el,item,open){
    const correction=item.kind==='paper';
    el.dataset.kind=correction?'correction':'warmup';
    const front=add(el,'div','lp-front');
    const art=add(front,'img','lp-art');art.alt='';
    art.src=correction?'/ui/trek.svg':'/ui/cards.svg';
    const text=add(front,'div','lp-content');
    const tag=add(text,'div','lp-tag');
    const round=!correction&&item.warmup&&typeof item.warmup==='object'?{
      goal:Math.min(10,Math.max(1,Math.trunc(item.warmup.goal)||1)),
      done:0}:null;
    if(round)round.done=Math.min(round.goal,Math.max(0,Math.trunc(item.warmup.done)||0));
    if(round){
      el.dataset.bounded='true';
      const remaining=round.goal-round.done;
      icon(tag,'history');add(tag,'span','',item.chapter===0?'Quick review':'Chapter '+(item.chapter||1)+' · Quick review');
      add(text,'h2','',round.done?remaining+(remaining===1?' skill left':' skills left'):
        'Review '+round.goal+(round.goal===1?' skill':' skills'));
      const progress=add(text,'div','lp-short-count');
      progress.setAttribute('role','progressbar');
      progress.setAttribute('aria-label','Skills reviewed today');
      progress.setAttribute('aria-valuemin','0');
      progress.setAttribute('aria-valuenow',String(round.done));
      progress.setAttribute('aria-valuemax',String(round.goal));
      for(let n=0;n<round.goal;n++){
        const mark=add(progress,'span');
        mark.dataset.state=n<round.done?'done':n===round.done?'next':'later';
      }
      const first=add(text,'p','lp-now');
      add(first,'span','',round.done?'Up next':'First up');
      add(first,'strong','',str(item.label)||'Next skill');
      const main=btn(text,'sp-primary lp-play',round.done?'Continue':'Start review',()=>open(item,main));
      icon(main,'arrow-right');
      return;
    }
    icon(tag,correction?'pencil':'history');
    add(tag,'span','',correction?'Paper practice · In progress':'Daily warm-up · 1 question');
    add(text,'h2','',str(item.title)||(correction?'Paper practice':'Daily warm-up'));
    const step=add(text,'p','lp-next');
    if(correction){
      add(step,'strong','',(Number.isInteger(item.pending)&&item.pending>0?item.pending:0)+' to correct');
    }else{
      add(step,'span','','Round '+((Number.isInteger(item.stage)&&item.stage>=0?item.stage:0)+1)+'');
      if(str(item.label)&&item.label!==item.title)add(step,'strong','',item.label);
    }
    const tip=correction?'Use your hint to finish this question.':
      item.source==='paper'?'You corrected this skill last time. Try it with new details.':'Try a new question on the same skill.';
    add(text,'p','lp-tip',tip);
    const main=btn(text,'sp-primary lp-play',correction?'Try again':'Warm up',()=>open(item,main));
    icon(main,'arrow-right');
  }
  function hero(p,j,play,overview,review,open,chapter=1){
    const network=chapter===2,last=network?10:7,limit=network?36:30;
    j=j&&typeof j==='object'?j:{};
    const el=add(p,'article','lp-hero');
    el.id='sp-hero';el.dataset.kind='lesson';el.dataset.unit=Number.isInteger(j.unit)&&j.unit>=1&&j.unit<=last?j.unit:1;el.dataset.chapter=chapter;
    const progress=(Array.isArray(j.progress)?j.progress:[]).slice(0,last);
    const total=progress.reduce((a,b,i)=>{
      const cap=network?(i===9?9:3):(i===6?6:4);
      return a+(Number.isFinite(b)?Math.min(cap,Math.max(0,Math.trunc(b))):0);
    },0);
    if(review)reviewCard(el,review,open);
    else{
      const front=add(el,'div','lp-front');
      const art=add(front,'img','lp-art');art.alt='';art.src=network?'/ui/signal-hill.svg':'/ui/summit.svg';
      const text=add(front,'div','lp-content');
      const tag=add(text,'div','lp-tag');
      icon(tag,j.completed_today?'circle-check':'book-2');
      add(tag,'span','',network?'Chapter 2 · Communication':'Chapter 1 · Information representation');
      const final=j.unit===last;
      add(text,'h2','',str(network?j.title:j.topic)||'Next lesson');
      const step=add(text,'p','lp-next');
      add(step,'span','','Question '+((Number.isInteger(j.step)&&j.step>=0&&j.step<100?j.step:0)+1)+'');
      if(str(j.skill))add(step,'strong','',j.skill);
      const doneToday=Number.isInteger(j.completed_today)&&j.completed_today>0?j.completed_today:0;
      const reason=doneToday&&!j.resumed?doneToday+(doneToday===1?' set finished today.':' sets finished today.')+' Keep going when ready.':
        final&&!j.resumed?'One question per topic.':
        j.resumed?'Pick up where you left off.':
        network?'Three short questions. Work at your own pace.':
        j.source==='weak'?'Start with a skill you found tricky.':
        j.source==='due'?'Time to revisit this topic.':'Four short questions. Work at your own pace.';
      add(text,'p','lp-tip',reason);
      const action=btn(text,'sp-primary lp-play',
        j.resumed?'Continue':final?'Start challenge':total?'Next set':'Start lesson',()=>play(j.unit));
      icon(action,'arrow-right');
    }
    const route=btn(el,'lp-overview','',overview);
    route.setAttribute('aria-label','Chapter '+chapter+' path. Passed '+total+' of '+limit+'. Current set '+(Number.isInteger(j.unit)&&j.unit>=1&&j.unit<=last?j.unit:1)+'');
    const heading=add(route,'span','lp-route-head');
    const headingTitle=str(network?j.title:j.topic);
    add(heading,'strong','',review&&!j.finished&&headingTitle?
      'Chapter '+chapter+' · '+headingTitle:'Chapter '+chapter+' path');
    const caption=add(heading,'span','',total+' / '+limit);icon(caption,'chevron-right');
    const track=add(route,'span','lp-track');
    track.setAttribute('aria-hidden','true');
    progress.forEach((raw,i)=>{
      const max=network?(i===9?9:3):(i===6?6:4);
      const n=Math.min(max,Math.max(0,Number.isFinite(raw)?Math.trunc(raw):0));
      const state=n===max?'done':i===j.unit-1?'now':n?'partial':'later';
      const tray=add(track,'span','lp-station');
      tray.dataset.state=state;
      const point=add(tray,'span','lp-point');
      point.style.setProperty('--part',(n/max*100)+'%');
      const circle=add(point,'span','lp-center');
      if(n===max)icon(circle,'check');
      else if(i===last-1)icon(circle,'flag');
      else circle.textContent=i+1;
    });
  }
  function mixed(p,today){
    const b=btn(p,'lp-mixed','',()=>window.Daily.open());
    const mark=add(b,'span','lp-mix-icon');icon(mark,today?.finished?'check':'bolt');
    const copy=add(b,'span','lp-mix-label');
    add(copy,'strong','','Daily three');
    const done=Math.min(3,Math.max(0,Math.trunc(today?.completed)||0));
    add(copy,'small','',today?.finished?'Done · See solutions':
        done||today?.tries?'Continue · '+done+' / 3':'New topics daily');
    icon(b,'chevron-right');
  }
  return {hero,mixed};
})();
