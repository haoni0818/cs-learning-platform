'use strict';
// Keep only navigation preferences in memory. Points always come from a fresh
// read of the signed-in student's current grades, never from the badge UI.
window.ExamBadges=(()=>{
  const medals=['First pass','Next-day check','Seven-day check'];
  const labels={begin:'Start question',history:'Retry question',retry:'Correct answer',transfer:'Try a new question',retained:'Start seven-day check'};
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
  const levelOf=t=>Math.min(3,Math.max(0,Math.trunc(t?.level)||0));
  const count=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
  const percentOf=d=>Number.isFinite(d?.percent)&&d.percent>0&&d.percent<=100?d.percent:80;
  const mark=v=>Number.isFinite(v)&&v>=0?v:null;
  const name=t=>window.CardStudio.label(t);
  const paper=id=>navigation.describe({id}).label;
  const date=day=>{
    if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return '—';
    const parsed=new Date(day+'T00:00:00Z');
    return Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==day?'—':day.replaceAll('-','.');
  };
  function before(p){
    const focus=p.querySelector('.eb-root :focus');
    return {rules:p.querySelector('.eb-rules')?.open,
      key:focus?.dataset.level?'.eb-medal[data-level="'+focus.dataset.level+'"]':
        focus?.tagName==='INPUT'?'.eb-search input':focus?.tagName==='SUMMARY'?'.eb-rules summary':
        focus?.classList[0]?'.'+focus.classList[0]:null,caret:focus?.selectionStart};
  }
  function labelFor(t){
    if(t.stage==='pending')return 'Awaiting mark';
    if(t.stage==='retry')return 'Correction needed';
    if(levelOf(t))return 'Earned · '+medals[levelOf(t)-1];
    if(t.missing_parts)return 'Missing part marks';
    return 'Not yet';
  }
  function showLive(chip,t){
    const state=labelFor(t);
    if(chip.textContent===state)return;
    chip.textContent=state;
    chip.dataset.level=levelOf(t);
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
      // A malformed report is a failed refresh: keep the earned chip.
      // Only a well-formed report without this topic removes it.
      if(!Array.isArray(report?.topics))return;
      const item=report.topics.find(t=>t?.topic===chip.dataset.topic);
      if(item)showLive(chip,item);
      else chip.remove();
    }catch{
      // A transient sync failure must not erase a badge already shown;
      // the next visibility return retries.
    }finally{
      chip.busy=false;
      if(chip.repeat&&visibleChip()===chip){chip.repeat=false;sync();}
    }
  }
  document.addEventListener('visibilitychange',sync);
  function message(t){
    if(t.action==='pending')return 'Your latest answer is awaiting a mark. Badges will update automatically.';
    if(t.action==='empty'){
      if(!t.capacity)return 'No question can assess this topic separately yet. Try flashcards first.';
      if(levelOf(t)>=t.capacity)return 'You have earned the highest badge available. Further checks need different questions.';
      return t.available?'These questions are reserved for other checks. Try flashcards first.':'No new question is available. Repeating one will not unlock the next badge.';
    }
    if(t.action==='wait')return date(t.next_on)+' · '+medals[Math.min(2,levelOf(t))]+' opens. Save the new question and practise flashcards today.';
    if(t.action==='complete')return 'You passed both checks. Make a card explaining your method.';
    const messages={history:t.history?.weak?'Revisit a part where you lost marks. Reach the target on your next attempt for your first badge.':'Retry this question to set a starting point.',
      begin:'Complete the entire question. Your topic result appears after marking.',retry:'Your last mark was below target. Correct your answer to earn the first badge again.',
      transfer:'Your next check is due. Reach the target on your first attempt at a different question.',
      retained:'Seven days have passed. Meet the target on your first attempt at another new question.'};
    return Object.hasOwn(messages,t.action)?messages[t.action]:'Practise this topic to earn your next badge.';
  }
  function proof(p,t,d){
    const list=box(p,'eb-proofs');
    function item(title,entry,history=false){
      const row=box(list,'eb-proof');
      const titleLine=box(row,'eb-proof-top');
      add(titleLine,'strong','',title);
      const hint=history?'Revision guide only':date(entry.day)+' · '+(entry.source==='teacher'?'Teacher':'AI practice');
      add(titleLine,'span','',hint);
      add(row,'div','eb-paper',paper(entry.question_id)+(history?'':entry.first?' · First attempt':' · Previous work'));
      const points=box(row,'eb-points');
      for(const part of Array.isArray(entry.parts)&&entry.parts.length?entry.parts.filter(x=>x&&typeof x==='object'):[entry]){
        const score=mark(part.score),max=mark(part.max_marks);
        if(score===null||!max)continue;
        const ok=score*100>=max*percentOf(d);
        const line=(typeof part.part==='string'&&part.part?part.part:'Whole question')+' '+score+'/'+max;
        add(points,'span',ok?'pass':'miss',line+(ok?' · Passed':' · Below target'));
      }
    }
    (Array.isArray(t.proof)?t.proof:[]).filter(e=>e&&typeof e==='object').slice(0,3).forEach((e,i)=>item(medals[i],e));
    if(t.latest&&typeof t.latest==='object'&&!(Array.isArray(t.proof)?t.proof:[]).some(e=>e&&typeof e==='object'&&e.question_id===t.latest.question_id&&e.day===t.latest.day&&
      e.first===t.latest.first&&e.score===t.latest.score&&e.source===t.latest.source&&JSON.stringify(e.parts)===JSON.stringify(t.latest.parts)))
      item('Latest',t.latest);
    if(!list.childElementCount&&t.history&&t.stage!=='pending')item('Earlier work',t.history,true);
    if(!list.childElementCount){
      add(list,'strong','',t.stage==='pending'?'Awaiting mark':t.capacity?'How to earn a badge':'Practise this topic');
      add(list,'p','',t.stage==='pending'?'Whole-question or part marks will appear once the latest answer is marked.':
        !t.capacity?'Try the flashcards, then turn them over to check your answer and method.':
        'Reach '+percentOf(d)+'% on the whole question or on each relevant part separately.');
      if(t.capacity&&t.stage!=='pending')add(list,'small','','Self-reviews, check-ins, XP and earlier homework do not count towards exam badges.');
    }
    if(t.missing_parts&&t.stage!=='pending')add(list,'small','eb-warning','Some mixed questions lack complete part marks and do not count towards these badges.');
  }
  async function start(t,b,note,reload){
    if(!t.target||b.disabled||leaving)return;
    const hadFocus=document.activeElement===b;
    b.disabled=true;
    try{
      const data=await api('/v1/exam-badges');
      if(!b.isConnected||leaving||document.querySelector('dialog[open]'))return;
      const fresh=(Array.isArray(data?.topics)?data.topics:[]).find(x=>x?.topic===t.topic);
      if(fresh?.action!==t.action||fresh?.target?.question_id!==t.target.question_id){
        note.textContent='Your marks or progress have changed. Choose from the updated list.';reload();return;
      }
      window.StudyMap.guide(t.topic,fresh.target,false,false,true);
      track(fresh,fresh.target);
      await navigation.openPractice(null,fresh.target.question_id);
    }catch{
      if(b.isConnected)note.textContent='Could not check your latest mark. Try again later.';
    }finally{
      b.disabled=false;
      // Disabling the focused Start button dropped focus to body; give
      // keyboard users their place back when the start did not proceed.
      if(hadFocus&&b.isConnected&&document.activeElement===document.body
          &&b.getClientRects().length&&!document.querySelector('dialog[open]'))
        b.focus({preventScroll:true});
    }
  }
  function detail(p,t,d,reload){
    const wrap=box(p,'eb-detail');
    Object.assign(wrap.dataset,{topic:t.topic,stage:t.stage,level:levelOf(t)});
    const left=box(wrap,'eb-left');
    const caption=box(left,'eb-caption');
    add(caption,'span','',t.topic===d.recommended?'Suggested':'Chapter '+(Number.isInteger(t.chapter)?t.chapter:'—'));
    add(caption,'small','',navigation.chapterTitle(t.chapter));
    add(left,'h3','',name(t.topic));
    const path=box(left,'eb-path');
    medals.forEach((item,i)=>{
      const earned=levelOf(t)>i,empty=!(t.capacity>i);
      const step=box(path,'eb-step '+(earned?'is-earned':empty?'is-empty':levelOf(t)===i?'is-next':''));
      const circle=add(step,'b');
      if(earned)icon(circle,'check');else circle.textContent=empty?'–':String(i+1);
      add(step,'span','',item);
      step.setAttribute('role','img');step.setAttribute('aria-label',item+', '+(earned?'Earned':empty?'More questions needed':'Not yet'));
    });
    add(left,'p','eb-message',message(t));
    if(t.target){
      const goal=box(left,'eb-target');
      add(goal,'strong','',paper(t.target.question_id));
      if(typeof t.target.focus==='string'&&t.target.focus)add(goal,'div','',t.target.focus);
    }
    const actions=box(left,'eb-actions');
    const note=add(left,'p','eb-note');note.setAttribute('role','status');
    if(t.target){
      const b=button(actions,'co-main eb-start',Object.hasOwn(labels,t.action)?labels[t.action]:'Start question',()=>start(t,b,note,reload));
      icon(b,'arrow-right');
    }
    if(t.stage!=='new')button(actions,'co-plain eb-grow','Progress',()=>window.SkillProgress.show(t.topic));
    button(actions,'co-plain eb-cards','Practise cards',()=>window.Community.practiceTopic(t.topic));
    if(levelOf(t))button(actions,'co-link eb-write','Share a method',()=>window.Community.shareCard(t.topic));
    proof(wrap,t,d);
  }
  function render(p,d,reload,previous){
    const root=add(p,'section','eb-root');
    const title=box(root,'eb-top');
    add(title,'h2','','Exam badges');
    if(!d||!Array.isArray(d.topics)||!d.summary||typeof d.summary!=='object'){
      add(root,'p','co-sub','Could not load your marks.');
      button(root,'co-plain','Retry',reload);return;
    }
    add(title,'span','co-sub','Passed · '+count(d.summary.foundation)+' topics in '+count(d.summary.chapters)+' chapters');
    const shelf=box(root,'eb-shelf');
    const stages=[d.summary.foundation,d.summary.transfer,d.summary.retained].map(count);
    const rules=['Target '+percentOf(d)+'%','New question next day','Recheck after 7 days'];
    medals.forEach((label,i)=>{
      const count=stages[i],n=i+1;
      const b=button(shelf,'eb-medal','',()=>{
        filter=filter===n?0:n;term=input.value='';selected='';update();
      });
      Object.assign(b.dataset,{level:n,count});
      const art=add(b,'span','eb-art');art.setAttribute('aria-hidden','true');
      const copy=box(b,'eb-copy');
      add(copy,'strong','',label);add(copy,'span','',rules[i]);
      add(copy,'small','',count?count+' topics':'Locked');
      b.setAttribute('aria-label',label+', '+count+' topics · Show earned badges');
    });
    const panel=box(root,'eb-panel');
    const bar=box(panel,'eb-bar');
    const search=add(bar,'label','eb-search');icon(search,'search');
    const input=add(search,'input');input.type='search';input.maxLength=60;input.value=term;input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none';input.enterKeyHint='search';
    input.placeholder='Search topics, e.g. FIFO or SQL';input.setAttribute('aria-label','Search exam badges by topic');
    const select=add(bar,'select','eb-select');select.setAttribute('aria-label','Choose a topic');
    const reset=button(bar,'co-link eb-reset','Suggested',()=>{
      choose();input.value='';update();
      // update() disables this button once the suggestion is showing, and
      // the "View suggestion" button is replaced: either way focus would
      // fall to the document. Land on the topic chooser instead.
      if(document.activeElement===document.body||document.activeElement===reset&&reset.disabled)
        (select.disabled?input:select).focus({preventScroll:true});
    });
    const status=box(panel,'eb-status');status.setAttribute('role','status');
    const area=box(panel,'eb-view');
    function update(){
      const normalized=window.CardStudio.normalize(term);
      const rows=d.topics.filter(t=>t&&typeof t==='object'&&typeof t.topic==='string').filter(t=>{
        if(filter&&levelOf(t)<filter)return false;
        const meta=window.CardStudio.get(t.topic);
        return !normalized||(meta?window.CardStudio.matches(meta,normalized):
          window.CardStudio.normalize(t.topic+name(t.topic)).includes(normalized));
      });
      for(const n of shelf.children)n.setAttribute('aria-pressed',String(Number(n.dataset.level)===filter));
      select.replaceChildren();area.replaceChildren();
      const current=rows.find(t=>t.topic===selected)||rows.find(t=>t.topic===d.recommended)||rows[0];
      for(const t of rows)select.add(new Option('Ch. '+(Number.isInteger(t.chapter)?t.chapter:'—')+' · '+name(t.topic),t.topic));
      select.disabled=!current;
      reset.disabled=!term&&!filter&&(!selected||selected===d.recommended);
      if(!current){
        select.add(new Option('No matching topics',''));
        status.textContent=filter?'No “'+medals[filter-1]+'” badges yet. View suggestions to find your next step.':'No matches. Try an abbreviation or another keyword.';
        button(area,'co-main eb-again','View suggestion',()=>reset.click());return;
      }
      status.textContent=filter?'“'+medals[filter-1]+'” earned in '+rows.length+' topics':
        normalized?'Matches · '+rows.length+' topics':'';
      select.value=current.topic;
      detail(area,current,d,reload);
    }
    input.oninput=e=>{if(e?.isComposing)return;term=input.value;selected='';filter=0;update();};
    input.addEventListener('compositionend',()=>{term=input.value;selected='';filter=0;update();});
    select.onchange=()=>{selected=select.value;update();};
    const info=add(root,'details','eb-rules');info.open=!!previous?.rules;
    add(info,'summary','','How do badges work?');
    add(info,'p','','A correction can earn your first pass. Meet the target at the first attempt on two new questions, first after one day and then after seven days, using Shanghai dates. Earlier submissions, recorded questions and related variants do not count as new.');
    add(info,'p','','Badges update when marks change. Below '+percentOf(d)+'%, start again. Checks pause while you wait for a mark. Select a badge to see the topics you passed. A dash means too few questions. Badges do not award XP or affect exam marks.');
    update();
    if(previous?.key){
      const next=root.querySelector(previous.key);
      next?.focus({preventScroll:true});
      if(previous.caret!=null)next?.setSelectionRange(previous.caret,previous.caret);
    }
  }
  return {render,choose,before,sync,track};
})();
