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
    const b=button(parent,'im-link','My flashcard impact',open,'sparkles');
    icon(b,'chevron-right');
  }
  function before(parent){
    if(!parent)return {panel:null,open:false,focus:''};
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
      node(host,'span','','Could not load your results. Retrying soon.');
      if(keep?.focus&&document.activeElement===document.body){
        host.tabIndex=-1;host.focus({preventScroll:true});
      }
      return;
    }
    const {reached,passed,improved,published,minimum,window_days,percent}=data;
    const header=box(host,'im-head');
    const text=box(header,'im-text');
    const title=box(text,'im-heading');
    node(title,'h2','','My flashcard impact');
    const privateTag=node(title,'span','im-private');icon(privateTag,'lock');privateTag.append('Private');
    const lead=improved?'Classmates improved on new questions':passed?'Classmates met the target':reached?'Classmates practised your cards':
      published?published+(published===1?' published card':' published cards'):'Write a question for your class';
    node(text,'strong','im-title',lead);
    node(text,'p','im-hint',!published?'Study this week’s three examples. Change one and write your own card.':
      'Last '+window_days+' days · Each badge needs '+minimum+' different classmates.');
    const actionsRow=box(text,'im-actions');
    button(actionsRow,(published?'im-soft':'co-main')+' im-start',
      published?'Class relay':'Study three examples',actions.relay,'stack-2');
    button(actionsRow,(published?'co-main':'im-soft')+' im-studio',
      published?'Keep creating':'Open studio',actions.creator,'pencil');
    const art=node(header,'img','im-art');art.src='/ui/impact.svg';art.alt='';
    const track=node(host,'ol','im-track');
    const steps=[
      ['reach','Shared practice','Classmates reviewed your cards.',reached,'stack-2'],
      ['pass','Exam target','First attempt at a new question on the same topic met the target.',passed,'clipboard-check'],
      ['improve','Improvement','A classmate moved from below target to a pass on another question.',improved,'sparkles']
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
      node(tag,'small','',earned?minimum+'+ classmates':'Not yet');
      node(copy,'span','',desc);
    }
    const rules=node(host,'details','im-rules');
    rules.open=!!keep?.open;
    node(rules,'summary','im-summary','Last '+window_days+' days · At least '+minimum+' classmates · How it works');
    const explain=box(rules,'im-explain');
    for(const [label,description] of [
      ['Shared practice','Counts classmates who reviewed any of your published cards in this period. Each classmate counts once per badge. Your own practice is excluded.'],
      ['Exam target','After reviewing your card, a classmate starts a check on that topic and submits a first answer within seven days. The whole question or each linked part needs at least '+percent+'%.'],
      ['Improvement','The most recent attempt on this topic in the 28 days before the review was a first attempt on another question family below target. Other attempts between the review day and the check exclude the comparison.'],
      ['Privacy and limits','Private practice is excluded. Badges stay locked without enough classmates or evidence. Withdrawals and remarks update results. Question difficulty and other practice can affect marks. A badge does not prove that a card caused an improvement, and adds no marks or XP.']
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
    if(!parent){stop();return;}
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
    host.setAttribute('aria-label','My flashcard impact');
    host.dataset.status='loading';
    node(host,'span','im-loading','Loading flashcard impact…');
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
      // A transient poll failure keeps the results already shown.
      if(!data&&host.dataset.status==='ready')return;
      if(data?.reached)actions.confirmPractice();
      const signature=JSON.stringify(data);
      if(last===signature)return;
      const state=before(parent);
      if(state.open||state.focus)keep=state;
      if(!state.focus&&document.activeElement!==document.body)keep.focus='';
      const root=host.closest('#community'),scroll=root?.scrollTop;
      draw(host,data,actions,keep);
      if(root)root.scrollTop=scroll;
      if(data)keep={};
      last=signature;
    }
    run.refresh=refresh;
    document.addEventListener('visibilitychange',refresh);
    run.timer=setInterval(refresh,5000);refresh();
  }
  return {before,mount,stop,link};
})();
