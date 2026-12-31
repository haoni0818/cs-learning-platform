'use strict';
window.StudyPlan=(()=>{
  const names={assigned:'Assignment',set:'Personal set',retry:'Corrections',history:'Target practice',transfer:'Skill check',
    daily:'Follow-up',chapter:'Chapter practice',quiz:'Daily three',cards:'Flashcards',bank:'Practice',spaced:'Review due'};
  const symbols={assigned:'clipboard-check',set:'flag',retry:'pencil',history:'bulb',transfer:'sparkles',daily:'bolt',
    chapter:'book-2',quiz:'bolt',cards:'stack-2',bank:'books',spaced:'calendar-event'};
  const topics={'Linked list':'Linked lists','Circular queue':'Circular queues',Stack:'Stacks','Stepwise refinement':'Stepwise refinement',
    Arrays:'Arrays',Files:'Files',Records:'Records','Constructs and loops':'Control structures',
    Abstraction:'Abstraction',Decomposition:'Decomposition','Meaningful identifiers':'Naming identifiers','Algorithm definition':'Defining algorithms'};
  const panes={},buttons={};
  let dashboardTitle,greeting;
  let panel,tasks,empty,rich=false,active='today',catalog,linksPromise,request=0,week,path,today,selected,
    timer,last=0,status='',signature='',showMore=false,view,side,queue,redirect,taskSignal;
  let attendanceDay=null,masteryHost,masteryModel,masteryPromise,masteryAt=0,masteryEpoch=0,masteryNotes=false,practiceOpen=false,recordOpen=false,focusTopic='',focusDay='',backToFocus=false;
  const add=(p,tag,cls='',value)=>{
    const n=document.createElement(tag);n.className=cls;
    if(value!=null)n.textContent=window.CSEnglish.text(value);
    p.append(n);return n;
  };
  const div=(p,cls)=>add(p,'div',cls);
  function icon(p,name){
    const i=add(p,'i','ti ti-'+name);i.setAttribute('aria-hidden','true');return i;
  }
  function button(p,label,style,fn,glyph){
    const b=add(p,'button',style,label);b.type='button';b.onclick=fn;
    if(glyph)icon(b,glyph);
    return b;
  }
  function links(){
    if(!linksPromise)linksPromise=api('/v1/study-links').catch(e=>{linksPromise=null;throw e;});
    return linksPromise;
  }
  function remember(chapter,unit){
    // Only a section and set number survive a reload. The server chooses
    // the next question for the current account, even on a shared device.
    if(location.hash!=='#chapter'+chapter||leaving)return;
    history.replaceState({...history.state,csLesson:unit?{chapter,unit}:null},'');
  }
  function tab(key,unit,initial=false){
    const quick=key==='quick-review';
    if(quick){key='recall';unit={warmup:true};}
    if(!panes[key])key='today';
    const cardsHere=panes.flashcards?.contains(el('community'));
    if(key==='flashcards'&&!cardsHere)return window.Community.cardsHome();
    const moveFocus=panel.contains(document.activeElement);
    if(cardsHere&&key!=='flashcards')window.Community.hide();
    const route=quick?'quick-review':key==='map'&&location.hash==='#parts'?'parts':key;
    // Keep the preview identity private and retain a deep link on first mount.
    if(!initial&&!location.hash.startsWith('#view=')&&location.hash!=='#'+route){
      history.replaceState({...history.state,csLesson:null,csHomework:null,csAssigned:null,csAttempt:null,csPaper:null,csAnswers:null},'', '#'+route);
    }
    active=key;
    if(dashboardTitle)dashboardTitle.textContent=({tasks:'Homework',records:'History',chapter1:'Lesson paths',chapter2:'Lesson paths',map:'Topic map',flashcards:'Flashcards',progress:'Progress',library:'Paper index',recall:'Mistakes'})[key]||greeting;
    for(const [name,pane] of Object.entries(panes)){
      pane.hidden=name!==key;
      if(buttons[name]){
        buttons[name].setAttribute('aria-pressed',String(name===key));
        if(name===key)buttons[name].setAttribute('aria-current','page');
        else buttons[name].removeAttribute('aria-current');
      }
    }
    if(moveFocus)buttons[key]?.focus({preventScroll:true});
    el('revision').scrollTop=0;
    if(key==='recall')window.Recall.open(panes.recall,unit||false);
    else window.Recall.leave();
    if(key==='today'||key==='records')window.Recall.refresh();
    if(key==='records'){
      renderRecent();
      if(!week||Date.now()-last>3000)changed();
    }
    if(key==='chapter1')window.ChapterRun.open(panes.chapter1,unit);
    else if(panes.chapter1)window.ChapterRun.leave();
    if(key==='chapter2')window.NetworkRun.open(panes.chapter2,unit,returnToFocus);
    else if(panes.chapter2)window.NetworkRun.leave();
    if(key==='today'){
      if(week)checkin();
      draw();
      if(week&&(!path?.journey||Date.now()-last>3000))changed();
    }
    if(key==='map')window.StudyMap.open();
    if(key==='tasks')window.Insights?.refresh();
    if(key==='progress')window.SkillProgress.open();
  }
  function go(key){
    if(!panel||leaving||role!=='student')return;
    if(!el('revision').hidden){tab(key);refresh(true,false);return;}
    redirect=key;
    el('home-link').click();
    redirect=null;
  }
  // Only explicit navigation adds an entry. Restoring a route from Back or
  // Forward must never push a second entry or expose a preview identity.
  function navigate(key){
    if(!panel||!panes[key]||leaving||role!=='student'||el('navigator').inert)return;
    if(!panel.hidden&&key===active)return;
    const dest='#'+key;
    if(!location.hash.startsWith('#view=')&&location.hash!==dest){
      if(!location.hash&&!panel.hidden)history.replaceState(history.state,'','#'+active);
      history.pushState({...history.state,csLesson:null,csHomework:null,csAssigned:null,csAttempt:null,
        csPaper:null,csAnswers:null,csWorkReturn:null},'',dest);
    }
    if(key==='flashcards')window.Community.cardsHome();
    else go(key);
  }
  function restoreWork(){
    const spot=history.state?.csWorkReturn;
    if(!spot||location.hash!=='#'+spot.from||!visible()||active!==spot.from)return;
    const target=[...panes[active].querySelectorAll('button[data-work],button[data-task],button[data-question]')]
      .find(b=>[b.dataset.work,b.dataset.task,b.dataset.question].includes(spot.id));
    if(target&&!target.disabled)target.focus({preventScroll:true});
    el('revision').scrollTop=Math.max(0,Number(spot.offset)||0);
    history.replaceState({...history.state,csWorkReturn:null},'');
  }
  let attendance,stampSeq=0,openedDay=null;
  const realDay=d=>{
    if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
    const t=new Date(d+'T00:00:00Z');
    return !Number.isNaN(t.getTime())&&t.toISOString().slice(0,10)===d;
  };
  const dateText=d=>{const t=new Date(d+'T00:00:00Z');
    return Number.isNaN(t.getTime())||t.toISOString().slice(0,10)!==d?'—':
      t.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});};
  const hasDaily=row=>!!(row?.daily||row?.daily_attempted);
  function dailyRecap(host,row){
    if(!window.DailyHistory||!hasDaily(row))return;
    const b=button(host,'','sp-day-questions',()=>window.DailyHistory.open(row.day));
    icon(b,'history');
    add(b,'span','','Daily three · '+row.daily+' of 3 passed');
    icon(b,'chevron-right');
    b.setAttribute('aria-label','Review Daily three from '+dateText(row.day)+' · '+row.daily+' of 3 passed');
    b.setAttribute('aria-haspopup','dialog');
  }
  let recentDaily,logKey='';
  function dailyHistoryEntry(records){
    if(!window.DailyHistory)return;
    const log=add(records,'section','sp-daily-log');
    const bar=div(log,'sp-log-head');
    const art=add(bar,'img');art.src='/ui/bit-stack.svg';art.alt='';art.loading='lazy';
    const copy=div(bar,'');
    add(copy,'h2','','Daily three history');
    add(copy,'small','','Questions and solutions');
    const all=button(bar,'Last 28 days','sp-log-all',()=>window.DailyHistory.open(),'chevron-right');
    all.setAttribute('aria-haspopup','dialog');
    all.setAttribute('aria-label','Daily three history · Last 28 days');
    recentDaily=div(log,'sp-log-days');
  }
  function renderRecent(){
    if(!recentDaily||active!=='records'||!Array.isArray(week?.days)||!week.days.length||leaving)return;
    const latest=week.days.filter(d=>d&&typeof d==='object'&&typeof d.day==='string').filter(hasDaily).slice(-3).reverse();
    const today=week.days.filter(d=>d&&typeof d==='object'&&typeof d.day==='string').at(-1)?.day;
    const sig=JSON.stringify([today,latest]);
    if(sig===logKey)return;
    const focus=recentDaily.contains(document.activeElement)?document.activeElement.dataset.day:null;
    logKey=sig;
    recentDaily.replaceChildren();
    if(!latest.length)add(recentDaily,'p','sp-log-none','No attempts in the last 7 days.');
    for(const row of latest){
      const b=button(recentDaily,'','sp-log-day',()=>window.DailyHistory.open(row.day));
      b.dataset.day=row.day;
      b.setAttribute('aria-haspopup','dialog');
      const copy=add(b,'span','');
      const date=add(copy,'strong','',row.day===today?'Today':dateText(row.day));
      const first=row.daily_first;
      const summary=[];
      if(first)summary.push(first+' right first time');
      if(row.daily>first)summary.push((row.daily-first)+' corrected');
      if(row.daily<3)summary.push(row.day===today?'In progress':'Unfinished');
      add(copy,'small','',summary.join(' · ')||'Open questions');
      const tally=add(b,'span','sp-log-tally',row.daily+' / 3');
      if(row.daily===3)tally.classList.add('sp-log-done');
      b.setAttribute('aria-label',date.textContent+' · '+row.daily+' of 3 passed · '+summary.join(', '));
      icon(b,'chevron-right');
      if(focus===row.day)b.focus({preventScroll:true});
    }
  }
  function activityList(row){
    if(!row)return [];
    const parts=[['Marked questions',row.questions],['Improved',row.improved],['Daily three',window.DailyHistory?0:row.daily],['Lesson passes',row.chapter],['Paper drills',row.paper],['Reviews',row.recall],['Flashcards',row.cards]];
    return parts.filter(([,n])=>n).map(([s,n])=>s+' '+n);
  }
  function dayDetail(){
    const detail=attendance.querySelector('.sp-footprint');
    if(!detail)return;
    const buttons=attendance.querySelectorAll('button.sp-stamp');
    const current=Array.from(buttons).find(b=>b.dataset.day===openedDay);
    buttons.forEach(b=>b.setAttribute('aria-expanded',String(b===current)));
    detail.replaceChildren();detail.hidden=!current;
    if(!current){openedDay=null;return;}
    const now=current.hasAttribute('aria-current');
    const done=current.dataset.done==='true';
    const row=Array.isArray(week?.days)?week.days.find(r=>r&&r.day===openedDay):null;
    const date=now?'Today':dateText(openedDay);
    add(detail,'strong','',date+' · '+(done?'Checked in':hasDaily(row)?'Started':now?'Not yet':'No check-in'));
    const items=activityList(row);
    if(row?.xp)items.push('+'+row.xp+' XP');
    const help=now?'Answer a scheduled review, pass a question or rate a flashcard to check in.':'No study activity that day.';
    if(items.length||!hasDaily(row))add(detail,'span','',items.join(' · ')||(done?'Study activity recorded.':help));
    dailyRecap(detail,row);
  }
  async function checkin(){
    if(!attendance||leaving||role!=='student')return;
    const id=++stampSeq;
    try{
      const d=await api('/v1/study-growth?view=checkin');
      if(leaving||id!==stampSeq||!Array.isArray(d?.week)||!d.week.length||
         !d.week.every(day=>day&&typeof day==='object'&&typeof day.day==='string'))return;
      const rollover=attendanceDay&&d.day!==attendanceDay.day;
      attendanceDay=d;
      // The first check-in response can also be the first observation
      // of a new day if a Daily or week request straddled midnight.
      if(confirmedGoals&&d.day>confirmedGoals.date)draw();
      if(rollover)changed();
      if(attendance.dataset.key===JSON.stringify(d)){attendance.hidden=false;return;}
      attendance.dataset.key=JSON.stringify(d);
      const focusedDay=attendance.contains(document.activeElement)?
        document.activeElement.dataset?.day:null;
      attendance.replaceChildren();attendance.hidden=false;
      const bar=div(attendance,'sp-stampbar');
      const head=div(bar,'sp-run');
      const mark=add(head,'span','sp-spark');
      // Original two-tone flame for the current study streak.
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 36 44');svg.setAttribute('aria-hidden','true');
      for(const [color,shape] of [['#f47e32','M17 1C22 9 14 10 26 20Q29 17 29 12C42 29 31 43 18 43C4 43 -4 28 6 15L8 22C9 15 17 13 17 1Z'],['#ffcd4d','M18 20C20 27 27 27 26 34A8 8 0 0 1 10 33Q10 28 18 20Z']]){
        const path=document.createElementNS(svg.namespaceURI,'path');
        path.setAttribute('fill',color);path.setAttribute('d',shape);svg.append(path);
      }
      mark.append(svg);
      add(head,'strong','',d.total_days?
        'This week '+d.week_done+'/'+d.week_goal+' · '+d.last28+' of last 28 days':'This week');
      const state=add(head,'small','',d.done?'Checked in'+(d.streak>=2?' · '+d.streak+'-day run':''):
        d.days_since_last>1&&d.last28?'One question today picks the rhythm back up — your history is kept':
        'Practise to check in');
      state.dataset.done=String(d.done);
      const strip=div(bar,'sp-stamps');
      attendance.setAttribute('aria-label','Select a day to see your activity');
      d.week.forEach((day,i)=>{
        const future=day.day>d.day;
        const cell=future?div(strip,'sp-stamp'):button(strip,'','sp-stamp',()=>{
          openedDay=openedDay===day.day?null:day.day;
          dayDetail();
        });
        cell.dataset.day=day.day;
        if(!future)cell.setAttribute('aria-controls','sp-footprint');
        cell.dataset.done=String(day.done);
        if(day.day===d.day)cell.setAttribute('aria-current','date');
        add(cell,'span','','MTWTFSS'[i]);
        const seal=add(cell,'b','');
        if(day.done)icon(seal,'check');else seal.textContent=Number(day.day.slice(-2));
        cell.setAttribute('aria-label',day.day+(day.done?' checked in':day.day===d.day?' today, no check-in yet':''));
      });
      const detail=div(attendance,'sp-footprint');
      detail.id='sp-footprint';
      detail.setAttribute('aria-live','polite');
      dayDetail();
      if(focusedDay&&document.activeElement===document.body)
        attendance.querySelector('button.sp-stamp[data-day="'+focusedDay+'"]')
          ?.focus({preventScroll:true});
    }catch{if(id===stampSeq&&!attendanceDay)attendance.hidden=true;}
  }
  function visible(){
    return panel&&role==='student'&&!leaving&&!document.hidden&&!el('revision').hidden;
  }
  function mount(head,enabled){
    confirmedGoals=null;
    dashboardTitle=head.querySelector('h1');
    greeting=dashboardTitle?.textContent;
    rich=enabled;panel=el('revision');panel.classList.add('sp-dashboard');
    const nav=add(panel,'nav','sp-tabs');nav.setAttribute('aria-label','My learning');
    const sections=rich?{today:'Today',tasks:'Homework',map:'Topic map',flashcards:'Flashcards',progress:'Progress',library:'Paper index',records:'History'}:{today:'Today',map:'Topic map',flashcards:'Flashcards',progress:'Progress'};
    for(const [key,label] of Object.entries(sections)){
      const b=buttons[key]=button(nav,label,'sp-tab',()=>navigate(key));b.dataset.tab=key;b.setAttribute('aria-controls','sp-'+key);
      if(key==='library'||key==='records'){
        b.setAttribute('aria-label',label);
        b.textContent=key==='library'?'Paper index':'History';
      }
    }
    panes.flashcards=div(panel,'sp-flashcards');panes.flashcards.id='sp-flashcards';
    panes.map=div(panel,'sm');panes.map.id='sp-map';
    panes.chapter1=div(panel,'cr-shell nr-shell');panes.chapter1.id='sp-chapter1';
    if(window.NetworkRun){
      panes.chapter2=div(panel,'cr-shell nr-shell');panes.chapter2.id='sp-chapter2';
    }
    panes.recall=div(panel,'rc-shell');panes.recall.id='sp-recall';
    window.Recall.mount(go);
    window.ChapterRun.mount(()=>go('chapter1'),returnToFocus);
    // Mastery map/notes on top, StudyMap below in its own host:
    // StudyMap.render() clears its root, so sharing panes.map wiped
    // the mastery thumbnail (and any open notes page) on re-render.
    masteryHost=div(panes.map,'sp-mastery');
    window.StudyMap.mount(div(panes.map,'sm-host'));
    loadMastery(true);
    panes.progress=div(panel,'gp');panes.progress.id='sp-progress';
    window.SkillProgress.mount(panes.progress);
    view=panes.today=div(panel,'sp-today');view.id='sp-today';
    const main=div(view,'sp-main');
    queue=div(main,'sp-queue');
    attendance=add(main,'section','sp-attendance');attendance.hidden=true;
    attendance.setAttribute('aria-label','Weekly check-ins');
    side=add(view,'aside','sp-side');
    const result={};
    if(rich){
      tasks=result.tasks=panes.tasks=div(panel,'sp-tasks');tasks.id='sp-tasks';
      workSummary=add(tasks,'p','sp-work-summary','Checking assignments…');
      workSummary.setAttribute('role','status');
      quickSlot=div(tasks,'sp-quick-task');quickSlot.hidden=true;
      empty=div(tasks,'sp-box sp-empty');empty.hidden=true;
      add(empty,'h2','','No homework yet');
      add(empty,'p','','Assignments and personal practice sets will appear here.');
      button(empty,'Back to today','sp-link',()=>tab('today'),'arrow-right');
      const records=panes.records=div(panel,'rv-grid');records.id='sp-records';
      window.Recall.entry(records);
      dailyHistoryEntry(records);
      result.notebook=div(records,'rv-main');result.notesSide=div(records,'rv-side');
    }
    document.addEventListener('visibilitychange',()=>{if(visible())refresh(!rich);});
    tab('today',undefined,true);
    if(rich)refresh(false);
    return result;
  }
  function registerLibrary(grid){
    (panes.library=grid).id='sp-library';grid.hidden=active!=='library';
  }
  let quickTask=null,quickSlot,workSummary,workUnavailable=false,workItems=null,lastWorkKey,workDrafts=[];
  const isAssignment=q=>q.kind==='assigned'||q.kind==='set';
  const required=q=>!q.optional||q.followup;
  const freshMarks=()=>(workItems||[]).filter(q=>required(q)&&q.newFeedback)
    .sort((a,b)=>a.newFeedback-b.newFeedback);
  const markCount=n=>n+(n===1?' new mark':' new marks');
  function homeworkItems(){
    if(workItems){
      return {assigned:workItems.filter(q=>required(q)&&!q.attempted),
        pending:workItems.filter(q=>required(q)&&q.attempted&&q.score==null)};
    }
    if(rich)return {assigned:[],pending:[]};
    return {assigned:path?.items.filter(isAssignment)||[],pending:path?.waiting.filter(isAssignment)||[]};
  }
  function nextAssignment(assigned){
    // Server order is newest save first, across follow-ups and personal sets.
    // Match only still-open required work, even during a submission refresh.
    if(workDrafts.length&&assigned.length){
      const open=new Map(assigned.map(q=>[q.question_id,q]));
      for(const id of workDrafts){
        if(open.has(id)&&(!catalog||catalog.has(id)))return open.get(id);
      }
    }
    return quickTask?null:assigned[0];
  }
  function updateHomework(){
    const {assigned,pending}=homeworkItems();
    const count=assigned.length+Number(!!quickTask);
    const updates=freshMarks().length;
    const tab=buttons.tasks;
    if(tab.dataset.feedback!==String(updates))tab.dataset.feedback=String(updates);
    tab.setAttribute('aria-label',['Homework',count?count+' to submit':'',updates?markCount(updates):''].filter(Boolean).join(' · '));
    const badge=buttons.tasks.querySelector('.sp-count');
    if(!count)badge?.remove();
    else if(!badge)add(buttons.tasks,'span','sp-count',count);
    else if(badge.textContent!==String(count))badge.textContent=count;
    const summary=workUnavailable?'':!workItems?'Checking assignments…':
      !workItems.some(required)&&!quickTask?'':(count?count+' to submit':'All submitted')+
      (pending.length?' · '+pending.length+' awaiting marks':'')+
      (updates?' · '+markCount(updates):'');
    if(workSummary.textContent!==summary)workSummary.textContent=summary;
    workSummary.hidden=!summary;
    empty.hidden=workUnavailable||!workItems||!!quickTask||!!workItems.length;
    // A homework event does not recreate the daily activity or the study
    // tools the student may currently be using.
    const box=view.querySelector('.sp-homework');
    if(!box){
      if(active==='today'&&(workUnavailable||workItems?.length||quickTask)){signature='';draw();}
      return;
    }
    const focused=box.contains(document.activeElement)?document.activeElement:null;
    const next=document.createDocumentFragment();
    homeworkCard(next,assigned,pending);
    const fresh=next.firstChild;
    box.replaceWith(next);
    view.querySelector('.sp-priorities').dataset.work=String(!!count);
    if(focused){
      const same=[...fresh.querySelectorAll('button')].find(b=>b.className===focused.className&&
        b.textContent===focused.textContent&&b.dataset.question===focused.dataset.question);
      // A different question may now be first. Do not give a keyboard user
      // an unrelated action (such as opening new feedback) under Enter.
      const target=same||fresh.querySelector('.sp-work-head h2');
      if(!same)target.tabIndex=-1;
      target.focus({preventScroll:true});
    }
  }
  function homeworkUnavailable(){
    if(!buttons.tasks||workUnavailable)return;
    workUnavailable=true;workItems=null;quickTask=null;workDrafts=[];
    quickSlot.hidden=true;
    window.PracticeSets?.sync(null,true);
    updateHomework();
  }
  function assigned(rows,check=null,personal=null,drafts=[]){
    if(!buttons.tasks)return;
    const next=JSON.stringify([rows,check,personal]);
    if(!workUnavailable&&taskSignal===next){
      const open=homeworkItems().assigned;
      const before=nextAssignment(open);
      workDrafts=drafts;
      if(before!==nextAssignment(open))updateHomework();
      return;
    }
    workDrafts=drafts;
    const workKey=JSON.stringify([rows,check,personal],(key,value)=>
      key==='newFeedback'||key==='feedbackRevision'||key==='feedbackCheck'?undefined:value);
    if(lastWorkKey!==undefined&&lastWorkKey!==workKey)changed();
    lastWorkKey=workKey;
    taskSignal=next;workUnavailable=false;
    const items=personal?.items||[];
    workItems=[...rows,...items];
    const incoming=check?.status==='pending'&&window.QuickCheck?check:null;
    if(quickTask?.id!==incoming?.id||quickSlot.hidden!==!incoming){
      quickTask=incoming;
      quickSlot.replaceChildren();quickSlot.hidden=!quickTask;
      if(quickTask)window.QuickCheck.entry(quickSlot,quickTask);
      if(active==='progress')window.SkillProgress.refresh();
    }
    updateHomework();
  }
  function activate(){tab(redirect||'today');refresh(true,false);}
  let networkPapers=0;
  function ready(items){
    networkPapers=items.filter(q=>String(q.chapter||/^Chapter\s+(\d+)\b/i.exec(q.topic)?.[1])==='2').length;
    catalog=new Map(items.map(q=>[q.id,q]));window.StudyMap.ready(catalog);window.SkillProgress.ready(catalog);draw();}
  function daily(data){
    const rollover=today&&data&&data.day!==today.day;
    const next=data?.steps[data.completed];
    today=data?{day:data.day,finished:data.finished,completed:data.completed,topic:next?.topic,tries:next?.tries,
      reason:next?.reason,steps:data.steps.map(s=>({topic:s.topic,status:s.status})),guide:data.guide||[]}:null;
    draw();
    if(rollover)changed();
  }
  function waiting(id){return !!path?.waiting.some(r=>r.question_id===id);}
  function changed(){
    if(!visible()||timer)return;
    timer=setTimeout(()=>{timer=null;refresh();},Math.max(140,1400-(Date.now()-last)));
  }
  function clubChanged(){
    if(active==='today')changed();
  }
  function focusOn(topic){
    if(!visible()||active!=='today')return;
    focusTopic=topic||'';
    const previous=view.querySelector('.tf-panel');
    previous?.setAttribute('aria-busy','true');
    for(const b of previous?.querySelectorAll('button')||[])b.disabled=true;
    signature='';
    refresh(false,false);
  }
  function returnToFocus(topic){
    focusTopic=topic;
    backToFocus=true;
    signature='';
    go('today');
  }
  async function refresh(includeDaily=true,includeMap=true){
    if(!visible())return;
    clearTimeout(timer);timer=null;last=Date.now();
    const id=++request;
    if(includeDaily)window.Daily?.refresh();
    if(active==='map'&&includeMap)window.StudyMap.refresh();
    if(active==='progress'&&includeMap)window.SkillProgress.refresh();
    const home=active==='today';
    if(home){
      checkin();
      const url=window.TodayFocus.url(focusTopic)+'&journey=true'+(panes.chapter2?'&networks=true':'');
      const [result]=await Promise.allSettled([api(url),window.CardStudio.catalog()]);
      if(id!==request||leaving)return;
      if(result.value?.focus&&result.value?.week&&
         Array.isArray(result.value.items)&&Array.isArray(result.value.waiting)&&
         Array.isArray(result.value.evidence)){
        const data=result.value;
        if(focusDay&&focusDay!==data.focus.day&&focusTopic){
          focusTopic='';focusDay=data.focus.day;return refresh(false,false);
        }
        focusDay=data.focus.day;
        path=data;week=data.week;status='';draw();return;
      }
    }
    // The rest of the practice plan stays usable if the combined view is unavailable.
    const [p,w]=await Promise.allSettled([api('/v1/student-path'),api('/v1/study-week?daily_log=true')]);
    if(id!==request||leaving)return;
    // Partial failure keeps the half already on screen instead of
    // overwriting it with undefined and blanking the home cards.
    if(p.status==='fulfilled'&&p.value&&Array.isArray(p.value.items)&&
       Array.isArray(p.value.waiting)&&Array.isArray(p.value.evidence))path=p.value;
    if(w.status==='fulfilled'&&w.value)week=w.value;
    status=[p.status!=='fulfilled'&&'Recommendations',w.status!=='fulfilled'&&'Activity',home&&'Focus'].filter(Boolean).join(' and ');
    draw();
  }
  const title=id=>navigation.describe(catalog?.get(id)||{id}).label;
  function label(item){
    const chapter=/^(?:Chapter\s+|第\s*)(\d+)(?:\s*章)?$/i.exec(item.topic)?.[1];
    return (Object.hasOwn(topics,item.topic)?topics[item.topic]:'')||chapter&&navigation.chapterTitle(Number(chapter))||window.CSEnglish.text(item.topic);
  }
  function warmup(){
    const guide=today.guide[today.completed];
    const paper=guide?.paper,point=paper?.point;
    const why=point?title(paper.question_id)+' '+point.part+' · Last score '+point.score+'/'+point.max_marks+'. Practise one step before returning to the paper.':
      guide?.previous?.first_correct===false?'Try a new version without a hint this time.':
      today.reason==='初次练习'?'Try a new question. Hints and worked solutions are available.':
      today.reason==='小问巩固'?'Practise one key step before the exam question.':today.reason+'. Try a quick recall question.';
    return {kind:'quiz',topic:today.topic,chapter:guide?.chapter,reason:why,
      cta:today.completed||today.tries?'Continue':'Start'};
  }
  function choices(){
    const list=[],questions=path?.items.filter(q=>catalog?.has(q.question_id))||[];
    const group=(...kinds)=>list.push(...questions.filter(q=>kinds.includes(q.kind)));
    group('assigned','set');
    const retries=questions.filter(q=>q.kind==='retry');
    const continuing=today&&!today.finished&&(today.completed||today.tries);
    if(!continuing&&retries.length)list.push(retries.shift());
    group('spaced');
    if(today&&!today.finished)list.push(warmup());
    list.push(...retries);

    group('history','transfer','daily','chapter');

    if(!list.length&&catalog&&path)list.push({kind:'bank',topic:'Choose a question',reason:'Pick a topic from the question bank.',cta:'Browse papers'});
    return list;
  }
  let opening=0;
  async function start(item){
    if(!visible()||opening)return;
    opening++;
    const id=item.question_id;
    try{
      if(item.kind==='quiz')return await window.Daily.open();
      if(item.kind==='cards')return await window.Community.reviewDue(item.chapter);
      if(item.kind==='bank')return await navigation.openPractice();
      if(isAssignment(item))return await homework(item,'today');
      if(!catalog?.has(id)||waiting(id))return refresh();
      window.StudyMap.guide(item.topic,item,false,false,false,()=>go('today'),'Today');
      return await navigation.openPractice(null,id);
    }catch{inform('Could not open this activity. Please try again.');}
    finally{opening--;}
  }
  function workContext(item,from){
    item=workItems?.find(q=>q.question_id===item.question_id)||item;
    const key=from==='tasks'?'tasks':'today';
    const back=()=>{
      if(history.state?.csHomework===key&&location.hash==='#papers/'+item.question_id)history.back();
      else go(key);
    };
    const topic=item.focus_topic||item.topic||item.title||title(item.question_id);
    window.StudyMap.guide(topic,item,false,false,false,back,key==='tasks'?'Homework':'Today');
    const strip=el('sm-context');
    if(strip.dataset.question!==item.question_id||strip.hidden)return;
    const heading=strip.querySelector('span');
    if(!heading)return;
    heading.className='hw-heading';
    heading.toggleAttribute('data-receipt',history.state?.csAssigned===false);
    // Only a deliberate open from Homework puts feedback above the scan.
    // A mark arriving while the student is writing must not move the page.
    heading.toggleAttribute('data-review',history.state?.csAssigned===false);
    heading.replaceChildren();
    const meta=navigation.describe(catalog.get(item.question_id));
    add(heading,'small','',meta.label);
    add(heading,'strong','',item.focus_topic||item.title||item.topic||meta.topic);
    if(item.focus)add(heading,'span','',item.focus);
  }
  async function homework(item,from){
    if(leaving||el('navigator').inert)return;
    if(!opening){opening++;try{return await homeworkInner(item,from);}finally{opening--;}}
    return homeworkInner(item,from);
  }
  async function homeworkInner(item,from){
    const id=item.question_id;
    const latest=workItems?.find(q=>q.question_id===id);
    if(workUnavailable||workItems&&!latest||!catalog?.has(id))return window.Insights?.refresh();
    item=latest||item;
    const submitted=!!(item.attempted||item.awaiting);
    const csAssigned=submitted?false:required(item)?true:null;
    if(!location.hash.startsWith('#view=')){
      if(location.hash!=='#'+from)history.replaceState(history.state,'','#'+from);
      history.replaceState({...history.state,csWorkReturn:{from,id,offset:el('revision').scrollTop}},'');
      history.pushState({...history.state,csWorkReturn:null,csHomework:from,csAssigned,csAttempt:submitted?item.attempt_id:null,
        csLesson:null,csAnswers:null},'','#papers/'+id);
    }
    workContext(item,from);
    el('desk').scrollTop=el('history-section').scrollTop=0;
    if(submitted)return navigation.openAttempt(id,item.attempt_id);
    if(item.kind==='set')await window.PracticeSets.launch(id);
    else await navigation.openPractice(null,id);
  }
  function source(item){
    if(item.question_id)return title(item.question_id)+' · '+item.max_marks+' marks';
    return item.kind==='quiz'?(item.chapter?'Chapter '+item.chapter+' · ':'')+'Passed '+today.completed+' / 3':'';
  }
  function feedback(wrap,item){
    if(!item.attempt_id)return;
    button(wrap,'Feedback','sp-link',()=>navigation.openAttempt(item.question_id,item.attempt_id));
    if(item.discussion_count>0)button(wrap,'Class tips · '+item.discussion_count,'sp-link',
      ()=>window.Community.open({id:item.attempt_id,question_id:item.question_id}),'messages');
  }
  const activity=item=>item.verification==='verified'?'7-day review':item.verification==='building'?'Next-day check':names[item.kind];
  function row(parent,item){
    const tile=div(parent,'sp-tile'),b=button(tile,'','sp-step',()=>start(item));
    b.dataset.kind=item.kind;
    icon(div(b,'sp-token'),symbols[item.kind]);
    const center=div(b,'sp-center');
    add(center,'small','',activity(item)+(source(item)?'  ·  '+source(item):''));
    add(center,'strong','',label(item));
    add(center,'span','',item.focus||item.reason);
    icon(b,'chevron-right');
    if(item.attempt_id)feedback(div(tile,'sp-feedback'),item);
  }
  function heading(p,title){
    const head=div(p,'sp-head');add(head,'h2','',title);return head;
  }
  const lessonKey=()=>path?.lesson_chapter===2?'chapter2':'chapter1';
  const currentJourney=()=>path?.lesson_chapter===2?path.networks:path?.journey;
  // Aaron 2026-12-30: main card is the one current task, "Up next"
  // queue below it; no Daily goals panel relisting Daily three /
  // flashcard. Completed goals keep small Review / Another links.
  // Daily and the week summary arrive independently. Only keep confirmed
  // progress for this visit and server day. A failed read is not a reset.
  let confirmedGoals=null;
  function goalProgress(){
    const latest=Array.isArray(week?.days)?week.days.at(-1):null;
    const valid=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&
      Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
    const date=[latest?.day,today?.day,attendanceDay?.day,confirmedGoals?.date].filter(valid).sort().at(-1);
    const day=date&&latest?.day===date?latest:null;
    const round=date&&today?.day===date?today:null;
    const earlier=confirmedGoals?.date===date?confirmedGoals:null;
    const count=v=>Number.isInteger(v)&&v>=0&&v<=3?v:-1;
    const passed=Math.max(round?.finished===true?3:count(round?.completed),count(day?.daily),earlier?.passed??-1);
    const solved=passed===3;
    const tried=Number.isInteger(round?.tries)&&round.tries>0;
    const started=passed>0||count(day?.daily_attempted)>0||tried||!!earlier?.started;
    const cardKnown=Number.isSafeInteger(day?.cards)&&day.cards>=0;
    const rated=cardKnown&&day.cards>0||!!earlier?.rated;
    if(date)confirmedGoals={date,passed,started,rated};
    return {solved,started,passed,rated,cardKnown:cardKnown||rated,n:Number(solved)+Number(rated),
      chapter:path?.lesson_chapter===2?2:1};
  }
  function completedLinks(host,{solved,rated,chapter}){
    if(!solved&&!rated)return;
    const panel=add(host,'section','sp-done-links');
    panel.setAttribute('aria-label','Completed today');
    const link=(name,action,run)=>{
      const b=button(panel,action,'sp-goal-action sp-goal-link',async()=>{
        if(b.hasAttribute('aria-busy')||!visible())return;
        b.setAttribute('aria-busy','true');
        try{await run();}
        catch{inform('Could not open this activity. Please try again.');}
        finally{b.removeAttribute('aria-busy');}
      });
      b.setAttribute('aria-haspopup','dialog');
      b.setAttribute('aria-label',name+' · '+action);
      icon(b,'circle-check');
    };
    if(solved)link('Daily three','Review Daily three',()=>window.Daily.open());
    if(rated)link('One flashcard','Another flashcard',
      ()=>window.Community.dailyCard(chapter));
  }
  function progress(){
    const num=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
    const cleanDays=(Array.isArray(week?.days)?week.days:[])
      .filter(d=>{if(!d||typeof d!=='object'||typeof d.day!=='string'||
        !/^\d{4}-\d{2}-\d{2}$/.test(d.day))return false;
        const t=new Date(d.day+'T00:00:00Z');
        return !Number.isNaN(t.getTime())&&t.toISOString().slice(0,10)===d.day;})
      .map(d=>({...d,daily:num(d.daily),chapter:num(d.chapter),recall:num(d.recall),
        paper:num(d.paper),cards:num(d.cards),questions:num(d.questions),xp:num(d.xp)}));
    week={...week,days:cleanDays,week_xp:num(week?.week_xp),
      study_days:Number.isFinite(week?.study_days)?num(week.study_days):undefined};
    const box=add(side,'section','sp-box sp-week');
    button(heading(box,'Last 7 days'),'Progress','sp-link',()=>tab('progress'),'chevron-right');
    const line=div(box,'sp-line');
    const stat=(n,label)=>{
      const d=div(line,'');add(d,'strong','',n);add(d,'span','',label);
    };
    const studied=d=>d.questions||d.daily||d.cards||d.chapter||d.recall||d.paper;
    const studyDays=week.study_days??week.days.filter(studied).length;
    const short=week.days.reduce((n,d)=>n+d.daily+(d.chapter||0)+(d.recall||0)+(d.paper||0),0);
    stat(studyDays,'Study days');stat(short,'Exercises');stat(week.week_xp,'XP earned');
    const calendar=add(box,'details','sp-calendar');
    add(calendar,'summary','','Daily activity');
    calendar.open=!!selected&&selected!==week.days.at(-1)?.day;
    const days=div(calendar,'sp-days'),buttons=[],detail=div(calendar,'sp-detail');
    detail.setAttribute('aria-live','polite');
    function show(row){
      selected=row.day;
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(week.days[i].day===selected)));
      const date=selected===week.days.at(-1)?.day?'Today':dateText(selected);
      detail.replaceChildren();
      add(detail,'strong','',date+' · '+row.xp+' XP');
      const done=activityList(row);
      if(done.length||!hasDaily(row))add(detail,'span','',done.join(' · ')||'No activity yet');
      dailyRecap(detail,row);
    }
    for(const d of week.days){
      const b=button(days,'','sp-day'+(d.xp?' earned':studied(d)?' studied':''),()=>show(d));
      buttons.push(b);b.setAttribute('aria-label',d.day+(studied(d)?', studied':hasDaily(d)?', started Daily three':', no activity')+', '+d.xp+' XP');
      add(b,'span','','SMTWTFS'[new Date(d.day).getUTCDay()]);
      add(b,'strong','',Number(d.day.slice(-2)));
    }
    if(week.days.length)show(week.days.find(d=>d.day===selected)||week.days.at(-1));
    // Give the painter a numeric snapshot only. Never capture a student's screen,
    // attach identity metadata or pass the underlying records to the canvas.
    const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
    const sum=key=>week.days.reduce((n,d)=>n+count(d[key]),0);
    const totals=[count(week.week_xp),count(studyDays),sum('questions'),count(short),sum('cards')];
    const action=button(calendar,'Create progress card','sp-card-create',()=>{
      const dlg=add(calendar,'dialog','sp-card-dialog');
      dlg.setAttribute('aria-label','Progress card preview');
      const title=div(dlg,'sp-card-heading');
      add(title,'strong','','Progress card');
      button(title,'Close','sp-card-close',()=>dlg.close());
      dlg.onclose=()=>{dlg.remove();draw();
        (side.querySelector('.sp-card-create')||action).focus({preventScroll:true});};
      const canvas=add(dlg,'canvas','sp-card-preview');
      canvas.width=canvas.height=1080;
      canvas.setAttribute('role','img');
      const [xp,days,questions,rounds,cards]=totals;
      canvas.setAttribute('aria-label','Last 7 days: '+xp+' XP, '+days+' study days, '+
        questions+' marked questions, '+rounds+' drills and '+cards+' flashcards.');
      try{
        paintProgress(canvas,...totals);
        add(dlg,'p','','Created on your device. The image shows weekly totals only. Your name and marks stay private.');
        const save=add(dlg,'a','sp-card-download','Download PNG');
        save.download='cs-learning-week.png';
        save.href=canvas.toDataURL('image/png');
      }catch{
        canvas.remove();
        dlg.querySelector('a')?.remove();
        add(dlg,'p','','Please use a browser with Canvas support.').setAttribute('role','alert');
      }
      dlg.showModal();
    },'photo');
    action.setAttribute('aria-haspopup','dialog');
  }
  function paintProgress(canvas,xp,days,questions,rounds,cards){
    const c=canvas.getContext('2d');
    const ink='#10493f',cream='#fffbeb',gold='#ffce60';
    function text(s,x,y,size,color,align='left',weight=700,width=940){
      c.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei",sans-serif';
      c.textAlign=align;c.fillStyle=color;c.fillText(s,x,y,width);
    }
    function shape(path,fill){
      c.fillStyle=fill;c.fill(new Path2D(path));
    }
    function disc(x,y,r,fill){
      c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
    }
    function line(path,color,width){
      c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(path));
    }
    const sky=c.createLinearGradient(0,0,0,690);
    sky.addColorStop(0,'#c3efe6');sky.addColorStop(.8,'#fff4cd');
    c.fillStyle=sky;c.fillRect(0,0,1080,1080);
    disc(888,254,133,'#fff8cf99');disc(888,254,103,'#ffe2a4');disc(888,254,81,'#ffbd5b');
    shape('M522 198 Q524 171 559 174 C576 115 664 132 659 177 Q697 174 701 198 Z',cream);
    shape('M927 294 Q930 274 954 273 C966 231 1037 222 1046 270 Q1072 262 1080 281 V294 Z',cream);
    // Layered ridgelines, a switchback trail and the flag are drawn locally.
    shape('M0 565 Q164 479 302 512 L544 354 Q568 342 601 374 L809 544 L1080 398 V780 H0 Z','#9cd6c5');
    shape('M0 551 Q136 458 268 531 L448 596 L763 334 Q791 310 820 345 L1080 580 V870 H0 Z','#42a18e');
    shape('M683 401 L763 334 Q791 310 820 345 L889 407 L817 381 L789 402 L757 375 Z',cream);
    line('M788 322 V177',ink,9);
    shape('M790 177 Q822 162 845 178 L903 194 L861 212 L895 249 Q851 250 828 237 Q809 228 790 238 Z','#ed7549');
    disc(788,171,8,ink);
    shape('M0 520 C175 501 228 654 461 596 S775 472 1080 578 V928 H0 Z','#148071');
    shape('M423 764 C482 660 795 685 779 626 C768 593 578 587 653 518 L682 494 Q663 544 757 560 C999 600 975 668 722 767 Z','#fff1ad');
    function pine(x,y,scale,color){
      c.save();c.translate(x,y);c.scale(scale,scale);
      shape('M-7 0 V-30 H-65 L-35 -80 H-53 L-24 -130 H-40 L0 -216 L40 -130 H24 L53 -80 H35 L65 -30 H7 V0 Z',color);
      c.restore();
    }
    pine(77,732,1.18,'#17685a');pine(215,742,.78,'#175c50');pine(957,725,1.12,'#146153');
    pine(323,716,.55,'#146153');pine(1052,761,1.52,ink);
    shape('M0 655 Q177 612 400 694 Q569 763 826 706 Q966 661 1080 678 V1080 H0 Z',ink);
    disc(103,95,39,ink);
    line('M91 83 L79 95 L91 107 M115 83 L127 95 L115 107 M108 77 L98 113',cream,5);
    text('CS LEARNING',162,108,36,ink);
    text('Last 7 days',1010,108,38,ink,'right');
    text('Days studied',70,234,60,ink);
    const value=String(days);
    text(value,62,380,152,ink,'left',800,328);
    text(days===1?' day':' days',82+Math.min(c.measureText(value).width,328),376,57,'#13755f');
    text('Earned '+xp+' XP',72,459,36,ink,'left',600);
    line('M367 822 V987 M713 822 V987','#428173',3);
    [[questions,'Marked questions'],[rounds,'Practice'],[cards,'Flashcards']].forEach(([n,label],i)=>{
      const x=194+i*346;
      text(String(n),x,902,106,gold,'center',750,282);
      text(label,x,981,40,cream,'center',600);
    });
  }
  function extra(){
    if(path?.review?.mapped){
      const info=path.review;
      if(info.progress?.total){
        const stats=info.progress;
        const jump=button(side,'','sp-box sp-share gp-jump',()=>tab('progress'));
        icon(div(jump,'sp-token'),'sparkles');
        const caption=div(jump,'sp-center');
        add(caption,'strong','','Progress');
        add(caption,'span','',stats.ready?stats.ready+' skills ready to check':stats.verified+stats.retained?'Passed: '+(stats.verified+stats.retained)+' · 7-day review: '+stats.retained+'':'View '+stats.total+' skills');
        icon(jump,'chevron-right');
      }
      const b=button(side,'','sp-box sp-share sm-jump',()=>tab('map'));
      icon(div(b,'sp-token'),'flag');
      const s=div(b,'sp-center');
      add(s,'strong','','Topic map');
      add(s,'span','',info.due?info.due+' topics due':realDay(info.next_on)?'Next review '+info.next_on.slice(5):'Explore '+info.topic_count+' topics');
      icon(b,'chevron-right');
      if(info.weak_parts||info.improved_parts){
        const jump=button(side,'','sp-box sp-share pm-jump',window.StudyMap.parts);
        icon(div(jump,'sp-token'),'flag');
        const caption=div(jump,'sp-center');
        add(caption,'strong','','Exam review');
        add(caption,'span','',info.weak_parts+' to practise · '+info.improved_parts+' improved');
        icon(jump,'chevron-right');
      }
    }
    if(path?.evidence.length){
      const box=div(side,'sp-box sp-evidence');
      heading(box,'Recent progress');
      for(const a of path.evidence){
        const b=button(box,'','sp-proof',()=>navigation.openAttempt(a.question_id,a.attempt_id));
        add(b,'span','',title(a.question_id));
        add(b,'strong','',a.previous+' → '+a.score+' / '+a.max_marks);icon(b,'chevron-right');
      }
      const latest=path.evidence[0];
      const invite=div(box,'sp-invite');
      add(invite,'span','',title(latest.question_id)+' What did you fix this time?');
      window.Community.improved(invite,latest);
    }
    const b=button(side,'','sp-box sp-share',()=>window.Community.open());
    icon(div(b,'sp-token'),'messages');
    const s=div(b,'sp-center');
    add(s,'strong','','Community');
    add(s,'span','','See what your classmates have shared.');
    icon(b,'chevron-right');
  }
  function homeworkCard(host,assigned,pending){
    const box=add(host,'section','sp-homework');
    const header=div(box,'sp-work-head');
    icon(header,'clipboard-check');
    add(header,'h2','','Homework');
    const total=assigned.length+Number(!!quickTask);
    const item=nextAssignment(assigned);
    if(total)add(header,'span','sp-count',total);
    const updates=freshMarks();
    if(tasks){
      const hasUpdate=!!(updates.length&&total);
      const latest=hasUpdate&&updates[0];
      const all=button(header,hasUpdate?'New feedback':'View all','sp-link',
        ()=>latest?homework(latest,'today'):tab('tasks'),'chevron-right');
      all.setAttribute('aria-label',latest?'Read feedback for '+title(latest.question_id):'View all homework');
      if(latest){
        all.dataset.question=latest.question_id;
        all.disabled=!catalog?.has(latest.question_id);
        all.classList.add('sp-new-marks');
      }
    }
    if(workUnavailable&&tasks){
      add(box,'p','','Could not refresh homework.');
      button(box,'Retry','sp-link',()=>window.Insights.refresh(),'refresh');
    }else if(item){
      const context=path?.items.find(q=>q.question_id===item.question_id&&isAssignment(q));
      const name=item.focus_topic||item.topic||context?.topic||(!item.title&&catalog?.has(item.question_id)?
        navigation.describe(catalog.get(item.question_id)).topic:null);
      add(box,'strong','sp-work-title',name?label({topic:name}):item.title||'Teacher follow-up');
      add(box,'p','',source(item));
      const started=workItems?.some(q=>q.kind==='set'&&required(q)&&q.attempted);
      const text=item.kind==='set'?(started?'Continue set':'Start set'):'Start homework';
      const go=button(box,text,'sp-primary',()=>start(item),'arrow-right');
      go.dataset.question=item.question_id;
      if(!catalog?.has(item.question_id)){
        go.disabled=true;go.textContent=catalog?'Question unavailable':'Loading question…';
      }else window.Insights?.draftAction(go,item.question_id,'Continue homework');
    }else if(quickTask)window.QuickCheck.entry(box,quickTask);
    else if(updates.length){
      const item=updates[0];
      add(box,'strong','sp-work-title',updates.length===1?'New teacher feedback':markCount(updates.length));
      const topic=item.focus_topic||item.title||item.topic||
        (catalog?.has(item.question_id)&&navigation.describe(catalog.get(item.question_id)).topic);
      add(box,'p','',[topic,title(item.question_id)].filter(Boolean).join(' · '));
      const review=button(box,'Read feedback','sp-quiet-action sp-read-feedback',
        ()=>homework(item,'today'),'arrow-right');
      review.dataset.question=item.question_id;
      review.disabled=!catalog?.has(item.question_id);
    }else if(pending.length){
      add(box,'p','',pending.length===1?'Submitted · Awaiting marks':pending.length+' submitted · Awaiting marks');
      const item=pending[0];
      const answer=button(box,'View submission · '+title(item.question_id),'sp-link',()=>homework({...item,awaiting:true},'today'),'chevron-right');
      answer.dataset.question=item.question_id;
      answer.disabled=!catalog?.has(item.question_id);
    }else if(rich?!workItems:!path||status){
      add(box,'p','',status?'Open Homework to check your tasks.':'Checking assignments…');
    }else add(box,'p','','No homework due.');
  }
  const mapButton=(host,cls,caption,act)=>button(host,caption,cls,act);
  async function openNotes(node){
    if(!window.TopicNotes||!masteryHost)return;
    const epoch=++masteryEpoch;masteryNotes=true;
    masteryHost.replaceChildren();
    add(masteryHost,'p','mm-summary','Loading notes…');
    try{
      const data=await api('/v1/notes/'+node.chapter);
      if(epoch!==masteryEpoch)return;
      masteryHost.replaceChildren();
      const asTopics=node.chapter<=12?(masteryModel?.nodes||[node]).filter(n=>n.chapter===node.chapter)
        .map(n=>({id:n.name,label:window.CardStudio.label(n.name),state:window.MasteryMap.displayOf(n.state).label})):undefined;
      window.TopicNotes.render(masteryHost,data,{add,api,syllabus:node.name.split(' ')[0],
        topics:asTopics,initialTopic:node.name,
        button:(host,label,cls,fn)=>mapButton(host,cls,label,fn),
        stateLabel:node.historyUnavailable?'Unavailable':window.MasteryMap.displayOf(node.state).label,
        onBack:()=>{masteryPromise=null;masteryAt=0;loadMastery(true)?.then(()=>{if(document.activeElement===document.body)masteryHost?.querySelector('button,summary,[tabindex]')?.focus({preventScroll:true});});},
        // AS practice returns to the Today focus for this topic; A2
        // opens the Past papers filter preselected to the section
        // currently being read (falling back to the plain link).
        onPractice:(section,topic)=>node.chapter<=12?returnToFocus(topic):
          window.PaperFilter?window.PaperFilter.show(node.chapter,section?.syllabus):
          document.getElementById('paper-filter-link')?.click()});
      // Keyboard users activated a topic control that no longer exists;
      // land focus on the notes back button instead of the body.
      if(document.activeElement===document.body)
        masteryHost.querySelector('.tn-back')?.focus({preventScroll:true});
    }catch{
      if(epoch!==masteryEpoch)return;
      masteryHost.replaceChildren();
      add(masteryHost,'p','mm-summary','Notes are not available for this chapter yet.');
      button(masteryHost,'‹ Mastery map','sp-link',
        ()=>{masteryPromise=null;masteryAt=0;loadMastery(true);});
    }
  }
  function loadMastery(claim=false){
    if(!window.MasteryMap)return null;
    if(masteryPromise&&Date.now()-masteryAt<60000)return masteryPromise;
    // Only an explicit claim (mount / Back from notes) may take over
    // the host; a background thumbnail refresh must not replace notes
    // the student is reading when its fetch lands.
    const epoch=claim?++masteryEpoch:masteryEpoch;
    if(claim)masteryNotes=false;
    masteryAt=Date.now();
    masteryPromise=Promise.all([api('/v1/transfer?activity=true'),links().catch(()=>null),
      api('/v1/attempts/overview').catch(()=>null)]).then(([data,registry,attempts])=>{
      masteryModel=window.MasteryMap.buildSchool(data,window.PAPER_FILTER,registry,attempts);
      if(masteryHost&&epoch===masteryEpoch&&!masteryNotes){
        if(!masteryHost.isConnected)panes.map.prepend(masteryHost);
        masteryHost.replaceChildren();
        window.MasteryMap.render(masteryHost,masteryModel,{add,button:mapButton,
          // Drilldown: every chapter has notes (full import Ch1-20);
          // the notes page carries the practice entry.
          onPickTopic:(node,probe)=>{
            if(probe)return node.chapter>=1&&node.chapter<=20;
            return openNotes(node);}});
      }
      return masteryModel;
    }).catch(()=>{masteryPromise=null;return null;});
    return masteryPromise;
  }
  function draw(){
    if(active==='records')return renderRecent();
    if(!panel||active!=='today'||leaving)return;
    // The progress-card dialog lives inside side; a background redraw
    // would remove the open preview. Defer until it closes (signature
    // is left stale so the next draw still repaints).
    if(side?.querySelector('dialog[open]'))return;
    const sig=JSON.stringify([!!catalog,path,today,week,attendanceDay?.day,status,showMore,focusTopic,window.CardStudio.all().length]);
    if(sig===signature)return;
    signature=sig;
    try{drawBody();}catch(e){signature='';throw e;}
  }
  function drawBody(){
    if(openedDay)dayDetail();
    const focused=view.contains(document.activeElement)?document.activeElement:null;

    const previousTask=queue.querySelector('.tt-card');
    queue.replaceChildren();side.replaceChildren();
    view.querySelector('.sp-main > .sp-self')?.remove();
    if(status){
      const bar=div(queue,'sp-issue');bar.setAttribute('role','status');
      add(bar,'span','',status+' unavailable');
      button(bar,'Retry','sp-link',()=>refresh(),'refresh');
    }
    if(!path&&!status&&!quickTask&&!workItems?.length&&!workUnavailable){
      add(queue,'div','sp-box sp-loading','Preparing your practice…').setAttribute('role','status');
      return;
    }
    if(path?.timed){
      const resume=button(queue,'','sp-resume-timed',()=>window.TimedPaper.open());
      icon(resume,'clock');add(resume,'strong','','Resume timed practice');
      add(resume,'span','',path.timed.title);icon(resume,'chevron-right');
    }
    const candidates=choices();
    const journey=currentJourney();
    const review=path?.next_review;
    const primary=div(queue,'sp-priorities');
    const gp=goalProgress();
    const {assigned,pending}=homeworkItems();
    const hasWork=!!quickTask||!!assigned.length;
    primary.dataset.work=String(hasWork);
    const others=candidates.filter(q=>!['quiz','assigned','set'].includes(q.kind)&&
      !workItems?.some(w=>required(w)&&w.score==null&&w.question_id===q.question_id));
    // Main card = one current task; "Up next" queue below it, never
    // repeating it (docs/TODAY-TASK.md). No Daily goals panel.
    let todayPrimary=null;
    if(window.TodayTask){
      const host=div(queue,'sp-main-task');primary.before(host);
      const list=[];
      const hw=nextAssignment(assigned);
      if(hw)list.push({kind:'homework',id:hw.question_id,
        title:label({topic:hw.focus_topic||hw.topic||hw.title||'Homework'}),
        reason:source(hw)||undefined,open:()=>start(hw)});
      const fb=freshMarks()[0];
      if(fb)list.push({kind:'followup',id:fb.question_id,
        title:'Fix '+(fb.focus_topic||fb.title||title(fb.question_id)),
        open:()=>homework(fb,'today')});
      for(const q of others.filter(q=>['retry','spaced','transfer'].includes(q.kind)))
        // Parity with the guest surface: a due check with lag_days>=1
        // omits its reason so TodayTask shows the shared delayed-check
        // copy ("Independent check this week …") instead of the raw
        // queue reason. Same-day retries keep their specific reason.
        list.push({kind:'verification',id:q.question_id,title:label(q),
          lagDays:Number.isInteger(q.lag_days)?q.lag_days:undefined,
          reason:q.lag_days>=1?undefined:q.focus||q.reason||undefined,
          open:()=>start(q)});
      if(!gp.solved)list.push({kind:'daily',id:'daily',title:'Daily three',
        cta:gp.started?'Continue Daily three':gp.passed<0?'Open Daily three':undefined,
        reason:gp.passed<0?'Open to check your progress.':gp.started?
          'Step '+(gp.passed+1)+' of 3 · Pick up where you left off.':'Today’s three short questions.',
        open:()=>window.Daily.open()});
      if(!gp.rated)list.push({kind:'cards',id:'goal-card',title:'One flashcard',
        cta:'Review one card',reason:gp.cardKnown?'Flip and rate yourself.':'Card progress unavailable. Practise if you like.',
        open:()=>window.Community.dailyCard(gp.chapter)});
      const dueCards=path?.focus?.cards?.due||0;
      if(dueCards&&gp.rated)list.push({kind:'cards',id:'cards',title:dueCards+' flashcards due',
        open:()=>window.Community.reviewDue(path?.lesson_chapter===2?2:1)});
      const done=!list.length&&gp.solved;
      todayPrimary=window.TodayTask.plan({candidates:list,
        context:{progress:'Today’s goals '+(gp.passed>=0&&gp.cardKnown?gp.n+' / 2':'· Progress pending'),
          allDone:done,isNew:!path&&!today,
          nextVerify:path?.focus?.next_on?label({topic:path.focus.topic}):null}});
      window.TodayTask.render(host,todayPrimary,item=>item.open?.());
    }
    completedLinks(primary,gp);
    if(window.MasteryMap){
      const thumbHost=div(primary,'sp-mastery-thumb');
      loadMastery()?.then(model=>{
        if(model&&thumbHost.isConnected&&!thumbHost.childElementCount)
          window.MasteryMap.thumbnail(thumbHost,model,{add,button:mapButton,onOpen:()=>go('map')});
      });
    }
    homeworkCard(primary,assigned,pending);
    // Opening practice is always a student decision. Keep the current task
    // and both chapter paths reachable without expanding a second menu.
    // The check-in strip stays mounted when the plan or homework changes.
    const more=add(attendance.parentElement,'details','sp-more sp-self');
    const summary=add(more,'summary','');
    icon(summary,'book-2');
    const titleBox=add(summary,'span','sp-self-title');
    add(titleBox,'strong','','Self-study');
    add(titleBox,'small','',review?.kind==='paper'?review.pending+(review.pending===1?' paper correction waiting':' paper corrections waiting'):review?.warmup?
      'Quick review available':'Chapters 1 & 2 · Papers · Mistakes');
    icon(summary,'chevron-down');
    more.open=practiceOpen||backToFocus;
    more.ontoggle=()=>{if(more.isConnected)practiceOpen=more.open;};
    const expanded=div(more,'sp-expanded');
    if(review&&journey){
      window.LessonPath.hero(expanded,journey,unit=>tab(lessonKey(),unit),()=>tab(lessonKey()),review,(item,b)=>{
        if(item.kind==='paper')window.PaperDrill.open(item.unit,b,true,item.chapter||1);
        else if(item.warmup)tab('recall',{warmup:true,day:item.warmup.day});
        else tab('recall',{topic:item.topic,skill:item.skill});
      },path.lesson_chapter);
    }
    const paths=div(expanded,'sp-chapter-choices');
    for(const chapter of [1,2]){
      if(!panes['chapter'+chapter])continue;
      const j=chapter===1?path?.journey:path?.networks;
      const b=button(paths,'','sp-path-choice',()=>tab('chapter'+chapter));
      const img=add(b,'img','');img.alt='';img.src=chapter===1?'/ui/chapter-flag.svg':'/ui/signal-hill.svg';
      const copy=add(b,'span','');
      const journeyTotal=j?(Array.isArray(j.progress)?j.progress:[]).slice(0,chapter===2?10:7)
        .reduce((a,b,i)=>{
          const cap=chapter===2?(i===9?9:3):(i===6?6:4);
          return a+(Number.isFinite(b)?Math.min(cap,Math.max(0,b)):0);
        },0):0;
      add(copy,'small','','Chapter '+chapter+(j?' · '+journeyTotal+' / '+(chapter===1?30:36):''));
      add(copy,'strong','',chapter===1?'Information representation':'Communication');
      icon(b,'chevron-right');
    }
    const shortcuts=div(expanded,'sp-quick');
    const ch=path?.lesson_chapter===2&&path.network_drills?.total?2:1;
    window.PaperDrill.entry(shortcuts,0,ch);
    window.Recall.entry(shortcuts);
    if(networkPapers&&path?.lesson_chapter===2){
      const all=button(expanded,'All '+networkPapers+' Chapter 2 questions','pd-entry',()=>navigation.openPractice(2));
      icon(all,'chevron-right');
    }
    if(path?.focus){
      window.TodayFocus.render(expanded,path.focus,focusOn,returnToFocus,!!focusTopic);
      if(backToFocus&&path.focus.topic===focusTopic&&visible()){
        backToFocus=false;
        requestAnimationFrame(()=>{
          const box=more.querySelector('.tf-panel');
          if(box&&visible()&&active==='today')box.scrollIntoView({block:'nearest'});
        });
      }
    }
    const waitingSelf=path?.waiting.filter(q=>!isAssignment(q)&&
      !workItems?.some(w=>required(w)&&w.score==null&&w.question_id===q.question_id))||[];
    if(waitingSelf.length){
      const wait=div(expanded,'sp-box sp-wait');
      heading(wait,'Submitted · Awaiting marks');
      for(const q of waitingSelf){
        const b=button(wait,'','sp-pending',()=>navigation.openAttempt(q.question_id,q.attempt_id));
        icon(b,'clock');const c=div(b,'sp-center');add(c,'strong','',title(q.question_id));add(c,'span','',q.reason);
        icon(b,'chevron-right');
      }
    }
    if(others.length){
      const box=div(expanded,'sp-box sp-next');
      const head=heading(box,'Up next');
      if(others.length>3){
        const b=button(head,showMore?'Show less':'Show all '+others.length+'','sp-link',()=>{
          showMore=!showMore;draw();view.querySelector('.sp-next .sp-link')?.focus({preventScroll:true});
        },'chevron-down');
        b.setAttribute('aria-expanded',String(showMore));
      }
      for(const item of others.slice(0,showMore?undefined:3))row(box,item);
    }
    if(!expanded.childElementCount)more.hidden=true;
    const records=add(side,'details','sp-more sp-connections');
    add(records,'summary','','Activity & progress');
    records.open=recordOpen;
    records.ontoggle=()=>{if(records.isConnected)recordOpen=records.open;};
    const previousSide=side;
    side=div(records,'sp-expanded');
    if(week)progress();
    if(path?.focus)window.ClassRelay.entry(side);
    extra();
    side=previousSide;
    const currentTask=queue.querySelector('.tt-card');
    if(previousTask&&currentTask)window.TodayTask.restoreQueue(currentTask,previousTask,focused);
    if(focused&&previousTask?.contains(focused))return;
    if(focused?.matches('.tf-select')){
      view.querySelector('.tf-select')?.focus({preventScroll:true});
    }else if(focused?.matches('.sp-self>summary,.sp-connections>summary')){
      view.querySelector(focused.closest('.sp-self')?'.sp-self>summary':'.sp-connections>summary')?.focus({preventScroll:true});
    }else if(focused){
      const same=[...view.querySelectorAll('button')].find(b=>b.className===focused.className&&
        b.dataset.question===focused.dataset.question&&
        b.getAttribute('aria-label')===focused.getAttribute('aria-label')&&b.textContent===focused.textContent&&
        b.closest('article,.sp-tile')?.textContent===focused.closest('article,.sp-tile')?.textContent);
      same?.focus({preventScroll:true});
    }
  }
  return {mount,activate,tab,go,navigate,restoreWork,remember,homework,homeworkUnavailable,workContext,lessonKey,checkin,registerLibrary,ready,daily,assigned,changed,clubChanged,links,waiting,refresh,
    topicName:topic=>window.CSEnglish.text(Object.hasOwn(topics,topic)?topics[topic]:topic)};
})();
