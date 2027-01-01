'use strict';

// Teacher-only. The reports hold current receipts and opt-in summaries in
// memory. No account, course selection or learner link is put in the URL.
window.TeacherDashboard=(()=>{
  const el=id=>document.getElementById(id);
  const side=el('class-sidebar'),reports=el('class-reports'),tools=el('class-tools');
  const M=window.TeacherMetrics,H=window.TeacherHomeworkSeries,A=window.TeacherAttendance;
  const labels={overview:'Overview',students:'Students',attendance:'Check-ins',homework:'Homework',daily:'Daily practice',
    cards:'Flashcards',topics:'Topic review',papers:'Past papers',community:'Community',reports:'Teaching tools'};
  const paths={
    brand:'M3 5h4c3 0 5 1 5 3 0-2 2-3 5-3h4v14h-4c-3 0-5 1-5 2 0-1-2-2-5-2H3zM12 8v13',
    overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    attendance:'M4 5h16v16H4zM4 9h16M8 3v4m8-4v4M9 15l2 2 4-4',
    students:'M15 20v-1a6 6 0 0 0-12 0v1 M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7 M16 4a3.5 3.5 0 0 1 0 6 M18 14q4 1 4 6',
    homework:'M8 5H5v16h14V5h-3M8 3h8v4H8zM8 12h8M8 16h5',
    daily:'M13 2 4 14h7l-1 8 10-13h-8z',
    cards:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    topics:'M3 20v-6h4v6z M10 20V9h4v11z M17 20V4h4v16z',
    papers:'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5',
    community:'M3 4h18v13H10l-6 4v-4H3zM8 9h8M8 13h5',
    reports:'m3 20 5-5 3 3-5 4H3zM9 14 19 4a2.12 2.12 0 1 1 3 3L12 17M7 2v8M3 6h8',
    arrow:'M5 12h14m-6-6 6 6-6 6',back:'M19 12H5m6-6-6 6 6 6',
    pending:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
    refresh:'M4 10a8 8 0 0 1 14-4l2 3M20 4v5h-5M20 14a8 8 0 0 1-14 4l-2-3M4 20v-5h5',
    logout:'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5'
  };
  const add=(host,tag,cls='',text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    host.append(n);return n;
  };
  function svg(host,name,attrs,text){
    const n=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const k in attrs)n.setAttribute(k,attrs[k]);
    if(text!=null)n.textContent=text;
    host.append(n);return n;
  }
  function icon(host,key){
    const n=svg(host,'svg',{viewBox:'0 0 24 24',width:19,height:19,fill:'none',stroke:'currentColor',
      'stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});
    svg(n,'path',{d:paths[key]});return n;
  }
  function button(host,cls,text,fn,symbol){
    const n=add(host,'button',cls);
    n.type='button';n.onclick=fn;
    if(symbol)icon(n,symbol);
    if(text)add(n,'span','',text);
    return n;
  }
  const pct=n=>Number.isFinite(n)?Math.round(n)+'%':'—';
  const ratio=(n,d)=>Number.isFinite(n)&&d?n+' / '+d:'—';
  const asDate=day=>new Date(day*86400000).toLocaleDateString('en-GB',{month:'short',day:'numeric',timeZone:'UTC'});
  const word=(n,noun)=>n+' '+noun+(n===1?'':'s');
  const live=()=>started&&!el('dashboard').hidden;
  let started=false,generation=0,course='g11',page='overview',person=null,scope,nav,tab='first',data,loading=false;
  let checkedAt=0,metric='rate',selectedWeek=null,planQuestion=null;
  let register={},firstRosters=null,goalsCheckedAt=0;
  let filters={};
  let ranking='rate',minimum=1,topicFilter='';
  const hasPlan=()=>course==='g11'&&!!window.G11Revision;
  const inPlan=()=>hasPlan()&&page==='homework'&&tab==='revision';
  function syncRoute(){
    const hash=inPlan()?'#revision':page==='papers'?'#past-papers':'';
    if(location.hash===hash||!hash&&!['#revision','#past-papers'].includes(location.hash))return;
    try{window.history.replaceState(null,'',hash||location.pathname+location.search);}catch{}
  }
  function reset(){
    filters={};
    ranking='rate';minimum=1;topicFilter='';
    window.PastPapers?.stop();
    generation++;started=loading=false;data=null;checkedAt=0;course='g11';person=selectedWeek=null;
    page='overview';tab='first';metric='rate';register={};firstRosters=null;planQuestion=null;
    if(!side)return;
    side.classList.remove('td-expanded');
    const logout=el('sign-out');
    if(logout&&side.contains(logout))document.querySelector('main > header').append(logout);
    side.replaceChildren();reports.replaceChildren();delete reports.dataset.loaded;
    el('class-heading').textContent='Class overview';el('class-eyebrow').textContent='';
    for(const item of tools.children)item.classList.remove('active-tool');
  }
  function start(){
    if(!side||started)return;
    started=true;
    const head=add(side,'div','td-brand');
    icon(add(head,'span','td-logo'),'brand');
    add(head,'strong','','CS Learning');
    const picker=add(side,'label','td-picker');
    add(picker,'span','','Class');
    scope=add(picker,'select');scope.id='class-course';
    for(const v of ['g11','g12'])add(scope,'option','',v.toUpperCase()+' · 9618').value=v;
    scope.onchange=()=>{
      if(locked()){scope.value=course;return;}
      course=scope.value;person=null;data=null;checkedAt=0;selectedWeek=null;register={};
      topicFilter='';
      filters={};
      if(tab==='legacy'||tab==='revision')tab='first';
      planQuestion=null;syncRoute();
      window.WeeklyTeacher?.reset();window.WeeklyTeacher?.start(course);
      refresh();draw(true);
    };
    nav=add(side,'nav','td-nav');nav.setAttribute('aria-label','Teacher views');
    for(const [key,title] of Object.entries(labels)){
      if(key==='homework'||key==='community')add(nav,'span','td-group',key==='homework'?'Learning':'Manage');
      const n=button(nav,'',title,()=>go(key),key);n.dataset.section=key;
    }
    const toggle=button(side,'td-toggle','Menu',()=>{
      const open=side.classList.toggle('td-expanded');
      toggle.setAttribute('aria-expanded',String(open));
    },'overview');
    toggle.setAttribute('aria-controls','class-sidebar');
    toggle.setAttribute('aria-expanded','false');
    const footer=add(side,'div','td-bottom');
    if(window.ClassCloud.assist)add(footer,'div','td-online','Local AI marking ready');
    const logout=el('sign-out');logout.textContent='';icon(logout,'logout');add(logout,'span','','Sign out');footer.append(logout);
    if(location.hash==='#p3-insights')page='reports';
    scope.value=course=initialGrade();
    if(location.hash==='#paper-card-teacher')page='cards';
    if(location.hash==='#p3-round-teacher')page='daily';
    if(location.hash==='#past-papers'&&window.PastPapers)page='papers';
    if(location.hash==='#revision'&&hasPlan()){page='homework';tab='revision';}
    loading=true;
    draw(true);
  }
  function locked(){
    if(!window.WeeklyTeacher?.editing()&&!window.G12Teacher?.editing()&&!window.PaperTeacher?.editing())return false;
    el('class-status').textContent='Finish or discard your current edits before changing views.';
    return true;
  }
  function go(next,code=null,week=null,{revision=false,question=null}={}){
    if((revision||question)&&!hasPlan())return;
    if((revision||inPlan()||next==='papers'||page==='papers'||page==='homework'&&next!==page)&&locked()){
      syncRoute();return;
    }
    side.classList.remove('td-expanded');
    side.querySelector('.td-toggle').setAttribute('aria-expanded','false');
    const last=page;
    if(last==='papers'&&next==='papers'&&planQuestion!==question)window.PastPapers?.stop();
    planQuestion=question;
    page=next;person=code;selectedWeek=week;
    if(next!=='attendance'&&!(next==='students'&&code))register={};
    if(page==='homework'){
      tab=revision?'revision':week&&week.week!==1?'weekly':'first';
      if(window.WeeklyTeacher?.editing())tab='weekly';
    }
    syncRoute();
    draw(true);
    if(!loading&&((last==='homework'&&!window.WeeklyTeacher?.editing())||Date.now()-checkedAt>90000||data?.base.today!==M.today()))refresh();
    else if(!loading&&activityView()&&Date.now()-goalsCheckedAt>10000)refresh(true);
    el('class-heading').focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  function openPlan(){go('homework',null,null,{revision:true});}
  window.addEventListener('hashchange',()=>{
    if(!live()||location.hash!=='#revision')return;
    if(!hasPlan())syncRoute();
    else if(!inPlan())openPlan();
  });
  function initialGrade(){
    return ['#paper-card-teacher','#p3-round-teacher'].includes(location.hash)?'g12':'g11';
  }
  const activityView=()=>['overview','daily','cards','attendance','students'].includes(page);
  function prepare(grade=initialGrade(),activityOnly=false){
    const cloud=window.ClassCloud;
    // No DOM writes or shared state. Failed sign-in checks can discard this
    // batch, including any late failures, without publishing a report.
    const ready=Promise.allSettled([
      async()=>cloud.readGoals({dates:true,classOnly:true,steps:true}),
      async()=>activityOnly?{shares:data.args.shares,named:data.named}:
        cloud.readTopicShares({classOnly:true,includeNamed:true}),
      async()=>A?.read(grade)
    ].map(read=>read()));
    return {grade,ready};
  }
  // The 90-second classroom poll must update check-ins even when the
  // heavier assignment history is still fresh. Keep the existing pause rules.
  async function refresh(automatic=false,opening=null){
    if(!live()||automatic&&loading)return;
    const activityOnly=automatic&&Date.now()-checkedAt<240000&&data?.base.today===M.today();
    if(activityOnly&&!activityView())return;
    if(opening)firstRosters=opening.rosters;
    const token=++generation,grade=course,current=()=>live()&&token===generation;
    loading=true;
    try{
      const batch=opening?.summary?.grade===grade?opening.summary:prepare(grade,activityOnly);
      // Week 1 is derived from the marking roster for this grade only.
      const history=activityOnly?data.weeks:Promise.resolve(firstRosters?.[grade])
        .then(()=>current()?H.load({course:grade}):null).catch(()=>null);
      const [g,s,a]=await batch.ready;
      if(!current())return;
      const goals=g.value||null;
      const shares=Array.isArray(s.value)?s.value:s.value?.shares||null;
      const named=s.value?.named||[];
      if(!data&&goals){
        const args={course:grade,goals,shares};
        data={args,named,weeks:null,pending:true,goals:true,base:M.summary(args),attendance:a.value};
        draw(false);
      }
      const weeks=await history;
      if(!current())return;
      const codes=weeks?.[0]?Object.keys(weeks[0].byCode):a.value?.rows.map(r=>r.code)||[];
      const fallback=codes.map(code=>({code,course:grade,card:false,daily:false}));
      const args={course:grade,goals:goals||fallback,shares};
      data={args,named,weeks,goals:!!goals,base:M.summary(args),attendance:a.value};
      goalsCheckedAt=Date.now();
      if(!activityOnly)checkedAt=goalsCheckedAt;
    }catch{
      if(live()&&token===generation)data=null;
    }finally{
      if(live()&&token===generation){
        loading=false;
        draw(false);
      }
    }
  }
  function showTool(id,open=false){
    const n=el(id);if(!n)return;
    n.classList.add('active-tool');
    if(open&&n.tagName==='DETAILS')n.open=true;
  }
  function toolView(){
    for(const n of tools.children)n.classList.remove('active-tool');
    if(page==='papers'&&window.PastPapers){
      showTool('past-papers-teacher');
      window.PastPapers.mount(el('past-papers-teacher'),{teacher:true,course,focusId:planQuestion,
        back:planQuestion?openPlan:()=>go('overview')});
    }else window.PastPapers?.stop();
    if(page==='homework'){
      if(tab==='weekly'){
        const api=window.WeeklyTeacher;
        if(api&&!api.editing()&&(selectedWeek||api.grade&&api.grade!==course)){
          api.reset();el('weekly-teacher').open=true;
          const entry=selectedWeek?{key:selectedWeek.key}:undefined;
          if(course==='g11'&&selectedWeek?.revision)entry.revision=selectedWeek.revision;
          api.start(course,entry);
          selectedWeek=null;
        }
        showTool('weekly-teacher',true);
      }else if(tab==='legacy')showTool('adapted-practice',true);
      else if(!inPlan()){
        showTool(course==='g11'?'teacher-papers':'g12-teacher');
        const box=el('g12-teacher')?.querySelector('details');
        if(course==='g12'&&box)box.open=true;
      }
    }
    if(page==='daily'&&course==='g12')showTool('p3-round-teacher');
    if(page==='cards'&&course==='g12')showTool('paper-card-teacher');
    if(page==='topics')showTool('teacher-topics');
    if(page==='community'){showTool('question-review',true);showTool('feedback');}
    if(page==='reports'){showTool('p3-insights');showTool('teacher-goals');}
    for(const n of tools.children){
      if(n.tagName==='DETAILS'&&!n.classList.contains('active-tool')&&n.open)n.open=false;
    }
  }
  function section(host,title,cta,fn){
    const card=add(host,'section','td-box');
    const top=add(card,'div','td-row');
    add(top,'h2','',title);
    if(cta)icon(button(top,'td-link',cta,fn),'arrow');
    return card;
  }
  function hint(host,text){return add(host,'p','td-hint',text);}
  function track(host,n,d,colour='green'){
    const t=add(host,'progress','td-track '+colour);t.max=d||1;t.value=n||0;
    t.setAttribute('aria-label',ratio(n,d));
  }
  function counters(m,last){
    const row=add(reports,'div','td-stats');
    const goals=data.goals?m.size:0;
    const note=last?'Week '+last.week:data.pending?'Loading…':'No receipt data';
    for(const [id,label,value,help,dest] of [
      ['homework','Submitted',ratio(last?.submitted,last?.expected),note,'homework'],
      ['pending','To mark',last?last.submitted-last.graded:'—',note,'homework'],
      ['daily','Daily three',ratio(m.daily,goals),'Reported today','daily'],
      ['cards','Flashcards',ratio(m.card,goals),'Reported today','cards']
    ]){
      const b=button(row,'td-stat td-'+id,null,()=>go(dest,null,dest==='homework'?last:null));
      const top=add(b,'span','td-stat-label');icon(add(top,'span','td-icon'),id);add(top,'span','',label);
      add(b,'strong','',value);add(b,'small','',help);
    }
  }
  function reminderPreview(expanded){
    const R=window.ReminderAudience;
    if(!R||loading||data.pending)return;
    const panel=add(reports,'details','td-box td-history td-reminders');
    add(panel,'summary','','Preview reminders');
    const body=add(panel,'div');
    panel.ontoggle=()=>{
      body.replaceChildren();
      if(!panel.open||!panel.isConnected||!live()||page!=='overview'||person)return;
      const today=M.today();
      if(loading||!data?.goals||data.args.course!==course||data.base.today!==today||!data.base.rows.length){
        hint(body,'Current class list unavailable. Use Refresh class to try again.');
        return;
      }
      // The source is readGoals(classOnly), never the synthetic fallback
      // used for displaying charts when a class read fails.
      const scope={course,today,codes:data.base.rows.map(r=>r.code)};
      const stamp=new Date(checkedAt).toLocaleTimeString('en-GB',{timeZone:'Asia/Shanghai',
        hour:'2-digit',minute:'2-digit'});
      hint(body,course.toUpperCase()+' · '+asDate(today)+' · Last full refresh at '+stamp+
        ' Shanghai. No messages are sent. Use Refresh class to check for new submissions.');
      function show(title,result){
        const row=add(body,'p');
        add(row,'strong','',title+' · ');
        if(result.status!=='ready'){
          add(row,'span','','Records unavailable');
          return;
        }
        add(row,'span','',result.eligible.join(' · ')||'No candidates');
        if(result.unknown.length)add(row,'span','td-hint',' · '+result.unknown.length+' unverified and excluded');
      }
      const daily=R.daily({...scope,goals:data.args.goals,attendance:data.attendance});
      if(daily.status!=='not-started')show('Check-in still due',daily);
      let active=0,unverified=!data.weeks;
      for(const report of data.weeks||[]){
        const result=R.homework({...scope,report});
        if(result.status==='unavailable'){unverified=true;continue;}
        if(result.status!=='ready')continue;
        active++;
        show('Week '+report.week+' · Due '+report.due,result);
      }
      if(unverified)hint(body,'Assignments with missing dates or unverified receipts are excluded.');
      else if(!active)hint(body,'No homework is currently due.');
      hint(body,'Check-ins include make-ups toward five days. Homework counts once submitted, even after later edits.');
      const drafts=R.drafts({...scope,goals:data.args.goals,attendance:data.attendance,reports:data.weeks});
      if(!drafts.length)return;
      const stale=()=>loading||!live()||M.today()!==today||course!==scope.course||Date.now()-checkedAt>300000;
      const refreshHint='Refresh class before copying a reminder.';
      if(stale())return hint(body,refreshHint);
      const label=add(body,'label','td-picker');
      add(label,'span','','Private Teams draft · '+drafts.length);
      const picker=add(label,'select');
      drafts.forEach(({code},i)=>{add(picker,'option','',code).value=String(i);});
      const draft=add(body,'div');
      const copy=button(body,'td-link','Copy message',async()=>{
        if(!panel.isConnected||!panel.open||stale()){
          status.textContent=refreshHint;
          return;
        }
        const choice=picker.value;
        let message;
        try{
          await navigator.clipboard.writeText(drafts[choice].message);
          message='Copied. Check the recipient before pasting into a private Teams chat.';
        }catch{message='Select and copy the text above.';}
        if(choice===picker.value)status.textContent=message;
      });
      const status=hint(body,'');
      status.setAttribute('role','status');
      picker.onchange=()=>{
        draft.replaceChildren();
        for(const line of drafts[picker.value].message.split('\n'))add(draft,'p','td-hint',line);
        copy.disabled=stale();
        status.textContent=copy.disabled?refreshHint:'One draft per account. Only homework due today or tomorrow is included.';
      };
      picker.onchange();
    };
    panel.open=expanded;
  }
  function legend(host,key,title){
    const n=add(host,'span','td-key '+key,title);
    return n;
  }
  function singleWeek(card,w){
    const score=add(card,'div','td-single');
    const circle=svg(score,'svg',{viewBox:'0 0 136 136',width:136,height:136,role:'img',
      'aria-label':ratio(w.submitted,w.expected)+' submissions'});
    for(const [c,p] of [['#e6eeec',100],['#14836e',w.participation||0]]){
      svg(circle,'circle',{cx:68,cy:68,r:58,fill:'none',stroke:c,'stroke-width':12,pathLength:100,
        'stroke-dasharray':p+' 100',transform:'rotate(-90 68 68)'});
    }
    svg(circle,'text',{x:68,y:68,'text-anchor':'middle',class:'td-big'},pct(w.participation));
    svg(circle,'text',{x:68,y:86,'text-anchor':'middle',class:'td-small'},'submitted');
    const detail=add(score,'div');
    add(detail,'strong','','Week '+w.week+' · '+w.title);
    for(const [key,label,val] of [['green','Returned',w.graded],['amber','To mark',w.submitted-w.graded],['grey','Waiting',w.expected-w.submitted]]){
      const line=add(detail,'div','td-row');legend(line,key,label);add(line,'strong','',val);
    }
    hint(card,w.graded?'Mean score '+pct(w.rate)+' · '+word(w.graded,'return'):'Scores appear after you return marks.');
  }
  function plot(card,series,kind){
    const first=kind==='topics',n=series.length,width=460,height=192,x=40,y=16,w=397,h=138;
    const label=series.map(r=>r.name+' · '+pct(r.value)+' · '+r.note).join(' / ');
    const canvas=svg(card,'svg',{viewBox:'0 0 '+width+' '+height,class:'td-chart',role:'img','aria-label':label});
    for(const t of [100,75,50,25,0]){
      const at=y+h*(1-t/100);
      svg(canvas,'line',{x1:x,x2:x+w,y1:at,y2:at,stroke:'#e3eae9','stroke-dasharray':t?'3 3':'none'});
      svg(canvas,'text',{x:x-8,y:at+4,'text-anchor':'end',class:'td-small'},t+'%');
    }
    const step=w/n,bw=Math.min(step*.56,36);
    let last=null;
    series.forEach((r,i)=>{
      const cx=x+(i+.5)*step,top=y+h*(1-(r.value||0)/100);
      const point=svg(canvas,'g',{});
      svg(point,'title',{},r.name+' · '+r.note);
      svg(point,'text',{x:cx,y:y+h+22,'text-anchor':'middle',class:'td-small'},r.name);
      if(r.value==null){
        svg(point,'text',{x:cx,y:y+h-7,'text-anchor':'middle',class:'td-small'},'—');
        last=null;return;
      }
      if(first||kind==='participation'){
        if(first&&r.extra){
          const ext=h*r.extra/100;
          svg(point,'rect',{x:cx-bw/2,y:top-ext,width:bw,height:ext,rx:2,fill:'#b5aedf'});
        }
        svg(point,'rect',{x:cx-bw/2,y:top,width:bw,height:Math.max(1.5,y+h-top),rx:2,fill:'#14836e'});
      }else{
        if(last&&r.consecutive!==false){
          svg(canvas,'line',{x1:last.cx,y1:last.top,x2:cx,y2:top,stroke:'#147f6d','stroke-width':2.5});
        }
        last={cx,top};
        svg(point,'circle',{cx,cy:top,r:5,fill:'#14836e',stroke:'white','stroke-width':2});
        svg(point,'text',{x:cx,y:top-9,'text-anchor':'middle',class:'td-value'},pct(r.value));
      }
    });
  }
  function history(host,rows){
    const list=rows.filter(r=>!r.unavailable);
    const card=section(host,person?'Score history':list.length>1?'Homework trend':'Homework',
      person?null:'View',()=>go('homework',null,list.at(-1)));
    if(data.pending)return hint(card,'Loading homework…');
    if(!list.length)return hint(card,'Homework data unavailable. Refresh class to try again.');
    if(list.length===1)return singleWeek(card,list[0]);
    const hasScores=list.some(w=>w.graded),hasChecks=list.some(w=>w.checked);
    const key=metric==='mastery'&&hasChecks?'mastery':metric==='participation'||!hasScores?'participation':'rate';
    const switches=add(card,'div','td-switch');
    for(const [id,text] of [['rate','Scores'],['participation','Submissions'],['mastery','Mastery']]){
      if(id==='mastery'&&!hasChecks)continue;
      const b=button(switches,'',text,()=>{metric=id;draw(false);reports.querySelector('.td-switch [aria-pressed="true"]')?.focus({preventScroll:true});});
      b.disabled=id==='rate'&&!hasScores;
      b.setAttribute('aria-pressed',String(id===key));
    }
    const weeks=rows.filter(r=>r.week);
    plot(card,weeks.map((w,i)=>({name:'W'+w.week,value:w.unavailable?null:w[key],
      consecutive:weeks[i-1]?.year===w.year&&weeks[i-1]?.week===w.week-1,
      note:w.unavailable?'Unavailable':w.title+' · '+(key==='mastery'?ratio(w.demonstrated,w.checked)+' demonstrated':
        key==='rate'?word(w.graded,'return'):ratio(w.submitted,w.expected)+' submitted')})),key);
    const help=key==='mastery'?'Independent explanation demonstrated / observed in class':
      key==='rate'?(person?'Returned scores':'Class mean of returned scores'):'Submitted / assigned';
    hint(card,help+' · Latest versions only. A dash means no data.');
    if(key==='mastery')hint(card,weeks.filter(w=>w.checked).map(w=>'W'+w.week+' '+ratio(w.demonstrated,w.checked)).join('  ·  '));
    if(weeks.some(w=>w.checksUnavailable))hint(card,'Some in-class checks could not be loaded.');
  }
  function goals(host,m){
    const card=section(host,'Today’s activity',person?null:'Students',()=>go('students'));
    if(!data.goals)return hint(card,'Daily reports unavailable.');
    if(person){
      for(const [name,key] of [['Daily three','dailyDay'],['Flashcards','cardDay']]){
        const day=m.rows[0]?.[key],line=add(card,'div','td-dated');
        add(line,'strong','',name);
        const progress=key==='dailyDay'&&m.rows[0]?.progress;
        add(line,'span',day===m.today?'td-done':'',day===m.today?'Done today':progress?progress+' · In progress':day?'Last report · '+asDate(day):'No report');
      }
      return hint(card,'Student-shared completion dates. Private work stays private.');
    }
    for(const [name,key,colour] of [['Daily three','daily','green'],['Flashcards','card','violet'],['Both goals','both','blue']]){
      const line=add(card,'div','td-row td-measure');
      add(line,'span','',name);add(line,'strong','',ratio(m[key],m.size));
      track(card,m[key],m.size,colour);
    }
    hint(card,'Reported today in Shanghai. Unsynced practice may be missing.');
  }
  function performance(host,m){
    if(!m.shared)return goals(host,m);
    const card=section(host,'Topic performance',page==='topics'?null:'Topics',()=>go('topics'));
    const key=add(card,'div','td-legend');
    legend(key,'green','First try');legend(key,'violet','After correction');
    plot(card,m.trend.map(r=>({
      name:asDate(r.day),value:r.total?100*r.first/r.total:null,extra:r.total?100*r.corrected/r.total:null,
      note:r.total?r.first+' first try, '+r.corrected+' corrected, '+r.retry+' missed':'No reports'
    })),'topics');
    hint(card,'7 days · Latest voluntary result per student and topic. Missing days have no reports.');
  }
  function table(host,heads){
    const table=add(add(host,'div','td-scroll'),'table','td-table');
    const head=add(add(table,'thead'),'tr');
    for(const title of heads)add(head,'th','',title).scope='col';
    return add(table,'tbody');
  }
  function pupil(tr,code){
    const cell=add(tr,'th');cell.scope='row';
    const b=button(cell,'student-link','',()=>go('students',code));
    const label=add(b,'span','',code);
    window.TeacherAliases?.mark(label,code);
    icon(b,'arrow');
  }
  function classProfiles(){
    const grade=course,label=grade.toUpperCase();
    const panel=add(reports,'details','td-box td-history td-class-profiles');
    add(panel,'summary','',label+' · Class profiles and GitHub');
    hint(panel,'Only students with a class profile appear here. Check account ownership in person or through a trusted school channel before confirming it.');
    const bar=add(panel,'div','td-row'),status=add(bar,'span','td-hint');
    status.setAttribute('role','status');
    const reload=button(bar,'td-link','Refresh list',()=>request());
    const list=add(panel,'div');
    const names={cherry:'Cherry tree',lights:'Fairy lights',boat:'Canoe',picnic:'Picnic',swing:'Swing',
      tent:'Tent',kite:'Kite',books:'Little library',bench:'Bench',flowers:'Wildflowers'};
    const active=()=>live()&&course===grade&&page==='community'&&panel.isConnected;
    let api;
    async function request(row,handle){
      if(!active()||reload.disabled)return;
      if(row){
        const owner=label+' student '+row.code;
        const question=handle?
          'I have independently checked that @'+handle+' belongs to '+owner+'. Confirm this link?':
          'Remove the confirmation for @'+row.verified+' and '+owner+'?';
        if(!window.confirm(question)||!active())return;
      }
      reload.disabled=true;
      status.textContent=row?'Saving…':'Loading profiles…';
      list.replaceChildren();
      try{
        api??=window.ClassCloud.garden(grade);
        const {profiles}=row?await api.verify(row.id,handle):await api.read();
        if(!active())return;
        status.textContent=row?(handle?'Ownership confirmed.':'Confirmation removed.'):
          profiles.length?word(profiles.length,'profile'):'No profiles yet.';
        if(profiles.length)show(profiles);
      }catch(error){
        if(!active())return;
        status.textContent=error?.code==='conflict'?'Profile changed. Refresh the list and check again.':
          row?'Could not confirm the change. Refresh the list.':'Could not load profiles. Try refreshing the list.';
      }finally{reload.disabled=false;}
    }
    function show(profiles){
      const titles=['Student','Avatar','Park addition','GitHub','Ownership'];
      const body=table(list,titles);
      for(const row of [...profiles].sort((a,b)=>a.code.localeCompare(b.code))){
        const tr=add(body,'tr'),student=add(tr,'th');
        student.scope='row';
        add(student,'strong','',row.nickname||'No nickname');
        add(student,'div','td-quiet',row.code);
        add(tr,'td','',row.avatar?row.avatar[0].toUpperCase()+row.avatar.slice(1):'—');
        add(tr,'td','',names[row.object]||'—');
        const account=add(tr,'td'),actions=add(tr,'td');
        const valid=row.github&&row.github.length<=39&&/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(row.github);
        const matched=valid&&row.verified===row.github;
        if(valid){
          // Open GitHub only in response to a teacher click. No external
          // image loads, account lookups or prefetches on a roster read.
          const open=button(account,'td-link','@'+row.github+' ↗',()=>
            window.open('https://github.com/'+row.github,'_blank','noopener,noreferrer'));
          open.setAttribute('aria-label','Open @'+row.github+' on GitHub in a new tab');
          add(account,'div',matched?'td-done':'td-quiet',matched?'Confirmed':'Self-reported');
          if(!matched)button(actions,'td-link','Confirm ownership',()=>request(row,row.github));
        }else account.textContent='—';
        if(row.verified){
          if(!matched)add(actions,'div','td-pending','Previously @'+row.verified);
          button(actions,'td-link','Remove confirmation',()=>request(row,''));
        }else if(!valid)actions.textContent='—';
        for(const cell of tr.cells)cell.dataset.heading=titles[cell.cellIndex];
      }
    }
    panel.ontoggle=()=>{if(panel.open)request();};
  }
  function dayCell(tr,value,m,progress){
    const cell=add(tr,'td');
    if(!data.goals)add(cell,'span','','Unavailable');
    else if(progress)add(cell,'span','',progress+' · In progress');
    else add(cell,'span',value===m.today?'td-done':value?'td-other':'td-quiet',
      value===m.today?'Done today':value?asDate(value):'No report');
  }
  function rosterControls(card,weeks,today){
    const bar=add(card,'div','td-roster');
    const search=add(bar,'input');
    search.type='search';search.autocomplete='off';search.maxLength=100;
    search.placeholder='Search by name or code';
    search.setAttribute('aria-label','Search by name or student code');
    search.value=filters.query||'';
    const week=add(bar,'select');
    week.setAttribute('aria-label','Homework week');
    const date=new Date(today*86400000).toISOString().slice(0,10);
    const choices=weeks.filter(w=>w.key&&(!w.startsAt||w.startsAt<=date));
    for(const w of [...choices].reverse())
      add(week,'option','',w.year+' · Week '+w.week+' · '+w.title).value=w.key;
    const selected=filters.week?choices.find(w=>w.key===filters.week):choices.at(-1);
    if(!selected)add(week,'option','',filters.week?'Selected week unavailable':'No homework available').value='';
    week.value=selected?.key||'';
    const label=add(bar,'label');
    const missing=add(label,'input');
    missing.type='checkbox';missing.checked=!!filters.missing;
    add(label,'span','','Not submitted');
    week.disabled=!choices.length;
    missing.disabled=!selected&&!missing.checked;
    const count=hint(card,'');
    count.setAttribute('role','status');
    const entries=[];
    function update(){
      const sheet=choices.find(w=>w.key===week.value);
      missing.disabled=!sheet&&!missing.checked;
      const query=search.value.trim().toLowerCase();
      let shown=0;
      for(const {tr,code,cell} of entries){
        const latest=sheet?.byCode[code];
        homeworkCell(cell,latest);
        const name=tr.querySelector('.student-link').textContent.toLowerCase();
        const match=(!query||code.toLowerCase().includes(query)||name.includes(query))&&
          (!missing.checked||latest?.submitted===false);
        tr.style.display=match?'':'none';
        if(match)shown++;
      }
      count.textContent=(!sheet&&missing.checked?'Submission status unavailable.':
        shown?shown+' of '+entries.length+' students':'No matching students.');
    }
    search.oninput=()=>{filters.query=search.value;update();};
    week.onchange=()=>{filters.week=week.value;update();};
    missing.onchange=()=>{
      filters.missing=missing.checked;
      if(missing.checked)filters.week=week.value;
      update();
    };
    return {entries,update};
  }
  function homeworkCell(cell,latest){
    cell.className=latest?.graded?'td-done':latest?.submitted?'td-pending':'td-quiet';
    cell.textContent=latest?.graded?latest.mark+' / '+latest.max:latest?.submitted?'To mark':
      latest?.submitted===false?'Not submitted':'—';
  }
  function studentList(m,rows){
    const isHome=page==='overview',daily=page==='daily',cards=page==='cards';
    const selected=cards?'card':'daily';
    const card=section(reports,isHome?'Students':cards||daily?'Latest check-in':'Class list',
      !daily&&!cards&&A?'Check-ins':null,()=>go('attendance'));
    if(!m.size)return hint(card,'No student reports available.');
    const list=rows.filter(w=>!w.unavailable);
    const last=list.at(-1);
    const controls=page==='students'?rosterControls(card,list,m.today):null;
    const names=cards||daily?['Student','Latest report','Status today']:
      ['Student',last&&!controls?'Week '+last.week:'Homework','Mean score','Daily three','Flashcards',...(A?['This week']:[])];
    const body=table(card,names);
    for(const r of m.rows){
      const tr=add(body,'tr');pupil(tr,r.code);
      if(cards||daily){
        const date=r[selected+'Day'];
        add(tr,'td','',date?asDate(date):'—');
        add(tr,'td',r[selected]?'td-done':'td-quiet',!data.goals?'Unavailable':r[selected]?'Done today':
          daily&&r.progress?r.progress+' · In progress':'No report');
      }else{
        const latest=last?.byCode[r.code];
        const marks=list.map(w=>w.byCode[r.code]).filter(x=>x?.graded);
        const cell=add(tr,'td');
        if(controls)controls.entries.push({tr,code:r.code,cell});
        else homeworkCell(cell,latest);
        add(tr,'td','td-num',marks.length?pct(100*marks.reduce((a,v)=>a+v.mark/v.max,0)/marks.length):'—');
        dayCell(tr,r.dailyDay,m,r.progress);dayCell(tr,r.cardDay,m);
        if(A)A.compact(add(tr,'td','ta-week-cell'),data.attendance?.byCode.get(r.code));
      }
    }
    controls?.update();
    hint(card,!(daily||cards)?'Mean of returned weekly percentages across all weeks. Select a student to inspect their work.':
      'Daily progress shows answers saved today. No report may mean a sync delay or practice on another device.');
  }
  function assignments(host,rows){
    const card=section(host,'Assignment history');
    if(!rows.length)return hint(card,'No records to display.');
    const body=table(card,['Week','Assignment','Submitted','Returned','Score','In-class check']);
    for(const w of [...rows].reverse()){
      const tr=add(body,'tr');
      add(tr,'td','','W'+w.week);
      add(tr,'th','',w.title).scope='row';
      add(tr,'td','',w.submitted?'Yes':'Waiting');
      add(tr,'td','',w.graded?'Yes':'—');
      add(tr,'td','',w.graded?ratio(w.mark,w.max):'—');
      add(tr,'td','',w.checked?w.demonstrated?'Demonstrated':'Needs practice':'—');
    }
  }
  // Never join class counts to the roster. Each named item carries its own
  // explicit permission from the latest share for that topic only.
  function sharedTopics(m,code=null){
    const topics=data.base.topics;
    if(!topics?.length)return;
    const names=new Map(topics.map(t=>[t.id,t.name]));
    const start=m.today-6;
    const rows=data.named.filter(r=>r.course===course&&r.day>=start&&r.day<=m.today&&
      names.has(r.id)&&(!code||r.code===code));
    if(code&&!rows.length)return;
    const card=section(reports,code?'Shared topic results':'Students by topic');
    const filter=add(card,'div','td-topic-filter');
    if(!code){
      const select=add(filter,'select');
      select.setAttribute('aria-label','Filter student list by topic');
      add(select,'option','','All topics').value='';
      for(const t of topics)add(select,'option','',t.name).value=t.id;
      if(!names.has(topicFilter))topicFilter='';
      select.value=topicFilter;
      select.onchange=()=>{
        topicFilter=select.value;draw(false);
        reports.querySelector('.td-topic-filter select')?.focus({preventScroll:true});
      };
    }
    hint(card,'Last 7 days · Only topics shared with a student code appear here. Class totals also include shares without codes.');
    const groups=new Map();
    for(const item of rows){
      if(!code&&topicFilter&&item.id!==topicFilter)continue;
      if(!groups.has(item.code))groups.set(item.code,{code:item.code,retry:[],corrected:[],first:[]});
      groups.get(item.code)[item.result].push(item);
    }
    const list=[...groups.values()].sort((a,b)=>b.retry.length-a.retry.length||
      b.corrected.length-a.corrected.length||a.code.localeCompare(b.code));
    if(!list.length)return hint(card,'No students shared their code for this selection.');
    if(!code)add(filter,'span','',word(list.length,'student'));
    const headers=['Still missed','Corrected','First try'];
    const body=table(card,code?headers:['Student',...headers]);
    for(const group of list){
      const row=add(body,'tr');
      if(!code){
        const cell=add(row,'th');cell.scope='row';
        const known=data.base.roster.some(s=>s.code===group.code);
        const label=known?button(cell,'student-link',group.code,()=>go('topics',group.code)):add(cell,'span','',group.code);
        window.TeacherAliases?.mark(label,group.code);
      }
      for(const result of ['retry','corrected','first']){
        const cell=add(row,'td','td-topic-items'+(result==='retry'?' td-pending':''));
        if(!group[result].length)cell.textContent='—';
        for(const item of group[result]){
          const line=add(cell,'div','',names.get(item.id));
          add(line,'small','',' · '+asDate(item.day));
        }
      }
    }
  }
  function topicList(m){
    const card=section(reports,'Topics to revisit');
    if(!m.topics?.length)return hint(card,m.topics?'No shared results in the last seven days.':'Topic reports unavailable.');
    const bar=add(card,'div','td-rank-bar');
    const modes=add(bar,'div','td-switch');
    modes.setAttribute('role','group');
    modes.setAttribute('aria-label','Rank topics by');
    for(const [id,label] of [['rate','Still missed %'],['count','Still missed count'],['initial','First-try miss %']]){
      const b=button(modes,'',label,()=>{
        ranking=id;draw(false);
        reports.querySelector('.td-rank-bar [aria-pressed="true"]')?.focus({preventScroll:true});
      });
      b.setAttribute('aria-pressed',String(ranking===id));
    }
    const label=add(bar,'label');
    const check=add(label,'input');
    check.type='checkbox';check.checked=minimum===3;
    check.onchange=()=>{
      minimum=check.checked?3:1;draw(false);
      reports.querySelector('.td-rank-bar input')?.focus({preventScroll:true});
    };
    add(label,'span','','At least 3 reports');
    const ranked=M.rankTopics(m.topics,ranking,minimum);
    const initial=ranking==='initial';
    hint(card,course.toUpperCase()+' · Last 7 days · '+word(m.shared,'student')+' shared results. Only the latest voluntary result per student and topic counts. Small samples may not represent the class.');
    if(!ranked.length)return hint(card,'No topic has three reports. Clear the filter to see all topics.');
    const top=ranked[0];
    const intro=add(card,'p','td-rank-intro',top.misses?
      top.name+' · '+top.misses+' of '+top.total+(initial?' missed on the first try.':' still missed after practice.'):
      initial?'All displayed reports were correct on the first try.':'No unresolved mistakes in the displayed reports.');
    intro.setAttribute('role','status');
    const body=table(card,['Rank · Topic',initial?'First-try misses':'Still missed','Reports','First try','Corrected','First-try rate']);
    for(const [i,t] of ranked.entries()){
      const row=add(body,'tr');
      const title=add(row,'th');title.scope='row';
      const jump=button(title,'student-link',i+1+' · '+t.name,()=>{
        topicFilter=t.id;draw(false);
        reports.querySelector('.td-topic-filter select')?.focus();
      });
      jump.setAttribute('aria-label',t.name+' · View students');
      const value=add(row,'td','td-rank-value',t.misses+' / '+t.total+' · '+pct(100*t.rate));
      track(value,t.misses,t.total,'missed');
      add(row,'td',t.total<3?'td-pending':'',t.total+(t.total<3?' · Small sample':''));
      for(const key of ['first','corrected'])add(row,'td','',t[key]);
      add(row,'td','td-num',pct(100*t.first/t.total));
    }
    hint(card,initial?'First-try misses include both corrected and still missed results.':'Still missed excludes corrected answers.');
  }
  function tabs(rows){
    const bar=add(reports,'div','td-tabs');
    for(const [id,title] of [['first','Week 1'],['revision','Revision plan'],['weekly','Weekly assignments'],['legacy','Practice archive']]){
      if(id==='legacy'&&course!=='g11'||id==='revision'&&!hasPlan())continue;
      const b=button(bar,'',title,()=>{
        if(tab===id||locked())return;
        tab=id;selectedWeek=null;syncRoute();draw(true);
      });
      b.dataset.tab=id;b.setAttribute('aria-pressed',String(id===tab));
    }
    if(inPlan()){
      // The plan needs only published week identifiers. The weekly editor
      // rechecks all sheets before offering a draft, including older weeks
      // outside the dashboard's recent history.
      window.G11Revision.teacher(reports,{
        existing:rows.map(({key,year,week})=>({key,year,week})),
        compose:n=>{
          if(!inPlan()||!window.G11Plan?.draft(n))return;
          go('homework',null,{key:'2026-w'+n,week:n,revision:n});
        },
        open:id=>{if(inPlan()&&window.PastPapers)go('papers',null,null,{question:id});}
      });
    }
    if(tab==='weekly'&&rows.length>1){
      const panel=add(reports,'details','td-box td-history');
      add(panel,'summary','','Recent submission rates and scores');
      const card=add(panel,'div');
      const body=table(card,['Week','Assignment','Submitted','To mark','Mean score']);
      for(const w of [...rows].reverse()){
        if(!w.week)continue;
        const tr=add(body,'tr');add(tr,'td','','W'+w.week);
        const b=button(add(tr,'th'),'td-link',w.title,()=>go('homework',null,w));
        b.disabled=!!window.WeeklyTeacher?.editing();
        add(tr,'td','',ratio(w.submitted,w.expected));
        add(tr,'td','',w.unavailable?'—':w.submitted-w.graded);
        add(tr,'td','',pct(w.rate));
      }
    }
    if(window.ClassCloud.includesTest)hint(reports,'Marking tools include test accounts. Class charts exclude them.');
  }
  function draw(changed){
    // A dashboard poll must not dismiss an open teacher review.
    if(!changed&&page==='community'&&reports.querySelector('.td-class-profiles[open]')){
      reports.dataset.loaded=loading?'no':'yes';
      return;
    }
    const active=!changed&&document.activeElement?.closest?.('.td-roster')?document.activeElement:null;
    render(changed);
    if(active){
      const control=reports.querySelector(active.tagName==='SELECT'?'.td-roster select':'.td-roster input[type='+active.type+']');
      control?.focus({preventScroll:true});
      if(active.type==='search')control?.setSelectionRange(active.selectionStart,active.selectionEnd);
    }
    for(const table of reports.querySelectorAll('.td-table')){
      const columns=Array.from(table.tHead.rows[0].cells,cell=>cell.textContent);
      for(const row of table.tBodies[0].rows)for(const cell of row.cells)cell.dataset.heading=columns[cell.cellIndex];
    }
  }
  function render(changed){
    if(!live())return;
    if(person&&data&&!data.base.roster.some(r=>r.code===person))person=null;
    const name=person|| (page==='overview'?'Class overview':page==='attendance'?'Weekly check-ins':labels[page]);
    const heading=el('class-heading');
    heading.textContent=person?'':name;
    if(person){
      const label=add(heading,'span','',person);
      window.TeacherAliases?.mark(label,person);
    }
    const size=data?.base.size;
    el('class-eyebrow').textContent=course.toUpperCase()+'  /  Cambridge 9618'+(size?'  /  '+word(size,'student'):'');
    for(const n of nav.querySelectorAll('button'))n.setAttribute('aria-current',n.dataset.section===page?'page':'false');
    if(changed)toolView();
    const remindersOpen=!changed&&!!reports.querySelector('.td-reminders[open]');
    reports.replaceChildren();
    reports.dataset.loaded=loading?'no':'yes';
    if(page==='papers'){
      if(planQuestion&&hasPlan())button(reports,'td-link td-back','Back to revision plan',openPlan,'back');
      return;
    }
    if(page==='homework'){tabs(data?.weeks||[]);return;}
    if(page==='community'||page==='reports'){
      if(page==='community'&&window.ClassCloud.garden)classProfiles();
      hint(reports,page==='community'?'Review class contributions and anonymous ratings across both grades.':
        'These detailed reports have their own grade filters.');
      return;
    }
    if(!data){
      add(reports,'p','td-wait',loading?'Loading class reports…':'Could not load class reports. Refresh class to try again.');
      return;
    }
    const m=person?M.summary({...data.args,code:person}):data.base;
    const registerView=()=>A?.mount(reports,{report:data.attendance,course,code:person,view:register,
      choose:code=>go('attendance',code)});
    if(page==='attendance'&&!person)return registerView();
    const rows=person?H.filter(data.weeks||[],person,course):data.weeks||[];
    const list=rows.filter(w=>!w.unavailable);
    if(page!=='topics'){
      if(!data.pending&&(!data.weeks||rows.some(w=>w.unavailable)))hint(reports,'Some homework records are unavailable. Refresh class to check again.');
      if(!data.goals)hint(reports,'Daily reports unavailable. Refresh class to check again.');
    }
    if(page==='overview'||person){
      if(person)button(reports,'td-link td-back',page==='attendance'?'Class check-ins':page==='topics'?'Topic review':'All students',()=>go(page),'back');
      else{
        counters(m,list.at(-1));
        reminderPreview(remindersOpen);
      }
      if(person&&page==='attendance')registerView();
      if(person)sharedTopics(m,person);
      const charts=add(reports,'div','td-charts');
      history(charts,rows);
      if(person)goals(charts,m);else performance(charts,m);
      if(person){
        if(page!=='attendance')registerView();
        if(!data.pending)assignments(reports,list);
      }else studentList(m,rows);
    }else if(page==='students')studentList(m,rows);
    else if(page==='topics'){
      topicList(m);
      sharedTopics(m);
      if(m.shared)performance(reports,m);
    }else{
      const key=page==='cards'?'card':'daily';
      const card=section(reports,page==='cards'?'Flashcard check-in':'Daily three check-in');
      add(card,'strong','td-count',ratio(m[key],data.goals?m.size:0));
      track(card,m[key],data.goals?m.size:0,key==='card'?'violet':'green');
      hint(card,'Students who reported completing this goal today · '+asDate(m.today)+' Shanghai');
      studentList(m,rows);
    }
  }
  return Object.freeze({start,prepare,refresh,reset});
})();
