'use strict';
// Journal entries come from signed-in practice records. Never fetch a fresh
// challenge to fill gaps in an old day or infer the answer from a skill.
window.DailyHistory=(()=>{
  const endpoint='/v1/daily-path/history';
  const english=value=>window.CSEnglish?.text?.(value)??value;
  const topic=t=>window.StudyPlan.topicName(t);
  const date=(day,options={day:'numeric',month:'short'})=>{
    const parsed=typeof day==='string'?new Date(day+'T00:00:00Z'):new Date(NaN);
    return Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==day?'—':parsed.toLocaleDateString('en-GB',{...options,timeZone:'UTC'});
  };
  const count=v=>Number.isFinite(v)?Math.min(3,Math.max(0,Math.trunc(v))):0;
  const add=(host,tag,cls='',text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=english(text);
    host.append(n);return n;
  };
  function icon(host,key){
    const n=add(host,'i','ti ti-'+key);
    n.setAttribute('aria-hidden','true');return n;
  }
  function button(host,cls,text,action){
    const b=add(host,'button',cls,text);
    b.type='button';b.onclick=action;return b;
  }
  function reviewText(r,today){
    const last=r.last_on?(r.last_correct?'Reviewed ':'Missed on ')+date(r.last_on):'Not reviewed yet';
    if(r.status==='kept')return 'Three reviews passed';
    if(!r.due_on)return last;
    if(r.due_on<today)return last+' · Due since '+date(r.due_on);
    if(r.due_on===today)return last+' · Due today';
    const tomorrow=Date.parse(r.due_on)-Date.parse(today)===86400000;
    return last+' · Due '+(tomorrow?'tomorrow':date(r.due_on));
  }
  let current;
  function reset(){current?.dismiss(false);}
  function open(day){
    if(role!=='student'||leaving)return;
    if(current)return current.load(day);
    const trigger=document.activeElement;
    const dialog=add(document.body,'dialog','dh-dialog');
    dialog.setAttribute('aria-labelledby','dh-title');
    const head=add(dialog,'header','dh-head');
    const art=add(head,'img','dh-art');
    art.src='/ui/recall-book.svg';art.alt='';
    const copy=add(head,'div');
    add(copy,'h2','','Daily three history').id='dh-title';
    add(copy,'p','','Private · Last 28 days');
    const close=button(head,'dh-close','',()=>dismiss());
    close.setAttribute('aria-label','Close history');icon(close,'x');
    const dates=add(dialog,'nav','dh-dates');
    dates.setAttribute('aria-label','Practice dates');
    const body=add(dialog,'div','dh-body');
    body.tabIndex=0;body.setAttribute('aria-label','Daily three entries');
    const foot=add(dialog,'div','dh-foot');
    let request=0,observer;
    const view=current={dismiss,load};
    const live=id=>current===view&&id===request&&dialog.open&&role==='student'&&!leaving;
    function dismiss(restore=true,destination=''){
      if(current!==view)return;
      current=null;request++;
      observer?.disconnect();
      dialog.close();dialog.remove();
      if(!restore||leaving)return;
      if(location.hash==='#daily-history'){
        history.replaceState(history.state,'',location.pathname+location.search+destination);
      }
      if(!destination&&trigger?.isConnected)trigger.focus({preventScroll:true});
    }
    function continueDaily(){
      if(!live(request))return;
      dismiss(true,'#daily');window.Daily.open();
    }
    function showBook(r){
      if(!live(request))return;
      dismiss(true,'#recall');
      if(el('revision').hidden)window.StudyPlan.go('today');
      window.StudyPlan.tab('recall',{fromDaily:true,topic:r.topic,skill:r.skill,extra:false});
    }
    function dayStrip(data){
      const focused=dates.contains(document.activeElement);
      observer?.disconnect();dates.replaceChildren();
      const days=(Array.isArray(data.days)?data.days:[]).filter(d=>d&&typeof d==='object'&&d.attempted>0);
      if(!days.length)return;
      const step=dir=>list.scrollBy({left:dir*list.clientWidth});
      const prev=button(dates,'dh-scroll','',()=>step(-1));
      icon(prev,'chevron-left');prev.setAttribute('aria-label','More recent days');
      const list=add(dates,'div','dh-day-list');
      const next=button(dates,'dh-scroll','',()=>step(1));
      icon(next,'chevron-right');next.setAttribute('aria-label','Earlier days');
      for(const d of days){
        const b=button(list,'dh-day','',()=>load(d.day));
        b.dataset.day=d.day;
        b.tabIndex=-1;
        b.setAttribute('aria-label',date(d.day,{weekday:'long',day:'numeric',month:'long'})+
          ', '+count(d.completed)+' of 3 passed');
        b.setAttribute('aria-pressed',String(d.day===data.selected));
        add(b,'small','',d.day===data.today?'Today':date(d.day,{weekday:'short'}));
        add(b,'strong','',date(d.day));
      }
      function bounds(){
        const stranded=[prev,next].includes(document.activeElement)?document.activeElement:null;
        prev.disabled=list.scrollLeft<=1;
        next.disabled=list.scrollWidth-list.clientWidth-list.scrollLeft<=1;
        if(stranded&&stranded.disabled&&(document.activeElement===document.body||document.activeElement===stranded)){
          const landing=[stranded===prev?next:prev,list.querySelector('[aria-pressed=true]')].find(n=>n&&!n.disabled);
          landing?.focus({preventScroll:true});
        }
      }
      list.onscroll=bounds;
      observer=new ResizeObserver(bounds);observer.observe(list);
      list.onkeydown=e=>{
        if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
        e.preventDefault();
        const n=e.key==='ArrowLeft'?e.target.previousElementSibling:e.target.nextElementSibling;
        if(n){e.target.tabIndex=-1;n.tabIndex=0;n.focus();}
      };
      const selected=list.querySelector('[aria-pressed=true]')||list.firstElementChild;
      selected.tabIndex=0;
      if(focused)selected.focus({preventScroll:true});
      list.scrollLeft=selected.offsetLeft-(list.clientWidth-selected.offsetWidth)/2;
      bounds();
    }
    function version(host,item,today,linked){
      const article=add(host,'article','dh-version');
      const round=Number.isFinite(item.round)&&item.round>0?Math.trunc(item.round):1;
      const attempts=Number.isFinite(item.attempts)&&item.attempts>0?Math.trunc(item.attempts):1;
      article.dataset.round=round;
      const label=add(article,'div','dh-skill');
      const skill=item.label===item.topic?topic(item.topic):item.label;
      if(round>1||item.status==='replaced')add(label,'span','','Version '+round);
      if(skill!==topic(item.topic))add(label,'strong','',skill);
      if(item.status==='replaced')add(label,'small','','Replaced after '+attempts+' tries');
      else if(attempts>1)add(label,'small','','Corrected on retry');
      else if(item.status==='passed'&&round>1)add(label,'small','','Correct');
      const stem=typeof item.stem==='string'?item.stem:typeof item.prompt==='string'?item.prompt:'';
      add(article,'p','dh-prompt'+(stem.includes('\n')?' dh-code':''),stem);
      if(item.stem&&Array.isArray(item.options)&&item.options.length){
        const options=add(article,'ol','dh-options');
        for(const choice of item.options)if(typeof choice==='string')add(options,'li','',choice);
      }
      // A past version can match an open teacher question. Apply the release
      // decision to the entire solution, including reminders and review links.
      if(item.locked||item.status==='open'||!item.worked){
        add(article,'p','dh-locked',item.status==='open'?'Try this question again in today’s challenge.':
          item.locked?'The solution is hidden while this question is still in use.':'No solution available.');
        return;
      }
      const work=add(article,'div','dh-work');
      add(work,'strong','','Worked solution');
      add(work,'p','',typeof item.worked==='string'?item.worked:'');
      window.MistakeGuide?.recap(article,item.reminder);
      const r=item.review;
      const key=JSON.stringify([item.topic,item.skill]);
      if(r&&r.topic===item.topic&&r.skill===item.skill&&!linked.has(key)){
        linked.add(key);
        const link=button(article,'dh-review','',()=>showBook(r));
        icon(link,'book-2');
        const copy=add(link,'span');
        const related=item.status==='passed'&&attempts===1;
        const schedule=reviewText(r,today);
        add(copy,'strong','',related?'Related review':'Mistakes');
        add(copy,'small','',schedule);
        link.setAttribute('aria-label',(related?'Related review · ':'')+'Open Mistakes · '+skill+' · '+schedule);
        icon(link,'chevron-right');
      }else if(item.review_unavailable)add(article,'p','dh-locked','Review schedule unavailable.');
    }
    function group(data,step,items,id){
      const last=items.at(-1);
      const passed=last.status==='passed';
      const state=passed?((!Number.isFinite(last.round)||last.round===1)&&(!Number.isFinite(last.attempts)||last.attempts===1)?'First try':'Corrected'):
        data.selected===data.today?'In progress':'Unfinished';
      const panel=add(body,'details','dh-step');
      panel.name='daily-history-step';
      const summary=add(panel,'summary');
      add(summary,'span','dh-number',step+1);
      add(summary,'strong','',topic(last.topic));
      add(summary,'small',passed?'dh-pass':'dh-pending',state);
      icon(summary,'chevron-down');
      const more=add(panel,'div','dh-more');
      const versions=add(panel,'div','dh-versions');
      const seen=new Set(items.map(i=>i.round)),linked=new Set();
      for(const item of items)version(versions,item,data.today,linked);
      function page(info){
        more.replaceChildren();
        if(!info)return;
        const before=info.before_round;
        const buttonText='Earlier versions · '+(Number.isFinite(info.remaining)?Math.max(0,Math.trunc(info.remaining)):0);
        const earlier=button(more,'dh-earlier',buttonText,async()=>{
          if(!live(id)||earlier.disabled)return;
          earlier.disabled=true;earlier.textContent='Loading…';
          try{
            const params=new URLSearchParams({day:data.selected,step,before_round:before});
            const result=await api(endpoint+'?'+params);
            if(!live(id))return;
            if(!result||typeof result!=='object'||result.selected!==data.selected||result.today!==data.today)return load(data.selected);
            const older=(Array.isArray(result?.items)?result.items:[]).filter(i=>i&&typeof i==='object'&&i.step_index===step&&i.round<before&&!seen.has(i.round));
            if(!older.length)return load(data.selected);
            const fragment=document.createDocumentFragment();
            for(const item of older){version(fragment,item,data.today,linked);seen.add(item.round);}
            versions.prepend(fragment);
            page((Array.isArray(result.earlier)?result.earlier:[]).find(p=>p&&p.step_index===step));
            const first=versions.firstElementChild;
            first.tabIndex=-1;first.focus({preventScroll:true});first.scrollIntoView({block:'nearest'});
          }catch(e){
            if(!live(id))return;
            if(e.status===401||e.status===403)return dismiss();
            earlier.textContent='Retry earlier versions';earlier.disabled=false;
            if(document.activeElement===document.body)earlier.focus({preventScroll:true});
          }
        });
      }
      page((Array.isArray(data.earlier)?data.earlier:[]).find(p=>p&&p.step_index===step));
      return panel;
    }
    function render(raw,id){
      const data=raw&&typeof raw==='object'?raw:{};
      data.days=(Array.isArray(data.days)?data.days:[]).filter(d=>d&&typeof d==='object');
      data.items=(Array.isArray(data.items)?data.items:[]).filter(i=>i&&typeof i==='object');
      dayStrip(data);
      body.replaceChildren();
      const day=data.days.find(d=>d.day===data.selected);
      if(!day||day.attempted===0){
        add(body,'p','dh-empty',data.days.length?'No answers on this date. Choose a practice day above.':
          'Your daily questions will appear here after your first answer.');
        if(!data.days.length)button(foot,'dh-main','Start daily three',continueDaily);
        return;
      }
      const bar=add(body,'div','dh-count');
      bar.setAttribute('role','status');
      add(bar,'strong','',date(day.day,{weekday:'short',day:'numeric',month:'long'}));
      add(bar,'span','',count(day.completed)+' of 3 passed');
      if(!data.items.length){
        add(body,'p','dh-empty','The questions from this day are no longer available. Your progress is saved.');
        return;
      }
      const groups=new Map();
      for(const item of data.items){
        if(!Number.isFinite(item.step_index))continue;
        if(!groups.has(item.step_index))groups.set(item.step_index,[]);
        groups.get(item.step_index).push(item);
      }
      if(groups.size<day.attempted)
        add(body,'p','dh-locked','Some questions from this day are no longer available. Your progress is saved.');
      const panels=[];
      for(const [step,items] of groups)panels.push(group(data,step,items,id));
      const focus=panels.find(p=>p.querySelector('.dh-pending'))||
        panels.find(p=>p.querySelector('.dh-review'))||panels[0];
      focus.open=true;
      if(day.day===data.today&&!day.finished)button(foot,'dh-main','Continue daily three',continueDaily);
      body.scrollTop=0;
    }
    async function load(day){
      const id=++request;
      const validDay=typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day);
      body.replaceChildren();foot.replaceChildren();
      add(body,'p','dh-empty','Loading practice…').setAttribute('role','status');
      try{
        const data=await api(endpoint+(validDay?'?day='+day:''));
        if(!live(id))return;
        render(data,id);
      }catch(e){
        if(!live(id))return;
        if(e.status===401||e.status===403)return dismiss();
        body.replaceChildren();foot.replaceChildren();
        const expired=e.status===422||e.status===400;
        add(body,'p','dh-empty',expired?'Choose a day in the last 28 days.':'Could not load your practice.').setAttribute('role','alert');
        button(foot,'dh-main',expired?'View recent days':'Try again',()=>load(expired?undefined:day));
      }
    }
    dialog.oncancel=e=>{e.preventDefault();dismiss();};
    dialog.onclose=()=>dismiss();
    dialog.showModal();load(day);
  }
  return {open,reset};
})();
