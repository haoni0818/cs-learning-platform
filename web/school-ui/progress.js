'use strict';
window.SkillProgress=(()=>{
  let root,bank,data,wanted,loading,stamp='',filter='all';
  const stages={history:'从旧题开始',retry:'需订正',pending:'待评分',building:'起步达标',verified:'换题通过',retained:'七天复验通过'};
  const visible=()=>root&&!root.hidden&&!el('revision').hidden&&!leaving&&role==='student'&&!document.hidden;
  const add=(p,tag,cls='',value)=>{
    const n=document.createElement(tag);n.className=cls;
    if(value!=null)n.textContent=value;
    p.append(n);return n;
  };
  const div=(p,cls)=>add(p,'div',cls);
  function button(p,cls,label,fn){
    const b=add(p,'button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  const paper=id=>navigation.describe(bank.get(id)||{id}).label;
  const date=d=>d.slice(5).replace('-',' 月 ')+' 日';
  const points=e=>e.score+'/'+e.max_marks;
  function score(parent,e){
    const parts=e.basis==='parts'?e.parts:[e];
    for(const part of parts){
      parent.append(' · ');
      add(parent,'span','gp-point',(part.part||'整题')+' '+points(part));
    }
  }
  const due=t=>t.due&&t.target;
  const retry=t=>t.stage==='retry'||(t.stage==='history'&&t.history?.weak);
  const earned=t=>['verified','retained'].includes(t.stage);
  const filters={all:['全部',()=>true],due:['可验证',due],retry:['需巩固',retry],earned:['已换题通过',earned]};
  const rank=t=>due(t)?0:retry(t)?1:t.stage==='pending'?2:t.stage==='history'?3:t.next_on?4:5;
  const name=t=>window.StudyPlan.topicName(t.topic);
  function mount(p){root=p;}
  function ready(catalog){bank=catalog;if(visible())open();}
  function show(topic){wanted=topic;filter='all';window.StudyPlan.go('progress');}
  function notice(text){
    let msg=root.querySelector('.gp-note');
    if(!msg){msg=add(root,'div','gp-note');msg.setAttribute('role','status');root.prepend(msg);}
    msg.textContent=text;
  }
  function open(){
    if(!visible())return;
    if(!data)notice('正在读取成长记录…');
    if(bank)refresh();
  }
  async function refresh(){
    if(!visible()||!bank)return;
    if(loading){loading.again=true;return;}
    const job=loading={};
    try{
      const value=await api('/v1/transfer');
      if(!visible())return;
      const next=JSON.stringify(value);
      root.querySelector('.gp-note')?.remove();
      if(stamp!==next||wanted){data=value;stamp=next;render();}
    }catch{if(visible())notice('暂时无法更新成长记录，恢复连接后会自动重试。');}
    finally{loading=null;if(job.again)refresh();}
  }
  async function start(t,b){
    if(!visible()||!t.target||b.disabled)return;
    b.disabled=true;
    try{
      const value=await api('/v1/transfer');
      if(!visible()||!b.isConnected)return;
      const current=value.topics.find(x=>x.topic===t.topic);
      if(current?.target?.question_id!==t.target.question_id||current.stage!==t.stage){
        data=value;stamp=JSON.stringify(value);render();notice('练习记录已更新，请按最新安排选题。');return;
      }
      window.StudyMap.guide(t.topic,current.target,false,true);
      await navigation.openPractice(null,current.target.question_id);
    }catch{if(visible())notice('暂时无法打开原题，请稍后再试。');}
    finally{b.disabled=false;}
  }
  function step(t){
    if(t.stage==='pending')return '最新作答还没有有效评分。如果只保存了答案，可从作答记录继续提交。';
    if(t.stage==='history')return '从原卷再做一次，建立本次复习的起点。';
    if(t.stage==='retry')return '先订正，再用不同题目验证。';
    if(t.stage==='retained')return '两次换题都通过了，可以继续探索其他考点。';
    if(!t.options.length)return '暂时没有新题。可以回顾旧题，重复练习不计入换题验证。';
    const when=t.due?'今天可做':date(t.next_on)+' 起可做';
    return when+(t.stage==='verified'?'七天复验':'隔日换题')+'，试试第一次提交就达标。';
  }
  function evidence(p,t){
    const box=add(p,'details','gp-proof');
    add(box,'summary','','查看依据');
    function line(label,e){
      const row=div(box,'gp-entry');
      add(row,'strong','',label+' · '+(e.day||'历史档案'));
      score(add(row,'span','',paper(e.question_id)),e);
      if(e.day)add(row,'small','',(e.source==='teacher'?'教师评分':'AI 评分')+' · '+(e.first?'新题首答':'已有记录')+' · '+(e.passed?'达标':'未达标'));
    }
    if(t.history)line('历史记录',t.history);
    const chain=t.chain;
    const shown=e=>chain.some(x=>JSON.stringify(x)===JSON.stringify(e));
    chain.forEach((e,i)=>line(['起步','隔日换题','七天复验'][i],e));
    if(t.prior&&!shown(t.prior))line('上一次',t.prior);
    if(t.latest&&!shown(t.latest))line('最近一次',t.latest);
    if(!t.latest&&!t.history)add(box,'p','','评分完成后显示依据。');
    add(box,'p','','整题按总分判断，综合题要求相关小问各达到 '+data.percent+'%。未达标后从下一次达标重新开始。');
    return box;
  }
  function card(p,t,opened){
    const box=add(p,'article','gp-card');
    box.dataset.topic=t.topic;box.dataset.stage=t.stage;
    const top=div(box,'gp-top');
    add(top,'small','','第 '+t.chapter+' 章');
    add(top,'span','gp-pill'+(due(t)?' is-due':retry(t)?' is-retry':earned(t)?' is-earned':''),due(t)?'可验证':stages[t.stage]);
    add(box,'h3','',name(t));
    const bar=div(box,'gp-bar');bar.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++)add(bar,'span',i<t.chain.length?'lit':'');
    const last=t.latest||t.history;
    if(last)score(add(box,'div','gp-score',(last.day?date(last.day):'历史')+' · '+paper(last.question_id)),last);
    add(box,'p','gp-next',step(t));
    const actions=div(box,'gp-actions');
    if(t.target&&bank.has(t.target.question_id)){
      const label=due(t)?(t.stage==='verified'?'开始七天复验':'开始换题'):t.stage==='retry'?'去订正':'重做原题';
      const b=button(actions,'gp-start',label,()=>start(t,b));
      b.setAttribute('aria-label',label+' · '+name(t)+' · '+paper(t.target.question_id));
    }
    button(actions,'gp-map','知识地图',()=>window.StudyMap.toTopic(t.topic));
    if(t.stage!=='pending')button(actions,'gp-cards','练闪卡',()=>window.Community.practiceTopic(t.topic));
    const record=div(box,'gp-record');
    if(last&&t.stage!=='pending'){
      const write=button(record,'gp-write','写闪卡',()=>window.Community.shareCard(t.topic));
      add(write,'i','ti ti-pencil').setAttribute('aria-hidden','true');
      write.setAttribute('aria-label','写闪卡 · '+name(t));
    }
    evidence(record,t).open=opened.has(t.topic);
    if(t.topic===wanted){
      box.tabIndex=-1;box.classList.add('gp-current');
      requestAnimationFrame(()=>{if(visible()&&box.isConnected){box.focus({preventScroll:true});box.scrollIntoView({block:'nearest'});}});
    }
  }
  function render(){
    const opened=new Set([...root.querySelectorAll('.gp-proof[open]')].map(n=>n.closest('article').dataset.topic));
    const focused=document.activeElement,prev=focused?.closest('.gp-card')?.dataset.topic;
    const s=data.summary,all=data.topics,passed=s.verified+s.retained;
    const infoOpen=root.querySelector('.gp-info')?.open;
    root.replaceChildren();
    const hero=div(root,'gp-hero'),copy=div(hero,'gp-copy');
    add(copy,'small','','9618  /  真题练习');
    add(copy,'h2','','我的成长');
    const hint=s.ready?'今天有 '+s.ready+' 个考点可以换题验证。':s.next_on?'下一次换题从 '+date(s.next_on)+' 开始。':s.history?'从熟悉的旧题开始，看看过几天换题还能不能做对。':'先做一道真题，再隔天用新题试试。';
    add(copy,'p','',hint);
    button(copy,'gp-badges','查看真题勋章',()=>window.Community.achievements());
    const art=add(hero,'img','gp-art');art.src='/ui/sprout.svg';art.alt='';
    const steps=div(root,'gp-steps');
    for(const [title,n,rule] of [['起步达标',s.building+passed,'真题达到 '+data.percent+'%'],['隔日换题',passed,'隔天起，新题首答达标'],['七天复验',s.retained,'再过 7 天，新题首答达标']]){
      const tile=div(steps,'gp-step'+(n?' has':''));
      add(tile,'b','',n);add(tile,'strong','',title);add(tile,'small','',rule);
    }
    const info=add(root,'details','gp-info');
    info.open=!!infoOpen;
    add(info,'summary','','怎样计算成长进度？');
    add(info,'p','','按考点计数，通过后续阶段也计入前一阶段。每个相关小问都要达到 '+data.percent+'%。按上海日期计算，首次达标次日起换一道新题，通过满 7 个日历日后再换题。已提交、历史档案收录的题及同组变体都不算新题。');
    add(info,'p','','等待评分时暂缓计入。评分调整后自动重算。这里记录练习表现，考试分数和等级保持不变。');
    const tabs=div(root,'gp-filters');
    for(const [k,[label,test]] of Object.entries(filters)){
      const b=button(tabs,'gp-filter',label+' '+all.filter(test).length,()=>{filter=k;render();});
      b.dataset.filter=k;b.setAttribute('aria-pressed',String(k===filter));
    }
    const rows=all.filter(filters[filter][1]).sort((a,b)=>rank(a)-rank(b)||(a.next_on||'').localeCompare(b.next_on||'')||a.chapter-b.chapter);
    const list=div(root,'gp-list');
    for(const row of rows)card(list,row,opened);
    if(!rows.length){
      const box=div(list,'gp-empty');
      add(box,'p','',!all.length?'做完一题并收到评分后，这里会显示有明确得分依据的考点。':filter==='due'?'今天没有待验证的新题。':'暂时没有符合条件的考点。');
      button(box,'gp-map',all.length?'查看全部':'去知识地图',()=>{if(!all.length)return window.StudyPlan.go('map');filter='all';render();});
    }
    if(!wanted&&focused?.dataset.filter)tabs.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    if(!wanted&&prev){
      const row=Array.from(list.children).find(n=>n.dataset.topic===prev);
      const target=['summary','.gp-map','.gp-write','.gp-cards','.gp-start'].find(s=>focused.matches(s));
      if(target)row?.querySelector(target)?.focus({preventScroll:true});
    }
    wanted=null;
  }
  return {mount,ready,open,refresh,show};
})();
