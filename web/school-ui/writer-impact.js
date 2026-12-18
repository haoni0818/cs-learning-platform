'use strict';
// One private view per writer. Filtering the feed never narrows the audience.
window.WriterImpact=(()=>{
  let active;
  function node(parent,tag,cls='',value){
    const e=document.createElement(tag);e.className=cls;
    if(value!=null)e.textContent=value;
    parent.append(e);return e;
  }
  const box=(p,cls)=>node(p,'div',cls);
  function icon(p,name){node(p,'i','ti ti-'+name).setAttribute('aria-hidden','true');}
  function button(p,cls,label,action,glyph){
    const b=node(p,'button',cls);b.type='button';b.onclick=action;
    icon(b,glyph);b.append(label);return b;
  }
  function link(parent,open){
    if(!parent)return;
    const b=button(parent,'im-link','查看我的闪卡回顾',open,'sparkles');
    icon(b,'chevron-right');
  }
  function before(parent){
    const panel=parent.querySelector('.im-panel');
    return {panel,open:!!panel?.querySelector('.im-rules')?.open,
      focus:panel?.contains(document.activeElement)?document.activeElement.className:''};
  }
  function draw(host,data,actions,keep){
    const status=data?'ready':'unavailable';
    const changed=host.dataset.status==='ready';
    const previous=new Set([...host.querySelectorAll('[data-earned=true]')].map(n=>n.dataset.step));
    host.replaceChildren();
    host.dataset.status=status;
    if(!data){
      icon(host,'alert-circle');
      node(host,'span','','闪卡回顾暂时无法读取，稍后会自动重试。');
      return;
    }
    const {reached,passed,improved,published,minimum,window_days,percent}=data;
    const header=box(host,'im-head');
    const text=box(header,'im-text');
    const title=box(text,'im-heading');
    node(title,'h2','','我的闪卡回顾');
    const privateTag=node(title,'span','im-private');icon(privateTag,'lock');privateTag.append('仅自己可见');
    const lead=improved?'同学在新题上有进步':passed?'同学在真题上达标了':reached?'同学练过你的卡了':
      published?'你的 '+published+' 张闪卡已发布':'先给同学出一道题';
    node(text,'strong','im-title',lead);
    node(text,'p','im-hint',!published?'从本周的三张示范卡开始，换个例子写一张自己的卡。':
      '近 '+window_days+' 天，每项至少有 '+minimum+' 位不同同学符合条件才点亮。');
    const actionsRow=box(text,'im-actions');
    button(actionsRow,(published?'im-soft':'co-main')+' im-start',
      published?'去班级接力':'先练三张示范卡',actions.relay,'stack-2');
    button(actionsRow,(published?'co-main':'im-soft')+' im-studio',
      published?'继续创作':'去创作室',actions.creator,'pencil');
    const art=node(header,'img','im-art');art.src='/ui/impact.svg';art.alt='';
    const track=node(host,'ol','im-track');
    const steps=[
      ['reach','一起练卡','同学自测了你的闪卡',reached,'stack-2'],
      ['pass','真题达标','练卡后，同考点新题首答达标',passed,'clipboard-check'],
      ['improve','跨题进步','同一考点，前次未达标，这次达标',improved,'sparkles']
    ];
    for(const [key,name,desc,earned,glyph] of steps){
      const unit=node(track,'li','im-step');
      Object.assign(unit.dataset,{step:key,earned:String(earned)});
      const badge=box(unit,'im-stamp');icon(badge,glyph);
      if(earned)icon(badge,'check');
      if(changed&&earned&&!previous.has(key))unit.classList.add('im-new');
      const copy=box(unit,'im-copy');
      const tag=box(copy,'im-tag');
      node(tag,'strong','',name);
      node(tag,'small','',earned?minimum+' 位以上':'待点亮');
      node(copy,'span','',desc);
    }
    const rules=node(host,'details','im-rules');
    rules.open=!!keep?.open;
    node(rules,'summary','im-summary','近 '+window_days+' 天 · 每项至少 '+minimum+' 位同学，怎么算？');
    const explain=box(rules,'im-explain');
    for(const [label,description] of [
      ['一起练卡','同班同学在这段时间自测过你当前已发布的闪卡。每项合并所有卡，同一人只计一次。不含自己的练习。'],
      ['真题达标','同学用这次自测记录开始同考点真题检验，七天内提交新题首答。整题或对应的每个小问均需达到 '+percent+'%。'],
      ['跨题进步','练卡日前 28 天内，最近一次同考点校内作答是另一题组的首次作答，尚未达标。练卡当天至检验首答之间有其他同考点作答时不作比较。'],
      ['隐私与限制','个人练习不参与成绩比较。人数不足、证据不全或没有足够记录时都显示待点亮。撤稿和改分会重算。题目难度和其他练习也会影响结果，无法断定进步来自某张卡。徽章不增加 XP 或考试分。']
    ]){
      const row=node(explain,'p');node(row,'strong','',label+'　');row.append(description);
    }
    if(keep?.focus){
      const el=[...host.querySelectorAll('button,summary')].find(n=>n.className===keep.focus);
      el?.focus({preventScroll:true});
    }
  }
  function valid(d){
    return d?.minimum===3&&d.window_days===28&&Number.isInteger(d.published)&&d.published>=0&&
      Number.isInteger(d.percent)&&d.percent>0&&d.percent<=100&&
      [d.reached,d.passed,d.improved].every(v=>typeof v==='boolean')&&
      (!d.improved||d.passed)&&(!d.passed||d.reached)&&(!d.reached||d.published);
  }
  function stop(){
    if(!active)return;
    clearInterval(active.timer);document.removeEventListener('visibilitychange',active.refresh);
    active=null;
  }
  function mount(parent,keep,actions){
    // A refresh of the post list must not briefly collapse an expanded
    // panel and force the browser to clamp the surrounding scroll area.
    if(keep?.panel&&active?.host===keep.panel){
      parent.append(keep.panel);
      if(keep.focus){
        const el=[...keep.panel.querySelectorAll('button,summary')].find(n=>n.className===keep.focus);
        el?.focus({preventScroll:true});
      }
      active.refresh();
      return;
    }
    stop();
    const host=node(parent,'section','im-panel');
    host.setAttribute('aria-label','我的闪卡回顾');
    host.dataset.status='loading';
    node(host,'span','im-loading','正在读取闪卡回顾…');
    // Grade and check events stay private. Refresh the threshold view on a
    // fixed cadence only while visible. Never subscribe to other learners.
    const run={host};active=run;
    let last,busy=false;
    async function refresh(){
      if(active!==run)return;
      if(!host.isConnected){stop();return;}
      if(document.hidden||busy||!actions.active())return;
      busy=true;
      const result=await api('/v1/community/impact').catch(()=>null);
      busy=false;
      if(active!==run||!host.isConnected||document.hidden||!actions.active())return;
      const data=valid(result)?result:null;
      if(data?.reached)actions.confirmPractice();
      const signature=JSON.stringify(data);
      if(last===signature)return;
      const state=before(parent);
      if(state.open||state.focus)keep=state;
      if(!state.focus&&document.activeElement!==document.body)keep.focus='';
      const root=host.closest('#community'),scroll=root.scrollTop;
      draw(host,data,actions,keep);
      root.scrollTop=scroll;
      if(data)keep={};
      last=signature;
    }
    run.refresh=refresh;
    document.addEventListener('visibilitychange',refresh);
    run.timer=setInterval(refresh,5000);refresh();
  }
  return {before,mount,stop,link};
})();
