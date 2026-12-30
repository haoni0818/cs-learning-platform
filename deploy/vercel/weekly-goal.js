'use strict';

// A weekly receipt is separate from the personal daily log and streak.
// Only the signed-in account may request one, and only the server confirms it.
window.WeeklyGoal=(()=>{
  const day=()=>Math.floor((Date.now()+28800000)/86400000);
  const settings=Object.freeze({get target(){return window.GoalWeek.targetFor(day());},pilot:false});
  const date=d=>new Date(d*86400000);
  const label=(d,full=false)=>date(d).toLocaleDateString('en-GB',{
    timeZone:'UTC',weekday:'short',...(full?{day:'numeric',month:'short'}:{})
  });
  const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
  function eligibility(snapshot){
    const {today,monday,days,startsAt}=snapshot;
    const start=Math.max(monday,startsAt??monday);
    const completed=new Map(days.map(item=>[item.day,item]));
    const used=days.filter(r=>r.kind==='makeup').length;
    const normal=completed.get(today)?.kind==='normal';
    const missing=[today-2,today-1].filter(d=>d>=start&&!completed.has(d));
    return {normal,used,completed,missing,options:normal&&used<2?missing:[]};
  }

  // Reserve distinct pools for today and each of the two possible catch-ups.
  // A midweek reload, another tab or a changed attempt count cannot move the
  // same card or a skill into a second catch-up on that day.
  function poolFor(state,topics,today,target){
    const group=today-target;
    if(!Number.isInteger(group)||group<0||group>2)return;
    const cards=[],pool=[];
    topics.forEach((topic,i)=>{
      if(!window.GuestNetworks.inChapter(state,i))return;
      topic.cards.forEach((_,j)=>cards.push(10*i+j));
      topic.skills.forEach((_,j)=>pool.push(4*i+j));
    });
    const slice=items=>items.filter((_,i)=>(i+today)%3===group);
    const log=state.logs?.[today]||[];
    const used=new Set(log.map(r=>r.id));
    const rotate=list=>list.length?list.slice(today%list.length).concat(list.slice(0,today%list.length)):[];
    // Keep each short AS chapter's original triple eligible for resume.
    // Split spare skills between the two make-ups before considering wins
    // or attempts. Only the original six can need a skill from today's log.
    const compact=state.chapter>=6&&pool.length>=6&&pool.length<18;
    const side=group===2?1:0;
    const skills=compact?
      rotate(pool).sort((a,b)=>Number(used.has(a))-Number(used.has(b)))
        .filter((id,i)=>i<6?Math.floor(i/3)===side:i%2===side&&!used.has(id)):
      rotate(slice(pool)).filter(id=>!used.has(id));
    const choices=rotate(slice(cards)).filter(id=>id!==state.goalCards?.[today]);
    return {skills,choices,compact,log};
  }
  function plan(state,topics,today,target){
    const pool=poolFor(state,topics,today,target);
    if(!pool)return;
    const {skills,choices,compact,log}=pool;
    const missed=id=>state.skillMisses?.[id]?.some(m=>!m.corrected&&!window.GuestRecall?.resolvedCheck?.(m,today))?1:0;
    skills.sort((a,b)=>missed(b)-missed(a)||(state.tries?.[a]||0)-(state.tries?.[b]||0));
    // A catch-up never awards mastery. Prefer every remaining gap over a
    // repeat, even when one G12 strand has already been mastered.
    const gaps=skills.filter(id=>!window.GuestRecall.mastered(state,id));
    const candidates=gaps.length>=3?gaps:skills;
    const ids=gaps.length<3?gaps.slice():[];
    const take=fn=>{
      const id=candidates.find(id=>!ids.includes(id)&&fn(id));
      if(id!==undefined)ids.push(id);
    };
    if(state.chapter===3){
      const programming=id=>window.GuestNetworks?.isProgramming?.(Math.floor(id/4))??id>=84;
      if(ids.every(programming))take(id=>!programming(id));
      if(!ids.some(programming))take(programming);
    }
    while(ids.length<3&&ids.length<candidates.length)take(()=>true);
    const avoid=new Set(ids.flatMap(id=>window.GoalCard.cardsFor(id)));
    choices.sort((a,b)=>Number(avoid.has(a))-Number(avoid.has(b))||
      Number(state.cardReviews?.[a]?.day===today)-Number(state.cardReviews?.[b]?.day===today)||
      Number(state.cards?.[b]===false)-Number(state.cards?.[a]===false));
    const card=choices[0];
    if(ids.length!==3||card===undefined)return;
    const variants={};
    for(const id of ids){
      const bank=topics[Math.floor(id/4)].skills[id%4].items;
      let index=window.GuestRecall.pick(state,id,today,bank.length);
      if(compact&&Number.isInteger(index)&&log.some(r=>r.id===id&&r.index===index))index=(index+1)%bank.length;
      if(!bank[index])return;
      variants[id]=index;
    }
    return {card,ids,variants};
  }

  // Keep the two unfinished make-ups in this tab only. No response text,
  // account writes or attendance proof. The last answer must be checked live.
  const paused=new Map(),resumed=new WeakMap();
  const pauseKey=(account,gap)=>'cs-makeup-v1:'+location.pathname+':'+account+':'+gap;
  function discard(key){
    paused.delete(key);
    try{sessionStorage.removeItem(key);}catch{}
  }
  function pause(run,state){
    const round=run?.catchUp;
    if(!round||run.cards||round.today!==day()||!round.account||round.account!==window.ClassCloud?.code||
       ![1,2].includes(round.today-round.target)||round.save||run.results.length>=3)return;
    const {today,target,chapter,card,ids,variants}=round;
    const key=pauseKey(round.account,today-target);
    const copy={today,target,chapter,card,ids:ids.slice(),indices:ids.map(id=>variants[id]),
      pos:run.pos,results:run.results.slice(),hintUsed:!!run.hintUsed,
      hints:run.results.map((_,i)=>!!run.history?.[i]?.hintUsed),
      tries:run.results.map((_,i)=>state.tries[ids[i]])};
    paused.set(key,copy);
    try{sessionStorage.setItem(key,JSON.stringify(copy));}
    catch{try{sessionStorage.removeItem(key);}catch{}}
  }
  function resume(state,topics,today,target,account){
    const key=pauseKey(account,today-target);
    let saved=paused.get(key);
    if(!saved)try{saved=JSON.parse(sessionStorage.getItem(key));}catch{}
    if(!saved)return;
    const {card,ids,indices,pos,results,hints,hintUsed,tries}=saved;
    if(saved.chapter!==(state.chapter||1))return;
    if(saved.today!==today||saved.target!==target||!Number.isSafeInteger(card)||card<0||
       !Array.isArray(ids)||ids.length!==3||new Set(ids).size!==3||!Array.isArray(indices)||indices.length!==3||
       !Array.isArray(results)||results.length>=3||!Number.isInteger(pos)||pos<0||
       !(pos===results.length||pos+1===results.length)||typeof hintUsed!=='boolean'||
       !Array.isArray(hints)||hints.length!==results.length||!Array.isArray(tries)||tries.length!==results.length||
       window.GuestCards.entry(state,card)?.day!==today)return discard(key);
    // The student's own attempts can change the picker order. Validate the
    // original selection against its eligible pool, never pick it again.
    const pool=poolFor(state,topics,today,target);
    if(!pool?.choices.includes(card)||!ids.every((id,i)=>pool.skills.includes(id)&&
       Number.isInteger(indices[i])&&!!topics[Math.floor(id/4)].skills[id%4].items[indices[i]])||
       !results.every((right,i)=>typeof right==='boolean'&&typeof hints[i]==='boolean'&&
         Number.isSafeInteger(tries[i])&&tries[i]>0&&state.tries?.[ids[i]]>=tries[i]&&
         (state.tries[ids[i]]>tries[i]||state.recent?.[ids[i]]===indices[i])))return discard(key);
    const variants=Object.fromEntries(ids.map((id,i)=>[id,indices[i]]));
    const history=results.map((correct,i)=>({id:ids[i],index:indices[i],correct,hintUsed:hints[i]}));
    return {content:{card,ids,variants},progress:{pos,results:results.slice(),history,hintUsed}};
  }

  // Retain only a finished round's receipt key in this tab so a lost reply
  // can be retried without another lesson. No answers or profile data.
  const storageKey=api=>'cs-weekly-receipt:'+location.pathname+':'+api.code;
  let pending=null,view=null;
  function pendingFor(api){
    const key=storageKey(api);
    if(pending?.key===key&&pending.today===day())return pending;
    try{
      const saved=JSON.parse(sessionStorage.getItem(key));
      if(saved?.today===day()&&Number.isInteger(saved.target)&&saved.target>=day()-2&&
          saved.target<=day()&&/^[0-9a-f]{32}$/.test(saved.round))
        return pending={key,today:saved.today,target:saved.target,round:saved.round};
      sessionStorage.removeItem(key);
    }catch{}
    return null;
  }
  function drop(receipt){
    if(!receipt||pending!==receipt)return;
    pending=null;
    try{sessionStorage.removeItem(receipt.key);}catch{}
  }
  function send(api,receipt){
    if(receipt.busy)return receipt.busy;
    const {today,target,round,key}=receipt;
    receipt.busy=(async()=>{
      if(today!==day()||!api.code||key!==storageKey(api))throw Error();
      let snapshot;
      try{
        if(target===today){
          await api.writeGoals(today,true,true);
          snapshot=await api.attendance();
        }else snapshot=await api.checkIn(target,{daily:3,card:1,round});
      }catch{
        // The commit may have reached the server even if its reply did not.
        if(today!==day()||!api.code||key!==storageKey(api))throw Error();
        snapshot=await api.attendance();
      }
      if(!api.code||key!==storageKey(api)||!snapshot.days.some(d=>d.day===target))throw Error();
      drop(receipt);return snapshot;
    })().finally(()=>{receipt.busy=null;});
    return receipt.busy;
  }
  function complete(round){
    const api=window.ClassCloud;
    if(!api?.code||round.account!==api.code||round.today!==day())return;
    // A restore alone never creates a receipt. The live question player
    // must first append the last checked answer to this exact round.
    if(round.save||resumed.has(round)&&resumed.get(round).length!==3)return;
    const {today,target}=round;
    const receipt=pending={key:storageKey(api),today,target,round:nonce()};
    try{sessionStorage.setItem(receipt.key,JSON.stringify({today,target,round:receipt.round}));}catch{}
    if(target<today)discard(pauseKey(api.code,today-target));
    // The third answer has already been checked. Start saving immediately,
    // even if the student leaves the explanation without opening results.
    round.save=send(api,receipt).catch(()=>null);
  }
  async function result(container,round,{add,button,home}){
    const api=window.ClassCloud;
    const active=()=>container.isConnected&&api?.code===round.account;
    const status=add(container,'p','week-saving','Saving check-in…');
    status.setAttribute('role','status');
    const retry=button(container,'secondary','Retry check-in',async()=>{
      if(!active())return;
      const saved=pendingFor(api);
      if(saved?.target!==round.target)return home();
      retry.disabled=true;status.textContent='Checking your account…';
      await present(send(api,saved).catch(()=>null));
    });
    retry.hidden=true;
    button(container,'primary','Back to today',home);
    async function present(saving){
      const data=await saving;
      if(!active())return;
      const expired=day()!==round.today;
      retry.disabled=false;retry.hidden=!!data||expired;
      const goal=window.GoalWeek.targetFor(round.today);
      status.textContent=data?label(round.target,true)+' saved · '+
        (goal?data.days.length+' / '+goal+' days this week':'No weekly goal · '+data.days.length+' recorded')+
        (round.target===round.today?'':' · Streak unchanged'):
        expired?'A new day has started. Check your week on Today.':'Receipt not confirmed. Retry or return to Today to check.';
    }
    await present(round.save);
  }
  // Personal goals finish before a delayed account write can confirm the
  // weekly credit. Reuse the receipt from this sign-in when available.
  function completion(host,today,add){
    const api=window.ClassCloud;
    if(!api?.code||!api.attendance||today!==day())return;
    const account=api.code,target=window.GoalWeek.targetFor(today);
    const status=add(host,'div','week-receipt');
    status.setAttribute('role','status');
    let generation=0;
    const isLive=()=>view===here&&status.isConnected&&api.code===account;
    const here=view={update,isLive};
    function show(count){
      status.dataset.confirmed='true';
      status.textContent=!target?'Checked in · No weekly goal':
        count>=target?'Weekly goal reached · '+count+(count===1?' day':' days'):
        'Checked in · '+count+' of '+target+' days this week';
    }
    async function update(){
      const token=++generation;
      if(!isLive())return;
      if(day()!==today){status.hidden=true;return;}
      const count=api.confirmedDays?.();
      if(count>0)return show(count);
      if(status.dataset.confirmed)return;
      if(window.GoalSync?.pending()){
        status.textContent='Check-in pending · Keep this tab open';
        return;
      }
      // Another device may have completed one of the two tasks. Only
      // a normal receipt for today can confirm this account's check-in.
      status.textContent='Checking this week’s progress…';
      let data;
      try{data=await api.attendance();}catch{}
      if(token!==generation||!isLive())return;
      if(day()!==today||data?.startsAt>today){status.hidden=true;return;}
      if(data?.today===today&&data.days?.some(r=>r.day===today&&r.kind==='normal')){
        return show(data.days.length);
      }
      status.textContent='Check-in unconfirmed · Check Today';
    }
    return update();
  }
  // Go through the ordinary flashcard and question players in a separate
  // session. Clear the visible reference whenever that view is unmounted.
  function refresh(){return view?.isLive()?view.update():undefined;}
  function stop(){view=null;}
  function forget(){
    stop();
    if(window.ClassCloud?.code){
      drop(pendingFor(window.ClassCloud));
      for(const gap of [1,2])discard(pauseKey(window.ClassCloud.code,gap));
    }
  }
  function mount(week,{today,state,topics,add,button,openDay,home,lineIcon,begin,available}){
    const api=window.ClassCloud;
    if(!api?.code||typeof api.attendance!=='function'||!week)return;
    const account=api.code;
    const target=window.GoalWeek.targetFor(today),optional=window.GoalWeek.optional(today);
    let generation=0;
    const isLive=()=>view===here&&week.isConnected&&api.code===account;
    const here=view={update,isLive};
    week.classList.add('weekly-goal');
    week.setAttribute('aria-label','This week · Monday to Sunday in Shanghai');
    const summary=week.querySelector('.goal-run span');
    // GoalWeek tracks activity on either task. Only attendance receipts
    // below count towards the signed-in student's weekly target.
    if(summary){
      summary.textContent='History';
      summary.parentNode.setAttribute('aria-label','View your last 7 days');
    }
    const info=add(week,'div','weekly-info');
    const title=add(info,'strong','weekly-total',target?'This week':'No weekly goal');
    const note=add(info,'span','weekly-message','Checking your attendance…');
    note.setAttribute('role','status');
    const strip=week.querySelector('.goal-dates');
    strip.replaceChildren();
    const actions=add(week,'div','weekly-actions');
    function show(data){
      if(!isLive()||data.today!==today||day()!==today)return;
      const {normal,used,completed,missing,options}=eligibility(data);
      for(const gap of [1,2])if(completed.has(today-gap))discard(pauseKey(account,gap));
      week.querySelector('.weekly-help')?.remove();
      const n=completed.size,reached=target>0&&n>=target;
      window.StudyReminders?.checkIn?.(account,today,normal||reached||today<data.startsAt);
      title.textContent=target?(settings.pilot?'Weekly pilot':'This week')+' · '+n+'/'+target+' days':
        'No weekly goal · '+n+' recorded';
      title.classList.toggle('weekly-done',reached);
      strip.replaceChildren();actions.replaceChildren();
      for(let i=0;i<7;i++){
        const d=data.monday+i;
        const receipt=completed.get(d);
        const made=receipt?.kind==='makeup';
        const hasLog=state.days.includes(d)||Number.isInteger(state.goalCards?.[d]);
        const stamp=add(strip,hasLog?'button':'div','goal-day');
        if(d===today)stamp.setAttribute('aria-current','date');
        const status=made?'Made up on '+label(receipt.completedDay,true):receipt?'Checked in':
          d>today?'Upcoming':d<data.startsAt?'Before the start':hasLog?'Practice recorded':'No check-in';
        stamp.title=label(d,true)+' · '+status;
        stamp.setAttribute('aria-label',stamp.title+(hasLog?'. View practice':''));
        if(hasLog){stamp.type='button';stamp.onclick=()=>openDay(d);stamp.setAttribute('aria-haspopup','dialog');}
        else stamp.setAttribute('role','img');
        add(stamp,'span','goal-weekday',d===today?'Today':label(d));
        const mark=add(stamp,'span','goal-stamp '+(made?'weekly-made':receipt?'full':hasLog?'partial':'empty'));
        if(receipt)lineIcon(mark,made?'retry':'check');
        else mark.textContent=date(d).getUTCDate();
      }
      const waiting=pendingFor(api);
      if(waiting&&(completed.has(waiting.target)||waiting.target<today&&used>=2))drop(waiting);
      else if(waiting){
        note.textContent='Your '+label(waiting.target)+' check-in needs confirmation.';
        button(actions,'weekly-make','Retry save',async e=>{
          e.currentTarget.disabled=true;
          const token=++generation;
          try{
            const saved=await send(api,waiting);
            if(token===generation)show(saved);
          }catch{if(token===generation)update();}
        });
        return;
      }
      if(today<data.startsAt){
        note.textContent='Starts '+label(data.startsAt,true);return;
      }
      const local=state.days.includes(today)&&Number.isInteger(state.goalCards?.[today]);
      note.textContent=optional?'No check-in required today.':reached?'Weekly goal reached.':
        !normal?'Complete both daily goals to check in.':used?'Made up '+used+' / 2 · Streak unchanged.':'Checked in today.';
      const launch=async(d,saved)=>{
        if(!isLive())return;
        if(day()!==today)return home();
        if(saved){
          // It may have been credited on another device since Today opened.
          const token=++generation;
          let latest;
          try{
            latest=await api.attendance();
            if(latest?.today!==today||!Array.isArray(latest.days))throw Error('Invalid attendance');
          }
          catch{
            if(isLive()&&generation===token)note.textContent='Could not check your week. Your place is saved. Try again.';
            return;
          }
          if(!isLive()||generation!==token)return;
          if(today!==day())return home();
          if(!eligibility(latest).options.includes(d)||pendingFor(api))return show(latest);
        }
        const content=saved?.content||plan(state,topics,today,d);
        if(!content){note.textContent='Change chapter to find another practice set.';return;}
        const round={...content,target:d,today,account,chapter:state.chapter||1,
          title:d===today?'Check in today':'Make up '+label(d)};
        if(saved)resumed.set(round,saved.progress.results);
        begin(round,saved?.progress);
      };
      if(normal&&options.length){
        for(const d of options){
          const saved=resume(state,topics,today,d,account);
          const title=saved?'Resume '+label(d)+' · '+(1+saved.progress.results.length)+'/4 done':'Make up '+label(d);
          button(actions,'weekly-make',title,()=>launch(d,saved));
        }
      }else if(!normal&&local&&window.GoalSync?.pending()){
        note.textContent='Waiting for today’s check-in to sync…';
      }else if(!normal&&(local||!available)){
        if(local)note.textContent='Today’s check-in is not confirmed.';
        else if(!optional&&!reached)note.textContent='Complete a fresh set for today.';
        button(actions,'weekly-make',optional||reached?'Optional check-in':'Check in with a new set',()=>launch(today));
      }else if(!optional&&!reached&&!normal&&used<2&&missing.length){
        note.textContent='Finish today’s goals to unlock catch-up.';
      }
      if(used<2&&missing.length){
        const help=add(week,'details','weekly-help');
        add(help,'summary','','How catch-up works');
        add(help,'p','','After today’s check-in, you can make up yesterday or the day before, up to twice in the same Monday–Sunday week (Shanghai time). Each make-up takes one new flashcard and three questions. Your study days all still count.');
      }
    }
    async function update(){
      const token=++generation;
      if(!isLive())return;
      try{
        if(day()!==today)return home();
        const data=await api.attendance();
        if(!isLive()||generation!==token)return;
        if(day()!==today)return home();
        if(data.today!==today)throw Error('Clock mismatch');
        show(data);
      }catch{
        if(!isLive()||generation!==token)return;
        note.textContent='Check-ins unavailable. Your practice still works.';
        window.StudyReminders?.checkIn?.(account,today,false);
        actions.replaceChildren();button(actions,'weekly-make','Retry',update);
      }
    }
    update();
  }
  return Object.freeze({settings,eligibility,plan,mount,stop,forget,refresh,pause,complete,result,completion});
})();
