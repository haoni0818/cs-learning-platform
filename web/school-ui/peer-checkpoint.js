'use strict';
// Choosing a paper creates a server-side checkpoint only. The existing answer
// workflow still owns every submission, feedback decision and AI permission.
window.PeerCheck=(()=>{
  const endpoint='/v1/community/checkpoint';
  const names={ready:'Ready',open:'Continue',pending:'Awaiting mark',missing:'Missing part marks',
    passed:'First try passed',review:'More practice',wait:'Waiting',empty:'No new question',invalid:'Expired',expired:'Ended'};
  const label=t=>window.CardStudio.label(t);
  const date=s=>typeof s==='string'?s.slice(5).replace('-','/'):'';
  const realDay=s=>{const d=new Date(s+'T00:00:00Z');
    return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;};
  const dayText=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
    realDay(s)?date(s):'';
  const phaseName=phase=>Object.hasOwn(names,phase)?names[phase]:'Paused';
  const validMark=x=>x&&typeof x==='object'&&Number.isFinite(x.score)&&
    Number.isFinite(x.max_marks)&&x.max_marks>0&&x.score>=0&&x.score<=x.max_marks;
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
      case 'ready':return 'Starting records the question and time. Your first submission within seven days counts. Authors see a badge only after three classmates pass or improve. Individual marks stay private.';
      case 'open':return dayText(t.started_on)+' · Submit within seven days of starting. Reopening does not reset the timer.';
      case 'pending':return 'First attempt received. This will update when marked.';
      case 'missing':return 'The whole question has a mark. Complete part marks are needed for this topic.';
      case 'wait':return t.next_on?dayText(t.next_on)+' · Try again from this date. Save new questions for spaced practice.':'Some questions are awaiting marks or reserved for later checks.';
      case 'empty':return 'No new question available for this topic yet. You can keep practising cards.';
      case 'invalid':return 'This question or a related one appears in earlier records. This check will not count.';
      case 'expired':return 'No first submission was received within seven days.';
      case 'passed':return 'You passed at the first attempt. See your badges for the next check.';
      case 'review':return 'Read the feedback and correct your mistakes. Your first result stays on record.';
      default:return 'This check is paused. Your other practice is unaffected.';
    }
  }
  function paint(chip,t){
    const phase=t?.phase||'removed';
    chip.dataset.phase=phase;
    chip.textContent='Exam check · '+(phase==='open'?'Awaiting first attempt':phaseName(phase));
    if(validMark(t?.evidence))chip.textContent+=' · '+t.evidence.score+'/'+t.evidence.max_marks;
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
      if(current()===chip)paint(chip,(Array.isArray(data?.topics)?data.topics:[]).find(t=>t&&t.topic===chip.dataset.topic&&t.question_id===chip.dataset.question));
    }catch{
      if(current()===chip){chip.dataset.phase='offline';chip.textContent='Exam check · Updating';}
    }finally{
      chip.busy=false;if(chip.again&&current()===chip){chip.again=false;sync();}
    }
  }
  document.addEventListener('visibilitychange',sync);
  function context(t){
    window.StudyMap.guide(t.topic,t,false,false,false,()=>window.Community.checkpoint(t.topic),'Exam check');
    const strip=el('sm-context');
    if(strip.hidden||strip.dataset.question!==t.question_id)return;
    const chip=add(strip,'span','pc-live');
    chip.setAttribute('role','status');
    Object.assign(chip.dataset,{topic:t.topic,question:t.question_id});
    paint(chip,t);
  }
  function feedback(parent,t){
    const b=button(parent,'co-main pc-feedback','First attempt feedback',async()=>{
      if(leaving||b.disabled)return;
      const hadFocus=document.activeElement===b;
      b.disabled=true;note.textContent='';
      try{
        const q=new URLSearchParams({topic:t.topic,question_id:t.question_id});
        const first=await api(endpoint+'/first?'+q);
        if(!b.isConnected||leaving||document.querySelector('dialog[open]'))return;
        if(!first||typeof first!=='object'||first.id==null)throw Error('Missing feedback');
        context(t);
        await navigation.openAttempt(t.question_id,first.id);
      }catch{
        if(b.isConnected)note.textContent='Could not load feedback. Please try again later.';
        window.Community.changed();
      }finally{
        b.disabled=false;
        if(hadFocus&&document.activeElement===document.body&&b.isConnected&&
           b.getClientRects().length&&!document.querySelector('dialog[open]'))
          b.focus({preventScroll:true});
      }
    },'clipboard-check');
    const note=add(parent,'small','pc-note');note.setAttribute('role','status');
  }
  async function start(b,note,t,day,modal){
    if(leaving||b.disabled||!b.isConnected)return;
    const hadFocus=document.activeElement===b;
    b.disabled=true;b.setAttribute('aria-busy','true');note.textContent='Checking question…';
    try{
      const fresh=await api(endpoint,'POST',{topic:t.topic,question_id:t.question_id,day});
      if(!b.isConnected||leaving||(modal?!modal.open:document.querySelector('dialog[open]')))return;
      if(!fresh||typeof fresh!=='object'||fresh.phase!=='open'||fresh.question_id!==t.question_id||fresh.topic!==t.topic){
        note.textContent='Progress updated. Return to Exam check to see it.';return;
      }
      modal?.close();
      context(fresh);
      await navigation.openPractice(null,fresh.question_id);
      if(b.isConnected)note.textContent='Check saved. Resume it from Exam check.';
    }catch(e){
      if(!b.isConnected)return;
      if(e.status===409){
        note.textContent='Your question or record changed. Check your progress.';
        button(note,'co-link','View progress',()=>{modal?.close();window.Community.checkpoint(t.topic);});
        if(!modal)window.Community.changed();
      }else note.textContent='Could not confirm progress. Retry without starting a second check.';
    }finally{
      b.disabled=false;b.removeAttribute('aria-busy');
      // On 409 the note gains a View progress button; otherwise retry here.
      if(hadFocus&&document.activeElement===document.body&&b.isConnected&&
         b.getClientRects().length&&(modal?modal.open:!document.querySelector('dialog[open]')))
        (note.querySelector('button')||b).focus({preventScroll:true});
    }
  }
  function launch(p,t,day,modal){
    const b=button(p,'co-main pc-start',t.phase==='ready'?'Start exam check':'Resume exam check',()=>start(b,note,t,day,modal),'arrow-right');
    const note=add(p,'small','pc-note');note.setAttribute('role','status');
  }
  async function offer(done,topic,modal){
    const block=box(done,'pc-offer');
    add(block,'small','','Finding a new question on this topic…');
    try{
      const report=await api(endpoint);
      if(!block.isConnected||!modal.open)return;
      const t=(Array.isArray(report?.topics)?report.topics:[]).find(t=>t&&typeof t==='object'&&t.topic===topic);
      if(!t){block.remove();return;}
      block.replaceChildren();
      add(block,'strong','',label(topic)+(t.question_id?' · '+paper(t.question_id):''));
      add(block,'small','',explain(t));
      if(['ready','open'].includes(t.phase))launch(block,t,report.day,modal);
      else button(block,'co-plain','View exam check',()=>{modal.close();window.Community.checkpoint(topic);});
    }catch{
      if(block.isConnected){
        block.replaceChildren();
        button(block,'co-plain','Go to exam checks',()=>{modal.close();window.Community.checkpoint(topic);});
      }
    }
  }
  function guide(p,teacher){
    const card=box(p,'pc-guide');
    add(card,'h3','',teacher?'Reading these results':'How checks work');
    const lines=teacher?[
      'Only first submissions for checks started in the last 28 days count. Independent practice and unmarked work are excluded.',
      'Mixed questions use only linked parts. Each needs 80%. Incomplete part marks are excluded.',
      'Results update after remarking, permission changes or card withdrawals. These results alone cannot show whether cards caused an improvement.'
    ]:[
      'Practise a classmate’s card to unlock a new question on the same topic for seven days. Start one check per topic per week.',
      'Answer the whole question independently within seven days of starting. Corrections do not change your first attempt.',
      'Aim for 80% on the whole question or each relevant part. Checks give no extra marks. Private practice is excluded from class totals.'
    ];
    lines.forEach((s,i)=>{const row=box(card,'pc-hint');add(row,'b','',String(i+1));add(row,'p','',s);});
    button(card,'pc-relay','Back to relay',()=>window.Community.relay(),'flag');
  }
  function classroom(p,d){
    const block=box(p,'pc-summary');
    block.dataset.ready=String(d.ready);
    if(!d.ready){
      icon(block,'shield-lock');add(block,'h3','','Waiting for more marked attempts');
      add(block,'p','','Totals appear once three students have valid marks. Names, individual results and card rankings remain private.');
      return;
    }
    add(block,'h3','','Last 28 days · Valid checks');
    const whole=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
    const assessed=whole(d.assessed),passed=Math.min(assessed,whole(d.passed));
    const grid=box(block,'pc-metrics');
    for(const [n,s] of [[whole(d.learners),'Students'],[assessed,'First attempts'],[passed,'Passed first try']]){
      const field=box(grid,'pc-field');add(field,'strong','',String(n));add(field,'span','',s);
    }
    const bar=add(block,'progress','pc-bar');bar.max=Math.max(1,assessed);bar.value=passed;
    bar.setAttribute('aria-label','First attempt pass rate');
    add(block,'p','',passed+' / '+assessed+' passed · '+(assessed?passed*100/assessed:0).toFixed(1)+'%');
  }
  function student(p,d){
    const topics=Array.isArray(d.topics)?d.topics.filter(t=>t&&typeof t==='object'&&typeof t.topic==='string'&&t.topic).slice(0,100):[];
    if(!topics.length){
      const block=box(p,'pc-empty');
      icon(block,'stack-2');add(block,'h3','','Start with a classmate’s card');
      add(block,'p','','Recall the answer before you flip. If no cards have been published yet, submit your own for review.');
      button(block,'co-main','Class relay',()=>window.Community.relay(),'arrow-right');return;
    }
    for(const t of topics){
      const row=add(p,'article','pc-row');Object.assign(row.dataset,{topic:t.topic,phase:t.phase});
      const line=box(row,'pc-line');add(line,'h3','',label(t.topic));
      add(line,'strong','pc-state',phaseName(t.phase));
      const point=t.evidence&&typeof t.evidence==='object'?t.evidence:null;
      if(typeof t.question_id==='string'&&t.question_id)add(row,'p','pc-q',paper(t.question_id)+(point?' · '+(point.source==='ai'?'AI marked':'Teacher'):''));
      if(t.focus)add(row,'p','pc-focus',t.focus);
      if(point){
        const parts=box(row,'pc-parts');
        const percent=Number.isFinite(d.percent)&&d.percent>0&&d.percent<=100?d.percent:80;
        for(const x of (Array.isArray(point.parts)&&point.parts.length?point.parts.slice(0,20):[point]).filter(validMark)){
          add(parts,'span',x.score*100>=x.max_marks*percent?'hit':'miss',
            (typeof x.part==='string'&&x.part?x.part:'Whole question')+' '+x.score+'/'+x.max_marks);
        }
      }
      add(row,'p','pc-instruction',explain(t));
      const actions=box(row,'pc-actions');
      if(t.phase==='ready'||t.phase==='open')launch(actions,t,d.day);
      if(point||t.phase==='missing')feedback(actions,t);
      if(t.phase==='passed')button(actions,'co-plain','View exam badges',()=>window.Community.achievements(t.topic),'sparkles');
      if(['review','wait','empty'].includes(t.phase))button(actions,'co-plain','Revise this topic',()=>window.Community.practiceTopic(t.topic),'stack-2');
    }
  }
  function draw(p,d,teacher,silent){
    if(!d||typeof d!=='object')d={};
    const host=el('community'),y=host.scrollTop,old=document.activeElement;
    const at=old?.closest('.pc-row')?.dataset.topic;
    p.replaceChildren();
    const root=add(p,'section','pc-board');
    root.setAttribute('aria-label','Exam check');
    const top=box(root,'pc-banner');
    add(top,'strong','','CAMBRIDGE 9618 / EXAM CHECK');
    add(top,'h2','',teacher?'First attempts after cards':'Test yourself on a new question');
    add(top,'p','',teacher?'Class totals · Last 28 days':'After practising a classmate’s card, try an unseen question on the same topic.');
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
