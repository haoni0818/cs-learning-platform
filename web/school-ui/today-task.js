'use strict';
// P0-5: Today is a single recommendation, not a menu. This module is the
// shared pure engine for the school and public surfaces (the public bundle
// includes this file, like term-help.js). Rule table: docs/TODAY-TASK.md.
// Priority (Aaron 2026-12-30): the main card is the one current task —
//   1 Daily goal (not done)  2 homework  3 teacher follow-up
//   4 due verification (system recommendation)  5 flashcards  6 explore
// Everything else is the "Up next" queue below the card and must never
// repeat the main card (no Today's goals banner relisting Daily/card).
window.TodayTask=(()=>{
  const PRIORITY={daily:1,homework:2,followup:3,verification:4,cards:5,explore:6};
  // P0-8 due-queue cap (due-queue.js loads before this module).
  const DUE_CAP=(window.DueQueue&&window.DueQueue.CAPS.mistake)||3;
  const DEFAULTS={
    homework:{reason:'Your teacher set this — finish it before it is due.',eta:10,verify:'Marked by your teacher; corrections come back here.',cta:'Start homework'},
    followup:{reason:'Your teacher has marked this — fix the most important question first.',eta:5,verify:'A new question checks the same skill after you correct it.',cta:'Fix this question'},
    verification:{reason:'You corrected this before — a new question checks it stuck.',eta:3,verify:'This is the independent check; passing schedules the next one.',cta:'Start check'},
    daily:{reason:'Today’s three short questions.',eta:2,verify:'Missed skills return as new questions on later days.',cta:'Start Daily three'},
    cards:{reason:'Cards are due for review.',eta:1,verify:'Ratings schedule the next review; they are not exam evidence.',cta:'Review cards'},
    explore:{reason:'Nothing is due. Optional practice only.',eta:5,verify:'No verification is scheduled from exploring.',cta:'Explore'},
  };
  function plan(input={}){
    if(!input||typeof input!=='object')input={};
    const context=input.context||{};
    const seen=new Set();
    let rows=(Array.isArray(input.candidates)?input.candidates:[])
      .filter(c=>c&&typeof c==='object'&&Object.hasOwn(PRIORITY,c.kind)&&typeof c.title==='string'&&c.title)
      .map((c,i)=>({...c,order:i,priority:PRIORITY[c.kind]}))
      .filter(c=>{const key=c.kind+':'+(c.id??c.title);if(seen.has(key))return false;seen.add(key);return true;})
      .sort((a,b)=>a.priority-b.priority||a.order-b.order);
    // Cap due verifications so a backlog never becomes today's whole list.
    let deferred=0,kept=0;
    rows=rows.filter(c=>{
      if(c.kind!=='verification')return true;
      if(kept<DUE_CAP){kept++;return true;}
      deferred++;return false;
    });
    const fill=c=>{
      if(!c)return c;
      // Phase 1: a due verification names its lag so the student knows
      // this is the delayed independent check, not more of the same day.
      if(c.kind==='verification'&&Number.isFinite(c.lagDays)&&c.lagDays>=1&&!c.reason){
        c={...c,reason:'Independent check this week — a new question, no hints, checks the correction stuck.',
          verify:c.verify||'Passing moves this skill to a later week; missing brings it back next week.'};
      }
      const text=(v,fallback)=>typeof v==='string'&&v?v:fallback;
      return {...c,
      reason:text(c.reason,DEFAULTS[c.kind].reason),
      etaMinutes:Number.isFinite(c.etaMinutes)&&c.etaMinutes>=0?c.etaMinutes:DEFAULTS[c.kind].eta,
      verify:text(c.verify,DEFAULTS[c.kind].verify),
      cta:text(c.cta,DEFAULTS[c.kind].cta)};};
    const primary=fill(rows[0]||null);
    // Up-next queue: never repeat the main card. Daily/cards appear at
    // most once across card+queue; homework/verification may queue up.
    const secondary=rows.slice(1)
      .filter(c=>!(primary&&['daily','cards'].includes(c.kind)&&c.kind===primary.kind))
      .filter((c,i,a)=>!['daily','cards'].includes(c.kind)||
        a.findIndex(x=>x.kind===c.kind)===i)
      .map(fill);
    const state=primary?(context.returning?'returning':'active')
      :context.allDone?'done':context.isNew?'new':'empty';
    return {primary,secondary,deferred,state,
      progress:context.progress||null,
      nextVerify:context.nextVerify||null};
  }
  // Daily lifecycle -> candidate, shared so the main card can never
  // contradict the goals card below it (visual-verification fixes):
  // a paused Daily is a Continue task even before any answer, and a
  // finished Daily with uncorrected misses or the flashcard goal still
  // open is not "today complete" — the card points at the next step.
  // Input: {done, sessionSize, sessionAnswered, planSize, missedLeft,
  // cardDone}. Returns {candidate|null, allDone} where allDone only
  // means the Daily side is fully settled (caller also checks other
  // candidate kinds before declaring the day done).
  function dailyState(input={}){
    if(!input||typeof input!=='object')input={};
    const size=input.sessionSize||input.planSize||0;
    const name=size&&size<3?'Daily practice':'Daily three';
    if(!input.done){
      if(input.sessionSize)return {allDone:false,candidate:{kind:'daily',id:'daily',
        title:name,cta:'Continue '+name,
        reason:(input.sessionAnswered||0)+' of '+input.sessionSize+
          ' answered — pick up where you left off.'}};
      if(input.planSize)return {allDone:false,candidate:{kind:'daily',id:'daily',title:name}};
      return {allDone:false,candidate:null};
    }
    if(input.missedLeft>0)return {allDone:false,candidate:{kind:'daily',id:'retry',
      title:'Retry '+input.missedLeft+' missed question'+(input.missedLeft===1?'':'s'),
      cta:'Retry missed questions',etaMinutes:3,
      reason:name+' is done — correcting the missed questions is the next step.',
      verify:'Corrected skills return as new questions on later days.'}};
    if(!input.cardDone)return {allDone:false,candidate:{kind:'cards',id:'goal-card',
      title:'One flashcard',cta:'Review one card',
      reason:name+' is done — one flashcard finishes today’s goals.'}};
    return {allDone:true,candidate:null};
  }
  const STATE_COPY={
    done:{title:'Today is complete',reason:'Everything due is done. Rest counts too.'},
    new:{title:'Start with one small thing',reason:'Your first task will appear here once practice is ready.'},
    empty:{title:'Nothing due right now',reason:'New work will appear here when it is scheduled.'},
    returning:{prefix:'Welcome back — start here'},
    active:{prefix:'Now'},
  };
  // P0-9 metrics (docs/METRICS.md): kind -> allowlisted task_type enum.
  // CSMetrics is off by default; these calls send nothing until the
  // privacy review enables collection.
  const METRIC_TASK={homework:'homework',followup:'correction',
    verification:'delayed_check',daily:'daily',cards:'flashcards',explore:'other'};
  // Only the planner chooses the main task. Keep the next recommendation
  // and the outstanding daily card one tap away even with a long backlog.
  function queueLists(card,rows,add){
    const next=add(card,'ul','tt-next');
    if(rows.length<=2)return ()=>next;
    const goal=rows.find(row=>row.kind==='cards'&&row.id==='goal-card');
    const pinned=goal&&goal!==rows[0]?goal:rows[1];
    const folded=rows.filter(row=>row!==rows[0]&&row!==pinned);
    const kinds={homework:'homework',followup:'feedback',verification:'checks',
      cards:'cards',explore:'practice'};
    const names=[...new Set(folded.map(row=>kinds[row.kind]))];
    const more=add(card,'details','tt-more');
    const summary=add(more,'summary','tt-more-toggle');
    add(summary,'strong','','More ('+folded.length+')');
    add(summary,'span','',names.join(' · '));
    const rest=add(more,'ul','tt-next');
    return row=>row===rows[0]||row===pinned?next:rest;
  }
  // An async homework response can move the focused task between the
  // main action, preview and disclosure. Never redirect Enter to a new task.
  function restoreQueue(card,previous,focused){
    if(!card||!previous)return;
    const disclosure=card.querySelector('.tt-more');
    if(disclosure&&previous.querySelector('.tt-more')?.open)disclosure.open=true;
    if(!focused||!previous.contains(focused))return;
    let same;
    if(focused.matches('.tt-more-toggle'))same=disclosure?.querySelector('summary');
    else if(focused.dataset.kind){
      same=[...card.querySelectorAll('button')].find(b=>b.dataset.kind===focused.dataset.kind&&
        (focused.dataset.task!=null?b.dataset.task===focused.dataset.task:
          b.dataset.task==null&&b.textContent===focused.textContent));
    }
    if(same){
      const parent=same.closest('details.tt-more');
      if(parent&&!same.matches('.tt-more-toggle'))parent.open=true;
    }else{
      same=card.querySelector('.tt-title');
      same.tabIndex=-1;
    }
    same.focus({preventScroll:true});
  }
  function render(host,result,onOpen,options={}){
    if(!result||typeof result!=='object')result={state:'empty'};
    if(!options||typeof options!=='object')options={};
    // A re-plan of the same Today view (async homework arriving) is
    // not a new view for metrics.
    if(!options.skipViewMetric)window.CSMetrics?.todayView();
    const doc=host.ownerDocument;
    const add=(p,tag,cls='',txt)=>{const n=doc.createElement(tag);n.className=cls;
      if(txt!=null)n.textContent=txt;p.append(n);return n;};
    const card=add(host,'section','tt-card');
    card.dataset.state=result.state;
    card.setAttribute('aria-label','Today’s main task');
    const p=result.primary&&typeof result.primary==='object'?result.primary:null;
    if(!p){
      const copy=Object.hasOwn(STATE_COPY,result.state)?STATE_COPY[result.state]:STATE_COPY.empty;
      add(card,'p','tt-kicker','Today'+(typeof result.progress==='string'&&result.progress?' · '+result.progress:''));
      add(card,'h2','tt-title',copy.title);
      add(card,'p','tt-reason',typeof result.nextVerify==='string'&&result.nextVerify?
        'Tomorrow’s check: '+result.nextVerify+'.':copy.reason||STATE_COPY.empty.reason);
      return card;
    }
    const stateCopy=Object.hasOwn(STATE_COPY,result.state)?STATE_COPY[result.state]:null;
    add(card,'p','tt-kicker',(stateCopy?.prefix||'Now')+
      (typeof result.progress==='string'&&result.progress?' · '+result.progress:''));
    const heading=add(card,'div','tt-heading');
    add(heading,'h2','tt-title',p.title);
    add(heading,'span','tt-eta','About '+(Number.isFinite(p.etaMinutes)?p.etaMinutes:5)+' min');
    add(card,'p','tt-reason',p.reason);
    const meta=add(card,'p','tt-meta');
    add(meta,'span','tt-verify',p.verify);
    const cta=add(card,'button','tt-cta',p.cta);
    cta.type='button';cta.dataset.kind=p.kind;
    if(p.id!=null)cta.dataset.task=p.id;
    cta.onclick=()=>{window.CSMetrics?.primaryTaskClick(Object.hasOwn(METRIC_TASK,p.kind)?METRIC_TASK[p.kind]:'other');
      window.CSMetrics?.firstAction();onOpen(p,cta);};
    const secondary=(Array.isArray(result.secondary)?result.secondary:[])
      .filter(item=>item&&typeof item==='object');
    if(secondary.length){
      add(card,'h3','tt-next-head','Up next');
      const listFor=queueLists(card,secondary,add);
      for(const item of secondary){
        const li=add(listFor(item),'li','');
        const b=add(li,'button','tt-next-item');
        b.type='button';b.dataset.kind=item.kind;
        if(item.id!=null)b.dataset.task=item.id;
        const words=add(b,'span','tt-next-words');
        add(words,'strong','',item.title);
        add(words,'small','',item.reason);
        const eta=Number.isFinite(item.etaMinutes)?item.etaMinutes:5;
        add(b,'small','tt-next-eta',eta+' min');
        b.setAttribute('aria-label',item.title+'. '+item.reason+' · About '+eta+' min');
        b.onclick=()=>{window.CSMetrics?.firstAction();onOpen(item,b);};
      }
    }
    if(Number.isFinite(result.deferred)&&result.deferred>0){
      add(card,'p','tt-deferred',result.deferred+' check'+(result.deferred===1?'':'s')+
        ' outside today’s plan.');
    }
    return card;
  }
  return {plan,render,restoreQueue,dailyState,PRIORITY,DUE_CAP};
})();
