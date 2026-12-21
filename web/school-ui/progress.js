'use strict';
window.SkillProgress=(()=>{
  let root,bank,data,wanted,loading,stamp='',filter='all';
  const stages={history:'Revisit',retry:'Correct',pending:'Pending',building:'First pass',verified:'Transfer passed',retained:'7-day check passed'};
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
  const date=d=>d.slice(5).replace('-','/')+'';
  const points=e=>e.score+'/'+e.max_marks;
  function score(parent,e){
    const parts=e.basis==='parts'?e.parts:[e];
    for(const part of parts){
      parent.append(' · ');
      add(parent,'span','gp-point',(part.part||'Full question')+' '+points(part));
    }
  }
  const due=t=>t.due&&t.target;
  const retry=t=>t.stage==='retry'||(t.stage==='history'&&t.history?.weak);
  const earned=t=>['verified','retained'].includes(t.stage);
  const filters={all:['All',()=>true],due:['Ready',due],retry:['To review',retry],earned:['Transferred',earned]};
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
    if(!data)notice('Loading progress…');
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
    }catch{if(visible())notice('Reconnecting to your progress…');}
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
        data=value;stamp=JSON.stringify(value);render();notice('Progress changed. Choose a question again.');return;
      }
      window.StudyMap.guide(t.topic,current.target,false,true);
      await navigation.openPractice(null,current.target.question_id);
    }catch{if(visible())notice('Question unavailable. Try again later.');}
    finally{b.disabled=false;}
  }
  function step(t){
    if(t.stage==='pending')return 'Your latest answer has no mark yet. Submit saved answers from My answers.';
    if(t.stage==='history')return 'Try the original paper again to set a baseline.';
    if(t.stage==='retry')return 'Correct the original first, then try a new question.';
    if(t.stage==='retained')return 'Both checks passed. Explore another topic.';
    if(!t.options.length)return 'No fresh questions. You can revisit old ones without affecting skill checks.';
    const when=t.due?'Ready today':date(t.next_on)+' onwards';
    return when+(t.stage==='verified'?'7-day check':'Next-day check')+'. Aim for a pass on your first attempt.';
  }
  function evidence(p,t){
    const box=add(p,'details','gp-proof');
    add(box,'summary','','Evidence');
    function line(label,e){
      const row=div(box,'gp-entry');
      add(row,'strong','',label+' · '+(e.day||'Archive'));
      score(add(row,'span','',paper(e.question_id)),e);
      if(e.day)add(row,'small','',(e.source==='teacher'?'Teacher':'AI')+' · '+(e.first?'First attempt':'Recorded')+' · '+(e.passed?'Passed':'Not yet'));
    }
    if(t.history)line('History',t.history);
    const chain=t.chain;
    const shown=e=>chain.some(x=>JSON.stringify(x)===JSON.stringify(e));
    chain.forEach((e,i)=>line(['Start','Next-day check','7-day check'][i],e));
    if(t.prior&&!shown(t.prior))line('Previous',t.prior);
    if(t.latest&&!shown(t.latest))line('Latest',t.latest);
    if(!t.latest&&!t.history)add(box,'p','','Evidence appears after marking.');
    add(box,'p','','Whole questions use the overall mark. Each relevant part of a mixed question must reach '+data.percent+'%. A missed target restarts the sequence at your next pass.');
    return box;
  }
  function card(p,t,opened){
    const box=add(p,'article','gp-card');
    box.dataset.topic=t.topic;box.dataset.stage=t.stage;
    const top=div(box,'gp-top');
    add(top,'small','','Chapter '+t.chapter+' ');
    add(top,'span','gp-pill'+(due(t)?' is-due':retry(t)?' is-retry':earned(t)?' is-earned':''),due(t)?'Ready':stages[t.stage]);
    add(box,'h3','',name(t));
    const bar=div(box,'gp-bar');bar.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++)add(bar,'span',i<t.chain.length?'lit':'');
    const last=t.latest||t.history;
    if(last)score(add(box,'div','gp-score',(last.day?date(last.day):'History')+' · '+paper(last.question_id)),last);
    add(box,'p','gp-next',step(t));
    const actions=div(box,'gp-actions');
    if(t.target&&bank.has(t.target.question_id)){
      const label=due(t)?(t.stage==='verified'?'Start 7-day review':'Try new question'):t.stage==='retry'?'Correct':'Redo';
      const b=button(actions,'gp-start',label,()=>start(t,b));
      b.setAttribute('aria-label',label+' · '+name(t)+' · '+paper(t.target.question_id));
    }
    button(actions,'gp-map','Topic map',()=>window.StudyMap.toTopic(t.topic));
    if(t.stage!=='pending')button(actions,'gp-cards','Review cards',()=>window.Community.practiceTopic(t.topic));
    const record=div(box,'gp-record');
    if(last&&t.stage!=='pending'){
      const write=button(record,'gp-write','Create card',()=>window.Community.shareCard(t.topic));
      add(write,'i','ti ti-pencil').setAttribute('aria-hidden','true');
      write.setAttribute('aria-label','Create card · '+name(t));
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
    add(copy,'small','','9618 / Past papers');
    add(copy,'h2','','My progress');
    const hint=s.ready?''+s.ready+' topics ready to check.':s.next_on?'Next check: '+date(s.next_on)+'.':s.history?'Start with a familiar question and check your recall in a few days.':'Try an exam question first, then a new one tomorrow.';
    add(copy,'p','',hint);
    button(copy,'gp-badges','Paper badges',()=>window.Community.achievements());
    const art=add(hero,'img','gp-art');art.src='/ui/sprout.svg';art.alt='';
    const steps=div(root,'gp-steps');
    for(const [title,n,rule] of [['First pass',s.building+passed,'Score at least '+data.percent+'%'],['Next-day check',passed,'Pass on your first attempt the next day'],['7-day check',s.retained,'Repeat on a new question 7 days later']]){
      const tile=div(steps,'gp-step'+(n?' has':''));
      add(tile,'b','',n);add(tile,'strong','',title);add(tile,'small','',rule);
    }
    const info=add(root,'details','gp-info');
    info.open=!!infoOpen;
    add(info,'summary','','How does progress work?');
    add(info,'p','','Each stage includes later passes. Every relevant part must reach '+data.percent+'%. The next check unlocks the next day, then 7 days after a pass, using Shanghai dates. Old submissions, archived questions and related variants do not count as fresh questions.');
    add(info,'p','','Pending marks are excluded. Progress updates when marks change. Exam marks are unaffected.');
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
      add(box,'p','',!all.length?'Complete a question and get feedback to see your progress.':filter==='due'?'No new checks due today.':'No matching topics yet.');
      button(box,'gp-map',all.length?'View all':'Open topic map',()=>{if(!all.length)return window.StudyPlan.go('map');filter='all';render();});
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
