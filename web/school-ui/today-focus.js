'use strict';
// Only the topic selection is passed between screens. A live grade, classroom
// status or task can change at any time, even while a question is being opened.
window.TodayFocus=(()=>{
  const url=t=>'/v1/student-path?'+new URLSearchParams(t?{view:'today',topic:t}:{view:'today'});
  const label=t=>window.CardStudio.label(t);
  const exam=q=>navigation.describe({id:q}).label;
  const when=day=>{if(typeof day!=='string'||day.length<10||!/^\d{4}-\d{2}-\d{2}/.test(day))return 'Awaiting review';
    const s=day.slice(0,10),d=new Date(s+'T00:00:00Z');
    return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s?s.slice(5).replace('-','/')+' onwards':'Awaiting review';};
  const earned=['Not yet passed','First pass','Next-day check','7-day review'];
  const paperNames={begin:'Start paper',history:'Redo question',retry:'Correct answer',transfer:'Next-day check',retained:'7-day review'};
  const reasons={assigned:'Assignment',set:'Personal set',history:'Past mistakes',retry:'Last attempt',due:'New question due',cards:'Cards due',
    resume:'Continue',spaced:'Review due',daily:'Consolidate',pending:'Awaiting marks',transfer:'Skill check',chapter:'Chapter study'};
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
    const hadFocus=document.activeElement===b;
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
      if(b.isConnected)note.textContent='Could not refresh practice. Please try again.';
    }finally{
      b.disabled=false;
      if(hadFocus&&document.activeElement===document.body&&b.isConnected&&
         b.getClientRects().length&&(modal?modal.open:!document.querySelector('dialog[open]')))
        b.focus({preventScroll:true});
    }
  }
  function proof(p,t){
    const line=box(p,'tf-proof');
    const raw=t.latest||t.history;
    const point=raw&&typeof raw==='object'?raw:null;
    add(line,'span','tf-tag',t.stage==='pending'?'Awaiting marks':
      Object.hasOwn(reasons,t.reason)?reasons[t.reason]:'Topic review');
    if(t.stage==='pending'){
      add(line,'span','','Submitted. Progress will update after marking.');return;
    }
    if(point){
      if(typeof point.question_id==='string'&&point.question_id)
        add(line,'span','tf-paper-label',(t.latest?'Latest · ':'History · ')+exam(point.question_id));
      const valid=x=>x&&typeof x==='object'&&Number.isFinite(x.score)&&
        Number.isFinite(x.max_marks)&&x.max_marks>0&&x.score>=0&&x.score<=x.max_marks;
      const parts=(Array.isArray(point.parts)&&point.parts.length?point.parts:[point]).filter(valid);
      for(const x of parts){
        add(line,'span','tf-point '+(x.score*100<x.max_marks*80?'weak':'ok'),
          (typeof x.part==='string'&&x.part?x.part:'Full question')+' '+x.score+'/'+x.max_marks);
      }
      if(parts.length)return;
    }
    add(line,'span','',t.missing_parts?'Part marks are missing.':
      !t.capacity?'No question available for this skill alone.':
      t.cards.due?'Review your cards before attempting this on your own.':
      t.task?'Practise one step, then complete the assignment.':'Review with cards, then try an exam question.');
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
    if(!p||!t||typeof t!=='object'||typeof t.topic!=='string')return;
    // Malformed counts must not crash Today or print "Earned · undefined".
    const count=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
    const tally=o=>{const out={};if(o&&typeof o==='object')for(const k of Object.keys(o))out[k]=count(o[k]);return out;};
    t={...t,cards:tally(t.cards),peers:tally(t.peers),
       level:Math.min(earned.length-1,count(t.level))};
    const root=add(p,'section','sp-box tf-panel');
    root.setAttribute('aria-label','Today’s focus');
    Object.assign(root.dataset,{topic:t.topic,stage:t.stage,level:t.level});
    const header=box(root,'tf-top');
    const h=add(header,'h2','');icon(h,'flag');h.append('Today’s focus');
    const control=box(header,'tf-choices');
    const select=add(control,'select','tf-select');
    select.setAttribute('aria-label','Switch topic');
    const groups=new Map();
    for(const item of window.CardStudio.all()){
      if(!groups.has(item.chapter)){
        const g=add(select,'optgroup');g.label='Ch. '+item.chapter+' · '+navigation.chapterTitle(item.chapter);
        groups.set(item.chapter,g);
      }
      groups.get(item.chapter).append(new Option('Ch. '+item.chapter+' · '+item.label,item.topic));
    }
    if(![...select.options].some(o=>o.value===t.topic))select.add(new Option(label(t.topic),t.topic));
    select.value=t.topic;select.onchange=()=>change(select.value);
    if(pinned)button(control,'tf-reset',()=>change(''),'Recommended');
    proof(root,t);
    const note=add(root,'p','tf-note');note.setAttribute('role','status');
    const group=box(root,'tf-steps');
    const cards=t.cards,rawTarget=destination(t);
    const q=rawTarget&&typeof rawTarget==='object'&&typeof rawTarget.question_id==='string'&&rawTarget.question_id?rawTarget:null;
    const cardInfo=cards.due?cards.due+' due':cards.checked_today?'Reviewed today: '+cards.checked_today+'':
      cards.seen?'Recalled: '+count(cards.known)+'/'+count(cards.total)+'':count(cards.total)+' cards · New';
    const follow=q?{isTask:!!t.task,title:t.task?'Open task':'Practise this topic',
      start:(b,dialog,msg)=>launch(t,b,change,back,msg,dialog)}:null;
    const active=()=>!el('sp-today').hidden&&document.querySelector('#sp-today .tf-panel:not([aria-busy="true"])')?.dataset.topic===t.topic;
    step(group,'cards',cards.due?'Review cards':'Card warm-up',cardInfo,()=>window.Community.practiceTopic(t.topic,follow,active));
    if(q){
      const verb=t.task?(Object.hasOwn(reasons,t.task.kind)?reasons[t.task.kind]:'Open task')
        :(Object.hasOwn(paperNames,t.action)?paperNames[t.action]:'Practise this topic');
      const go=step(group,'paper',verb,exam(q.question_id),()=>launch(t,go,change,back,note));
      go.dataset.question=q.question_id;
      if(q.focus)go.title=window.CSEnglish.text(q.focus);
    }else{
      const pairs={wait:['New question saved',t.next_on?when(t.next_on):'Awaiting review'],complete:['Passed','Next topic'],
        pending:['Awaiting marks','Updates after marking'],empty:['No new questions','Try cards instead']};
      const copy=Object.hasOwn(pairs,t.action)?pairs[t.action]:pairs.empty;
      step(group,'paper',...copy,null);
    }
    const medalInfo=t.level?'Earned · '+earned[t.level]:t.stage==='pending'?'On hold':t.capacity?'See criteria':'View questions';
    const medal=step(group,'medals','Paper badges',medalInfo,()=>window.Community.achievements(t.topic));
    medal.dataset.level=t.level;
    const foot=box(root,'tf-foot');
    if(t.peers.total){
      const peers=button(foot,'tf-peers',()=>window.Community.practicePeers(t.topic,follow,active));
      peers.dataset.count=t.peers.total;
      icon(peers,'stack-2');
      add(peers,'strong','','Class cards · '+t.peers.total+'');
      if(t.peers.due)add(peers,'small','',t.peers.due+' due');
      else if(t.peers.checked_today)add(peers,'small','','Reviewed today: '+t.peers.checked_today+'');
      icon(peers,'chevron-right');
    }else{
      const copy=box(foot,'tf-invite');icon(copy,'messages');
      add(copy,'span','',t.level?'Explain your approach to the class':'Share a memory tip');
    }
    const write=button(foot,'tf-write',()=>window.Community.shareCard(t.topic));
    icon(write,'pencil');write.append('Create card');
    write.setAttribute('aria-label','Create card · '+label(t.topic));
  }
  return {url,render};
})();
