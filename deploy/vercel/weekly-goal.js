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
  function plan(state,topics,today,target){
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
    // A short AS chapter may have only six skills. Partition its two
    // make-ups into different triples, using fresh skills first. If a skill
    // from today's lesson is unavoidable, select a different example below.
    const compact=state.chapter>=6&&pool.length>=6&&pool.length<18;
    const first=group===2?3:0;
    const skills=compact?
      rotate(pool).sort((a,b)=>Number(used.has(a))-Number(used.has(b))).slice(first,first+3):
      rotate(slice(pool)).filter(id=>!used.has(id));
    const missed=id=>state.skillMisses?.[id]?.some(m=>!m.corrected)?1:0;
    skills.sort((a,b)=>missed(b)-missed(a)||(state.tries?.[a]||0)-(state.tries?.[b]||0));
    const ids=[];
    const take=fn=>{
      const id=skills.find(id=>!ids.includes(id)&&fn(id));
      if(id!==undefined)ids.push(id);
    };
    if(state.chapter===3){
      const programming=id=>window.GuestNetworks?.isProgramming?.(Math.floor(id/4))??id>=84;
      take(id=>!programming(id));take(programming);
    }
    while(ids.length<3&&ids.length<skills.length)take(()=>true);
    const avoid=new Set(ids.flatMap(id=>window.GoalCard.cardsFor(id)));
    const choices=rotate(slice(cards)).filter(id=>id!==state.goalCards?.[today]);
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
    if(round.save)return;
    const {today,target}=round;
    const receipt=pending={key:storageKey(api),today,target,round:nonce()};
    try{sessionStorage.setItem(receipt.key,JSON.stringify({today,target,round:receipt.round}));}catch{}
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
    if(window.ClassCloud?.code)drop(pendingFor(window.ClassCloud));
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
      const launch=d=>{
        if(!isLive()||day()!==today)return home();
        const content=plan(state,topics,today,d);
        if(!content){note.textContent='Change chapter to find another practice set.';return;}
        begin({...content,target:d,today,account,title:d===today?'Check in today':'Make up '+label(d)});
      };
      if(normal&&options.length){
        for(const d of options)button(actions,'weekly-make','Make up '+label(d),()=>launch(d));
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
  return Object.freeze({settings,eligibility,plan,mount,stop,forget,refresh,complete,result,completion});
})();
