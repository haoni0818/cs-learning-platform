'use strict';
// One teacher screen for inspecting evidence and choosing a private follow-up.
// Keep historical subparts, tracker judgements and exam scores separate.
window.Insights=(()=>{
  const titles={tracking:'知识点',history:'历史小题',questions:'真题表现',daily:'每日挑战',transfer:'换题验证',tasks:'跟进结果'};
  const heading={tracking:'知识点掌握情况',history:'历史批改中的复查点',questions:'真题得分与订正',daily:'每日挑战 · AS',transfer:'跨日换题验证',tasks:'跟进练习'};
  const guides={
    tracking:'来自历史知识点判断，按需复习人数排序。选择一行查看具体学生。',
    history:'仅展示已匹配真题的小题记录。橙色表示存在失分，分项不能合并推算整题成绩。',
    questions:'显示每位学生最近一次有效整题得分。低于 80% 标为待订正，未评分不计入分母。',
    daily:'每人每个考点只显示最近一次练习日的结果。跨日答对表示近 30 天曾答错，后来在另一天首次作答正确。',
    transfer:'达标次日起可换题，新题首答达标后隔 7 天再验。新题只按平台提交和已关联记录判断，跨日表现不能单独证明独立掌握。',
    tasks:'只展示你布置的跟进练习。按布置前最近一次、布置后首次和最近一次有效整题得分对照。'
  };
  const levels={'Needs Review':['risk','需复习'],Developing:['mid','练习中'],Secure:['ok','已掌握'],'Not Assessed':['none','未测']};
  let page,link,body,tabs,dialog,studentBox,teacher=false,sequence=0,report,assignments=[],impact;
  let previous='',topicKey='',tab='tracking',filter='',learner='',limit=12,bank=null,studentBank=null,studentSig='',studentOpen=false;
  let transferData=null,transferRequest=0,transferError=false;
  const transferURL='/v1/teacher/transfer';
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
  const fmt=iso=>new Date(iso).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric',timeZone:'Asia/Shanghai'});
  const describe=(v,max)=>v==null?'—':v+' / '+max;
  const name=view=>report.members.find(x=>x.view===view)?.name||'同学';
  const failure=e=>e.status===422?'请检查题目和学生名单。':e.message;
  const flag=(p,state,str)=>node(p,'span','ix-tag '+state,str);
  function mount(isTeacher){
    teacher=isTeacher;
    if(!teacher||page)return;
    const nav=el('staff-nav');
    link=btn(nav,'班级学情',open,'','report-analytics');link.id='insights-link';
    nav.insertBefore(link,el('class-link'));
    nav.addEventListener('click',e=>{if(e.target.closest('button')&&e.target.closest('button')!==link)hide();},true);
    page=node(el('application'),'section','ix');page.id='insights';page.hidden=true;
    const wrap=box(page,'ix-wrap');
    const head=box(wrap,'ix-line ix-head');
    const title=box(head,'');
    node(title,'span','ix-kicker','CLASS INSIGHTS   /   9618');
    node(title,'h1','','班级学情');
    const add=btn(head,'布置练习',()=>compose(null),'ix-main','plus');
    add.id='ix-new';add.disabled=true;
    const stats=box(wrap,'ix-stats');stats.id='ix-stats';
    tabs=node(wrap,'nav','ix-tabs');tabs.setAttribute('aria-label','学习证据');
    for(const [k,v] of Object.entries(titles)){
      const b=btn(tabs,v,()=>change(k),'ix-tab');b.dataset.section=k;
    }
    body=box(wrap,'ix-view');
    dialog=node(document.body,'dialog','ix ix-modal');dialog.setAttribute('aria-labelledby','ix-title');
    dialog.onclose=()=>{if(!dialog.open){dialog.replaceChildren();if(!page.hidden)load(true);}};
    window.addEventListener('hashchange',()=>{
      if(location.hash==='#insights'&&!leaving)open();
      if(location.hash==='#transfer'&&!leaving)open('transfer');
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!page.hidden&&!dialog.open)load(true);});
    setInterval(()=>{if(!document.hidden&&!page.hidden&&!dialog.open&&!leaving)load(true);},15000);
  }
  function hide(){
    if(!page||page.hidden)return;
    sequence++;page.hidden=true;link.removeAttribute('aria-current');
    if(dialog.open)dialog.close();
    previous='';report=null;assignments=[];impact=null;
    transferRequest++;transferData=null;transferError=false;
    body.replaceChildren();el('ix-stats').replaceChildren();el('ix-new').disabled=true;
  }
  function open(section){
    if(!teacher||!page||leaving||el('navigator').inert)return;
    if(section==='transfer'&&tab!=='transfer'){
      tab='transfer';topicKey='';filter='';learner='';limit=12;page.scrollTop=0;
    }
    window.Materials?.hide();window.Community?.hide();
    for(const id of ['revision','staff','study'])el(id).hidden=true;
    document.querySelectorAll('.top-links button').forEach(b=>b.removeAttribute('aria-current'));
    link.setAttribute('aria-current','page');page.hidden=false;
    if(!report){node(body,'p','ix-sub','正在读取本班记录…');}
    load();
  }
  async function load(soft=false){
    if(!teacher||page.hidden||leaving||dialog.open)return;
    const run=++sequence;
    if(soft&&tab==='transfer'&&report)loadTransfer();
    try{
      const [d,f,s]=await Promise.all(['diagnostics','followups','peer-progress'].map(x=>api('/v1/teacher/'+x)));
      if(run!==sequence||leaving||page.hidden||dialog.open)return;
      const sign=JSON.stringify([d,f,s]);if(soft&&sign===previous)return;
      const first=!report;
      const scroll=page.scrollTop;
      report=d;assignments=f.items;impact=s;
      if(learner&&!d.members.some(m=>m.view===learner))learner='';
      if(first&&!d[tab]?.length&&tab!=='tasks'&&tab!=='transfer')tab=['tracking','questions','history','daily'].find(k=>d[k].length)||'tasks';
      draw();previous=sign;if(soft)page.scrollTop=scroll;
      if(tab==='transfer'&&(first||!soft))loadTransfer();
    }catch(e){
      if(run!==sequence||page.hidden||leaving)return;
      previous='';report=null;body.replaceChildren();el('ix-stats').replaceChildren();el('ix-new').disabled=true;
      node(body,'p','ix-error',failure(e));btn(body,'重试',()=>load(),'ix-quiet','refresh');
    }
  }
  function change(k){
    transferRequest++;transferData=null;transferError=false;
    tab=k;topicKey='';filter='';limit=12;learner='';page.scrollTop=0;
    if(!report)return;
    draw();
    if(tab==='transfer')loadTransfer();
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
  function draw(){
    const stats=el('ix-stats');stats.replaceChildren();
    const weak=report.tracking.filter(t=>t.rows.some(x=>x.status==='Needs Review')).length;
    const pending=assignments.filter(x=>x.active).length;
    const metrics=[[report.members.length,'school','班级人数','人'],[weak,'bulb','有人需复习','个知识点'],
      [report.questions.length,'clipboard-check','已获评真题','道'],[pending,'clock','跟进待完成','人次']];
    if(tab==='transfer'&&transferData){
      const roster=new Set(report.members.map(m=>m.view)),due=new Set(),ready=new Set();
      for(const topic of transferData.topics)for(const r of topic.rows){
        if(!r.due||!roster.has(r.view))continue;
        due.add(r.view);
        if(eligibleQuestions(r,assignments).length)ready.add(r.view);
      }
      metrics[1]=[due.size,'bulb','全班验证到期','人'];
      metrics[2]=[ready.size,'clipboard-check','到期且有新题','人'];
    }
    for(const [value,key,caption,unit] of metrics){
      const m=box(stats,'ix-stat');icon(m,key);const copy=box(m,'');
      node(copy,'span','',caption);node(copy,'b','',value);node(copy,'small','',unit);
    }
    el('ix-new').disabled=!report.members.length;
    for(const b of tabs.children){
      if(b.dataset.section===tab)b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
    body.replaceChildren();
    if(!report.members.length){empty(body,'当前班级还没有复习档案。');return;}
    if(tab==='tasks'){tasks();return;}
    const top=box(body,'ix-line ix-description');
    const t=box(top,'');node(t,'h2','',heading[tab]);node(t,'p','ix-sub',guides[tab]);
    const select=node(top,'select','ix-select');select.setAttribute('aria-label','查看某位学生');
    select.add(new Option('全班学生',''));
    for(const m of report.members)select.add(new Option(m.name,m.view));
    select.value=learner;
    select.onchange=()=>{learner=select.value;topicKey='';limit=12;draw();};
    if(tab==='transfer'){transferPanel();return;}
    const data=report[tab];
    if(!data.length){
      empty(body,{tracking:'暂无知识点判断。',history:'尚无可匹配真题的历史小题。',questions:'还没有已评分的真题。学生获得有效评分后会自动出现。',daily:'暂时没有每日挑战记录。学生提交短答后，这里会显示各主题的表现。'}[tab]);
      return;
    }
    matrix(data);
  }
  function empty(p,value){
    const c=box(p,'ix-empty');icon(c,'inbox');node(c,'p','',value);
  }
  const transferStages={
    history:['none','历史线索'],retry:['risk','需订正'],pending:['none','待评分'],
    building:['mid','达标待验证'],verified:['ok','已换题达标'],retained:['ok','复验通过']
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
      const failure=box(body,'ix-empty');node(failure,'p','','暂时读不到换题记录，其他学情仍可查看。');
      btn(failure,'重试',()=>{transferError=false;draw();loadTransfer();},'ix-quiet','refresh');return;
    }
    if(!transferData){
      node(body,'p','ix-sub','正在核对各考点的新题记录…').setAttribute('role','status');return;
    }
    const members=new Map(report.members.filter(m=>!learner||m.view===learner).map(m=>[m.view,m.name]));
    const groups=[];
    for(const entry of transferData.topics){
      const rows=entry.rows.filter(r=>members.has(r.view)&&Object.hasOwn(transferStages,r.stage))
        .map(r=>({...r,name:members.get(r.view),available:eligibleQuestions(r,assignments)}))
        .sort((a,b)=>(a.next_on||'9999').localeCompare(b.next_on||'9999')||a.name.localeCompare(b.name,'zh-CN'));
      if(!rows.length)continue;
      groups.push({...entry,rows,title:window.StudyPlan.topicName(entry.topic)});
    }
    if(!groups.length){empty(body,'还没有可核对的记录。学生练过已定位的真题后，可在这里查看换题进度。');return;}
    const accepts={
      '':()=>true,due:r=>r.due,retry:r=>r.stage==='retry',pending:r=>r.stage==='pending',
      pass:r=>['verified','retained'].includes(r.stage),history:r=>r.stage==='history'
    };
    const tags={'':'全部',due:'已到期',retry:'需订正',pending:'待评分',pass:'换题达标',history:'历史线索'};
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
    node(bar,'small','','按考点计数 · 上海日期 '+transferData.day);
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
    if(!ranked.length){empty(body,'当前学生范围没有符合筛选的考点。');return;}
    const split=box(body,'ix-transfer');
    const panel=box(split,'ix-panel ix-transfer-list');
    const right=box(split,'ix-panel ix-transfer-detail');
    const active=ranked.find(g=>g.topic===topicKey)||ranked[0];topicKey=active.topic;
    node(panel,'h3','','考点 · '+ranked.length);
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
      node(copy,'small','','第 '+g.chapter+' 章 · '+g.rows.length+' 人有记录');
      if(g.due)flag(b,g.ready?'mid':'none',g.due+' 人到期');
      else if(g.retry)flag(b,'risk',g.retry+' 人需订正');
      else icon(b,'chevron-right');
    }
    if(limit<ranked.length)btn(panel,'显示更多考点',()=>{limit+=12;draw();},'ix-more','chevron-down');
    transferDetail(active,right);
  }
  function transferMark(host,mark,caption){
    const card=box(host,'ix-proof');
    node(card,'small','',caption+(mark?.day?' · '+mark.day:''));
    if(!mark){node(card,'p','ix-sub','暂无可比成绩');return;}
    node(card,'strong','',label(mark.question_id));
    const info=box(card,'ix-proof-marks');
    if(mark.basis==='parts'&&mark.parts?.length){
      for(const p of mark.parts)node(info,'span','',p.part+' '+p.score+'/'+p.max_marks);
    }else node(info,'span','','整题 '+mark.score+'/'+mark.max_marks);
    const source=mark.source==='teacher'?'教师评分':mark.source==='ai'?'AI 评分':'';
    node(card,'small','',[mark.first?'新题首答':'已有记录',mark.passed?'达标':'未达标',source].filter(Boolean).join(' · '));
  }
  function transferDetail(g,right){
    right.replaceChildren();
    const pick=cohort(g.rows);
    const group=new Set(pick?.people.map(r=>r.view));
    const title=box(right,'ix-line');
    node(title,'h3','',g.title);
    node(title,'small','','第 '+g.chapter+' 章 · '+g.rows.length+' 人');
    const prompt=box(right,'ix-transfer-proposal');
    if(pick){
      const lead=box(prompt,'ix-line');
      node(lead,'strong','',label(pick.id)+(group.size>1?' · 共同新题':' · 推荐新题'));
      const cta=btn(lead,'预览布置 · '+group.size+' 人',()=>compose({topic:g.topic,transfer:true,views:[...group],preferred:pick.id}),'ix-main','book-2');
      cta.dataset.question=pick.id;
      const n=g.ready-group.size;
      const names=pick.people.slice(0,6).map(r=>r.name).join('、')+(group.size>6?' 等 '+group.size+' 人':'');
      node(prompt,'p','','预选 '+names+'。'+(n?'另有 '+n+' 人需选其他新题，可从下方单独布置。':'确认后才会发送。'));
    }else{
      node(prompt,'strong','',g.due?'暂无可分配的新题':'当前范围暂无到期验证');
      node(prompt,'p','',g.due?'已用完新题或已布置。可查看下方每人的记录。':'达标后按上海日期安排验证。待评分、需订正和历史线索暂不安排换题。');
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
      const next=r.due?(r.available.length?group.has(r.view)?'已预选':'可另选题':r.options?.length?'已布置':'暂无新题'):
        r.next_on?r.next_on+' 可验证':r.stage==='history'?'仅供参考':'';
      node(line,'small','',next);
      icon(line,'chevron-down');
      const evidence=box(details,'ix-transfer-evidence');
      if(r.stage==='history'){
        node(evidence,'p','ix-sub','历史记录缺少可靠练习日期，只作复习线索。');
      }else if(r.stage==='pending'){
        node(evidence,'p','ix-sub','最新作答尚未获评，换题验证暂缓。');
      }
      if(r.latest||r.prior){
        const pair=box(evidence,'ix-proof-pair');
        transferMark(pair,r.prior,'此前记录');
        transferMark(pair,r.latest,'最近获评');
      }
      const review=['history','retry'].includes(r.stage)&&r.target;
      if(review?.focus)node(evidence,'p','ix-sub',review.focus);
      const actions=box(evidence,'ix-line');
      if(review)btn(actions,label(review.question_id)+' · 原题与评分细则',()=>paper(review.question_id,g.title),'ix-link','eye');
      if(r.due&&r.next_on)node(actions,'small','','验证到期日 '+r.next_on);
      if(r.available.length)btn(actions,'单独选题',()=>compose({topic:g.topic,transfer:true,views:[r.view],
        preferred:r.available[0]}),'ix-link','book-2');
      else if(r.due)node(actions,'small','',r.options?.length?'已有进行中的跟进任务。':'这个考点暂时没有剩余新题。');
    }
  }
  function status(group,id){
    const all=group.rows.filter(x=>x.view===id);
    const r=all[0];
    if(!r)return {state:'none',text:'—',detail:'暂无记录'};
    if(tab==='tracking'){
      const [state,text]=levels[r.status]||levels['Not Assessed'];
      return {state,text,detail:text};
    }
    if(tab==='daily'){
      const [state,text]=r.confirmed?['ok','跨日答对']:r.first_correct?['ok','首答对']:r.passed?['mid','重试通过']:['risk','待重练'];
      return {state,text,confirmed:r.confirmed,detail:r.day.slice(5).replace('-','/')+' · '+r.tries+' 次 · '+text};
    }
    if(tab==='history'){
      const missed=p=>{const [score,total]=p.score.split('/').map(Number);return score<total;};
      const loss=all.filter(x=>!x.provisional).flatMap(x=>x.points).filter(missed).length;
      const text=loss?loss+' 处失分':all.some(x=>x.provisional)?'待核对':'未见失分';
      return {state:loss?'risk':all.some(x=>x.provisional)?'mid':'ok',text,
        detail:all.map(x=>(x.provisional?'待复核 · ':'')+x.points.map(p=>p.part+' '+p.score).join('，')).join(' ｜ ')};
    }
    const state=r.score*5<group.max_marks*4?'risk':'ok';
    const text=r.score+'/'+group.max_marks;
    return {state,text,detail:(r.attempts>1?'首 '+r.first+' → 现 '+text:text)+' · '+(r.source==='teacher'?'教师':'AI')+' · '+fmt(r.last_at)};
  }
  function selectedCount(g){
    if(filter==='retry')return g.cells.filter(c=>c.state==='mid').length+' 人重试通过';
    if(filter==='confirmed')return g.cells.filter(c=>c.confirmed).length+' 人跨日答对';
    return g.risk.length+' 人需跟进';
  }
  function matrix(data){
    const members=report.members.filter(m=>!learner||m.view===learner);
    const groups=data.map(g=>{
      const cells=members.map(m=>({...m,...status(g,m.view)}));
      const risk=cells.filter(x=>x.state==='risk');
      const title=g.question_id?label(g.question_id):tab==='daily'?window.StudyPlan.topicName(g.topic):g.topic;
      return {key:g.question_id||g.chapter+'-'+g.topic,raw:g,title,cells,risk};
    }).sort((a,b)=>b.risk.length-a.risk.length||b.cells.filter(x=>x.state==='mid').length-a.cells.filter(x=>x.state==='mid').length);
    const split=box(body,'ix-split'),panel=box(split,'ix-panel'),right=box(split,'ix-panel ix-focus');
    const controls=box(panel,'ix-line ix-filters');
    const filters=box(controls,'ix-seg');
    const subsets={'':groups,risk:groups.filter(g=>g.risk.length)};
    const modes=[['','全部'],['risk','需跟进']];
    if(tab==='daily'){
      subsets.retry=groups.filter(g=>g.cells.some(c=>c.state==='mid'));
      subsets.confirmed=groups.filter(g=>g.cells.some(c=>c.confirmed));
      modes.push(['retry','重试通过'],['confirmed','跨日答对']);
      filters.classList.add('ix-daily-filters');
    }
    for(const [k,str] of modes){
      const b=btn(filters,str+' '+subsets[k].length,()=>{filter=k;topicKey='';limit=12;draw();},'ix-seg-btn');
      b.dataset.filter=k;b.setAttribute('aria-pressed',filter===k);
    }
    const rows=subsets[filter]||groups;
    const no=rows.length===0;
    if(no){empty(panel,'当前范围没有符合条件的记录。');right.hidden=true;return;}
    const target=rows.find(r=>r.key===topicKey)||rows[0];topicKey=target.key;
    const itemLabel=tab==='tracking'||tab==='daily'?'知识点':'题号';
    const scroller=box(panel,'ix-scroll');
    const table=node(scroller,'table','ix-table');table.setAttribute('aria-label','学生表现矩阵');
    const tr=node(node(table,'thead'),'tr');
    node(tr,'th','',itemLabel);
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
      const summary=filter||g.risk.length?selectedCount(g):'查看明细';
      node(cell,'small','',info+summary);
      for(const c of g.cells){
        const button=btn(node(row,'td'),c.text,()=>pick(row,g,c.view),'ix-cell '+c.state);
        button.title=c.detail;button.setAttribute('aria-label',c.name+' '+g.title+' '+c.detail);
      }
    }
    if(rows.length>limit)btn(panel,'再显示 '+Math.min(rows.length-limit,12)+' 项',()=>{limit+=12;draw();},'ix-more','chevron-down');
    node(panel,'p','ix-keynote','— 代表没有记录。点击色块查看学生明细。');
    detail(target,right);
  }
  function detail(g,right,focus=null){
    right.replaceChildren();
    const src=g.raw;
    node(right,'span','ix-kicker',src.question_id?'PAPER '+src.question_id.split('_')[2][0]+'  /  '+src.max_marks+' 分':'学生明细');
    node(right,'h3','',g.title);
    if(src.question_id){
      node(right,'p','ix-sub',src.topic);
      btn(right,'原题与评分细则',()=>paper(src.question_id,src.topic),'ix-link','book-2');
    }
    const known=g.cells.filter(x=>x.state!=='none');
    const tally=box(right,'ix-line ix-count');
    node(tally,'strong','',selectedCount(g));
    node(tally,'small','',known.length+' / '+g.cells.length+' 人有记录');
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
    const tip=focus?'仅预选 '+selected.name:views.length?'默认勾选'+(filter==='retry'?'重试通过':'需跟进')+'的 '+views.length+' 人':'自主选择学生和题目';
    node(right,'p','ix-sub ix-choice',tip);
    btn(right,views.length?'安排跟进 · '+views.length+' 人':'选择跟进学生',()=>compose({ids,views,topic:top}),'ix-main','send');
  }
  function paper(id,title){
    window.Community.teacherPaper(id,title||label(id));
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
    node(one,'h3','','布置跟进后');
    if(pairs.length){
      counts(one,pairs.length+' 次对照',[[pairs.filter(x=>x.score>x.previous).length,'提高'],[pairs.filter(x=>x.score===x.previous).length,'持平'],[pairs.filter(x=>x.score<x.previous).length,'下降']]);
    }
    node(one,'p','ix-sub',pairs.length?'按学生、题目和批次计数，比较布置前最近一次与布置后首次得分。':'布置前后都有有效整题得分才计入。撤回的批次不计。');
    const two=box(stats,'ix-panel');
    node(two,'h3','','同学分享后再练');
    if(impact.ready)counts(two,impact.pairs+' 组对照',[[impact.improved,'提高'],[impact.unchanged,'持平'],[impact.lower,'下降']]);
    node(two,'p','ix-sub',impact.ready?'同一学生同一题只计一次，比较标记「有帮助」前后相邻的有效作答。仅反映前后变化。':'至少 3 名学生在标记「有帮助」前后都有同题有效得分才显示汇总。');
    if(!groups.length){empty(body,'还没有跟进练习。可以在知识点或真题表现里选择学生。');return;}
    for(const group of groups.slice(0,limit)){
      const nodeBox=box(body,'ix-panel ix-batch');
      const top=box(nodeBox,'ix-line'),data=box(top,'');
      const cancelled=group.rows.every(x=>x.cancelled);
      const finished=group.rows.filter(x=>x.score!=null).length;
      const active=group.rows.some(x=>x.active);
      node(data,'b','',label(group.qid));
      const lead=group.rows[0];
      if(lead.focus_topic)node(data,'p','ix-sub',window.StudyPlan.topicName(lead.focus_topic)+' · '+lead.focus);
      node(data,'small','ix-sub',fmt(group.at)+' 布置  ·  '+finished+' / '+group.rows.length+' 人获评');
      const controls=box(top,'ix-tools');
      flag(controls,cancelled?'none':active?'mid':'ok',cancelled?'已撤回':active?'进行中':finished===group.rows.length?'已完成':'已结束');
      if(active)btn(controls,'撤回',()=>cancel(group),'ix-link ix-cancel');
      const scroller=box(nodeBox,'ix-scroll');
      const table=node(scroller,'table','ix-table ix-review');
      const header=node(node(table,'thead'),'tr');
      for(const title of ['学生','布置前','首次获评','最新得分','首次变化','进度'])node(header,'th','',title);
      const rows=node(table,'tbody');
      for(const r of group.rows){
        const tr=node(rows,'tr');
        node(tr,'th','',name(r.view));
        for(const num of [r.previous,r.score,r.latest])node(tr,'td','',describe(num,r.max_marks));
        const delta=r.previous!=null&&r.score!=null?r.score-r.previous:null;
        node(tr,'td',delta>0?'ix-up':delta<0?'ix-down':'',delta==null?'—':(delta>0?'+':'')+delta+' 分');
        node(tr,'td','',r.cancelled?'已撤回':r.score!=null?'已获评':r.superseded?'已结束':r.attempted?'已作答 · 未获评':'待作答');
      }
    }
    if(groups.length>limit)btn(body,'显示更多批次',()=>{limit+=12;draw();},'ix-more','chevron-down');
    node(body,'p','ix-sub','自由练习或未批改的交卷也可能显示“已作答 · 未获评”。没有分数的记录不会当成 0 分。');
  }
  function popup(caption,cls=''){
    dialog.replaceChildren();dialog.className='ix ix-modal '+cls;
    const row=box(dialog,'ix-line');
    node(row,'h2','',caption).id='ix-title';
    btn(row,'',()=>dialog.close(),'ix-close','x').setAttribute('aria-label','关闭');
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
      tab='tasks';filter='';learner='';limit=12;previous='';page.scrollTop=0;
      dialog.close();
      body.replaceChildren();node(body,'p','ix-sub','正在更新跟进结果…');
    }catch(e){
      err.textContent=failure(e);err.scrollIntoView({block:'nearest'});
    }finally{
      fields.forEach(n=>n.disabled=false);dialog.oncancel=null;
    }
  }
  function cancel(group){
    popup('撤回这批练习？','ix-confirm');
    node(dialog,'p','',label(group.qid)+'  ·  '+group.rows.length+' 人');
    node(dialog,'p','ix-sub','整批任务将从学生的跟进列表移除，已交作答和成绩会保留。');
    const err=node(dialog,'p','ix-error');err.setAttribute('role','alert');
    const footer=box(dialog,'ix-actions');
    btn(footer,'保留',()=>dialog.close(),'ix-quiet');
    btn(footer,'确认撤回',()=>send('/v1/teacher/followups/'+group.id+'/cancel','PUT',undefined,err),'ix-main').id='ix-confirm';
  }
  function commonQuestions(plan,tasks,topic,views){
    const rows=plan.topics.find(g=>g.topic===topic)?.rows||[];
    const choices=views.map(v=>eligibleQuestions(rows.find(r=>r.view===v),tasks));
    return (choices[0]||[]).filter(id=>choices.every(ids=>ids.includes(id)));
  }
  async function compose(options){
    if(!report||!teacher||dialog.open)return;
    const testing=!!options?.transfer;
    popup(testing?'布置换题验证':'布置跟进练习');
    const area=box(dialog,'ix-compose');
    const msg=node(area,'p','ix-sub','正在检查已开放的题目…');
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
          msg.textContent='新题或学生状态已变化，请关闭窗口后重新选择。';return;
        }
        topics={[options.topic]:options.refs};
      }
    }catch(e){msg.textContent=failure(e);return;}
    if(!bank.length){msg.textContent='还没有可供学生作答的真题。';return;}
    msg.remove();
    const picked=new Set(options?.views||[]);
    const suggested=(options?.ids||[]).map(id=>bank.find(q=>q.id===id)).filter(Boolean);
    const available=testing?suggested:[...suggested,...bank.filter(q=>!suggested.includes(q))];
    const bar=box(area,'ix-line');
    node(bar,'b','','1　选择一道真题');
    const preview=btn(bar,'预览原题和评分细则',()=>paper(select.value,bank.find(q=>q.id===select.value)?.topic),'ix-link','eye');
    const focusFilter=node(area,'select','ix-select');
    focusFilter.id='ix-focus-filter';focusFilter.setAttribute('aria-label','指定复习考点');
    focusFilter.add(new Option('全部真题 · 不指定考点',''));
    for(let n=1;n<=12;n++){
      const group=document.createElement('optgroup');
      group.label='第 '+n+' 章 · '+navigation.chapterTitle(n);
      for(const [topic,refs] of Object.entries(topics)){
        if(refs[0]?.chapter!==n)continue;
        group.append(new Option('Ch. '+n+' · '+window.StudyPlan.topicName(topic)+' · '+refs.length+' 题',topic));
      }
      if(group.children.length)focusFilter.append(group);
    }
    if(options?.refs?.length)focusFilter.value=options.topic;
    if(testing)focusFilter.disabled=true;
    if(focusFilter.options.length<=1){
      focusFilter.disabled=true;
      focusFilter.options[0].textContent='暂无考点定位 · 可布置整题';
    }
    const filters=box(area,'ix-picker');
    const series=node(filters,'select','ix-select');series.setAttribute('aria-label','选择试卷');
    for(let i=0;i<=4;i++)series.add(new Option(i?'Paper '+i:'所有试卷',String(i)));
    if(testing){
      series.value=String(suggested[0].paper);
      series.disabled=true;
    }
    const search=node(filters,'input','ix-select');search.type='search';
    search.placeholder='搜索年份、题号或章节';search.setAttribute('aria-label','筛选真题');
    const select=node(area,'select','ix-select');select.id='ix-paper';select.setAttribute('aria-label','布置的真题');
    const info=node(area,'p','ix-sub');
    const line=box(area,'ix-line');
    node(line,'b','','2　确认接收学生');
    const candidates=testing?report.members.filter(m=>options.views.includes(m.view)):report.members;
    btn(line,testing?'全选本组':'全选可布置',()=>{candidates.forEach(m=>picked.add(m.view));recipients();},'ix-link');
    const roster=box(area,'ix-checks');
    node(area,'p','ix-note',testing?'仅显示本组到期学生都可用的新题。确认前会再核对一次作答与布置记录。学生仍需完成整题。':
      '学生会在复习首页收到此题。只记录此次布置后的作答，已有的个人专项和历史成绩都会保留。');
    const err=node(area,'p','ix-error');err.setAttribute('role','alert');
    const footer=box(area,'ix-actions');
    btn(footer,'取消',()=>dialog.close(),'ix-quiet');
    const submit=btn(footer,'确认布置',confirm,'ix-main','send');submit.id='ix-submit';
    let request,signature;
    function selected(){
      return [...roster.querySelectorAll('input:checked:not(:disabled)')].map(i=>i.value);
    }
    function count(){
      const n=selected().length;
      submit.disabled=!select.value||!n;
      submit.textContent='确认布置 · '+n+' 人';submit.prepend(icon(submit,'send'));
    }
    function recipients(){
      const id=select.value;
      const q=bank.find(item=>item.id===id);
      preview.disabled=!q;roster.replaceChildren();
      info.textContent=!q?'没有匹配的题目，换一个关键词。':(suggested.includes(q)?
        (options.topic===q.topic?'已选原题  ·  ':'推荐题 · '+options.topic+'  /  '):'')+q.topic+'  ·  '+q.max_marks+' 分';
      const focus=topics[focusFilter.value]?.find(ref=>ref.question_id===id)?.focus;
      if(focus)info.textContent='重点看 '+focus+'。按整题作答，共 '+q.max_marks+' 分。';
      for(const m of candidates){
        const row=node(roster,'label','ix-member');
        const active=assignments.some(x=>x.active&&x.question_id===id&&x.view===m.view);
        const cb=node(row,'input');cb.type='checkbox';cb.value=m.view;cb.disabled=active;cb.checked=!active&&picked.has(m.view);
        cb.onchange=()=>{if(cb.checked)picked.add(m.view);else picked.delete(m.view);count();};
        node(row,'span','',m.name);
        if(active)node(row,'small','','已布置');
      }
      count();
    }
    function find(){
      const term=search.value.normalize('NFKC').toLowerCase().trim();
      const previous=select.value;select.replaceChildren();
      const entries=document.createDocumentFragment();
      const matches=topics[focusFilter.value];
      for(const q of available){
        if(+series.value&&+q.paper!==+series.value)continue;
        const match=matches?.find(item=>item.question_id===q.id);
        if(matches&&!match)continue;
        const title=label(q.id)+'  ·  '+q.max_marks+' 分  ·  '+q.topic;
        const words=(title+' '+q.id+' '+q.task_type+' '+(match?.focus||'')).toLowerCase();
        if(term&&!term.split(/\s+/).every(t=>words.includes(t)))continue;
        entries.append(new Option((suggested.includes(q)?'★ ':'')+title,q.id));
      }
      select.append(entries);
      if([...select.options].some(o=>o.value===previous))select.value=previous;
      if(!matches&&!suggested.length&&!term&&!+series.value&&!previous)select.selectedIndex=-1;
      recipients();
    }
    function confirm(){
      const views=selected();if(!views.length||!select.value||submit.disabled)return;
      const key=JSON.stringify([select.value,views,focusFilter.value]);
      if(signature!==key){
        request={request_id:crypto.randomUUID(),question_id:select.value,views};
        if(focusFilter.value)request.focus_topic=focusFilter.value;
        if(testing)request.verify_topic=options.topic;
        signature=key;
      }
      const verify=async()=>{
        const [plan,current]=await Promise.all([api(transferURL),api('/v1/teacher/followups')]);
        if(request.focus_topic!==request.verify_topic||
           !commonQuestions(plan,current.items,request.verify_topic,views).includes(request.question_id)){
          throw new Error('学生状态或可用题目已变化，本次未发送。请关闭窗口并重新选择。');
        }
      };
      send('/v1/teacher/followups','POST',request,err,testing?verify:null);
    }
    focusFilter.onchange=()=>{series.value='0';search.value='';find();};
    series.onchange=()=>{
      const chapter=topics[focusFilter.value]?.[0]?.chapter;
      if(chapter&&+series.value&&+series.value!==(chapter<=8?1:2))focusFilter.value='';
      find();
    };
    search.oninput=find;select.onchange=recipients;find();
    if(!select.value)info.textContent=(options?.topic?'这个知识点暂时没有已核对的推荐题。':'')+'从 '+bank.length+' 道已发布真题中选择一题。';
  }
  let studentRequest=0;
  function home(p){
    studentBox=node(p,'section','ix ix-todo');studentBox.id='ix-todo';studentBox.hidden=true;
    refresh();
    setInterval(()=>{if(!document.hidden&&!el('revision').hidden)refresh();},12000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!el('revision').hidden)refresh();});
  }
  function ready(items){
    studentBank=new Set(items.map(q=>q.id));
    studentSig='';refresh();
  }
  async function refresh(){
    if(!studentBox||leaving||teacher)return;
    const n=++studentRequest;
    try{
      const res=await api('/v1/followups');
      if(n!==studentRequest||leaving)return;
      const rows=res.items.filter(x=>!x.cancelled&&!x.superseded&&(!studentBank||studentBank.has(x.question_id)))
        .sort((a,b)=>Number(b.active)-Number(a.active)||Date.parse(b.created_at)-Date.parse(a.created_at));
      const sign=JSON.stringify(rows);if(sign===studentSig)return;
      studentSig=sign;drawStudent(rows);window.StudyPlan?.assigned(rows);
    }catch(e){
      if(n!==studentRequest||leaving)return;
      studentSig='';studentBox.replaceChildren();studentBox.hidden=false;
      btn(studentBox,'跟进练习暂时不可用，重试',refresh,'ix-quiet','refresh');
    }
  }
  function drawStudent(rows){
    studentBox.replaceChildren();studentBox.hidden=!rows.length;
    if(!rows.length)return;
    const count=rows.filter(x=>x.active).length;
    const bar=box(studentBox,'ix-line');
    const title=node(bar,'h2','','老师布置的跟进练习');title.prepend(icon(title,'clipboard-check'));
    flag(bar,count?'mid':'ok',count?count+' 道待完成':'已完成');
    for(const item of rows.slice(0,studentOpen?rows.length:count?3:1)){
      const row=box(studentBox,'ix-student-row');
      const copy=box(row,'');
      node(copy,'strong','',label(item.question_id)+'  ·  '+item.max_marks+' 分');
      if(item.focus_topic)node(copy,'p','ix-sub',window.StudyPlan.topicName(item.focus_topic)+' · '+item.focus);
      const note=item.score!=null?'首评 '+item.score+' 分  ·  最近 '+item.latest+' 分':
        item.attempted?'已作答，尚无评分。可在作答记录中查看状态。':'请独立完成这道题，获得评分后自动更新。';
      node(copy,'p','ix-sub',note);
      const b=btn(row,item.active?(item.attempted?'看作答':'去练习'):'看反馈',async()=>{
        if(item.focus_topic)window.StudyMap.guide(item.focus_topic,item);
        await navigation.openPractice(null,item.question_id);
        if(current===item.question_id)navigation.showPane(item.attempted?'feedback':'write');
      },'ix-go '+(item.active?'ix-main':'ix-quiet'),'arrow-right');
      b.disabled=!studentBank;
    }
    if(rows.length>(count?3:1))btn(studentBox,studentOpen?'收起':'全部跟进练习 · '+rows.length,()=>{studentOpen=!studentOpen;drawStudent(rows);},'ix-link');
  }
  // SSE delivers an invalidation only. Coalesce simultaneous job commits and
  // keep one trailing refresh. The slower timer still covers a dropped event.
  let wake,lastWake=-Infinity;
  function changed(){
    if(leaving||wake||document.hidden)return;
    const visible=()=>teacher?page&&!page.hidden&&!dialog.open:studentBox&&!el('revision').hidden;
    if(!visible())return;
    wake=setTimeout(()=>{
      wake=null;
      if(leaving||document.hidden||!visible())return;
      lastWake=performance.now();
      if(teacher)load(true);else refresh();
    },Math.max(115,(teacher?1900:1050)-(performance.now()-lastWake)));
  }
  return {mount,hide,open,home,ready,refresh,changed};
})();
