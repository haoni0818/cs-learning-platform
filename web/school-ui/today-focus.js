'use strict';
// Only the topic selection is passed between screens. A live grade, classroom
// status or task can change at any time, even while a question is being opened.
window.TodayFocus=(()=>{
  const url=t=>'/v1/student-path?'+new URLSearchParams(t?{view:'today',topic:t}:{view:'today'});
  const label=t=>window.CardStudio.label(t);
  const exam=q=>navigation.describe({id:q}).label;
  const when=day=>day.slice(5).replace('-','/')+' 起';
  const earned=['还没达标','真题起步','隔日换题','七天复验'];
  const paperNames={begin:'开始真题',history:'重练原题',retry:'订正原题',transfer:'隔日换题',retained:'七天复验'};
  const reasons={assigned:'老师的任务',set:'个人专项',history:'历史回练',retry:'上次失分',due:'到期换题',cards:'到期闪卡',
    resume:'接着练',spaced:'到期回练',daily:'挑战后巩固',pending:'等待评分',transfer:'换题检验',chapter:'按章学习'};
  function add(p,tag,c='',txt){
    const el=document.createElement(tag);el.className=c;
    if(txt!=null)el.textContent=txt;
    p.append(el);return el;
  }
  const box=(p,c)=>add(p,'div',c);
  function icon(p,k){add(p,'i','ti ti-'+k).setAttribute('aria-hidden','true');}
  function button(p,c,fn,txt){
    const b=add(p,'button',c,txt);b.type='button';b.onclick=fn;return b;
  }
  function destination(t){
    // An explicitly assigned question is independent of medal eligibility.
    // A pending original must never be offered as a new submission.
    return t.task||t.target;
  }
  async function launch(t,b,change,back,note,modal=null){
    const q=destination(t);
    if(!q||b.disabled||leaving)return;
    b.disabled=true;
    try{
      const {focus:f}=await api(url(t.topic));
      const section=b.closest('.tf-panel');
      if(!b.isConnected||section?.getAttribute('aria-busy')==='true'||leaving||el('revision').hidden||
         el('sp-today').hidden||(modal?!modal.open:document.querySelector('dialog[open]')))return;
      if(!f||f.topic!==t.topic||f.stage!==t.stage||f.action!==t.action||f.day!==t.day||
         destination(f)?.question_id!==q.question_id||t.task?.kind!==f.task?.kind){
        modal?.close();change(t.topic);return;
      }
      const next=destination(f);
      modal?.close();
      window.StudyMap.guide(t.topic,next,false,false,false,()=>back(t.topic));
      window.ExamBadges.track(f,next);
      if(f.task?.kind==='set')await window.PracticeSets.launch(next.question_id);
      else await navigation.openPractice(null,next.question_id);
    }catch{
      if(b.isConnected)note.textContent='暂时无法核对最新练习，请稍后再试。';
    }finally{b.disabled=false;}
  }
  function proof(p,t){
    const line=box(p,'tf-proof');
    const point=t.latest||t.history;
    add(line,'span','tf-tag',t.stage==='pending'?'等待评分':reasons[t.reason]||'考点回练');
    if(t.stage==='pending'){
      add(line,'span','','已提交，收到有效评分后更新。');return;
    }
    if(point){
      add(line,'span','tf-paper-label',(t.latest?'最近 · ':'历史 · ')+exam(point.question_id));
      const parts=point.parts?.length?point.parts:[point];
      for(const x of parts){
        add(line,'span','tf-point '+(x.score*100<x.max_marks*80?'weak':'ok'),
          (x.part||'整题')+' '+x.score+'/'+x.max_marks);
      }
      return;
    }
    add(line,'span','',t.missing_parts?'综合题还缺可核对的小问分。':
      !t.capacity?'暂时没有能单独核对这个考点的真题。':
      t.cards.due?'先回忆到期的卡片，再尝试独立作答。':
      t.task?'先练关键步骤，再按原卷完成任务。':'先用闪卡回想，再用真题检验。');
  }
  function step(p,kind,title,sub,action){
    const b=action?button(p,'tf-step tf-'+kind,action):box(p,'tf-step tf-inactive');
    const art=add(b,'span','tf-art tf-'+kind+'-art');art.setAttribute('aria-hidden','true');
    const copy=add(b,'span','tf-copy');
    add(copy,'strong','',title);add(copy,'small','',sub);
    if(action)icon(b,'chevron-right');
    return b;
  }
  function render(p,t,change,back,pinned){
    const root=add(p,'section','sp-box tf-panel');
    root.setAttribute('aria-label','今日重点');
    Object.assign(root.dataset,{topic:t.topic,stage:t.stage,level:t.level});
    const header=box(root,'tf-top');
    const h=add(header,'h2','');icon(h,'flag');h.append('今日重点');
    const control=box(header,'tf-choices');
    const select=add(control,'select','tf-select');
    select.setAttribute('aria-label','切换今日重点考点');
    const groups=new Map();
    for(const item of window.CardStudio.all()){
      if(!groups.has(item.chapter)){
        const g=add(select,'optgroup');g.label='第 '+item.chapter+' 章 · '+navigation.chapterTitle(item.chapter);
        groups.set(item.chapter,g);
      }
      groups.get(item.chapter).append(new Option('第 '+item.chapter+' 章 · '+item.label,item.topic));
    }
    if(!select.options.length)select.add(new Option(label(t.topic),t.topic));
    select.value=t.topic;select.onchange=()=>change(select.value);
    if(pinned)button(control,'tf-reset',()=>change(''),'回到推荐');
    proof(root,t);
    const note=add(root,'p','tf-note');note.setAttribute('role','status');
    const group=box(root,'tf-steps');
    const cards=t.cards,q=destination(t);
    const cardInfo=cards.due?cards.due+' 张到期':cards.checked_today?'今天练过 '+cards.checked_today+' 张':
      cards.seen?'自评记住 '+cards.known+'/'+cards.total+' 张':cards.total+' 张 · 未开始';
    const follow=q?{title:t.task?'去完成任务':'去练同考点真题',
      start:(b,dialog,msg)=>launch(t,b,change,back,msg,dialog)}:null;
    const active=()=>!el('sp-today').hidden&&document.querySelector('#sp-today .tf-panel:not([aria-busy="true"])')?.dataset.topic===t.topic;
    step(group,'cards',cards.due?'复习闪卡':'闪卡热身',cardInfo,()=>window.Community.practiceTopic(t.topic,follow,active));
    if(q){
      const verb=t.task?reasons[t.task.kind]:paperNames[t.action];
      const go=step(group,'paper',verb,exam(q.question_id),()=>launch(t,go,change,back,note));
      go.dataset.question=q.question_id;
      if(q.focus)go.title=q.focus;
    }else{
      const pairs={wait:['留好新题',t.next_on?when(t.next_on):'等待复验'],complete:['复验通过','继续下一考点'],
        pending:['等待评分','评分后更新'],empty:['暂缺新题','可先练闪卡']};
      const copy=pairs[t.action]||pairs.empty;
      step(group,'paper',...copy,null);
    }
    const medalInfo=t.level?'已获'+earned[t.level]:t.stage==='pending'?'暂缓计算':t.capacity?'查看达标条件':'查看题量';
    const medal=step(group,'medals','真题勋章',medalInfo,()=>window.Community.achievements(t.topic));
    medal.dataset.level=t.level;
    const foot=box(root,'tf-foot');
    if(t.peers.total){
      const peers=button(foot,'tf-peers',()=>window.Community.practicePeers(t.topic,follow,active));
      peers.dataset.count=t.peers.total;
      icon(peers,'stack-2');
      add(peers,'strong','','练同学卡 · '+t.peers.total+' 张');
      if(t.peers.due)add(peers,'small','',t.peers.due+' 张到期');
      else if(t.peers.checked_today)add(peers,'small','','今天练过 '+t.peers.checked_today+' 张');
      icon(peers,'chevron-right');
    }else{
      const copy=box(foot,'tf-invite');icon(copy,'messages');
      add(copy,'span','',t.level?'把你的思路讲给同学听':'分享这个考点的记忆方法');
    }
    const write=button(foot,'tf-write',()=>window.Community.shareCard(t.topic));
    icon(write,'pencil');write.append('写张卡');
    write.setAttribute('aria-label','写张卡 · '+label(t.topic));
  }
  return {url,render};
})();
