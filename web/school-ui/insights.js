'use strict';
// One teacher screen for inspecting evidence and choosing a private follow-up.
// Keep historical subparts, tracker judgements and exam scores separate.
window.Insights=(()=>{
  const en=value=>window.CSEnglish?.text(value)??value;
  const titles={tracking:'Topics',history:'Past work',questions:'Exam marks',daily:'Daily',verification:'Verification',aggregate:'Aggregate',transfer:'New questions',chat:'Worth a chat',tasks:'Follow-ups'};
  const heading={tracking:'Topic mastery',history:'Past work to revisit',questions:'Marks and corrections',daily:'AS daily challenge',verification:'Independent checks',aggregate:'Class aggregate',transfer:'Checks on new questions',chat:'Worth a chat',tasks:'Follow-up practice'};
  const guides={
    tracking:'Topics from earlier assessments, ordered by students needing review. Select a row for individual results.',
    history:'Only matched question parts are shown. Orange indicates lost marks. Do not add part marks to estimate a full score.',
    questions:'Latest valid mark per student for the whole question. Marks below 80% need correction. Unmarked answers are excluded.',
    daily:'Latest day per topic. A later pass means a first-try pass after an earlier miss within 30 days. The questions may cover different skills.',
    verification:'Mistakes from daily, chapter and paper work are checked again, unassisted, in a later week. Only a failed check or one left undone past its week needs you; everything else stays folded away.',
    aggregate:'Current verification results for this class. Figures based on fewer than five students are hidden.',
    transfer:'Try a new question the day after passing. Pass it at the first attempt to check again seven days later. Only submitted and linked work can establish whether a question is new. A later pass alone does not prove independent mastery.',
    chat:'Possibility hints only — never proof, never shown to students, and nothing is automatic. Each hint lists its reasons; judge it against what you know of the student. A short chat or an independent check settles it.',
    tasks:'Only your assignments appear here. Compare each student’s last full mark before assignment with their first and latest valid marks afterwards.'
  };
  const levels={'Needs Review':['risk','Needs review'],Developing:['mid','Developing'],Secure:['ok','Secure'],'Not Assessed':['none','Not assessed']};
  let page,link,body,tabs,dialog,studentBox,teacher=false,sequence=0,report,assignments=[],impact;
  let previous='',topicKey='',tab='tracking',filter='',learner='',limit=12,bank=null,studentBank=null,studentSig='',studentOpen=false;
  let transferData=null,transferRequest=0,transferError=false;
  let queueData=null,queueRequest=0,queueError=false,queueLoading=false;
  let aggregateData=null,aggregateRequest=0,aggregateLoading=false;
  let chatData=null,chatRequest=0,chatError=false,chatLoading=false;
  let showTopics=false,briefHost=null,briefSignature='';
  const briefing=()=>tab==='daily'&&!showTopics&&!!(window.DailyBrief&&window.ClassScreen);
  const dailyReviewURL='/v1/teacher/daily-review';
  const transferURL='/v1/teacher/transfer';
  const queueURL='/v1/teacher/verification-queue';
  const chatURL='/v1/teacher/ai-suspicion';
  const node=(p,tag,cls='',value)=>{
    const n=document.createElement(tag);if(cls)n.className=cls;
    if(value!=null)n.textContent=value;p.append(n);return n;
  };
  const box=(p,cls)=>node(p,'div',cls);
  function icon(p,name){
    const i=node(p,'i','ti ti-'+name);i.setAttribute('aria-hidden','true');return i;
  }
  function btn(p,label,click,cls='ix-link',glyph){
    const b=node(p,'button',cls,label);b.type='button';b.onclick=click;
    if(glyph)b.prepend(icon(b,glyph));return b;
  }
  const label=id=>navigation.describe({id}).label;
  const fmt=iso=>new Date(iso).toLocaleDateString('en-GB',{month:'short',day:'numeric',timeZone:'Asia/Shanghai'});
  const describe=(v,max)=>v==null?'—':v+' / '+max;
  const name=view=>report.members.find(x=>x.view===view)?.name||'Student';
  const failure=e=>e.status===422?'Check the question and the student list.':en(e.message);
  const flag=(p,state,str)=>node(p,'span','ix-tag '+state,str);
  function mount(isTeacher){
    teacher=isTeacher;
    if(!teacher){hide();return;}
    if(page)return;
    const nav=el('staff-nav');
    link=btn(nav,'Class insights',open,'','report-analytics');link.id='insights-link';
    nav.insertBefore(link,el('class-link'));
    nav.addEventListener('click',e=>{if(e.target.closest('button')&&e.target.closest('button')!==link)hide();},true);
    page=node(el('application'),'section','ix');page.id='insights';page.hidden=true;
    const wrap=box(page,'ix-wrap');
    const head=box(wrap,'ix-line ix-head');
    const title=box(head,'');
    node(title,'span','ix-kicker','CAMBRIDGE 9618');
    node(title,'h1','','Class insights');
    const add=btn(head,'Assign work',()=>compose(null),'ix-main','plus');
    add.id='ix-new';add.disabled=true;
    const stats=box(wrap,'ix-stats');stats.id='ix-stats';
    tabs=node(wrap,'nav','ix-tabs');tabs.setAttribute('aria-label','Learning evidence');
    const picker=node(head,'select','ix-select ix-picker-mobile');
    picker.id='ix-mobile';picker.setAttribute('aria-label','Learning evidence');
    picker.onchange=()=>change(picker.value);
    for(const [k,v] of Object.entries(titles)){
      picker.add(new Option(k==='daily'?'Daily three':v,k));
      const b=btn(tabs,k==='daily'?'Daily three':v,()=>change(k),'ix-tab');b.dataset.section=k;
    }
    body=box(wrap,'ix-view');
    dialog=node(document.body,'dialog','ix ix-modal');dialog.setAttribute('aria-labelledby','ix-title');
    dialog.onclose=()=>{if(!dialog.open){dialog.replaceChildren();if(!page.hidden)load(true);}};
    window.addEventListener('hashchange',()=>{
      if(location.hash==='#insights'&&!leaving)open();
      if(location.hash==='#transfer'&&!leaving)open('transfer');
      if(location.hash==='#verification'&&!leaving)open('verification');
      if(location.hash==='#aggregate'&&!leaving)open('aggregate');
      if(location.hash==='#worth-a-chat'&&!leaving)open('chat');
      if(location.hash==='#daily-review'&&!leaving)open('daily');
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!page.hidden&&!dialog.open)load(true);});
    setInterval(()=>{if(!document.hidden&&!page.hidden&&!dialog.open&&!leaving)load(true);},15000);
  }
  function hide(){
    if(!page||page.hidden)return;
    sequence++;page.hidden=true;link.removeAttribute('aria-current');
    clearBrief();showTopics=false;
    if(dialog.open)dialog.close();
    previous='';report=null;assignments=[];impact=null;
    transferRequest++;transferData=null;transferError=false;
    queueRequest++;queueData=null;queueError=false;queueLoading=false;
    aggregateRequest++;aggregateData=null;aggregateLoading=false;
    resetChat();
    body.replaceChildren();el('ix-stats').replaceChildren();el('ix-new').disabled=true;
  }
  function open(section){
    if(!teacher||!page||leaving||el('navigator').inert)return;
    const clearSummary=section==='chat'||section==='aggregate'||tab==='chat'||tab==='aggregate';
    if(section==='transfer'||section==='daily'||section==='verification'||section==='chat'||section==='aggregate'){
      clearBrief();showTopics=false;transferRequest++;queueRequest++;
      queueData=null;queueError=false;queueLoading=false;
      aggregateRequest++;aggregateData=null;aggregateLoading=false;
      tab=section;topicKey='';filter='';learner='';limit=12;page.scrollTop=0;
    }
    window.Materials?.hide();window.Community?.hide();
    for(const id of ['revision','staff','study'])el(id).hidden=true;
    document.querySelectorAll('.top-links button').forEach(b=>b.removeAttribute('aria-current'));
    link.setAttribute('aria-current','page');page.hidden=false;
    rememberSection();
    if(clearSummary){
      resetChat();el('ix-stats').replaceChildren();el('ix-stats').hidden=true;
    }
    if((!report||clearSummary)&&!briefing()){body.replaceChildren();node(body,'p','ix-sub','Loading class records…');}
    load();
  }
  async function load(soft=false){
    if(!teacher||page.hidden||leaving||dialog.open||window.ClassScreen?.active())return;
    const run=++sequence;
    if(briefing())return loadBrief(run);
    if(soft&&tab==='transfer'&&report)loadTransfer();
    if(soft&&tab==='verification'&&report)loadQueue();
    try{
      const [d,f,s]=await Promise.all(['diagnostics','followups','peer-progress'].map(x=>api('/v1/teacher/'+x)));
      if(run!==sequence||leaving||page.hidden||dialog.open)return;
      const sign=JSON.stringify([d,f,s]);
      if(soft&&sign===previous){
        if(tab==='aggregate')loadAggregate();
        if(tab==='chat')loadChat();
        return;
      }
      if(tab==='aggregate'){
        aggregateRequest++;aggregateData=null;aggregateLoading=false;
      }
      const first=!report;
      const scroll=page.scrollTop;
      // A view code can refer to a different student after a roster change.
      // Never re-label hints from the previous diagnostic snapshot.
      if(tab==='chat')resetChat();
      report=d;assignments=f.items;impact=s;
      if(learner&&!d.members.some(m=>m.view===learner))learner='';
      if(first&&!d[tab]?.length&&tab==='tracking')tab=['questions','history','daily'].find(k=>d[k].length)||'tasks';
      previous=sign;
      if(briefing())return loadBrief(run);
      draw();if(soft)page.scrollTop=scroll;
      if(tab==='transfer'&&(first||!soft))loadTransfer();
      if(tab==='verification'&&(first||!soft))loadQueue();
      if(tab==='aggregate')loadAggregate();
      if(tab==='chat')loadChat();
    }catch(e){
      if(run!==sequence||page.hidden||leaving)return;
      if(tab==='chat')resetChat();
      previous='';report=null;body.replaceChildren();el('ix-stats').replaceChildren();el('ix-new').disabled=true;
      node(body,'p','ix-error',failure(e));btn(body,'Retry',()=>load(),'ix-quiet','refresh');
    }
  }
  function clearBrief(){
    window.DailyBrief?.reset();
    briefHost=null;briefSignature='';
  }
  function highlight(){
    const view=briefing();
    el('ix-stats').hidden=view||tab==='aggregate'||chatUnavailable();el('ix-new').hidden=view;
    page.classList.toggle('ix-briefing',view);
    el('ix-mobile').value=tab;
    for(const b of tabs.children){
      if(b.dataset.section===tab)b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
    const selected=tabs.querySelector('[aria-current]');
    if(selected&&tabs.scrollWidth>tabs.clientWidth){
      const bounds=tabs.getBoundingClientRect(),item=selected.getBoundingClientRect();
      if(item.left<bounds.left||item.right>bounds.right)tabs.scrollLeft+=item.left-bounds.left-20;
    }
  }
  function dailySwitch(){
    const line=box(body,'ix-line ix-daily-switch');
    node(line,'h2','',briefing()?'Class warm-up':'Topic results');
    if(window.DailyBrief&&window.ClassScreen)btn(line,briefing()?'Topic results':'Class warm-up',()=>change('daily',!showTopics),
        'ix-link',briefing()?'layout-list':'presentation-analytics');
  }
  async function loadBrief(run){
    if(!briefHost){
      highlight();
      body.replaceChildren();dailySwitch();
      briefHost=box(body,'ix-daily-review');
      node(briefHost,'p','ix-sub','Finding this week’s practice…');
    }
    const active=()=>run===sequence&&briefing()&&!leaving&&!page.hidden&&!window.ClassScreen.active();
    try{
      const data=await api(dailyReviewURL);
      if(!active())return;
      const signature=JSON.stringify(data);
      if(signature===briefSignature)return;
      if(!briefSignature)briefHost.replaceChildren();
      const names=async()=>(await api(dailyReviewURL+'?view=roster')).members;
      const library=async()=>(await api(dailyReviewURL+'?view=library')).lessons;
      window.DailyBrief.render(briefHost,data,names,skill=>{
        if(leaving||page.hidden||!briefing())return;
        sequence++;
        window.ClassScreen.present(skill,()=>load(true));
      },library);
      briefSignature=signature;
    }catch(e){
      if(!active())return;
      briefSignature='';window.DailyBrief.reset();briefHost.replaceChildren();
      node(briefHost,'p','ix-error',failure(e));
      btn(briefHost,'Try again',()=>load(),'ix-quiet','refresh');
    }
  }
  function rememberSection(){
    const target=tab==='daily'?'#daily-review':tab==='transfer'?'#transfer':tab==='verification'?'#verification':tab==='aggregate'?'#aggregate':tab==='chat'?'#worth-a-chat':'#insights';
    if(location.hash!==target)history.replaceState(history.state,'',target);
  }
  function change(k,topics=false){
    const wasBrief=briefing();
    if(wasBrief)clearBrief();
    transferRequest++;transferData=null;transferError=false;
    queueRequest++;queueData=null;queueError=false;queueLoading=false;
    aggregateRequest++;aggregateData=null;aggregateLoading=false;
    resetChat();
    tab=k;showTopics=topics;topicKey='';filter='';limit=12;learner='';page.scrollTop=0;
    rememberSection();
    if(briefing())return load();
    highlight();
    if(!report){
      body.replaceChildren();node(body,'p','ix-sub','Loading class records…');
      return load();
    }
    draw();
    if(wasBrief||tab==='chat'||tab==='aggregate')load(true);
    else if(tab==='transfer')loadTransfer();
    else if(tab==='verification')loadQueue();
  }
  async function loadTransfer(){
    if(!report?.members.length)return;
    const run=++transferRequest;
    const current=()=>run===transferRequest&&tab==='transfer'&&report&&!leaving&&!page.hidden&&!dialog.open;
    try{
      const next=await api(transferURL);
      if(!current()||JSON.stringify(next)===JSON.stringify(transferData))return;
      transferData=next;transferError=false;
    }catch{
      if(!current()||transferError)return;
      transferData=null;transferError=true;
    }
    draw();
  }
  async function loadQueue(){
    if(!report?.members.length||queueLoading)return;
    queueLoading=true;
    const run=++queueRequest;
    const current=()=>run===queueRequest&&tab==='verification'&&report&&!leaving&&!page.hidden&&!dialog.open;
    try{
      const next=await api(queueURL);
      if(!current()||JSON.stringify(next)===JSON.stringify(queueData))return;
      queueData=next;queueError=false;
    }catch{
      if(!current()||queueError)return;
      queueData=null;queueError=true;
    }finally{if(run===queueRequest)queueLoading=false;}
    draw();
  }
  // Quiet by default: failed and overdue checks are the only group shown
  // open. Students are listed by name inside each group, never ranked by
  // how many checks they have. Unknown states or roster views are dropped.
  const queueStates={
    failed:['risk','Check failed'],overdue:['risk','Overdue'],due:['mid','Due this week'],
    scheduled:['none','Scheduled'],passed:['ok','Passed independently']
  };
  function verificationGroups(rows,members,only=''){
    const names=new Map((members||[]).map(m=>[m.view,m.name]));
    const groups=[['attention','Needs attention',['failed','overdue']],
      ['due','Due this week',['due']],['scheduled','Scheduled for a later week',['scheduled']],
      ['passed','Passed independently',['passed']]].map(([key,title,states])=>
      ({key,title,states,students:new Map(),count:0}));
    for(const row of rows||[]){
      if(!names.has(row?.view)||!Object.hasOwn(queueStates,row.state))continue;
      if(only&&row.view!==only)continue;
      const group=groups.find(g=>g.states.includes(row.state));
      if(!group.students.has(row.view))
        group.students.set(row.view,{view:row.view,name:names.get(row.view),items:[]});
      group.students.get(row.view).items.push(row);
      group.count++;
    }
    for(const group of groups){
      group.students=[...group.students.values()]
        .sort((a,b)=>a.name.localeCompare(b.name,'en-GB'));
      for(const student of group.students)
        student.items.sort((a,b)=>(a.due_on||'9999').localeCompare(b.due_on||'9999')||
          String(a.label).localeCompare(String(b.label),'en-GB'));
    }
    return groups;
  }
  function queueRows(host,group){
    for(const student of group.students){
      const block=box(host,'ix-queue-student');
      node(block,'strong','',student.name);
      for(const row of student.items){
        const line=box(block,'ix-line ix-queue-item');
        node(line,'span','',row.label);
        const [tone,text]=queueStates[row.state];
        flag(line,tone,text);
        const when=row.state==='passed'&&row.last_on?'Checked '+fmt(row.last_on):
          row.due_on?(row.state==='failed'?'Next check week of ':'Due week of ')+fmt(row.due_on):'';
        node(line,'small','',when+(row.stage?' · '+row.stage+' passed so far':''));
      }
    }
  }
  function queuePanel(){
    if(queueError){
      const failure=box(body,'ix-empty');
      node(failure,'p','','Verification checks could not load. Other reports are available.');
      btn(failure,'Retry',()=>{queueError=false;draw();loadQueue();},'ix-quiet','refresh');return;
    }
    if(!queueData){
      node(body,'p','ix-sub','Checking independent checks…').setAttribute('role','status');return;
    }
    const groups=verificationGroups(queueData.rows,report.members,learner);
    if(!groups.some(g=>g.count)){
      empty(body,queueData.holiday?'School holiday — no checks fall due and nothing is overdue.':
        'No independent checks yet. They are scheduled from mistakes in daily, chapter and paper work.');
      return;
    }
    node(body,'p','ix-sub','Shanghai date '+queueData.day+
      (queueData.holiday?' · School holiday: nothing falls due or overdue.':''));
    const [attention,...quiet]=groups;
    const card=box(body,'ix-panel ix-queue');
    const head=box(card,'ix-line');
    node(head,'h3','','Needs attention');
    flag(head,attention.count?'risk':'ok',attention.count?attention.count+' to look at':'All quiet');
    if(attention.count)queueRows(card,attention);
    else node(card,'p','ix-sub','No failed or overdue checks. Nothing needs you here.');
    for(const group of quiet){
      if(!group.count)continue;
      const fold=node(body,'details','ix-panel ix-queue ix-queue-fold');
      const summary=node(fold,'summary','ix-line');
      node(summary,'h3','',group.title);
      node(summary,'small','',group.count+(group.count===1?' check':' checks')+' · '+
        group.students.length+(group.students.length===1?' student':' students'));
      queueRows(fold,group);
    }
  }
  // Compute the class snapshot as soon as the queue arrives. Keep only
  // safe card values here, and discard responses for a previous roster.
  async function loadAggregate(){
    if(!report?.members.length||aggregateLoading||!window.AggregateStats)return;
    aggregateLoading=true;
    const run=++aggregateRequest;
    try{
      const queue=await api(queueURL).catch(()=>null);
      if(run!==aggregateRequest||tab!=='aggregate'||!report||leaving||page.hidden||dialog.open)return;
      const next=window.AggregateStats.compute({
        members:report.members,day:queue?.day,queueRows:queue?.rows});
      if(JSON.stringify(next)===JSON.stringify(aggregateData))return;
      aggregateData=next;
    }finally{if(run===aggregateRequest)aggregateLoading=false;}
    draw();
  }
  function aggregatePanel(){
    if(!window.AggregateStats){
      empty(body,'Aggregate totals are unavailable in this build. Other reports are available.');return;
    }
    if(!aggregateData){
      node(body,'p','ix-sub','Adding up the class totals…').setAttribute('role','status');return;
    }
    if(!aggregateData.available){
      const failure=box(body,'ix-empty');
      node(failure,'p','','The verification snapshot is unavailable. Other reports are available.');
      btn(failure,'Retry',()=>{aggregateData=null;draw();loadAggregate();},'ix-quiet','refresh');return;
    }
    const grid=box(body,'ix-aggregate');
    for(const card of aggregateData.cards){
      const cell=box(grid,'ix-panel ix-aggregate-card');
      node(cell,'span','ix-aggregate-label',card.label);
      node(cell,'b','ix-aggregate-value'+(card.suppressed?' ix-aggregate-small':''),card.display);
      node(cell,'p','ix-sub',card.detail);
    }
    const date=aggregateData.day?' · '+aggregateData.day+' Shanghai':'';
    node(body,'p','ix-sub ix-aggregate-note','Verification snapshot'+date);
  }
  function resetChat(){
    chatRequest++;chatData=null;chatError=false;chatLoading=false;
  }
  const chatUnavailable=()=>tab==='chat'&&chatData?.enabled!==true;
  async function loadChat(){
    if(!teacher||tab!=='chat'||!report?.members.length||chatLoading)return;
    chatLoading=true;
    const run=++chatRequest,roster=report;
    const current=()=>run===chatRequest&&teacher&&tab==='chat'&&report===roster&&!leaving&&!page.hidden&&!dialog.open;
    try{
      const response=await api(chatURL);
      if(!current())return;
      const next=chatSnapshot(response,roster.members);
      if(JSON.stringify(next)===JSON.stringify(chatData))return;
      chatData=next;chatError=false;
    }catch{
      if(!current()||chatError)return;
      chatData=null;chatError=true;
    }finally{if(run===chatRequest)chatLoading=false;}
    draw();
  }
  // Possibility hints, grouped by student name and never ranked by score
  // or count. Unknown levels/views and malformed rows are dropped, so a
  // bad payload shows less, never something invented.
  const chatLevels={low:['none','Low possibility'],medium:['mid','Medium possibility'],
    high:['risk','High possibility']};
  // Match the report's fixed surface list. Discard every field not used by
  // this view, including any unsolicited scores, names or answer text.
  const chatLabels=new Set(['Arrays · Trace','Arrays','Loops','Daily practice',
    'Chapter practice','Homework','Paper practice','Programming']);
  const chatDay=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  function chatSnapshot(data,members){
    if(data?.enabled===false)return {enabled:false};
    if(data?.enabled!==true||!Array.isArray(data.rows)||!chatDay(data.day))
      throw Error('Unavailable hints');
    const views=new Set(members.map(m=>m.view)),rows=[];
    const cutoff=Date.parse(data.day)-90*86400000;
    for(const row of data.rows){
      if(!row||!views.has(row.view)||typeof row.level!=='string'||!Object.hasOwn(chatLevels,row.level)||
         !chatLabels.has(row.label)||!chatDay(row.day)||row.day>data.day||Date.parse(row.day)<cutoff||
         !Array.isArray(row.reasons_en)||!row.reasons_en.length||
         !row.reasons_en.every(s=>typeof s==='string'&&s.trim())||typeof row.action_en!=='string')continue;
      const {view,level,label,day,reasons_en,action_en}=row;
      rows.push({view,level,label,day,reasons_en,action_en});
    }
    if(data.rows.length&&!rows.length)throw Error('Unavailable hints');
    return {enabled:true,day:data.day,rows};
  }
  function chatGroups(rows,members,only=''){
    const names=new Map((members||[]).map(m=>[m.view,m.name]));
    const students=new Map();
    for(const row of rows||[]){
      if(!names.has(row?.view)||!Object.hasOwn(chatLevels,row.level))continue;
      if(only&&row.view!==only)continue;
      if(!students.has(row.view))
        students.set(row.view,{view:row.view,name:names.get(row.view),items:[]});
      students.get(row.view).items.push(row);
    }
    const groups=[...students.values()]
      .sort((a,b)=>a.name.localeCompare(b.name,'en-GB'));
    for(const student of groups)
      student.items.sort((a,b)=>String(b.day||'').localeCompare(String(a.day||''))||
        String(a.label||'').localeCompare(String(b.label||''),'en-GB'));
    return groups;
  }
  function chatPanel(){
    if(chatError){
      const failure=box(body,'ix-empty');
      node(failure,'p','','Possibility hints could not load. Other reports are available.');
      btn(failure,'Retry',()=>{chatError=false;draw();loadChat();},'ix-quiet','refresh');return;
    }
    if(!chatData){
      node(body,'p','ix-sub','Checking possibility hints…').setAttribute('role','status');return;
    }
    if(chatData.enabled!==true){
      empty(body,'Not switched on. Hints stay off until the privacy review approves collection; nothing is being recorded.');
      return;
    }
    const groups=chatGroups(chatData.rows,report.members,learner);
    if(!groups.length){
      empty(body,'Nothing to look at. Weak signals are never shown, so an empty list is the normal state.');
      return;
    }
    node(body,'p','ix-sub','Shanghai date '+chatData.day+
      ' · Hints expire after 90 days.');
    for(const student of groups){
      const card=box(body,'ix-panel ix-queue ix-chat');
      const head=box(card,'ix-line');
      node(head,'h3','',student.name);
      node(head,'small','',student.items.length+(student.items.length===1?' hint':' hints'));
      for(const row of student.items){
        const block=box(card,'ix-queue-student ix-chat-item');
        const line=box(block,'ix-line ix-queue-item');
        node(line,'span','',row.label||'Answer');
        const [tone,text]=chatLevels[row.level];
        flag(line,tone,text+' of AI help');
        node(line,'small','',row.day?'Submitted '+fmt(row.day):'');
        const reasons=node(block,'ul','ix-chat-reasons');
        for(const reason of row.reasons_en||[])node(reasons,'li','',reason);
        if(row.action_en)node(block,'p','ix-sub ix-chat-action',row.action_en);
      }
    }
  }
  function draw(){
    const stats=el('ix-stats');stats.replaceChildren();
    const weak=report.tracking.filter(t=>t.rows.some(x=>x.status==='Needs Review')).length;
    const pending=assignments.filter(x=>x.active).length;
    const metrics=(tab==='aggregate'||chatUnavailable())?[]:[[report.members.length,'school','Students',''],[weak,'bulb','Topics to review',''],
      [report.questions.length,'clipboard-check','Questions marked',''],[pending,'clock','Open follow-ups','']];
    if(tab==='transfer'&&transferData){
      const roster=new Set(report.members.map(m=>m.view)),due=new Set(),ready=new Set();
      for(const topic of transferData.topics)for(const r of topic.rows){
        if(!r.due||!roster.has(r.view))continue;
        due.add(r.view);
        if(eligibleQuestions(r,assignments).length)ready.add(r.view);
      }
      metrics[1]=[due.size,'bulb','Checks due',''];
      metrics[2]=[ready.size,'clipboard-check','Ready to practise',''];
    }
    if(tab==='verification'&&queueData){
      const roster=new Set(report.members.map(m=>m.view));
      const count=states=>new Set(queueData.rows
        .filter(r=>r&&roster.has(r.view)&&states.includes(r.state)).map(r=>r.view)).size;
      metrics[1]=[count(['failed','overdue']),'bulb','Need attention',''];
      metrics[2]=[count(['due']),'clipboard-check','Due this week',''];
      metrics[3]=[count(['passed']),'clock','Passed independently',''];
    }
    if(tab==='chat'&&chatData?.enabled===true){
      const rows=chatData.rows;
      metrics[1]=[new Set(rows.map(r=>r.view)).size,'bulb','Students to chat with',''];
      metrics[2]=[rows.length,'clipboard-check','Hints',''];
      metrics[3]=[90,'clock','Hint expiry (days)',''];
    }
    for(const [value,key,caption,unit] of metrics){
      const m=box(stats,'ix-stat');icon(m,key);const copy=box(m,'');
      node(copy,'span','',caption);node(copy,'b','',value);node(copy,'small','',unit);
    }
    el('ix-new').disabled=!report.members.length;
    highlight();
    body.replaceChildren();
    if(tab==='daily')dailySwitch();
    if(!report.members.length){empty(body,'No study profiles in this class yet.');return;}
    if(tab==='tasks'){tasks();return;}
    const top=box(body,'ix-line ix-description');
    const t=box(top,'');if(tab!=='daily')node(t,'h2','',heading[tab]);node(t,'p','ix-sub',guides[tab]);
    if(tab!=='aggregate'&&!chatUnavailable()){
      const select=node(top,'select','ix-select');select.setAttribute('aria-label','Filter by student');
      select.add(new Option('All students',''));
      for(const m of report.members)select.add(new Option(m.name,m.view));
      select.value=learner;
      select.onchange=()=>{learner=select.value;topicKey='';limit=12;draw();};
    }
    if(tab==='transfer'){transferPanel();return;}
    if(tab==='verification'){queuePanel();return;}
    if(tab==='aggregate'){aggregatePanel();return;}
    if(tab==='chat'){chatPanel();return;}
    const data=report[tab];
    if(!data.length){
      empty(body,{tracking:'No topics assessed yet.',history:'No parts matched to past paper questions yet.',questions:'No marked questions yet. Marks appear here as they are recorded.',daily:'No daily challenges yet. Topic results appear when students submit answers.'}[tab]);
      return;
    }
    matrix(data);
  }
  function empty(p,value){
    const c=box(p,'ix-empty');icon(c,'inbox');node(c,'p','',value);
  }
  const transferStages={
    history:['none','Earlier work'],retry:['risk','Needs correction'],pending:['none','Unmarked'],
    building:['mid','First pass'],verified:['ok','New question passed'],retained:['ok','Recheck passed']
  };
  // The server decides what counts as fresh for each learner. Do not infer it
  // from the shorter list of assignments or the current page of the matrix.
  function eligibleQuestions(r,tasks){
    if(!r?.due||!['building','verified'].includes(r.stage))return [];
    return [...new Set(r.options)].filter(id=>!tasks.some(t=>t.active&&t.view===r.view&&t.question_id===id));
  }
  function cohort(rows){
    const groups=new Map();
    for(const row of rows){
      for(const id of row.available){
        if(!groups.has(id))groups.set(id,{id,people:[],votes:0});
        const g=groups.get(id);
        g.people.push(row);
        if(row.target?.question_id===id)g.votes++;
      }
    }
    return [...groups.values()].sort((a,b)=>b.people.length-a.people.length||b.votes-a.votes)[0];
  }
  function transferPanel(){
    if(transferError){
      const failure=box(body,'ix-empty');node(failure,'p','','New question results could not load. Other reports are available.');
      btn(failure,'Retry',()=>{transferError=false;draw();loadTransfer();},'ix-quiet','refresh');return;
    }
    if(!transferData){
      node(body,'p','ix-sub','Checking new questions by topic…').setAttribute('role','status');return;
    }
    const members=new Map(report.members.filter(m=>!learner||m.view===learner).map(m=>[m.view,m.name]));
    const groups=[];
    for(const entry of transferData.topics){
      const rows=entry.rows.filter(r=>members.has(r.view)&&Object.hasOwn(transferStages,r.stage))
        .map(r=>({...r,name:members.get(r.view),available:eligibleQuestions(r,assignments)}))
        .sort((a,b)=>(a.next_on||'9999').localeCompare(b.next_on||'9999')||a.name.localeCompare(b.name,'en-GB'));
      if(!rows.length)continue;
      groups.push({...entry,rows,title:window.StudyPlan.topicName(entry.topic)});
    }
    if(!groups.length){empty(body,'No results yet. Progress will appear after students attempt exam questions linked to a topic.');return;}
    const accepts={
      '':()=>true,due:r=>r.due,retry:r=>r.stage==='retry',pending:r=>r.stage==='pending',
      pass:r=>['verified','retained'].includes(r.stage),history:r=>r.stage==='history'
    };
    const tags={'':'All',due:'Due',retry:'To correct',pending:'Unmarked',pass:'Passed',history:'Earlier work'};
    window.EvidenceSignal?.legend(body);
    const bar=box(body,'ix-line ix-transfer-filters');
    const tools=box(bar,'ix-seg');
    for(const [key,title] of Object.entries(tags)){
      const n=groups.filter(g=>g.rows.some(accepts[key])).length;
      const b=btn(tools,title+' '+n,()=>{
        filter=key;topicKey='';limit=12;draw();
        body.querySelector('.ix-transfer-filters [aria-pressed=true]')?.focus({preventScroll:true});
      },'ix-seg-btn');
      b.dataset.filter=key;b.setAttribute('aria-pressed',String(filter===key));
    }
    node(bar,'small','','Topic counts · Shanghai date '+transferData.day);
    const ranked=[];
    for(const group of groups){
      const rows=group.rows.filter(accepts[filter]);
      if(!rows.length)continue;
      const due=rows.filter(r=>r.due).length;
      const ready=rows.filter(r=>r.available.length).length;
      const retry=rows.filter(r=>r.stage==='retry').length;
      ranked.push({...group,rows,due,ready,retry});
    }
    ranked.sort((a,b)=>b.ready-a.ready||b.due-a.due||b.retry-a.retry||a.chapter-b.chapter);
    if(!ranked.length){empty(body,'No topics match these filters.');return;}
    const split=box(body,'ix-transfer');
    const panel=box(split,'ix-panel ix-transfer-list');
    const right=box(split,'ix-panel ix-transfer-detail');
    const active=ranked.find(g=>g.topic===topicKey)||ranked[0];topicKey=active.topic;
    node(panel,'h3','','Topics · '+ranked.length);
    for(const g of ranked.slice(0,limit)){
      const b=btn(panel,'',()=>{
        topicKey=g.topic;
        for(const sibling of panel.querySelectorAll('.ix-transfer-topic'))sibling.setAttribute('aria-pressed',String(sibling===b));
        transferDetail(g,right);
        if(matchMedia('(max-width:900px)').matches)right.scrollIntoView({block:'start'});
      },'ix-transfer-topic');
      b.dataset.topic=g.topic;b.setAttribute('aria-pressed',String(g===active));
      const copy=box(b,'');
      node(copy,'b','',g.title);
      node(copy,'small','','Ch. '+g.chapter+' · '+g.rows.length+' with records');
      if(g.due)flag(b,g.ready?'mid':'none',g.due+' due');
      else if(g.retry)flag(b,'risk',g.retry+' to correct');
      else icon(b,'chevron-right');
    }
    if(limit<ranked.length)btn(panel,'Show more topics',()=>{limit+=12;draw();},'ix-more','chevron-down');
    transferDetail(active,right);
  }
  function transferMark(host,mark,caption){
    const card=box(host,'ix-proof');
    node(card,'small','',caption+(mark?.day?' · '+mark.day:''));
    if(!mark){node(card,'p','ix-sub','No comparable mark');return;}
    node(card,'strong','',label(mark.question_id));
    const info=box(card,'ix-proof-marks');
    if(mark.basis==='parts'&&mark.parts?.length){
      for(const p of mark.parts)node(info,'span','',p.part+' '+p.score+'/'+p.max_marks);
    }else node(info,'span','','Whole question · '+mark.score+'/'+mark.max_marks);
    const source=mark.source==='teacher'?'Teacher':mark.source==='ai'?'AI practice':'';
    node(card,'small','',[mark.first?'First attempt':'Previous attempt',mark.passed?'Passed':'Below target',source].filter(Boolean).join(' · '));
  }
  function transferDetail(g,right){
    right.replaceChildren();
    const pick=cohort(g.rows);
    const group=new Set(pick?.people.map(r=>r.view));
    const title=box(right,'ix-line');
    node(title,'h3','',g.title);
    node(title,'small','','Ch. '+g.chapter+' · '+g.rows.length+(g.rows.length===1?' student':' students'));
    const prompt=box(right,'ix-transfer-proposal');
    if(pick){
      const lead=box(prompt,'ix-line');
      node(lead,'strong','',label(pick.id)+(group.size>1?' · Shared new question':' · Suggested new question'));
      const cta=btn(lead,'Preview assignment · '+group.size,()=>compose({topic:g.topic,transfer:true,views:[...group],preferred:pick.id}),'ix-main','book-2');
      cta.dataset.question=pick.id;
      const n=g.ready-group.size;
      const names=pick.people.slice(0,6).map(r=>r.name).join(', ')+(group.size>6?' and others, '+group.size+' in total':'');
      node(prompt,'p','','Selected · '+names+'. '+(n?(n===1?'One student needs':n+' students need')+' a different question. Assign it below.':'Confirm to send.'));
    }else{
      node(prompt,'strong','',g.due?'No new questions available':'No checks due');
      node(prompt,'p','',g.due?'All questions have been used or assigned. See each student’s record below.':'Checks are scheduled after a pass, by Shanghai date. Unmarked work, corrections and earlier records do not trigger new questions.');
    }
    const list=box(right,'ix-transfer-people');
    const order=r=>group.has(r.view)?0:r.available.length?1:r.due?2:r.stage==='retry'?3:r.stage==='pending'?4:5;
    const rows=[...g.rows].sort((a,b)=>order(a)-order(b));
    for(const [i,r] of rows.entries()){
      const details=node(list,'details','ix-transfer-person');
      details.open=i===0;
      const line=node(details,'summary');
      const [tone,status]=transferStages[r.stage];
      node(line,'strong','',r.name);flag(line,tone,status);
      const next=r.due?(r.available.length?group.has(r.view)?'Selected':'Choose another':r.options?.length?'Assigned':'No new questions'):
        r.next_on?r.next_on+' · eligible':r.stage==='history'?'Reference only':'';
      node(line,'small','',next);
      icon(line,'chevron-down');
      const evidence=box(details,'ix-transfer-evidence');
      if(r.stage==='history'){
        node(evidence,'p','ix-sub','The practice date is unknown. Use this record only as a guide for revision.');
      }else if(r.stage==='pending'){
        node(evidence,'p','ix-sub','The latest answer is awaiting a mark. The check is on hold.');
      }
      if(r.latest||r.prior){
        const pair=box(evidence,'ix-proof-pair');
        transferMark(pair,r.prior,'Previous');
        transferMark(pair,r.latest,r.stage==='pending'?'Last marked attempt':'Latest mark');
      }
      const review=['history','retry'].includes(r.stage)&&r.target;
      if(review?.focus)node(evidence,'p','ix-sub',en(review.focus));
      const actions=box(evidence,'ix-line');
      if(review)btn(actions,label(review.question_id)+' · Question and mark scheme',()=>paper(review.question_id,g.title),'ix-link','eye');
      if(r.due&&r.next_on)node(actions,'small','','Check due '+r.next_on);
      if(r.available.length)btn(actions,'Select question',()=>compose({topic:g.topic,transfer:true,views:[r.view],
        preferred:r.available[0]}),'ix-link','book-2');
      else if(r.due)node(actions,'small','',r.options?.length?'Follow-up already assigned.':'No new questions left for this topic.');
    }
  }
  function status(group,id){
    const all=group.rows.filter(x=>x.view===id);
    const r=all[0];
    if(!r)return {state:'none',text:'—',detail:'No record'};
    if(tab==='tracking'){
      const [state,text]=levels[r.status]||levels['Not Assessed'];
      return {state,text,detail:text};
    }
    if(tab==='daily'){
      const [state,text]=r.confirmed?['ok','Later pass']:r.first_correct?['ok','First try']:r.passed?['mid','Retried']:['risk','Retry'];
      return {state,text,confirmed:r.confirmed,detail:fmt(r.day)+' · '+r.tries+(r.tries===1?' attempt · ':' attempts · ')+text};
    }
    if(tab==='history'){
      const missed=p=>{const [score,total]=p.score.split('/').map(Number);return score<total;};
      const loss=all.filter(x=>!x.provisional).flatMap(x=>x.points).filter(missed).length;
      const text=loss?loss+(loss===1?' part below full marks':' parts below full marks'):all.some(x=>x.provisional)?'Check needed':'Full marks';
      return {state:loss?'risk':all.some(x=>x.provisional)?'mid':'ok',text,
        detail:all.map(x=>(x.provisional?'Check · ':'')+x.points.map(p=>p.part+' '+p.score).join(', ')).join(' | ')};
    }
    const state=r.score*5<group.max_marks*4?'risk':'ok';
    const text=r.score+'/'+group.max_marks;
    return {state,text,detail:(r.attempts>1?'First '+r.first+' → latest '+text:text)+' · '+(r.source==='teacher'?'Teacher':'AI')+' · '+fmt(r.last_at)};
  }
  function selectedCount(g){
    if(filter==='retry')return g.cells.filter(c=>c.state==='mid').length+' passed after retrying';
    if(filter==='confirmed')return g.cells.filter(c=>c.confirmed).length+' passed later';
    return g.risk.length+(g.risk.length===1?' needs follow-up':' need follow-up');
  }
  function matrix(data){
    const members=report.members.filter(m=>!learner||m.view===learner);
    const groups=data.map(g=>{
      const cells=members.map(m=>({...m,...status(g,m.view)}));
      const risk=cells.filter(x=>x.state==='risk');
      const title=g.question_id?label(g.question_id):tab==='daily'?window.StudyPlan.topicName(g.topic):en(g.topic);
      return {key:g.question_id||g.chapter+'-'+g.topic,raw:g,title,cells,risk};
    }).sort((a,b)=>b.risk.length-a.risk.length||b.cells.filter(x=>x.state==='mid').length-a.cells.filter(x=>x.state==='mid').length);
    const split=box(body,'ix-split'),panel=box(split,'ix-panel'),right=box(split,'ix-panel ix-focus');
    const controls=box(panel,'ix-line ix-filters');
    const filters=box(controls,'ix-seg');
    const subsets={'':groups,risk:groups.filter(g=>g.risk.length)};
    const modes=[['','All'],['risk','Follow up']];
    if(tab==='daily'){
      subsets.retry=groups.filter(g=>g.cells.some(c=>c.state==='mid'));
      subsets.confirmed=groups.filter(g=>g.cells.some(c=>c.confirmed));
      modes.push(['retry','Passed on retry'],['confirmed','Passed later']);
      filters.classList.add('ix-daily-filters');
    }
    for(const [k,str] of modes){
      const b=btn(filters,str+' '+subsets[k].length,()=>{filter=k;topicKey='';limit=12;draw();},'ix-seg-btn');
      b.dataset.filter=k;b.setAttribute('aria-pressed',filter===k);
    }
    const rows=subsets[filter]||groups;
    const no=rows.length===0;
    if(no){empty(panel,'No results match these filters.');right.hidden=true;return;}
    const target=rows.find(r=>r.key===topicKey)||rows[0];topicKey=target.key;
    const itemLabel=tab==='tracking'||tab==='daily'?'Topic':'Question';
    const scroller=box(panel,'ix-scroll');
    const table=node(scroller,'table','ix-table');table.setAttribute('aria-label','Results by student');
    const tr=node(node(table,'thead'),'tr');
    node(tr,'th','',itemLabel).scope='col';
    for(const m of members){
      const th=node(tr,'th','',m.name);th.title=m.name;th.scope='col';
    }
    const tbody=node(table,'tbody');
    function pick(row,entry,id){
      topicKey=entry.key;
      for(const tr of tbody.rows)tr.classList.toggle('is-picked',tr===row);
      detail(entry,right,id);
      if(matchMedia('(max-width:1050px)').matches)right.scrollIntoView({block:'nearest'});
    }
    for(const g of rows.slice(0,limit)){
      const row=node(tbody,'tr',g===target?'is-picked':'');
      const cell=node(row,'th');cell.scope='row';
      const name=btn(cell,g.title,()=>pick(row,g),'ix-key');
      name.title=g.title;
      const info=g.raw.chapter?'Ch. '+g.raw.chapter+' · ':'';
      const summary=filter||g.risk.length?selectedCount(g):'Details';
      node(cell,'small','',info+summary);
      for(const c of g.cells){
        const button=btn(node(row,'td'),c.text,()=>pick(row,g,c.view),'ix-cell '+c.state);
        button.title=c.detail;button.setAttribute('aria-label',c.name+' '+g.title+' '+c.detail);
      }
    }
    if(rows.length>limit)btn(panel,'Show '+Math.min(rows.length-limit,12)+' more',()=>{limit+=12;draw();},'ix-more','chevron-down');
    node(panel,'p','ix-keynote','A dash means no record. Select a coloured cell for details.');
    detail(target,right);
  }
  function detail(g,right,focus=null){
    right.replaceChildren();
    const src=g.raw;
    node(right,'span','ix-kicker',src.question_id?'PAPER '+(src.question_id.split('_')[2]?.[0]||'?')+'  /  '+src.max_marks+' marks':'Student details');
    node(right,'h3','',g.title);
    if(src.question_id){
      node(right,'p','ix-sub',en(src.topic));
      btn(right,'Question and mark scheme',()=>paper(src.question_id,src.topic),'ix-link','book-2');
    }
    const known=g.cells.filter(x=>x.state!=='none');
    const tally=box(right,'ix-line ix-count');
    node(tally,'strong','',selectedCount(g));
    node(tally,'small','',known.length+' / '+g.cells.length+' with records');
    const band=box(right,'ix-band');
    for(const s of ['risk','mid','ok','none']){
      const n=g.cells.filter(c=>c.state===s).length;
      if(n)node(band,'span',s).style.flexGrow=n;
    }
    const rows=box(right,'ix-people');
    const selected=g.cells.find(c=>c.view===focus);
    const order={risk:0,mid:1,ok:2,none:3};
    const priority=c=>filter==='retry'&&c.state==='mid'||filter==='confirmed'&&c.confirmed?-1:order[c.state];
    for(const c of [...g.cells].sort((a,b)=>(b===selected)-(a===selected)||priority(a)-priority(b))){
      const row=box(rows,'ix-person'+(c===selected?' ix-highlight':''));
      const head=box(row,'ix-line');
      node(head,'b','',c.name);flag(head,c.state,c.text);
      if(c.detail!==c.text&&c.state!=='none')node(row,'p','ix-sub',c.detail);
    }
    const suggested=filter==='retry'?g.cells.filter(c=>c.state==='mid'):filter==='confirmed'?[]:g.risk;
    const views=focus?[focus]:suggested.map(m=>m.view);
    const top=g.raw.topic;
    const ids=src.question_id?[src.question_id]:null;
    const tip=focus?'Selected · '+selected.name:views.length?views.length+(views.length===1?' student':' students')+' selected · '+(filter==='retry'?'Passed on retry':'Follow-up needed'):'Choose students and a question';
    node(right,'p','ix-sub ix-choice',tip);
    btn(right,views.length?'Assign follow-up · '+views.length:'Choose students',()=>compose({ids,views,topic:top}),'ix-main','send');
  }
  function paper(id,title){
    window.Community.teacherPaper(id,title?en(title):label(id));
  }
  function batches(){
    const groups=new Map();
    for(const item of assignments){
      let group=groups.get(item.id);
      if(!group){group={id:item.id,qid:item.question_id,at:item.created_at,rows:[]};groups.set(group.id,group);}
      group.rows.push(item);
    }
    return [...groups.values()].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  }
  function counts(p,label,entries){
    const count=box(p,'ix-counts');node(count,'strong','',label);
    for(const [n,v] of entries){
      const c=box(count,'');node(c,'b','',n);node(c,'span','',v);
    }
  }
  function tasks(){
    const info=box(body,'ix-line ix-description'),copy=box(info,'');
    node(copy,'h2','',heading.tasks);node(copy,'p','ix-sub',guides.tasks);
    const groups=batches();
    const pairs=assignments.filter(x=>!x.cancelled&&x.previous!=null&&x.score!=null);
    const stats=box(body,'ix-results');
    const one=box(stats,'ix-panel');
    node(one,'h3','','After follow-up');
    if(pairs.length){
      counts(one,pairs.length+' comparisons',[[pairs.filter(x=>x.score>x.previous).length,'Higher'],[pairs.filter(x=>x.score===x.previous).length,'Same'],[pairs.filter(x=>x.score<x.previous).length,'Lower']]);
    }
    node(one,'p','ix-sub',pairs.length?'Each comparison uses the last mark before assignment and the first mark afterwards for one student, question and batch.':'Both full marks must be valid. Withdrawn batches are excluded.');
    const two=box(stats,'ix-panel');
    node(two,'h3','','After a helpful vote');
    if(impact.ready)counts(two,impact.pairs+' comparisons',[[impact.improved,'Higher'],[impact.unchanged,'Same'],[impact.lower,'Lower']]);
    node(two,'p','ix-sub',impact.ready?'Each student and question counts once. Compares adjacent valid attempts before and after a helpful vote. A change does not establish cause.':'Requires three students with valid marks on the same question before and after a helpful vote.');
    if(!groups.length){empty(body,'No follow-ups yet. Choose students under Topics or Exam marks.');return;}
    for(const group of groups.slice(0,limit)){
      const nodeBox=box(body,'ix-panel ix-batch');
      const top=box(nodeBox,'ix-line'),data=box(top,'');
      const cancelled=group.rows.every(x=>x.cancelled);
      const finished=group.rows.filter(x=>x.score!=null).length;
      const active=group.rows.some(x=>x.active);
      node(data,'b','',label(group.qid));
      const lead=group.rows[0];
      if(lead.focus_topic)node(data,'p','ix-sub',window.StudyPlan.topicName(lead.focus_topic)+' · '+en(lead.focus));
      node(data,'small','ix-sub',fmt(group.at)+' assigned · '+finished+' / '+group.rows.length+' marked');
      const checks=group.rows.map(r=>r.feedback_check).filter(Boolean);
      if(checks.length){
        const passed=checks.filter(c=>c.status==='passed').length;
        node(data,'p','ix-sub','Optional practice · '+passed+' passed out of '+checks.length+' started');
      }
      const controls=box(top,'ix-tools');
      flag(controls,cancelled?'none':active?'mid':'ok',cancelled?'Withdrawn':active?'Open':finished===group.rows.length?'Complete':'Closed');
      if(active)btn(controls,'Withdraw',()=>cancel(group),'ix-link ix-cancel');
      const scroller=box(nodeBox,'ix-scroll');
      const table=node(scroller,'table','ix-table ix-review');
      const header=node(node(table,'thead'),'tr');
      for(const title of ['Student','Before','First','Latest','Change','Progress'])node(header,'th','',title).scope='col';
      const rows=node(table,'tbody');
      for(const r of group.rows){
        const tr=node(rows,'tr');
        node(tr,'th','',name(r.view)).scope='row';
        for(const num of [r.previous,r.score,r.latest])node(tr,'td','',describe(num,r.max_marks));
        const delta=r.previous!=null&&r.score!=null?r.score-r.previous:null;
        node(tr,'td',delta>0?'ix-up':delta<0?'ix-down':'',delta==null?'—':(delta>0?'+':'')+delta+(Math.abs(delta)===1?' mark':' marks'));
        const progress=node(tr,'td','',r.cancelled?'Withdrawn':r.score!=null?'Marked':r.superseded?'Closed':r.attempted?'Submitted · unmarked':'Not started');
        const c=r.feedback_check;
        if(c){
          const result=c.status==='passed'?(c.tries===1?'Passed first try':'Passed with a hint'):
            c.status==='retry'?'Still practising':'Needs review';
          const target=c.skill.related?'Related practice':'Part '+c.skill.part;
          node(progress,'small','fc-progress fc-'+c.status,result);
          node(progress,'small','fc-topic',target+' · '+c.skill.label);
        }
      }
    }
    if(groups.length>limit)btn(body,'More batches',()=>{limit+=12;draw();},'ix-more','chevron-down');
    node(body,'p','ix-sub','Independent practice or answers awaiting marking may show as unmarked. Missing marks never count as zero.');
  }
  function popup(caption,cls=''){
    dialog.replaceChildren();dialog.className='ix ix-modal '+cls;
    const row=box(dialog,'ix-line');
    node(row,'h2','',caption).id='ix-title';
    btn(row,'',()=>dialog.close(),'ix-close','x').setAttribute('aria-label','Close');
    dialog.showModal();dialog.scrollTop=0;
  }
  async function send(url,method,payload,err,check=null){
    const fields=[...dialog.querySelectorAll('button,input,select')].filter(n=>!n.disabled);
    fields.forEach(n=>n.disabled=true);dialog.oncancel=e=>e.preventDefault();err.textContent='';
    try{
      if(check){
        await check();
        if(!dialog.open||!dialog.contains(err)||leaving)return;
      }
      await api(url,method,payload);
      if(!dialog.isConnected||!dialog.open||leaving||!dialog.contains(err))return;
      dialog.close();
      const message=payload?'Assigned '+label(payload.question_id)+' to '+payload.views.length+
        (payload.views.length===1?' student.':' students.'):'Assignment withdrawn.';
      page.querySelector('.ix-notice')?.remove();
      const notice=node(page,'div','ix-notice',message);
      notice.setAttribute('role','status');
      setTimeout(()=>notice.remove(),4000);
    }catch(e){
      err.textContent=failure(e);err.scrollIntoView({block:'nearest'});
    }finally{
      fields.forEach(n=>n.disabled=false);dialog.oncancel=null;
    }
  }
  function cancel(group){
    popup('Withdraw this batch?','ix-confirm');
    node(dialog,'p','',label(group.qid)+'  ·  '+group.rows.length+(group.rows.length===1?' student':' students'));
    node(dialog,'p','ix-sub','This batch will disappear from follow-up lists. Submitted work and marks will stay.');
    const err=node(dialog,'p','ix-error');err.setAttribute('role','alert');
    const footer=box(dialog,'ix-actions');
    btn(footer,'Keep',()=>dialog.close(),'ix-quiet');
    btn(footer,'Withdraw batch',()=>send('/v1/teacher/followups/'+group.id+'/cancel','PUT',undefined,err),'ix-main').id='ix-confirm';
  }
  function commonQuestions(plan,tasks,topic,views){
    const rows=plan.topics.find(g=>g.topic===topic)?.rows||[];
    const choices=views.map(v=>eligibleQuestions(rows.find(r=>r.view===v),tasks));
    return (choices[0]||[]).filter(id=>choices.every(ids=>ids.includes(id)));
  }
  // The published chapter describes the whole question. A reviewed link can
  // also describe a subpart of a question filed in a different chapter.
  function indexQuestions(available,topics){
    const links=new Map();
    for(const [key,refs] of Object.entries(topics)){
      for(const ref of refs){
        if(!links.has(ref.question_id))links.set(ref.question_id,[]);
        links.get(ref.question_id).push({key,name:window.StudyPlan.topicName(key),focus:en(ref.focus)});
      }
    }
    return available.map(q=>{
      const id=typeof q?.id==='string'?q.id:'';
      const refs=links.get(id)||[];
      const topic=typeof q?.topic==='string'?q.topic:'';
      const chapter=Number(/^chapter\s+([1-9]|1[0-9]|20)(?:\D|$)/i.exec(topic)?.[1]||0);
      const type=(typeof q?.task_type==='string'?q.task_type:'').replaceAll('_',' ');
      const parsed=/^(?:9618_)?([sw])(\d\d)_(\d\d)_q(\d+)$/i.exec(id);
      const month=parsed?(parsed[1].toLowerCase()==='s'?'June':'November'):'';
      const title=parsed?month.slice(0,3)+' 20'+parsed[2]+' · 9618/'+parsed[3]+' · Q'+parsed[4]
        :(label(id)||id||'Question');
      const words=[title,month,label(id),id,id.replaceAll('_',' '),en(topic),type,
        ...refs.flatMap(r=>[r.name,r.focus])].join(' ').normalize('NFKC').toLowerCase();
      return {q,chapter,title,refs,words,type:type.charAt(0).toUpperCase()+type.slice(1)};
    });
  }
  function findQuestions(entries,chapter,topic,paper,query){
    const search=query.normalize('NFKC').toLowerCase();
    const named=/\bch(?:apter)?\.?\s*(\d{1,2})\b/.exec(search);
    const terms=(named?search.replace(named[0],' '):search).trim().split(/\s+/);
    return entries.filter(({q,chapter:primary,refs,words})=>{
      if(paper&&q.paper!==paper)return false;
      if(named&&primary!==Number(named[1]))return false;
      if(topic&&!refs.some(r=>r.key===topic))return false;
      if(!topic&&chapter&&primary!==chapter)return false;
      return terms.every(raw=>{const term=raw.replace(/^((?:(?:9618_)?[sw]\d\d_\d\d_)?q)0+(\d+)$/,'$1$2');
        return /^(?:(?:9618_)?[sw]\d\d_\d\d_)?q\d+$/.test(term)?
        q.id===term||q.id.endsWith('_'+term):words.includes(term);});
    });
  }
  async function compose(options){
    if(!report||!teacher||dialog.open)return;
    const testing=!!options?.transfer;
    popup(testing?'Assign a new question':'Assign homework','ix-assignment');
    const area=box(dialog,'ix-compose');
    const msg=node(area,'p','ix-sub','Checking available questions…');
    let topics;
    try{
      const [catalog,current,links,plan]=await Promise.all([api('/v1/teacher/followup-bank'),api('/v1/teacher/followups'),
        window.StudyPlan.links().catch(()=>({})),testing?api(transferURL):null]);
      topics=links;
      if(options&&!options.ids){
        options.refs=links[options.topic]||[];
        options.ids=options.refs.map(r=>r.question_id);
      }
      if(!dialog.open||!dialog.contains(area)||leaving)return;
      bank=catalog.items;assignments=current.items;
      if(testing){
        const ids=commonQuestions(plan,assignments,options.topic,options.views);
        options.refs=options.refs.filter(r=>ids.includes(r.question_id)&&bank.some(q=>q.id===r.question_id));
        options.ids=options.refs.map(r=>r.question_id).sort((a,b)=>Number(b===options.preferred)-Number(a===options.preferred));
        if(!options.ids.includes(options.preferred)){
          msg.textContent='The questions or student list have changed. Close this window and choose again.';return;
        }
        topics={[options.topic]:options.refs};
      }
    }catch(e){msg.textContent=failure(e);return;}
    if(!bank.length){msg.textContent='No past paper questions are available yet.';return;}
    msg.remove();
    const picked=new Set(options?.views||[]);
    const suggested=(options?.ids||[]).map(id=>bank.find(q=>q.id===id)).filter(Boolean);
    const available=testing?suggested:[...suggested,...bank.filter(q=>!suggested.includes(q))];
    const indexed=indexQuestions(available,topics);
    const byId=new Map(indexed.map(entry=>[entry.q.id,entry]));
    const marked=new Set(suggested);
    const library=box(area,'ix-library');
    const bar=box(library,'ix-line');
    node(bar,'b','','1 · Choose a question');
    const total=node(bar,'small','ix-result-total');total.setAttribute('role','status');
    const filters=box(library,'ix-picker');
    function dropdown(id,name){
      const control=node(filters,'select','ix-select');control.id=id;
      control.setAttribute('aria-label',name);
      return control;
    }
    const chapter=dropdown('ix-chapter','Chapter');
    chapter.add(new Option('All chapters',''));
    const chapters=new Set(indexed.map(entry=>entry.chapter).filter(Boolean));
    for(const group of Object.values(topics))if(group.length)chapters.add(group[0].chapter);
    for(const n of [...chapters].sort((a,b)=>a-b)){
      chapter.add(new Option('Chapter '+n+' · '+navigation.chapterTitle(n),String(n)));
    }
    const focusFilter=dropdown('ix-focus-filter','Revision topic');
    const series=dropdown('ix-series','Select paper');
    for(let i=0;i<=4;i++)series.add(new Option(i?'Paper '+i:'All papers',String(i)));
    const search=node(filters,'input','ix-select');search.type='search';search.autocomplete='off';search.spellcheck=false;search.autocapitalize='none';search.enterKeyHint='search';
    search.placeholder='Year, topic or ID';search.setAttribute('aria-label','Filter questions');
    function availableTopics(){
      focusFilter.replaceChildren(new Option('All topics',''));
      for(const n of [...chapters].sort((a,b)=>a-b)){
        if(chapter.value&&+chapter.value!==n)continue;
        const group=document.createElement('optgroup');
        group.label='Chapter '+n+' · '+navigation.chapterTitle(n);
        for(const [topic,refs] of Object.entries(topics)){
          if(refs[0]?.chapter!==n)continue;
          group.append(new Option(window.StudyPlan.topicName(topic)+' · '+refs.length,topic));
        }
        if(group.children.length)focusFilter.append(group);
      }
      focusFilter.disabled=testing||focusFilter.options.length<2;
    }
    if(options?.refs?.length)chapter.value=String(options.refs[0].chapter);
    availableTopics();
    if(options?.refs?.length)focusFilter.value=options.topic;
    if(testing){chapter.disabled=true;series.disabled=true;search.disabled=true;}
    const results=box(library,'ix-question-list');results.id='ix-paper';
    results.setAttribute('role','radiogroup');results.setAttribute('aria-label','Question to assign');
    const plan=box(area,'ix-assignment-plan');
    const detail=box(plan,'ix-picked');
    const info=box(detail,'ix-picked-info');
    const preview=btn(detail,'Preview question and mark scheme',
      ()=>paper(selectedId,byId.get(selectedId)?.q.topic),'ix-link','eye');
    const line=box(plan,'ix-line');
    node(line,'b','','2 · Select students');
    const candidates=testing?report.members.filter(m=>options.views.includes(m.view)):report.members;
    const all=btn(line,'Select all available',()=>{
      const clear=selected().length===checks.filter(cb=>!cb.disabled).length;
      for(const cb of checks)if(!cb.disabled){
        cb.checked=!clear;
        if(clear)picked.delete(cb.value);else picked.add(cb.value);
      }
      count();
    },'ix-link');
    const roster=box(plan,'ix-checks');
    const checks=candidates.map(m=>{
      const row=node(roster,'label','ix-member');
      const cb=node(row,'input');cb.type='checkbox';cb.value=m.view;
      cb.onchange=()=>{if(cb.checked)picked.add(m.view);else picked.delete(m.view);count();};
      node(row,'span','',m.name);
      node(row,'small','','Assigned').hidden=true;
      return cb;
    });
    if(!checks.length)node(roster,'p','ix-sub','No students are available.');
    node(plan,'p','ix-note',testing?'Only new questions shared by this group are listed. Eligibility is checked again before sending.':
      'Students answer the whole question. Only new submissions count.');
    const err=node(plan,'p','ix-error');err.setAttribute('role','alert');
    const footer=box(plan,'ix-actions');
    btn(footer,'Cancel',()=>dialog.close(),'ix-quiet');
    const submit=btn(footer,'Assign',confirm,'ix-main','send');submit.id='ix-submit';
    let request,signature,selectedId=testing?options.preferred:
      options?.ids?.length===1&&suggested.length===1?suggested[0].id:'';
    function selected(){
      return checks.filter(cb=>cb.checked&&!cb.disabled).map(cb=>cb.value);
    }
    function count(){
      const n=selected().length,eligible=checks.filter(cb=>!cb.disabled).length;
      all.disabled=!eligible;all.textContent=n&&n===eligible?'Clear selection':'Select all available';
      submit.disabled=!selectedId||!n;
      submit.textContent=n?'Assign · '+n:'Assign';submit.prepend(icon(submit,'send'));
    }
    function recipients(){
      const entry=byId.get(selectedId);
      preview.disabled=!entry;
      info.replaceChildren();err.textContent='';
      if(entry){
        const {q,chapter:primary,refs,title}=entry;
        const focus=refs.find(r=>r.key===focusFilter.value);
        node(info,'strong','',title+' · '+q.max_marks+(q.max_marks===1?' mark':' marks'));
        node(info,'p','ix-sub',en(q.topic));
        if(focus?.focus)node(info,'p','ix-focus-note',focus.focus);
        else if(refs.length)node(info,'p','ix-focus-note',refs.map(r=>r.name).join(' · '));
        else if(entry.type)node(info,'p','ix-focus-note',entry.type+' · Whole question');
        if(focus&&primary&&primary!==topics[focus.key][0].chapter)
          node(info,'small','ix-cross','This topic covers part of a Chapter '+primary+' question.');
      }else{
        node(info,'strong','','No question selected');
        node(info,'p','ix-sub','Choose a question to check the marks and preview the original paper.');
      }
      for(const cb of checks){
        const active=assignments.some(x=>x.active&&x.question_id===selectedId&&x.view===cb.value);
        cb.disabled=active;cb.checked=!active&&picked.has(cb.value);
        cb.parentElement.querySelector('small').hidden=!active;
      }
      count();
    }
    function find(){
      const matches=findQuestions(indexed,+chapter.value,focusFilter.value,+series.value,search.value);
      const selectedAt=matches.findIndex(({q})=>q.id===selectedId);
      if(selectedAt<0)selectedId='';
      total.textContent=matches.length+(matches.length===1?' question':' questions');
      results.replaceChildren();
      if(!matches.length)node(results,'p','ix-no-match','No matches. Change a filter or try another search.');
      let shown=0;
      function more(batch){
        const end=Math.min(matches.length,shown+batch);
        const fragment=document.createDocumentFragment();
        for(const {q,title,chapter:primary,refs,type} of matches.slice(shown,end)){
          const row=node(fragment,'label','ix-question');
          const radio=node(row,'input');radio.type='radio';radio.name='ix-question';radio.value=q.id;
          radio.checked=q.id===selectedId;
          radio.onchange=()=>{if(radio.checked){selectedId=q.id;recipients();}};
          const copy=box(row,'');
          node(copy,'strong','',title);
          const tags=focusFilter.value?refs.filter(r=>r.key===focusFilter.value):refs;
          const topic=tags.map(r=>r.name).join(' · ')||type||navigation.chapterTitle(primary);
          const detail=focusFilter.value&&tags[0]?.focus;
          const sub=node(copy,'small','',detail||(primary?'Ch. '+primary+' · ':'')+topic);
          sub.title=sub.textContent;
          const marks=box(row,'ix-marks');
          node(marks,'b','',q.max_marks+(q.max_marks===1?' mark':' marks'));
          if(marked.has(q)&&!testing)node(marks,'small','','Suggested');
        }
        results.append(fragment);
        shown=end;
        if(shown<matches.length){
          const next=btn(results,'Show more · '+(matches.length-shown)+' remaining',()=>{
            const y=results.scrollTop;
            next.remove();more(24);results.scrollTop=y;
          },'ix-more');
        }
      }
      more(Math.max(24,selectedAt+1));
      const selectedRow=results.querySelector('input:checked')?.parentElement;
      results.scrollTop=selectedRow?Math.max(0,selectedRow.offsetTop+selectedRow.offsetHeight-results.clientHeight):0;
      recipients();
    }
    function confirm(){
      const views=selected();if(!views.length||!selectedId||submit.disabled)return;
      if(results.querySelector('input:checked')?.value!==selectedId)return;
      const key=JSON.stringify([selectedId,views,focusFilter.value]);
      if(signature!==key){
        request={request_id:crypto.randomUUID(),question_id:selectedId,views};
        if(focusFilter.value)request.focus_topic=focusFilter.value;
        if(testing)request.verify_topic=options.topic;
        signature=key;
      }
      const verify=async()=>{
        const [plan,current]=await Promise.all([api(transferURL),api('/v1/teacher/followups')]);
        if(request.focus_topic!==request.verify_topic||
           !commonQuestions(plan,current.items,request.verify_topic,views).includes(request.question_id)){
          throw new Error('Student eligibility or questions changed. Nothing was sent. Close this window and choose again.');
        }
      };
      send('/v1/teacher/followups','POST',request,err,testing?verify:null);
    }
    chapter.onchange=()=>{availableTopics();series.value='0';find();};
    focusFilter.onchange=series.onchange=find;
    search.oninput=e=>{if(!e?.isComposing)find();};
    search.addEventListener('compositionend',find);
    find();
  }
  let studentRequest=0,studentWork=null;
  let draftIds=new Set();
  // Keep the same buttons, focus, order and task counts when a draft changes.
  // Only unsubmitted required questions register a resumable label.
  function draftAction(control,id,resume='Continue'){
    const label=[...control.childNodes].find(n=>n.nodeType===Node.TEXT_NODE);
    if(!label)return;
    const span=node(control,'span','',draftIds.has(id)?resume:label.data);
    span.dataset.workDraft=id;
    span.dataset.start=label.data;
    span.dataset.resume=resume;
    label.replaceWith(span);
  }
  function showDrafts(ids){
    const next=new Set(ids);
    if(next.size===draftIds.size&&[...next].every(id=>draftIds.has(id)))return;
    draftIds=next;
    for(const label of el('revision').querySelectorAll('[data-work-draft]')){
      const text=draftIds.has(label.dataset.workDraft)?label.dataset.resume:label.dataset.start;
      if(label.textContent!==text)label.textContent=text;
    }
  }
  function home(p){
    studentBox=node(p,'section','ix ix-todo');studentBox.id='ix-todo';studentBox.hidden=true;
    refresh();
    window.addEventListener('quick-check-changed',refresh);
    window.addEventListener('homework-draft-saved',e=>{
      const {question_id,has_draft}=e.detail||{};
      if(leaving||!question_id||typeof has_draft!=='boolean'||draftIds.has(question_id)===has_draft)return;
      const next=new Set(draftIds);
      if(has_draft)next.add(question_id);
      else next.delete(question_id);
      showDrafts(next);
      // A new read supersedes any older request in flight. Only the server
      // can confirm that the saved draft still belongs to this assignment.
      refresh();
    });
    window.addEventListener('homework-submitted',e=>{
      const {question_id,attempt_id}=e.detail||{};
      // Only a durable submission triggers this event. Update the count before
      // leaving the paper. The next server snapshot can supersede this batch.
      if(studentWork&&question_id&&attempt_id){
        const sent=q=>q.question_id===question_id&&!q.attempted?{...q,attempted:true,attempt_id}:q;
        const set=studentWork.practice_set;
        publishWork({...studentWork,items:studentWork.items.map(sent),
          practice_set:set&&{...set,items:set.items.map(sent)}});
      }
      refresh();
    });
    setInterval(()=>{if(!document.hidden&&!leaving&&!el('revision').hidden)refresh();},12000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  }
  function ready(items){
    studentBank=new Map(items.map(q=>[q.id,q]));
    studentSig='';
    if(studentWork)publishWork(studentWork);
    else refresh();
  }
  function feedbackSeen(attempt_id,revision){
    if(!studentWork||leaving)return;
    const unread_feedback=(studentWork.unread_feedback||[]).filter(
      f=>f.attempt_id!==attempt_id||f.revision>revision);
    publishWork({...studentWork,unread_feedback});
  }
  function publishWork(res){
    // A save on another device can change the order without adding a draft.
    // Only Today uses that order. Keep the Homework list and its focus intact.
    const draftsChanged=JSON.stringify(res.draft_ids)!==JSON.stringify(studentWork?.draft_ids);
    studentWork=res;
    const fresh=window.HomeworkFeedback.snapshot(res.unread_feedback||[]);
    const order=new Map([...fresh.keys()].map((id,i)=>[id,i+1]));
    const sign=JSON.stringify([res.items,res.check,res.practice_set,res.feedback_checks,[...fresh.values()]]);
    if(sign===studentSig&&!draftsChanged)return;
    // Use the complete assignment snapshot, never a page of answer history.
    // A new assignment can have the same question as an older marked one.
    const follow=new Map();
    for(const q of res.items){
      if(!q.cancelled&&!q.superseded&&!follow.has(q.question_id))
        follow.set(q.question_id,{...q,kind:'assigned'});
    }
    const personal=res.practice_set&&{...res.practice_set,items:res.practice_set.items.map(item=>{
      const q=follow.get(item.question_id);
      if(!q)return {...item,kind:'set'};
      follow.delete(item.question_id);
      // Unsubmitted work wins over an older submission. Once both have
      // submissions, show any outstanding mark ahead of completed work.
      const required=item.optional?[q]:[q,item];
      const work=required.find(r=>!r.attempted)||required.find(r=>r.score==null)||required.at(-1);
      return {...item,kind:'set',followup:true,focus:q.focus,focus_topic:q.focus_topic,
        attempted:work.attempted,attempt_id:work.attempt_id,score:work.latest??work.score};
    })};
    const mark=q=>{
      const note=fresh.get(q.attempt_id);
      const check=res.feedback_checks?.[q.attempt_id];
      if(check&&Number.isInteger(q.score))q.feedbackCheck=check;
      if(note?.question_id===q.question_id&&Number.isInteger(q.score)){
        q.newFeedback=order.get(q.attempt_id);
        q.feedbackRevision=note.revision;
      }
    };
    for(const q of personal?.items||[])mark(q);
    for(const q of follow.values())mark(q);
    const rank=q=>!q.attempted?0:q.newFeedback?1:q.score==null?2:3;
    const rows=[...follow.values()].sort((a,b)=>rank(a)-rank(b)||a.newFeedback-b.newFeedback||
      Date.parse(b.created_at)-Date.parse(a.created_at));
    const scroll=el('revision').scrollTop;
    if(sign!==studentSig){
      navigation.homeworkAttempts([...rows,...(personal?.items||[]).filter(q=>!q.optional||q.followup)]);
      drawStudent(rows);
      window.PracticeSets?.sync(personal||null,true);
    }
    window.StudyPlan?.assigned(rows,res.check,personal,res.draft_ids);
    el('revision').scrollTop=scroll;
    studentSig=sign;
  }
  async function refresh(){
    if(!studentBox||leaving||teacher)return;
    const n=++studentRequest;
    try{
      const res=await api('/v1/followups?checks=true');
      if(n!==studentRequest||leaving)return;
      showDrafts(res.draft_ids);
      publishWork(res);
    }catch(e){
      if(n!==studentRequest||leaving)return;
      studentSig='';studentWork=null;
      window.StudyPlan?.homeworkUnavailable();
      studentBox.replaceChildren();studentBox.hidden=false;
      btn(studentBox,'Could not load homework. Retry',refresh,'ix-quiet','refresh');
    }
  }
  function drawStudent(rows){
    const focus=studentBox.contains(document.activeElement)?document.activeElement.dataset.work:null;
    studentBox.replaceChildren();studentBox.hidden=!rows.length;
    if(!rows.length)return;
    const bar=box(studentBox,'ix-line');
    const title=node(bar,'h2','','Assigned questions');title.prepend(icon(title,'clipboard-check'));
    // Keep the latest feedback reachable even with a backlog of open work.
    const fresh=rows.find(q=>q.newFeedback);
    const limit=rows.some(q=>q.score==null||q.newFeedback)?3:1;
    const shown=rows.slice(0,studentOpen?rows.length:limit);
    if(fresh&&!shown.includes(fresh))shown[shown.length-1]=fresh;
    for(const item of shown){
      const row=box(studentBox,'ix-student-row');
      const copy=box(row,'');
      const meta=navigation.describe(studentBank?.get(item.question_id)||{id:item.question_id});
      node(copy,'strong','',window.StudyPlan.topicName(item.focus_topic||item.topic||meta.topic));
      const note=item.score!=null&&item.score===item.latest?item.score+' / '+item.max_marks+' marks':
        item.score!=null?'First '+item.score+' marks · Latest '+item.latest+' marks':
        item.attempted?'Awaiting marks':item.max_marks+' marks';
      const practice={retry:'Practice started',passed:'Practice passed',exhausted:'Solution available'}[item.feedbackCheck];
      node(copy,'p','ix-sub',meta.label+' · '+note+(practice?' · '+practice:''));
      if(item.focus)node(copy,'p','ix-sub',en(item.focus));
      const missing=studentBank&&!studentBank.has(item.question_id);
      const action=missing?'Unavailable':!item.attempted?'Start':item.score==null?'View submission':
        item.newFeedback?'Read new feedback':'Feedback';
      row.classList.toggle('hw-fresh',!!item.newFeedback);
      const b=btn(row,action,()=>window.StudyPlan.homework(item,'tasks'),
        'ix-go '+(!item.attempted?'ix-main':'ix-quiet'),'arrow-right');
      b.dataset.work=item.question_id;
      b.disabled=!studentBank||missing;
      if(!missing&&!item.attempted)draftAction(b,item.question_id);
    }
    if(rows.length>limit){
      const toggle=btn(studentBox,studentOpen?'Show less':'All questions · '+rows.length,()=>{
        studentOpen=!studentOpen;drawStudent(rows);
      },'ix-link');
      toggle.dataset.work='more';
    }
    if(focus)[...studentBox.querySelectorAll('button')].find(b=>b.dataset.work===focus)?.focus({preventScroll:true});
  }
  // SSE delivers an invalidation only. Coalesce simultaneous job commits and
  // keep one trailing refresh. The slower timer still covers a dropped event.
  let wake,lastWake=-Infinity;
  function changed(kind='sync'){
    if(leaving||wake||document.hidden)return;
    // Daily signals only refresh the visible teacher view. A grade event
    // still updates the other analytics panels via their usual read path.
    if(teacher&&kind==='sync'&&briefing())return;
    const visible=()=>teacher?page&&!page.hidden&&!dialog.open&&!window.ClassScreen?.active()&&
      (kind!=='daily'||tab==='daily'):!!studentBox;
    if(!visible())return;
    wake=setTimeout(()=>{
      wake=null;
      if(leaving||document.hidden||!visible())return;
      lastWake=performance.now();
      if(teacher)load(true);else refresh();
    },Math.max(115,(teacher?(tab==='daily'?3200:1900):1050)-(performance.now()-lastWake)));
  }
  return {mount,hide,open,home,ready,refresh,changed,draftAction,feedbackSeen,verificationGroups,chatGroups};
})();
