'use strict';
// Keep only navigation preferences in memory. Points always come from a fresh
// read of the signed-in student's current grades, never from the badge UI.
window.ExamBadges=(()=>{
  const medals=['真题起步','隔日换题','七天复验'];
  const labels={begin:'开始真题',history:'重练原题',retry:'去订正',transfer:'开始换题',retained:'开始七天复验'};
  let selected='',term='',filter=0;
  function choose(topic){
    selected=typeof topic==='string'?topic:'';
    term='';filter=0;
  }
  function add(p,tag,c='',txt){
    const n=document.createElement(tag);n.className=c;
    if(txt!=null)n.textContent=txt;
    p.append(n);return n;
  }
  const box=(p,c)=>add(p,'div',c);
  function icon(p,k){add(p,'i','ti ti-'+k).setAttribute('aria-hidden','true');}
  function button(p,cls,label,fn){
    const b=add(p,'button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  const name=t=>window.CardStudio.label(t);
  const paper=id=>navigation.describe({id}).label;
  const date=day=>day.replaceAll('-','.');
  function before(p){
    const focus=p.querySelector('.eb-root :focus');
    return {rules:p.querySelector('.eb-rules')?.open,
      key:focus?.dataset.level?'.eb-medal[data-level="'+focus.dataset.level+'"]':
        focus?.tagName==='INPUT'?'.eb-search input':focus?.tagName==='SUMMARY'?'.eb-rules summary':
        focus?.classList[0]?'.'+focus.classList[0]:null,caret:focus?.selectionStart};
  }
  function labelFor(t){
    if(t.stage==='pending')return '等待评分';
    if(t.stage==='retry')return '需要订正';
    if(t.level)return '已获得'+medals[t.level-1];
    if(t.missing_parts)return '缺少小问评分';
    return '尚未达标';
  }
  function showLive(chip,t){
    const state=labelFor(t);
    if(chip.textContent===state)return;
    chip.textContent=state;
    chip.dataset.level=t.level;
    chip.dataset.stage=t.stage;
  }
  function track(t,q){
    const strip=el('sm-context');
    if(strip.hidden||strip.dataset.question!==q.question_id)return;
    const chip=add(strip,'span','eb-live');
    chip.setAttribute('role','status');chip.dataset.topic=t.topic;
    showLive(chip,t);
  }
  function visibleChip(){
    return role==='student'&&!document.hidden&&!leaving&&!el('study').hidden&&
      document.querySelector('#sm-context:not([hidden]) .eb-live');
  }
  async function sync(){
    const chip=visibleChip();
    if(!chip)return;
    if(chip.busy){chip.repeat=true;return;}
    chip.busy=true;
    try{
      const report=await api('/v1/exam-badges');
      if(visibleChip()!==chip)return;
      const item=report.topics.find(t=>t.topic===chip.dataset.topic);
      if(item)showLive(chip,item);
      else chip.remove();
    }catch{
      if(visibleChip()===chip){
        chip.dataset.level=0;chip.dataset.stage='offline';chip.textContent='勋章待同步';
      }
    }finally{
      chip.busy=false;
      if(chip.repeat&&visibleChip()===chip){chip.repeat=false;sync();}
    }
  }
  document.addEventListener('visibilitychange',sync);
  function message(t){
    if(t.action==='pending')return '最近一次作答还没有有效评分，勋章暂缓计算。评分更新后这里会自动重算。';
    if(t.action==='empty'){
      if(!t.capacity)return '还没有可独立核对这个考点得分的真题，先用闪卡练习。';
      if(t.level>=t.capacity)return '已拿到现有题量支持的最高勋章。后续复验需要不同题目。';
      return t.available?'其他考点的复验要用到这些题，先练闪卡吧。':'暂时没有符合条件的新题。重复做原题不会解锁下一枚。';
    }
    if(t.action==='wait')return date(t.next_on)+' 起可做'+medals[t.level]+'。先留好新题，今天可以练闪卡。';
    if(t.action==='complete')return '隔日换题和七天复验都已通过。写张卡，说说你是怎么想的。';
    return ({history:t.history?.weak?'从历史失分的小问开始。重新作答并达标，就能拿到第一枚。':'重做这道原题，建立本次复习的起点。',
      begin:'按原卷完成整题，获得有效评分后核对这个考点。',retry:'上一次没有达标。订正原题，重新拿到起步勋章。',
      transfer:'已到换题日期。用一道不同的题，检验第一次提交能否达标。',
      retained:'距上次换题已满七天。再用一道新题首答达标，完成本次复验。'})[t.action];
  }
  function proof(p,t,d){
    const list=box(p,'eb-proofs');
    function item(title,entry,history=false){
      const row=box(list,'eb-proof');
      const titleLine=box(row,'eb-proof-top');
      add(titleLine,'strong','',title);
      const hint=history?'仅作复习参考':date(entry.day)+' · '+(entry.source==='teacher'?'教师评分':'AI 评分');
      add(titleLine,'span','',hint);
      add(row,'div','eb-paper',paper(entry.question_id)+(history?'':entry.first?' · 新题首答':' · 已有记录'));
      const points=box(row,'eb-points');
      for(const part of entry.parts?.length?entry.parts:[entry]){
        const ok=part.score*100>=part.max_marks*d.percent;
        const line=(part.part||'整题')+' '+part.score+'/'+part.max_marks;
        add(points,'span',ok?'pass':'miss',line+(ok?' · 达标':' · 未达标'));
      }
    }
    t.proof.forEach((e,i)=>item(medals[i],e));
    if(t.latest&&!t.proof.some(e=>e.question_id===t.latest.question_id&&e.day===t.latest.day&&
      e.first===t.latest.first&&e.score===t.latest.score&&e.source===t.latest.source&&JSON.stringify(e.parts)===JSON.stringify(t.latest.parts)))
      item('最近一次',t.latest);
    if(!list.childElementCount&&t.history&&t.stage!=='pending')item('历史记录',t.history,true);
    if(!list.childElementCount){
      add(list,'strong','',t.stage==='pending'?'等待评分':t.capacity?'怎样拿到勋章？':'可以先学这个考点');
      add(list,'p','',t.stage==='pending'?'最新一次评分公布后会显示对应的整题或小问分数。':
        !t.capacity?'从本考点练习卡开始，翻面后对照答案和解题方法。':
        '整题或每个相关小问各达到 '+d.percent+'%。有多个小问时，逐个核对得分。');
      if(t.capacity&&t.stage!=='pending')add(list,'small','','自评、签到、XP 和历史作业不会点亮真题勋章。');
    }
    if(t.missing_parts&&t.stage!=='pending')add(list,'small','eb-warning','有综合题缺少可核对的小问分，未计入相应的勋章。');
  }
  async function start(t,b,note,reload){
    if(!t.target||b.disabled||leaving)return;
    b.disabled=true;
    try{
      const data=await api('/v1/exam-badges');
      if(!b.isConnected||leaving||document.querySelector('dialog[open]'))return;
      const fresh=data.topics.find(x=>x.topic===t.topic);
      if(fresh?.action!==t.action||fresh?.target?.question_id!==t.target.question_id){
        note.textContent='评分或练习记录已更新，请按新的进度选题。';reload();return;
      }
      window.StudyMap.guide(t.topic,fresh.target,false,false,true);
      track(fresh,fresh.target);
      await navigation.openPractice(null,fresh.target.question_id);
    }catch{
      if(b.isConnected)note.textContent='暂时无法核对最新评分，请稍后再试。';
    }finally{b.disabled=false;}
  }
  function detail(p,t,d,reload){
    const wrap=box(p,'eb-detail');
    Object.assign(wrap.dataset,{topic:t.topic,stage:t.stage,level:t.level});
    const left=box(wrap,'eb-left');
    const caption=box(left,'eb-caption');
    add(caption,'span','',t.topic===d.recommended?'推荐练习':'第 '+t.chapter+' 章');
    add(caption,'small','',navigation.chapterTitle(t.chapter));
    add(left,'h3','',name(t.topic));
    const path=box(left,'eb-path');
    medals.forEach((item,i)=>{
      const earned=t.level>i,empty=t.capacity<=i;
      const step=box(path,'eb-step '+(earned?'is-earned':empty?'is-empty':t.level===i?'is-next':''));
      const circle=add(step,'b');
      if(earned)icon(circle,'check');else circle.textContent=empty?'–':String(i+1);
      add(step,'span','',item);
      step.setAttribute('aria-label',item+'，'+(earned?'已获得':empty?'题量不足':'待达标'));
    });
    add(left,'p','eb-message',message(t));
    if(t.target){
      const goal=box(left,'eb-target');
      add(goal,'strong','',paper(t.target.question_id));
      if(t.target.focus)add(goal,'div','',t.target.focus);
    }
    const actions=box(left,'eb-actions');
    const note=add(left,'p','eb-note');note.setAttribute('role','status');
    if(t.target){
      const b=button(actions,'co-main eb-start',labels[t.action],()=>start(t,b,note,reload));
      icon(b,'arrow-right');
    }
    if(t.stage!=='new')button(actions,'co-plain eb-grow','成长记录',()=>window.SkillProgress.show(t.topic));
    button(actions,'co-plain eb-cards','练闪卡',()=>window.Community.practiceTopic(t.topic));
    if(t.level)button(actions,'co-link eb-write','分享解题方法',()=>window.Community.shareCard(t.topic));
    proof(wrap,t,d);
  }
  function render(p,d,reload,previous){
    const root=add(p,'section','eb-root');
    const title=box(root,'eb-top');
    add(title,'h2','','真题勋章');
    if(!d){
      add(root,'p','co-sub','暂时无法读取真题成绩。');
      button(root,'co-plain','重新读取',reload);return;
    }
    add(title,'span','co-sub','已达标 '+d.summary.foundation+' 个考点 · 覆盖 '+d.summary.chapters+' 章');
    const shelf=box(root,'eb-shelf');
    const stages=[d.summary.foundation,d.summary.transfer,d.summary.retained];
    const rules=['单项达到 '+d.percent+'%','次日起换题','再隔 7 天换题'];
    medals.forEach((label,i)=>{
      const count=stages[i],n=i+1;
      const b=button(shelf,'eb-medal','',()=>{
        filter=filter===n?0:n;term=input.value='';selected='';update();
      });
      Object.assign(b.dataset,{level:n,count});
      const art=add(b,'span','eb-art');art.setAttribute('aria-hidden','true');
      const copy=box(b,'eb-copy');
      add(copy,'strong','',label);add(copy,'span','',rules[i]);
      add(copy,'small','',count?count+' 个考点':'待解锁');
      b.setAttribute('aria-label',label+'，'+count+' 个考点，筛选已获得的考点');
    });
    const panel=box(root,'eb-panel');
    const bar=box(panel,'eb-bar');
    const search=add(bar,'label','eb-search');icon(search,'search');
    const input=add(search,'input');input.type='search';input.maxLength=60;input.value=term;
    input.placeholder='搜索考点，如 FIFO、SQL';input.setAttribute('aria-label','搜索真题勋章考点');
    const select=add(bar,'select','eb-select');select.setAttribute('aria-label','选择真题勋章考点');
    const reset=button(bar,'co-link eb-reset','回到推荐',()=>{choose();input.value='';update();});
    const status=box(panel,'eb-status');status.setAttribute('role','status');
    const area=box(panel,'eb-view');
    function update(){
      const normalized=window.CardStudio.normalize(term);
      const rows=d.topics.filter(t=>{
        if(filter&&t.level<filter)return false;
        const meta=window.CardStudio.get(t.topic);
        return !normalized||(meta?window.CardStudio.matches(meta,normalized):
          window.CardStudio.normalize(t.topic+name(t.topic)).includes(normalized));
      });
      for(const n of shelf.children)n.setAttribute('aria-pressed',String(Number(n.dataset.level)===filter));
      select.replaceChildren();area.replaceChildren();
      const current=rows.find(t=>t.topic===selected)||rows.find(t=>t.topic===d.recommended)||rows[0];
      for(const t of rows)select.add(new Option('第 '+t.chapter+' 章 · '+name(t.topic),t.topic));
      select.disabled=!current;
      reset.disabled=!term&&!filter&&(!selected||selected===d.recommended);
      if(!current){
        select.add(new Option('没有匹配的考点',''));
        status.textContent=filter?'还没有获得「'+medals[filter-1]+'」。回到推荐，查看下一步练习。':'没找到相关考点，试试缩写或其他关键词。';
        button(area,'co-main eb-again','查看推荐练习',()=>reset.click());return;
      }
      status.textContent=filter?'已获得「'+medals[filter-1]+'」的 '+rows.length+' 个考点':
        normalized?'找到 '+rows.length+' 个考点':'';
      select.value=current.topic;
      detail(area,current,d,reload);
    }
    input.oninput=()=>{term=input.value;selected='';filter=0;update();};
    select.onchange=()=>{selected=select.value;update();};
    const info=add(root,'details','eb-rules');info.open=!!previous?.rules;
    add(info,'summary','','怎样计算勋章？');
    add(info,'p','','首次达标可以来自订正。之后两次都要在不同新题的首次提交中达标，按上海日期先隔 1 天、再隔 7 天。已提交、历史档案中的题和同组变体不算新题。');
    add(info,'p','','按当前有效评分计算，教师改分后更新。低于 '+d.percent+'% 后从起步重新练，等待评分时暂停计算。点击任意勋章可查看已获得该等级的考点。灰色短横线表示题量不足。勋章不增加 XP，不修改考试成绩。');
    update();
    if(previous?.key){
      const next=root.querySelector(previous.key);
      next?.focus({preventScroll:true});
      if(previous.caret!=null)next?.setSelectionRange(previous.caret,previous.caret);
    }
  }
  return {render,choose,before,sync,track};
})();
