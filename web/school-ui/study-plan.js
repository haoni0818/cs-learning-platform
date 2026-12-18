'use strict';
window.StudyPlan=(()=>{
  const names={assigned:'老师的任务',set:'个人专项',retry:'错题订正',history:'补强薄弱点',transfer:'换题检验',
    daily:'挑战后巩固',chapter:'章节练习',quiz:'综合三题',cards:'记忆卡',bank:'自主练习',spaced:'到期回练'};
  const symbols={assigned:'clipboard-check',set:'flag',retry:'pencil',history:'bulb',transfer:'sparkles',daily:'bolt',
    chapter:'book-2',quiz:'bolt',cards:'stack-2',bank:'books',spaced:'calendar-event'};
  const topics={'Linked list':'链表','Circular queue':'循环队列',Stack:'栈','Stepwise refinement':'逐步求精',
    Arrays:'数组',Files:'文件处理',Records:'记录类型','Constructs and loops':'程序结构与循环',
    Abstraction:'抽象',Decomposition:'分解','Meaningful identifiers':'标识符命名','Algorithm definition':'算法定义'};
  const panes={},buttons={};
  let panel,tasks,empty,rich=false,active='today',catalog,linksPromise,request=0,week,path,today,selected,
    timer,last=0,status='',signature='',showMore=false,view,side,queue,redirect,taskSignal;
  let practiceOpen=false,recordOpen=false,focusTopic='',focusDay='',backToFocus=false;
  const add=(p,tag,cls='',value)=>{
    const n=document.createElement(tag);n.className=cls;
    if(value!=null)n.textContent=value;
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
  function tab(key,unit){
    if(!panes[key])key='today';
    active=key;
    for(const [name,pane] of Object.entries(panes)){
      pane.hidden=name!==key;
      if(buttons[name])buttons[name].setAttribute('aria-pressed',String(name===key));
    }
    el('revision').scrollTop=0;
    if(key==='recall')window.Recall.open(panes.recall,unit||false);
    else window.Recall.leave();
    if(key==='today'||key==='records')window.Recall.refresh();
    if(key==='chapter1')window.ChapterRun.open(panes.chapter1,unit);
    else if(panes.chapter1)window.ChapterRun.leave();
    if(key==='today'){
      if(week)checkin();
      draw();
      if(week&&(!path?.journey||Date.now()-last>3000))changed();
    }
    if(key==='map')window.StudyMap.open();
    if(key==='progress')window.SkillProgress.open();
  }
  function go(key){
    if(!panel||leaving||role!=='student')return;
    if(!el('revision').hidden){tab(key);refresh(true,false);return;}
    redirect=key;
    el('home-link').click();
    redirect=null;
  }
  let attendance,stampSeq=0,openedDay=null;
  function activityList(row){
    if(!row)return [];
    const parts=[['获评真题',row.questions,'道'],['首次提分',row.improved,'道'],['综合三题',row.daily,'关'],['章节通过',row.chapter,'题'],['原卷小练通过',row.paper,'题'],['错题回练',row.recall,'次'],['记忆卡',row.cards,'张']];
    return parts.filter(([,n])=>n).map(([s,n,u])=>s+' '+n+' '+u);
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
    const row=week?.days?.find(r=>r.day===openedDay);
    const date=now?'今天':Number(openedDay.slice(5,7))+' 月 '+Number(openedDay.slice(-2))+' 日';
    add(detail,'strong','',date+' · '+(done?'已打卡':now?'还没打卡':'未打卡'));
    const items=activityList(row);
    if(items.length&&row.xp)items.push('+'+row.xp+' XP');
    const help=now?'答对一道章节练习、原卷小问，或自测一张闪卡就能打卡。':'这天没有打卡记录。';
    add(detail,'span','',items.join(' · ')||(done?'已记录这天的学习。':help));
  }
  async function checkin(){
    if(!attendance||leaving||role!=='student')return;
    const id=++stampSeq;
    try{
      const d=await api('/v1/study-growth?view=checkin');
      if(leaving||id!==stampSeq||!d.week?.length)return;
      if(attendance.dataset.key===JSON.stringify(d)){attendance.hidden=false;return;}
      attendance.dataset.key=JSON.stringify(d);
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
      add(head,'strong','',d.streak?'连续 '+d.streak+' 天':'本周打卡');
      const state=add(head,'small','',d.done?'今天已打卡':'答对 1 道小练就打卡');
      state.dataset.done=String(d.done);
      const strip=div(bar,'sp-stamps');
      attendance.setAttribute('aria-label','本周打卡，选日期看当天记录');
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
        add(cell,'span','','一二三四五六日'[i]);
        const seal=add(cell,'b','');
        if(day.done)icon(seal,'check');else seal.textContent=Number(day.day.slice(-2));
        cell.setAttribute('aria-label',day.day+(day.done?' 已打卡':day.day===d.day?' 今天待打卡':''));
      });
      const detail=div(attendance,'sp-footprint');
      detail.id='sp-footprint';
      detail.setAttribute('aria-live','polite');
      dayDetail();
    }catch{if(id===stampSeq)attendance.hidden=true;}
  }
  function visible(){
    return panel&&role==='student'&&!leaving&&!document.hidden&&!el('revision').hidden;
  }
  function mount(head,enabled){
    rich=enabled;panel=el('revision');panel.classList.add('sp-dashboard');
    const nav=add(panel,'nav','sp-tabs');nav.setAttribute('aria-label','我的学习');
    const sections=rich?{today:'今天',tasks:'任务',map:'知识地图',progress:'成长',library:'章节练习',records:'错题与记录'}:{today:'今天',map:'知识地图',progress:'成长'};
    for(const [key,label] of Object.entries(sections)){
      const b=buttons[key]=button(nav,label,'sp-tab',()=>tab(key));b.dataset.tab=key;b.setAttribute('aria-controls','sp-'+key);
      if(key==='library'||key==='records'){
        b.setAttribute('aria-label',label);
        b.textContent=key==='library'?'章节':'错题';add(b,'span','sm-full',label.slice(2));
      }
    }
    panes.map=div(panel,'sm');panes.map.id='sp-map';
    panes.chapter1=div(panel,'cr-shell');panes.chapter1.id='sp-chapter1';
    panes.recall=div(panel,'rc-shell');panes.recall.id='sp-recall';
    window.Recall.mount(go);
    window.ChapterRun.mount(()=>go('chapter1'),returnToFocus);
    window.StudyMap.mount(panes.map);
    panes.progress=div(panel,'gp');panes.progress.id='sp-progress';
    window.SkillProgress.mount(panes.progress);
    view=panes.today=div(panel,'sp-today');view.id='sp-today';
    const main=div(view,'sp-main');
    attendance=add(main,'section','sp-attendance');attendance.hidden=true;
    attendance.setAttribute('aria-label','本周学习打卡');
    queue=div(main,'sp-queue');
    side=add(view,'aside','sp-side');
    const result={};
    if(rich){
      tasks=result.tasks=panes.tasks=div(panel,'sp-tasks');tasks.id='sp-tasks';
      empty=div(tasks,'sp-box sp-empty');empty.hidden=true;
      add(empty,'h2','','暂时没有任务');
      add(empty,'p','','老师发布的跟进题和你的个人专项会出现在这里。');
      button(empty,'回到今天','sp-link',()=>tab('today'),'arrow-right');
      const records=panes.records=div(panel,'rv-grid');records.id='sp-records';
      window.Recall.entry(records);
      result.notebook=div(records,'rv-main');result.notesSide=div(records,'rv-side');
    }
    document.addEventListener('visibilitychange',()=>{if(visible())refresh(!rich);});
    tab('today');
    if(rich)refresh(false);
    return result;
  }
  function registerLibrary(grid){
    (panes.library=grid).id='sp-library';grid.hidden=active!=='library';
  }
  function assigned(rows){
    if(!buttons.tasks)return;
    const next=JSON.stringify(rows.map(r=>[r.id,r.active,r.attempted,r.score]));
    if(taskSignal!==undefined&&taskSignal!==next)changed();
    taskSignal=next;
    const n=rows.filter(x=>x.active&&!x.attempted).length;
    buttons.tasks.textContent='任务';
    if(n)add(buttons.tasks,'span','sp-count',n);
    empty.hidden=!!rows.length||!!tasks.querySelector('#personal-set:not([hidden])');
  }
  function activate(){tab(redirect||'today');refresh(true,false);}
  function ready(items){catalog=new Map(items.map(q=>[q.id,q]));window.StudyMap.ready(catalog);window.SkillProgress.ready(catalog);draw();}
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
      const url=window.TodayFocus.url(focusTopic)+'&journey=true';
      const [result]=await Promise.allSettled([api(url),window.CardStudio.catalog()]);
      if(id!==request||leaving)return;
      if(result.value?.focus&&result.value?.week){
        const data=result.value;
        if(focusDay&&focusDay!==data.focus.day&&focusTopic){
          focusTopic='';focusDay=data.focus.day;return refresh(false,false);
        }
        focusDay=data.focus.day;
        path=data;week=data.week;status='';draw();return;
      }
    }
    // The rest of the practice plan stays usable if the combined view is unavailable.
    const [p,w]=await Promise.allSettled([api('/v1/student-path'),api('/v1/study-week')]);
    if(id!==request||leaving)return;
    path=p.value;week=w.value;
    status=[!path&&'推荐练习',!week&&'学习记录',home&&'今日重点'].filter(Boolean).join('和');
    draw();
  }
  const title=id=>navigation.describe(catalog?.get(id)||{id}).label;
  function label(item){
    const chapter=/^第 (\d+) 章$/.exec(item.topic)?.[1];
    return topics[item.topic]||chapter&&navigation.chapterTitle(Number(chapter))||item.topic;
  }
  function warmup(){
    const guide=today.guide[today.completed];
    const paper=guide?.paper,point=paper?.point;
    const why=point?title(paper.question_id)+' '+point.part+' · 上次 '+point.score+'/'+point.max_marks+' 分。先做一道短题，再回到原卷。':
      guide?.previous?.first_correct===false?'上次需要提示或重试。今天换道题，看看能否一次答对。':
      today.reason==='初次练习'?'先试一道新题。遇到困难时会收到提示和分步解法。':
      today.reason==='小问巩固'?'先练一个关键步骤，再试同考点真题。':today.reason+'，用一道短题检验记忆。';
    return {kind:'quiz',topic:today.topic,chapter:guide?.chapter,reason:why,
      cta:today.completed||today.tries?'继续挑战':'开始挑战'};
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

    if(!list.length&&catalog&&path)list.push({kind:'bank',topic:'自由选一题',reason:'暂时没有新的推荐，按章节挑一道真题试试。',cta:'进入题库'});
    return list;
  }
  async function start(item){
    if(!visible())return;
    const id=item.question_id;
    try{
      if(item.kind==='quiz')return await window.Daily.open();
      if(item.kind==='cards')return await window.Community.reviewDue();
      if(item.kind==='bank')return await navigation.openPractice();
      if(!catalog?.has(id)||waiting(id))return refresh();
      if(item.focus)window.StudyMap.guide(item.topic,item);
      if(item.kind==='set')return await window.PracticeSets.launch(id);
      return await navigation.openPractice(null,id);
    }catch{inform('暂时无法打开这项练习，请稍后重试。');}
  }
  function source(item){
    if(item.question_id)return title(item.question_id)+' · '+item.max_marks+' 分';
    return item.kind==='quiz'?(item.chapter?'第 '+item.chapter+' 章 · ':'')+'已过 '+today.completed+' / 3 关':'';
  }
  function feedback(wrap,item){
    if(!item.attempt_id)return;
    button(wrap,'上次反馈','sp-link',()=>navigation.openAttempt(item.question_id,item.attempt_id));
    if(item.discussion_count>0)button(wrap,'同题分享 '+item.discussion_count,'sp-link',
      ()=>window.Community.open({id:item.attempt_id,question_id:item.question_id}),'messages');
  }
  const activity=item=>item.verification==='verified'?'七天复验':item.verification==='building'?'隔日换题':names[item.kind];
  function hero(parent,item){
    const box=add(parent,'article','sp-hero');box.id='sp-hero';box.dataset.kind=item.kind;
    const art=add(box,'img','sp-art');art.alt='';art.src='/ui/summit.svg';
    const copy=div(box,'sp-copy'),tag=div(copy,'sp-tag');
    icon(tag,symbols[item.kind]);add(tag,'span','',activity(item));
    if(item.kind==='quiz'){
      const meter=div(tag,'sp-meter');
      for(let n=0;n<3;n++)add(meter,'span',n<today.completed?'done':'');
    }
    add(copy,'h2','',label(item));
    if(source(item))add(copy,'div','sp-meta',source(item));
    add(copy,'p','',item.reason);
    if(item.focus)add(copy,'div','sp-focus','重点看 '+item.focus);
    window.PartPractice.badges(copy,item.parts);
    if(item.prior_question_id)add(copy,'div','sp-origin','原题 '+title(item.prior_question_id));
    const actions=div(copy,'sp-actions');
    button(actions,item.verification?'开始验证':item.cta||(item.kind==='retry'?'重做原题':'去练习'),'sp-primary',()=>start(item),'arrow-right');
    feedback(actions,item);
    if(item.kind==='quiz'){
      box.classList.add('sp-guided');
      const path=add(box,'ol','sp-route');
      path.setAttribute('aria-label','今日挑战顺序');
      today.steps.forEach((step,i)=>{
        const row=add(path,'li',step.status);
        if(step.status==='next')row.setAttribute('aria-current','step');
        const mark=add(row,'b','',step.status==='next'?i+1:'');
        if(step.status!=='next')icon(mark,step.status==='passed'?'check':'lock');
        const name=div(row,'');
        add(name,'small','',step.status==='passed'?'已通过':step.status==='next'?'现在练':'第 '+(i+1)+' 关');
        add(name,'strong','',label(step));
      });
    }
  }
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
  function goals(){
    const day=week.days.at(-1);
    if(!today||day.day!==today.day)return;
    const graded=day.questions>0;
    const pending=path?.waiting?.[0];
    const tasks=[
      path?.journey&&!path.journey.finished?[ 'chapter','flag','完成一组第一章练习',
        path.journey.completed_today?'已完成':path.journey.step+' / '+path.journey.count+' 题',
        path.journey.completed_today>0,()=>tab('chapter1',path.journey.completed_today?null:path.journey.unit)]:
        ['challenge','bolt','通过综合三题',today.finished?'回顾解法':today.completed+' / 3 关',today.finished,()=>window.Daily.open()],
      ['exam','book-2','完成一道真题',graded?'已获评分':pending?'作答待评':'去练习',graded,()=>{
        if(graded)return window.StudyPlan.go('map');
        if(pending)return navigation.openAttempt(pending.question_id,pending.attempt_id);
        start(choices().find(q=>q.question_id)||{kind:'bank'});
      }],
      ['card','stack-2','自测一张闪卡',day.cards?'已自测':'第 1 章',day.cards>0,()=>start({kind:'cards'})]
    ];
    const n=tasks.filter(t=>t[4]).length;
    const panel=add(side,'section','sp-box sp-goals');
    const head=heading(panel,n===3?'今天的目标达成了！':'今日目标');
    const tally=add(head,'span','sp-goal-count',n+' / 3');
    icon(tally,n===3?'confetti':'flag');
    panel.dataset.done=String(n);
    for(const [id,glyph,caption,detail,done,go] of tasks){
      const b=button(panel,'','sp-mission',go);
      b.dataset.goal=id;b.dataset.done=String(done);
      icon(div(b,'sp-burst'),glyph);
      add(b,'strong','',caption);add(b,'span','',detail);
      icon(b,done?'circle-check':'chevron-right');
    }
    if(n===3)add(panel,'p','sp-celebrate','三项都完成了。明天换一组题，看看还记得多少。');
  }
  function progress(){
    const box=add(side,'section','sp-box sp-week');
    button(heading(box,'过去 7 天'),'我的成就','sp-link',()=>window.Community.achievements(),'chevron-right');
    const line=div(box,'sp-line');
    const stat=(n,label)=>{
      const d=div(line,'');add(d,'strong','',n);add(d,'span','',label);
    };
    const studied=d=>d.questions||d.daily||d.cards||d.chapter||d.recall||d.paper;
    const studyDays=week.study_days??week.days.filter(studied).length;
    const short=week.days.reduce((n,d)=>n+d.daily+(d.chapter||0)+(d.recall||0)+(d.paper||0),0);
    stat(studyDays,'学习天数');stat(short,'短练与回练');stat(week.week_xp,'获得 XP');
    const calendar=add(box,'details','sp-calendar');
    add(calendar,'summary','','查看每天的练习');
    calendar.open=!!selected&&selected!==week.days.at(-1).day;
    const days=div(calendar,'sp-days'),buttons=[],detail=div(calendar,'sp-detail');
    detail.setAttribute('aria-live','polite');
    function show(row){
      selected=row.day;
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(week.days[i].day===selected)));
      const date=selected===week.days.at(-1).day?'今天':selected.slice(5).replace('-',' 月 ')+' 日';
      detail.replaceChildren();
      add(detail,'strong','',date+' · '+row.xp+' XP');
      const done=activityList(row);
      add(detail,'span','',done.join('，')||'还没有练习记录');
    }
    for(const d of week.days){
      const b=button(days,'','sp-day'+(d.xp?' earned':studied(d)?' studied':''),()=>show(d));
      buttons.push(b);b.setAttribute('aria-label',d.day+(studied(d)?'，已练习':'，未练习')+'，'+d.xp+' XP');
      add(b,'span','','日一二三四五六'[new Date(d.day).getUTCDay()]);
      add(b,'strong','',Number(d.day.slice(-2)));
    }
    show(week.days.find(d=>d.day===selected)||week.days.at(-1));
    // Give the painter a numeric snapshot only. Never capture a student's screen,
    // attach identity metadata or pass the underlying records to the canvas.
    const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
    const sum=key=>week.days.reduce((n,d)=>n+count(d[key]),0);
    const totals=[count(week.week_xp),count(studyDays),sum('questions'),count(short),sum('cards')];
    const action=button(calendar,'生成进度卡','sp-card-create',()=>{
      const dlg=add(calendar,'dialog','sp-card-dialog');
      dlg.setAttribute('aria-label','学习进度卡预览');
      const title=div(dlg,'sp-card-heading');
      add(title,'strong','','学习进度卡');
      button(title,'关闭','sp-card-close',()=>dlg.close());
      dlg.onclose=()=>{dlg.remove();action.focus({preventScroll:true});};
      const canvas=add(dlg,'canvas','sp-card-preview');
      canvas.width=canvas.height=1080;
      canvas.setAttribute('role','img');
      const [xp,days,questions,rounds,cards]=totals;
      canvas.setAttribute('aria-label','过去七天获得 '+xp+' XP，学习天数 '+days+' 天，获评真题 '+
        questions+' 道，短练与回练 '+rounds+' 次，自测闪卡 '+cards+' 张。');
      try{
        paintProgress(canvas,...totals);
        add(dlg,'p','','仅在本机生成。图片只含过去七天的汇总，不含姓名和成绩。');
        const save=add(dlg,'a','sp-card-download','下载 PNG');
        save.download='cs-learning-week.png';
        save.href=canvas.toDataURL('image/png');
      }catch{
        canvas.remove();
        dlg.querySelector('a')?.remove();
        add(dlg,'p','','当前浏览器无法生成图片，请换用支持 Canvas 的浏览器。').setAttribute('role','alert');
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
    text('过去 7 天',1010,108,38,ink,'right');
    text('学习打卡',70,234,60,ink);
    const value=String(days);
    text(value,62,380,152,ink,'left',800,328);
    text('天',82+Math.min(c.measureText(value).width,328),376,57,'#13755f');
    text('获得 '+xp+' XP',72,459,36,ink,'left',600);
    line('M367 822 V987 M713 822 V987','#428173',3);
    [[questions,'获评真题'],[rounds,'短练与回练'],[cards,'自测闪卡']].forEach(([n,label],i)=>{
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
        add(caption,'strong','','我的成长');
        add(caption,'span','',stats.ready?stats.ready+' 个考点可以换题验证':stats.verified+stats.retained?'换题通过 '+(stats.verified+stats.retained)+' 个 · 七天复验通过 '+stats.retained+' 个':'查看 '+stats.total+' 个考点的练习记录');
        icon(jump,'chevron-right');
      }
      const b=button(side,'','sp-box sp-share sm-jump',()=>tab('map'));
      icon(div(b,'sp-token'),'flag');
      const s=div(b,'sp-center');
      add(s,'strong','','我的知识地图');
      add(s,'span','',info.due?info.due+' 个考点到期回练':info.next_on?'下次回练 '+info.next_on.slice(5):'探索 '+info.topic_count+' 个真题考点');
      icon(b,'chevron-right');
      if(info.weak_parts||info.improved_parts){
        const jump=button(side,'','sp-box sp-share pm-jump',window.StudyMap.parts);
        icon(div(jump,'sp-token'),'flag');
        const caption=div(jump,'sp-center');
        add(caption,'strong','','小问回练');
        add(caption,'span','',info.weak_parts+' 个需巩固 · '+info.improved_parts+' 个有进步');
        icon(jump,'chevron-right');
      }
    }
    if(today?.finished&&(!path?.journey||path.journey.finished)){
      const b=button(side,'','sp-passed',()=>window.Daily.open());
      icon(b,'check');add(b,'strong','','综合三题全部通过');add(b,'span','','回顾');icon(b,'chevron-right');
    }
    if(path?.evidence.length){
      const box=div(side,'sp-box sp-evidence');
      heading(box,'最近的进步');
      for(const a of path.evidence){
        const b=button(box,'','sp-proof',()=>navigation.openAttempt(a.question_id,a.attempt_id));
        add(b,'span','',title(a.question_id));
        add(b,'strong','',a.previous+' → '+a.score+' / '+a.max_marks);icon(b,'chevron-right');
      }
      const latest=path.evidence[0];
      const invite=div(box,'sp-invite');
      add(invite,'span','',title(latest.question_id)+' 这次你改对了什么？');
      window.Community.improved(invite,latest);
    }
    const b=button(side,'','sp-box sp-share',()=>window.Community.open());
    icon(div(b,'sp-token'),'messages');
    const s=div(b,'sp-center');
    add(s,'strong','','班级共学');
    add(s,'span','','练闪卡，分享你用过的方法');
    icon(b,'chevron-right');
  }
  function draw(){
    if(!panel||active!=='today'||leaving)return;
    const sig=JSON.stringify([!!catalog,path,today,week,status,showMore,focusTopic,window.CardStudio.all().length]);
    if(sig===signature)return;
    signature=sig;
    if(openedDay)dayDetail();
    const focused=view.contains(document.activeElement)?document.activeElement:null;
    queue.replaceChildren();side.replaceChildren();
    if(status){
      const bar=div(queue,'sp-issue');bar.setAttribute('role','status');
      add(bar,'span','',status+'暂时无法载入');
      button(bar,'重试','sp-link',()=>refresh(),'refresh');
    }
    if(!path&&!status){
      add(queue,'div','sp-box sp-loading','正在整理你的练习…').setAttribute('role','status');
      return;
    }
    const candidates=choices();
    const journey=path?.journey;
    const review=path?.next_review;
    const lesson=journey&&(!journey.finished||review)&&!['assigned','set'].includes(candidates[0]?.kind);
    if(lesson){
      window.LessonPath.hero(queue,journey,unit=>tab('chapter1',unit),()=>tab('chapter1'),review,(item,b)=>{
        if(item.kind==='paper')window.PaperDrill.open(item.unit,b,true);
        else tab('recall',{topic:item.topic,skill:item.skill});
      });
    }else if(candidates[0])hero(queue,candidates.shift());
    else if(!status)add(queue,'div','sp-box sp-loading','正在整理你的练习…').setAttribute('role','status');
    const others=lesson?candidates.filter(q=>q.kind!=='quiz'):candidates;
    const shortcuts=div(queue,'sp-quick');
    if(lesson){
      const paper=window.PaperDrill.entry(shortcuts);
      paper.replaceChildren();
      const pic=add(paper,'span','sp-paper-art');
      pic.setAttribute('aria-hidden','true');
      const copy=add(paper,'span','sp-paper-copy');
      add(copy,'strong','','原卷小练');
      add(copy,'small','','第一章 · 6 个考点');
      icon(paper,'chevron-right');
    }else window.ChapterRun.entry(shortcuts);
    window.Recall.entry(shortcuts);
    const more=add(queue,'details','sp-more');
    const hasMixed=lesson&&today&&!today.finished&&(today.tries||today.completed);
    const moreLabel=lesson?(hasMixed?'综合三题 · 已过 '+today.completed+' / 3 关':'综合三题与更多练习'):'原卷小练与更多推荐';
    add(more,'summary','',moreLabel);
    more.open=practiceOpen||backToFocus||!!focusTopic;
    more.ontoggle=()=>{if(more.isConnected)practiceOpen=more.open;};
    const expanded=div(more,'sp-expanded');
    if(lesson)window.LessonPath.mixed(expanded,today);
    else window.PaperDrill.entry(expanded);
    if(path?.focus){
      window.TodayFocus.render(expanded,path.focus,focusOn,returnToFocus,!!focusTopic);
      if(backToFocus&&path.focus.topic===focusTopic&&visible()){
        backToFocus=false;
        requestAnimationFrame(()=>{
          const box=queue.querySelector('.tf-panel');
          if(box&&visible()&&active==='today')box.scrollIntoView({block:'nearest'});
        });
      }
    }
    if(path?.waiting.length){
      const wait=div(queue,'sp-box sp-wait');
      heading(wait,'已交 · 暂无评分');
      for(const q of path.waiting){
        const b=button(wait,'','sp-pending',()=>navigation.openAttempt(q.question_id,q.attempt_id));
        icon(b,'clock');const c=div(b,'sp-center');add(c,'strong','',title(q.question_id));add(c,'span','',q.reason);
        icon(b,'chevron-right');
      }
    }
    if(others.length){
      const box=div(expanded,'sp-box sp-next');
      const head=heading(box,'接下来');
      if(others.length>3){
        const b=button(head,showMore?'收起':'全部 '+others.length+' 项','sp-link',()=>{
          showMore=!showMore;draw();queue.querySelector('.sp-next .sp-link')?.focus({preventScroll:true});
        },'chevron-down');
        b.setAttribute('aria-expanded',String(showMore));
      }
      for(const item of others.slice(0,showMore?undefined:3))row(box,item);
    }
    if(week){goals();progress();}
    const records=add(side,'details','sp-more sp-connections');
    add(records,'summary','','班级共学与学习记录');
    records.open=recordOpen;
    records.ontoggle=()=>{if(records.isConnected)recordOpen=records.open;};
    const previousSide=side;
    side=div(records,'sp-expanded');
    if(path?.focus)window.ClassRelay.entry(side);
    extra();
    side=previousSide;
    if(focused?.matches('.tf-select')){
      view.querySelector('.tf-select')?.focus({preventScroll:true});
    }else if(focused){
      const same=[...view.querySelectorAll('button')].find(b=>b.className===focused.className&&
        b.getAttribute('aria-label')===focused.getAttribute('aria-label')&&b.textContent===focused.textContent&&
        b.closest('article,.sp-tile')?.textContent===focused.closest('article,.sp-tile')?.textContent);
      same?.focus({preventScroll:true});
    }
  }
  return {mount,activate,tab,go,checkin,registerLibrary,ready,daily,assigned,changed,clubChanged,links,waiting,refresh,
    topicName:topic=>topics[topic]||topic};
})();
