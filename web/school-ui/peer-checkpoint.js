'use strict';
// Choosing a paper creates a server-side checkpoint only. The existing answer
// workflow still owns every submission, feedback decision and AI permission.
window.PeerCheck=(()=>{
  const endpoint='/v1/community/checkpoint';
  const names={ready:'可开始',open:'继续作答',pending:'等待评分',missing:'缺少小问分',
    passed:'首答达标',review:'还需练习',wait:'等待回练',empty:'暂无新题',invalid:'已失效',expired:'本次已结束'};
  const label=t=>window.CardStudio.label(t);
  const date=s=>s?.slice(5).replace('-','/')||'';
  const paper=q=>navigation.describe({id:q}).label;
  let selected=null;
  function add(p,tag,cls='',txt){
    const n=document.createElement(tag);n.className=cls;if(txt!=null)n.textContent=txt;
    p.append(n);return n;
  }
  const box=(p,c)=>add(p,'div',c);
  function icon(p,g){const i=add(p,'i','ti ti-'+g);i.setAttribute('aria-hidden','true');return i;}
  function button(p,cls,txt,f,g){
    const b=add(p,'button',cls,txt);b.type='button';b.onclick=f;
    if(g)b.prepend(icon(b,g));return b;
  }
  function explain(t){
    switch(t.phase){
      case 'ready':return '开始后记录题号和时间。7 天内以首答为准。至少 3 位同学达标或进步，作者才看到相应标记，看不到个人成绩。';
      case 'open':return date(t.started_on)+' 开始 · 7 天内完成首次提交。再次打开不会重置时间。';
      case 'pending':return '已收到首次作答，获得有效评分后自动更新。';
      case 'missing':return '已获整题分，还需要完整的小问分才能核对这个考点。';
      case 'wait':return t.next_on?date(t.next_on)+' 起再试，为间隔复习留好新题。':'有题目正在等待评分，或需要留给后续复验。';
      case 'empty':return '这个考点暂时没有适合首次检验的新题，可以继续练卡。';
      case 'invalid':return '同组题已有其他练习或历史记录，本次不计结果。';
      case 'expired':return '开始后 7 天内未收到本题首次提交。';
      case 'passed':return '这次首答已达标，去勋章页查看下一次换题安排。';
      case 'review':return '先查看首答反馈，再订正失分点。重做不覆盖首答。';
    }
  }
  function paint(chip,t){
    const phase=t?.phase||'removed';
    chip.dataset.phase=phase;
    chip.textContent='真题检验 · '+(phase==='open'?'等待首答':names[phase]||'已暂停');
    if(t?.evidence)chip.textContent+=' · '+t.evidence.score+'/'+t.evidence.max_marks;
  }
  function current(){
    return !leaving&&!document.hidden&&role==='student'&&!el('study').hidden&&
      document.querySelector('#sm-context:not([hidden]) .pc-live');
  }
  async function sync(){
    const chip=current();
    if(!chip)return;
    if(chip.busy){chip.again=true;return;}
    chip.busy=true;
    try{
      const data=await api(endpoint);
      if(current()===chip)paint(chip,data.topics.find(t=>t.topic===chip.dataset.topic&&t.question_id===chip.dataset.question));
    }catch{
      if(current()===chip){chip.dataset.phase='offline';chip.textContent='真题检验 · 等待同步';}
    }finally{
      chip.busy=false;if(chip.again&&current()===chip){chip.again=false;sync();}
    }
  }
  document.addEventListener('visibilitychange',sync);
  function context(t){
    window.StudyMap.guide(t.topic,t,false,false,false,()=>window.Community.checkpoint(t.topic),'真题检验');
    const strip=el('sm-context');
    if(strip.hidden||strip.dataset.question!==t.question_id)return;
    const chip=add(strip,'span','pc-live');
    chip.setAttribute('role','status');
    Object.assign(chip.dataset,{topic:t.topic,question:t.question_id});
    paint(chip,t);
  }
  function feedback(parent,t){
    const b=button(parent,'co-main pc-feedback','查看首答反馈',async()=>{
      if(leaving||b.disabled)return;
      b.disabled=true;note.textContent='';
      try{
        const q=new URLSearchParams({topic:t.topic,question_id:t.question_id});
        const first=await api(endpoint+'/first?'+q);
        if(!b.isConnected||leaving||document.querySelector('dialog[open]'))return;
        context(t);
        await navigation.openAttempt(t.question_id,first.id);
      }catch{
        if(b.isConnected)note.textContent='暂时读不到这次反馈，请稍后再试。';
        window.Community.changed();
      }finally{b.disabled=false;}
    },'clipboard-check');
    const note=add(parent,'small','pc-note');note.setAttribute('role','status');
  }
  async function start(b,note,t,day,modal){
    if(leaving||b.disabled||!b.isConnected)return;
    b.disabled=true;b.setAttribute('aria-busy','true');note.textContent='正在核对题目…';
    try{
      const fresh=await api(endpoint,'POST',{topic:t.topic,question_id:t.question_id,day});
      if(!b.isConnected||leaving||(modal?!modal.open:document.querySelector('dialog[open]')))return;
      if(fresh.phase!=='open'||fresh.question_id!==t.question_id||fresh.topic!==t.topic){
        note.textContent='进度已更新，请回真题检验页查看。';return;
      }
      modal?.close();
      context(fresh);
      await navigation.openPractice(null,fresh.question_id);
      if(b.isConnected)note.textContent='检验已记录，可以回到检验页继续。';
    }catch(e){
      if(!b.isConnected)return;
      if(e.status===409){
        note.textContent='题目或记录已变化，请查看最新进度。';
        button(note,'co-link','查看进度',()=>{modal?.close();window.Community.checkpoint(t.topic);});
        if(!modal)window.Community.changed();
      }else note.textContent='暂时无法确认进度，请稍后重试。重试不会重复开始。';
    }finally{b.disabled=false;b.removeAttribute('aria-busy');}
  }
  function launch(p,t,day,modal){
    const b=button(p,'co-main pc-start',t.phase==='ready'?'开始真题检验':'继续真题检验',()=>start(b,note,t,day,modal),'arrow-right');
    const note=add(p,'small','pc-note');note.setAttribute('role','status');
  }
  async function offer(done,topic,modal){
    const block=box(done,'pc-offer');
    add(block,'small','','正在查找同考点新题…');
    try{
      const report=await api(endpoint);
      if(!block.isConnected||!modal.open)return;
      const t=report.topics.find(t=>t.topic===topic);
      if(!t){block.remove();return;}
      block.replaceChildren();
      add(block,'strong','',label(topic)+(t.question_id?' · '+paper(t.question_id):''));
      add(block,'small','',explain(t));
      if(['ready','open'].includes(t.phase))launch(block,t,report.day,modal);
      else button(block,'co-plain','查看真题检验',()=>{modal.close();window.Community.checkpoint(topic);});
    }catch{
      if(block.isConnected){
        block.replaceChildren();
        button(block,'co-plain','去真题检验页',()=>{modal.close();window.Community.checkpoint(topic);});
      }
    }
  }
  function guide(p,teacher){
    const card=box(p,'pc-guide');
    add(card,'h3','',teacher?'如何解读':'检验规则');
    const lines=teacher?[
      '只统计近 28 天主动开始的检验，每次只看首次提交。个人练习和未获有效评分的提交不计入。',
      '综合题只核对明确关联的小问，每一问都要达到 80%。缺少完整小问分时暂不计入。',
      '成绩会随改分、授权变化和卡片撤回重算。结果反映练卡后答题的表现，无法单独说明卡片带来了提分。'
    ]:[
      '最近 7 天内练过同学的卡，就可以选同考点的新题。每周每个考点最多开始一次。',
      '点开始后 7 天内，按原卷独立完成整题。首次提交算检验，后续订正不覆盖首答。',
      '整题或每个相关小问都要达到 80%。检验不额外加分，个人练习不进入班级汇总。'
    ];
    lines.forEach((s,i)=>{const row=box(card,'pc-hint');add(row,'b','',String(i+1));add(row,'p','',s);});
    button(card,'pc-relay','回到班级接力',()=>window.Community.relay(),'flag');
  }
  function classroom(p,d){
    const block=box(p,'pc-summary');
    block.dataset.ready=String(d.ready);
    if(!d.ready){
      icon(block,'shield-lock');add(block,'h3','','等待更多有效首答');
      add(block,'p','','至少 3 位同学获得有效评分后，才会显示班级汇总。这里不显示姓名、个人分数或作品排名。');
      return;
    }
    add(block,'h3','','近 28 天 · 有效检验');
    const grid=box(block,'pc-metrics');
    for(const [n,s] of [[d.learners,'参与学生'],[d.assessed,'有效首答'],[d.passed,'首答达标']]){
      const field=box(grid,'pc-field');add(field,'strong','',String(n));add(field,'span','',s);
    }
    const bar=add(block,'progress','pc-bar');bar.max=d.assessed;bar.value=d.passed;
    bar.setAttribute('aria-label','首答达标比例');
    add(block,'p','',d.passed+' / '+d.assessed+' 次达标 · '+(d.passed*100/d.assessed).toFixed(1)+'%');
  }
  function student(p,d){
    if(!d.topics.length){
      const block=box(p,'pc-empty');
      icon(block,'stack-2');add(block,'h3','','从一张同学卡开始');
      add(block,'p','','先回想答案，再翻面自测。如果班里还没发布闪卡，可以先写一张送审。');
      button(block,'co-main','去班级接力',()=>window.Community.relay(),'arrow-right');return;
    }
    for(const t of d.topics){
      const row=add(p,'article','pc-row');Object.assign(row.dataset,{topic:t.topic,phase:t.phase});
      const line=box(row,'pc-line');add(line,'h3','',label(t.topic));
      add(line,'strong','pc-state',names[t.phase]);
      const point=t.evidence;
      if(t.question_id)add(row,'p','pc-q',paper(t.question_id)+(point?' · '+(point.source==='ai'?'AI 评分':'教师评分'):''));
      if(t.focus)add(row,'p','pc-focus',t.focus);
      if(point){
        const parts=box(row,'pc-parts');
        for(const x of point.parts.length?point.parts:[point]){
          add(parts,'span',x.score*100>=x.max_marks*d.percent?'hit':'miss',(x.part||'整题')+' '+x.score+'/'+x.max_marks);
        }
      }
      add(row,'p','pc-instruction',explain(t));
      const actions=box(row,'pc-actions');
      if(t.phase==='ready'||t.phase==='open')launch(actions,t,d.day);
      if(point||t.phase==='missing')feedback(actions,t);
      if(t.phase==='passed')button(actions,'co-plain','查看真题勋章',()=>window.Community.achievements(t.topic),'sparkles');
      if(['review','wait','empty'].includes(t.phase))button(actions,'co-plain','复习同考点',()=>window.Community.practiceTopic(t.topic),'stack-2');
    }
  }
  function draw(p,d,teacher,silent){
    const host=el('community'),y=host.scrollTop,old=document.activeElement;
    const at=old?.closest('.pc-row')?.dataset.topic;
    p.replaceChildren();
    const root=add(p,'section','pc-board');
    root.setAttribute('aria-label','真题检验');
    const top=box(root,'pc-banner');
    add(top,'strong','','CAMBRIDGE 9618　/　真题检验');
    add(top,'h2','',teacher?'练卡后的首答表现':'换道真题，试试自己');
    add(top,'p','',teacher?'全班汇总 · 近 28 天':'练过同学卡后，用一道没交过的新题检验同一考点。');
    const pic=add(top,'img','pc-art');pic.src='/ui/checkpoint.svg';pic.alt='';
    const grid=box(root,'pc-layout'),list=box(grid,'pc-list');
    if(teacher)classroom(list,d);else student(list,d);
    guide(grid,teacher);
    if(silent)host.scrollTop=y;
    const row=[...root.querySelectorAll('.pc-row')].find(n=>n.dataset.topic===(selected||at));
    if(row&&selected)row.scrollIntoView({block:'nearest'});
    else if(row&&at)[...row.querySelectorAll('button')].find(b=>b.className===old.className)?.focus({preventScroll:true});
    selected=null;
  }
  return {offer,draw,sync,choose:t=>{selected=t;}};
})();
