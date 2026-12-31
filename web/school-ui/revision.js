'use strict';
window.Revision=(()=>{
  let data,bank=[],revisited,rows,chapters,working=false,activeIndex=0,filter='all';
  const bankById=new Map(),byChapter=new Map(),practiceHistory=new Map();
  const correctionStep=3;
  // Preserve names from the roster. Only the legacy anonymous label is a UI string.
  const displayName=value=>(!value||value==='同学')?'Student':value;
  const en=value=>window.CSEnglish?.text(value)??value;
  let corrections=[],correctionBox,correctionLimit=correctionStep,hasScores=false;
  const node=(parent,tag,value='',style='')=>{
    const n=text(parent,tag,value);
    if(style)n.className=style;
    return n;
  };
  const section=(parent,style)=>node(parent,'div','',style);
  const icon=(parent,key)=>{
    const glyph=node(parent,'i','','ti ti-'+key);
    glyph.setAttribute('aria-hidden','true');
    return glyph;
  };
  const button=(parent,caption,action,style='btn btn-outline-primary')=>{
    const b=node(parent,'button',caption,style);
    b.type='button';
    b.addEventListener('click',action);
    return b;
  };
  function leave(){
    window.Insights?.hide();
    window.Materials?.hide();
    window.Community?.hide();
    el('revision').hidden=true;
    el('study').hidden=role!=='student';
    el('staff').hidden=role!=='teacher';
    el('home-link').removeAttribute('aria-current');
    el('class-link').removeAttribute('aria-current');
  }
  function display(name){
    if (el('navigator').inert) return;
    window.Insights?.hide();
    window.Materials?.hide();
    window.Community?.hide();
    el('study').hidden=el('staff').hidden=true;
    el('revision').hidden=false;
    el('revision').scrollTop=0;
    document.querySelectorAll('.top-links button').forEach(n=>n.removeAttribute('aria-current'));
    el(name).setAttribute('aria-current','page');
  }
  function header(title,subtitle){
    const head=section(el('revision'),'rv-top');
    node(head,'div','G11   /   CAMBRIDGE 9618','rv-kicker');
    node(head,'h1',title);
    node(head,'p',subtitle);
    return head;
  }
  function quickFind(head){
    const open=button(head,'Search past papers',()=>{if(!dialog.open)dialog.showModal();input.focus();populate();},'studio-find');
    open.prepend(icon(open,'search'));
    node(open,'kbd','Ctrl K');
    open.id='quick-open';
    const dialog=node(document.body,'dialog','','studio-dialog');
    dialog.setAttribute('aria-label','Search past papers');
    const field=section(dialog,'quick-field');
    icon(field,'search');
    const input=node(field,'input','');
    input.type='search'; input.placeholder='Search by chapter, year, question or keyword';input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none';input.enterKeyHint='search';
    input.setAttribute('aria-label','Search the question bank');
    button(field,'Close',()=>dialog.close(),'quick-close');
    const summary=node(dialog,'p','','quick-info');
    const list=section(dialog,'quick-list');
    function populate(){
      const norm=s=>s.normalize('NFKC').toLowerCase()
        .replace(/第\s*0*(\d+)\s*章/g,'第$1章')
        .replace(/\bch(?:apter)?\.?\s*0*(\d+)\b/g,'chapter$1')
        .replace(/(\b|_)q0+(\d+)\b/g,'$1q$2');
      const words=norm(input.value).trim().split(/\s+/).filter(Boolean);
      const found=bank.filter(q=>{
        const n=chapterOf(q);
        const line=norm([q.id,q.topic,en(q.topic),navigation.describe(q).label,'第'+n+'章',navigation.chapterTitle(n),'Paper '+q.paper].join(' '));
        // Ctrl-K opens the first match. A numbered query must not open Q10 for Q1.
        return words.every(word=>{
          if(/^chapter\d+$/.test(word))return Number(n)===Number(word.slice(7));
          if(/^(?:(?:9618_)?[msw]\d\d_\d\d_)?q\d+$/.test(word)){
            const id=norm(q.id);
            return id===word||id.endsWith('_'+word);
          }
          return line.includes(word);
        });
      });
      summary.textContent=found.length?'Matches · '+found.length+' · Press Enter to open the first':'No matches. Try a chapter or year.';
      list.replaceChildren();
      for(const q of found.slice(0,30)){
        const b=button(list,'',()=>{dialog.close();navigation.openPractice(null,q.id);},'quick-option');
        const meta=navigation.describe(q);
        node(b,'span',meta.label);node(b,'strong',en(meta.topic));icon(b,'arrow-up-right');
      }
    }
    input.oninput=e=>{if(!e?.isComposing)populate();};
    input.addEventListener('compositionend',populate);
    dialog.onkeydown=ev=>{
      if(ev.isComposing||ev.keyCode===229)return;
      if (ev.key==='Enter' && ev.target===input){ev.preventDefault();list.firstElementChild?.click();}
      if(!['ArrowDown','ArrowUp'].includes(ev.key))return;
      ev.preventDefault();
      const all=[input,...list.children],at=all.indexOf(ev.target);
      all[Math.min(all.length-1,Math.max(0,at+(ev.key==='ArrowDown'?1:-1)))]?.focus();
    };
    document.addEventListener('keydown',ev=>{
      if((ev.metaKey||ev.ctrlKey)&&ev.key.toLowerCase()==='k' && !dialog.open && !document.querySelector('dialog[open]') && !el('revision').hidden){
        ev.preventDefault();open.click();
      }
    });
  }
  function chapterOf(q){
    return String(q.chapter || /^Chapter\s+(\d+)\b/i.exec(q.topic)?.[1] || '');
  }
  function nextInChapter(chapter){
    const number=String(chapter),items=byChapter.get(number);
    if(!items?.length)return null;
    const fresh=items.find(q=>!practiceHistory.has(q.id));
    if(fresh)return {id:fresh.id,label:'Next unanswered question'};
    const retry=corrections.find(q=>chapterOf(bankById.get(q.question_id)||{})===number);
    if(retry)return {id:retry.question_id,label:'Correct mistakes in this chapter'};
    const time=q=>Date.parse(practiceHistory.get(q.id)?.latest?.created_at)||0;
    const oldest=items.reduce((a,b)=>time(a)<=time(b)?a:b);
    return {id:oldest.id,label:'Review chapter questions'};
  }
  function available(b){
    const chapter=b.dataset.practiceChapter;
    if(chapter)b.disabled=!byChapter.has(chapter);
    else if(b.dataset.practice==='chapter')b.disabled=!bank.length;
    else b.disabled=!bankById.has(b.dataset.practice);
    if(b.classList.contains('rv-same-chapter'))b.hidden=b.disabled;
  }
  function practice(parent,caption,chapter,id,style){
    const b=button(parent,caption,()=>{
      const target=id||(chapter?nextInChapter(chapter)?.id:null);
      navigation.openPractice(chapter,target);
    },style);
    b.dataset.practice=id||'chapter';
    if(chapter&&!id)b.dataset.practiceChapter=String(chapter);
    available(b);
    return b;
  }
  // Only explicit chapter metadata or a single chapter heading is reliable.
  // A question number, the paper component and free-text notes are not chapters.
  function historyChapter(record,item){
    const title=String(record.title||'').normalize('NFKC').trim();
    const heading=/^(?:Chapter\s+(\d{1,2})\b|第\s*(\d{1,2})\s*章)(.*)$/i.exec(title);
    const numbers=[item.chapter,record.chapter].filter(n=>n!=null&&n!=='');
    if(heading){
      if(/\bCh(?:apter|\.)?\s*\d|第\s*\d+\s*章|^\s*(?:[-–—~&/、,，:+和至与]|and\b|to\b)\s*\d/i.test(heading[3]))return null;
      numbers.push(heading[1]||heading[2]);
    }
    if(!numbers.length||numbers.some(n=>!/^\d{1,2}$/.test(n)||+n!==+numbers[0]))return null;
    const chapter=Number(numbers[0]);
    return chapter>=1&&chapter<=20?chapter:null;
  }
  function renderCorrections(){
    if(!correctionBox||!bank.length)return;
    const next=nextInChapter(1),hint=el('rv-chapter-next');
    hint.hidden=!next||!byChapter.get('1').some(q=>practiceHistory.has(q.id));
    hint.textContent=hint.hidden?'':next.label+'  '+navigation.describe(bankById.get(next.id)).label;
    const size=corrections.length;
    correctionBox.hidden=!hasScores;
    el('rv-correction-count').textContent=size+' to correct';
    el('rv-correction-toggle').hidden=!size;
    el('rv-correction-help').textContent=size?'Based on the latest valid mark. Questions leave this list at 80%.':'All marked questions have reached 80%.';
    const list=el('rv-correction-list'),more=el('rv-correction-more');
    correctionLimit=Math.max(correctionStep,Math.min(correctionLimit,size));
    const active=document.activeElement;
    const selected=active?.closest('.rv-correction')?.dataset.questionId;
    const focusFeedback=active?.classList.contains('rv-correction-feedback');
    list.replaceChildren();
    for(const {question_id:id,graded,latest} of corrections.slice(0,correctionLimit)){
      const q=bankById.get(id),meta=navigation.describe(q||{id});
      const row=node(list,'li','','rv-correction');
      row.dataset.questionId=id;
      const title=section(row,'rv-correction-label');
      node(title,'strong',meta.label);
      const chapter=q&&chapterOf(q);
      node(title,'small',chapter?'Chapter '+chapter+' · '+navigation.chapterTitle(chapter):en(meta.topic));
      if(latest?.id && latest.id!==graded.id)node(title,'small','A newer answer is awaiting a mark');
      const score=section(row,'rv-correction-score');
      node(score,'strong',graded.score+' / '+graded.max_marks);
      node(score,'small',graded.source==='teacher'?'Teacher':'AI marked');
      const actions=section(row,'rv-correction-actions');
      if(!q){node(actions,'small','Question unavailable');continue;}
      const feedback=button(actions,'Feedback',()=>navigation.openAttempt(id,graded.id),'btn rv-correction-feedback');
      const retry=button(actions,'Try again',()=>navigation.openPractice(null,id),'btn rv-correction-retry');
      if(selected===id)(focusFeedback?feedback:retry).focus({preventScroll:true});
    }
    more.hidden=size<=correctionLimit;
    if(!more.hidden)more.textContent='Show '+Math.min(correctionStep,size-correctionLimit)+' more ↓';
  }
  function syncPractice(overview){
    practiceHistory.clear();
    for(const q of overview?.questions||[])practiceHistory.set(q.question_id,q);
    const scored=[...practiceHistory.values()].filter(({graded:g})=>
      g?.id&&Number.isInteger(g.score)&&Number.isInteger(g.max_marks)&&g.max_marks>0&&g.score>=0&&g.score<=g.max_marks);
    hasScores=!!scored.length;
    corrections=scored.filter(({graded:g})=>g.score*100<80*g.max_marks)
      .sort((a,b)=>Date.parse(b.graded.created_at)-Date.parse(a.graded.created_at)||
        a.question_id.localeCompare(b.question_id));
    renderCorrections();
  }
  function mountCorrections(parent){
    correctionBox=node(parent,'section','','card rv-corrections');
    correctionBox.id='rv-corrections';
    correctionBox.hidden=true;
    correctionBox.setAttribute('aria-labelledby','rv-correction-title');
    const head=section(correctionBox,'rv-title');
    const title=node(head,'h2','To correct');
    title.id='rv-correction-title';
    const count=node(title,'span');
    count.id='rv-correction-count';count.setAttribute('aria-live','polite');
    const toggle=button(head,'Collapse',()=>{
      body.hidden=!body.hidden;
      toggle.textContent=body.hidden?'Expand':'Collapse';
      toggle.setAttribute('aria-expanded',String(!body.hidden));
    },'rv-correction-toggle');
    toggle.id='rv-correction-toggle';
    toggle.setAttribute('aria-expanded','true');
    toggle.setAttribute('aria-controls','rv-correction-body');
    node(correctionBox,'p','','rv-helper').id='rv-correction-help';
    const body=section(correctionBox,'rv-correction-body');
    body.id='rv-correction-body';
    const list=node(body,'ul');
    list.id='rv-correction-list';
    const more=button(body,'',()=>{
      const previous=correctionLimit;
      correctionLimit+=correctionStep;
      renderCorrections();
      list.children[previous]?.querySelector('button')?.focus();
    },'rv-correction-more');
    more.id='rv-correction-more';
  }
  function counts(){
    return data.exercises.filter(x=>data.progress[x.id]?.passed).length;
  }
  function markProgress(){
    el('rv-count').textContent=counts()+' / '+data.exercises.length+' correct';
    el('rv-progress').value=counts();
    const tabs=el('rv-tabs');
    tabs.replaceChildren();
    for(const [i,x] of data.exercises.entries()){
      const b=button(tabs,String(i+1),()=>{if(!working) exercise(i);},'rv-step');
      const passed=data.progress[x.id]?.passed;
      b.classList.toggle('passed',!!passed);
      b.setAttribute('aria-current',String(activeIndex===i));
      b.title=(window.CSEnglish?.text(x.topic)??x.topic)+(passed?' · Correct':'');
      b.setAttribute('aria-label','Question '+(i+1)+' · '+b.title);
    }
  }
  function exercise(i){
    activeIndex=i;
    const q=data.exercises[i];
    const root=el('rv-exercise');
    root.replaceChildren();
    markProgress();
    node(root,'h3',(i+1)+'. '+(window.CSEnglish?.text(q.topic)??q.topic));
    node(root,'p',q.prompt,'rv-prompt').lang='en';
    const form=node(root,'form','','rv-form');
    // IME composition Enter confirms the candidate; it must not submit.
    form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
    const input=node(form,'input','','form-control');
    input.id='rv-answer';
    input.required=true;
    input.maxLength=48;
    input.autocomplete='off';input.spellcheck=false;input.autocapitalize='off';input.enterKeyHint='done';
    input.setAttribute('aria-label','Your answer · '+q.unit);
    input.placeholder='Enter your answer';
    node(form,'span',q.unit,'rv-unit');
    const submit=node(form,'button','Check answer','btn btn-primary');
    submit.type='submit';
    const msg=node(root,'div','','rv-out');
    msg.setAttribute('role','status');
    // The click listener cannot be removed via onclick=null, so the
    // round-complete state decides the target instead.
    let restart=false;
    const next=button(root,'Next →',()=>exercise(restart?0:(i+1)%data.exercises.length),'rv-link');
    next.hidden=true;
    let last=null;
    form.onsubmit=async e=>{
      e.preventDefault();
      const answer=input.value.trim();
      if (working||!answer)return;
      if(!last||last.answer!==answer) last={request_id:crypto.randomUUID(),exercise:q.id,answer};
      working=submit.disabled=input.disabled=true;
      try{
        const result=await api('/v1/revision/check','POST',last);
        // A malformed reply must not poison data.progress (every later
        // counts/exercise read would throw); keep the pending request.
        if(!result||typeof result!=='object'||typeof result.correct!=='boolean'||
           !result.progress||typeof result.progress!=='object'||Array.isArray(result.progress))
          throw Error('Check unavailable. Please try again.');
        const previousLevel=percent(data.understanding?.chapters?.[0]?.percent);
        data.progress=result.progress;
        if(result.understanding)syncProgress(result.understanding);
        last=null;
        markProgress();
        msg.classList.toggle('correct',result.correct);
        msg.textContent=(result.correct?'Correct.':'Try again.')+(result.feedback?' '+result.feedback:'');
        const nextLevel=percent(result.understanding?.chapters?.[0]?.percent);
        if(result.correct && nextLevel>previousLevel){
          const reward=node(msg,'span','Chapter 1 · '+previousLevel+'% → '+nextLevel+'%','progress-reward');
          reward.prepend(icon(reward,'sparkles'));
        }
        next.hidden=false;
        if (result.correct){
          submit.hidden=true;
          restart=counts()===data.exercises.length;
          next.textContent=restart?'Round complete · Try again':'Continue →';
        }else{
          restart=false;
          submit.textContent='Check again';
          next.textContent='Skip to next →';
        }
      }catch(error){msg.textContent=error.message;}
      finally{
        working=submit.disabled=false;
        input.disabled=submit.hidden;
        if(!input.disabled){input.focus();input.select();}
        else if(!next.hidden&&document.activeElement===document.body)next.focus({preventScroll:true});
      }
    };
  }
  function showTopics(parent){
    const levels={'Secure':'Secure','Developing':'Developing','Needs Review':'Needs review','Not Assessed':'Not assessed'};
    node(parent,'p','Only topics assessed at the time appear here. Current revision is tracked separately.','rv-helper');
    for(const q of data.topics){
      const item=section(parent,'rv-topic');
      node(item,'span','Ch. '+q.chapter);
      node(item,'strong',window.CSEnglish?.text(q.topic)??q.topic);
      node(item,'span',Object.hasOwn(levels,q.status)?levels[q.status]:typeof q.status==='string'?q.status:'',q.status==='Needs Review'?'rv-risk':'');
    }
  }
  function renderRecords(){
    rows.replaceChildren();
    if(filter==='topics'){showTopics(rows);return;}
    let n=0;
    for(const record of data.records){
      const items=record.items.filter(x=>filter!=='later'||!revisited.has(x.id));
      if(filter==='later'&&!items.length)continue;
      const details=node(rows,'details','','rv-record');
      const summary=node(details,'summary');
      const badge=section(summary,'rv-stamp');
      icon(badge,/test|mock|exam/i.test(record.title)?'clipboard-check':'file-text');
      const meta=section(summary,'rv-meta');
      node(meta,'strong',record.title);
      node(meta,'small',record.date+'  ·  '+(items.length?items.length+' points to review':'Archived'));
      const result=section(summary,'rv-result');
      node(result,'strong',record.score||'—');
      node(result,'small',record.label,record.provisional?'rv-risk':'');
      node(summary,'i','','ti ti-chevron-right').setAttribute('aria-hidden','true');
      if(!items.length)node(details,'p','No specific mistakes were recorded here. This does not mean every answer was correct.','rv-helper');
      for(const item of items){
        const entry=section(details,'rv-error');
        const block=section(entry,'rv-label');
        node(block,'strong',item.part);
        if(item.score)node(block,'span',item.score);
        node(entry,'p',item.note||'Check this step against your marked paper. No reason was recorded.');
        const actions=section(entry,'rv-actions');
        if(item.question_id)practice(actions,'Retry',null,item.question_id,'rv-link');
        else{
          const chapter=historyChapter(record,item);
          if(chapter)practice(actions,'Practise Chapter '+chapter,chapter,null,'rv-link rv-same-chapter');
        }
        const apply=()=>{
          const done=revisited.has(item.id);
          mark.textContent=done?'✓ Reviewed':'Mark as reviewed';
          mark.setAttribute('aria-pressed',String(done));
          entry.classList.toggle('rv-reviewed',done);
        };
        const mark=button(actions,'',async()=>{
          mark.disabled=true;
          const value=!revisited.has(item.id);
          try{
            const res=await api('/v1/revision/items/'+encodeURIComponent(item.id),'PUT',{revisited:value});
            if(res.revisited)revisited.add(item.id);else revisited.delete(item.id);
            apply();refreshStats();
            if(filter==='later'&&res.revisited)renderRecords();
          }catch(error){inform(error.message);}finally{
            mark.disabled=false;
            // In the 'later' filter success removes this row entirely.
            if(document.activeElement===document.body){
              const target=mark.isConnected?mark:rows.querySelector('.rv-muted-btn:not([disabled])');
              target?.focus({preventScroll:true});
            }
          }
        },'rv-muted-btn');
        apply();
      }
      n++;
    }
    if(!n&&data.records.length)node(rows,'p','No earlier assessment points are waiting for review.','rv-helper');
  }
  function refreshStats(){
    const total=data.records.reduce((n,r)=>n+r.items.length,0);
    el('rv-later').textContent='To review · '+(total-revisited.size);
    const text=[];
    if(data.records.length)text.push(data.records.length+(data.records.length===1?' assessment':' assessments'));
    if(data.materials)text.push(data.materials+(data.materials===1?' resource':' resources'));
    if(total)text.push((total-revisited.size)+' of '+total+' points left to review');
    el('rv-subhead').textContent=text.join(' · ');
    el('rv-subhead').hidden=!text.length;
    if(el('count-later'))el('count-later').textContent=total-revisited.size;
  }
  const percent=v=>Number.isFinite(v)?Math.min(100,Math.max(0,v)):0;
  function progressBar(parent,label,value){
    const bar=node(parent,'progress','','level-bar');
    bar.max=100;
    bar.value=percent(value);
    bar.setAttribute('aria-label',label);
    return bar;
  }
  function progressCard(parent,model){
    const box=section(parent,'plan-meter');
    const title=section(box,'plan-label');
    icon(title,'sparkles');
    node(title,'strong','Paper 1 progress');
    node(title,'b',percent(model.percent)+'%');
    progressBar(box,'Paper 1 progress',model.percent);
    const note=node(box,'details','','plan-description');
    node(note,'summary',(Number.isFinite(model.passed)?model.passed:0)+' at 80% or above · '+(Number.isFinite(model.attempted)?model.attempted:0)+' marked');
    node(note,'p','Eight chapters count equally. Each chapter averages the best five percentages from the latest valid marks on distinct questions. Missing marks count as zero. Chapter 1 uses 20% warm-up and 80% exam questions. Teacher marks take priority over verified AI practice marks. Reading and saving do not affect progress.');
    return box;
  }
  function syncProgress(model){
    if(!model||!chapters)return;
    data.understanding=model;
    const meter=chapters.querySelector('.plan-meter');
    const card=progressCard(chapters,model);
    if(meter)meter.replaceWith(card);
    else chapters.prepend(card);
    for(const row of chapters.querySelectorAll('.rv-chapter-row')){
      const ref=(Array.isArray(model.chapters)?model.chapters:[]).find(q=>q&&q.chapter===+row.dataset.chapter);
      if(!ref)continue;
      const group=row.querySelector('.chapter-summary');
      group.querySelector('progress')?.remove();
      progressBar(group,'Chapter '+ref.chapter+' progress',ref.percent);
      row.querySelector('small').textContent=percent(ref.percent)+'%';
      row.classList.toggle('chapter-done',percent(ref.percent)===100);
      row.title=navigation.chapterTitle(ref.chapter)+' · '+ref.attempted+' marked · '+ref.passed+' at 80% or above · Practise';
    }
  }
  let updating=0;
  async function refresh(){
    if(!data || !data.understanding)return;
    const seq=++updating;
    const model=await api('/v1/revision/progress').catch(()=>null);
    if(seq===updating&&model){
      syncProgress(model);
      if(Object.hasOwn(model,'practice_set'))window.PracticeSets?.sync(model.practice_set);
    }
  }
  function basic(){
    const home=el('home-link');home.hidden=false;
    home.onclick=()=>{display('home-link');window.StudyPlan.activate();};
    const head=header('Today','');head.querySelector('.rv-kicker').textContent='CAMBRIDGE 9618';
    window.StudyPlan.mount(head,false);
  }
  function student(info){
    // A malformed home payload must degrade to empty sections instead of
    // crashing the whole Today render on records/topics/exercises.
    const list=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object'):[];
    info={...info,records:list(info.records).map(r=>({...r,items:list(r.items)})),
      topics:list(info.topics),exercises:list(info.exercises),
      progress:info.progress&&typeof info.progress==='object'&&!Array.isArray(info.progress)?info.progress:{},
      materials:Number.isFinite(info.materials)&&info.materials>0?Math.trunc(info.materials):0};
    data=info;
    revisited=new Set(Array.isArray(info.revisited)?info.revisited:[]);
    el('role-name').textContent=displayName(info.name);
    el('home-link').hidden=false;
    el('home-link').onclick=()=>{display('home-link');refresh();window.StudyPlan.activate();window.Insights?.refresh();};
    display('home-link');
    const name=displayName(info.name);
    const head=header(name==='Student'?'Today':'Hello, '+name,'');
    quickFind(head);
    const plan=window.StudyPlan.mount(head,true);
    const grid=section(el('revision'),'rv-grid');
    const main=section(grid,'rv-main');
    window.Insights?.home(plan.tasks);
    window.PracticeSets?.mount(plan.tasks,info.practice_set);
    window.Daily?.mount(main);
    const chapter=section(main,'card rv-chapter');
    const title=section(chapter,'rv-title');
    node(title,'span','PAPER 1   /   CHAPTER 01','rv-kicker');
    node(title,'span','','rv-counter').id='rv-count';
    node(chapter,'h2','Information representation','rv-main-heading');
    node(chapter,'p','Information representation','rv-desc');
    node(chapter,'p','Bases, two’s complement, images and sound','rv-focus');
    const prog=node(chapter,'progress');
    prog.id='rv-progress';prog.max=info.exercises.length;
    prog.setAttribute('aria-label','Correct warm-up answers');
    const actions=section(chapter,'rv-actions');
    const start=button(actions,'Start warm-up',()=>{
      const box=el('rv-drill');
      box.hidden=!box.hidden;
      start.setAttribute('aria-expanded',String(!box.hidden));
      start.textContent=box.hidden?'Continue warm-up':'Hide warm-up';
      if(!box.hidden){box.scrollIntoView({block:'nearest'});el('rv-answer').focus({preventScroll:true});}
    },'btn btn-primary');
    start.id='rv-start';start.setAttribute('aria-expanded','false');start.setAttribute('aria-controls','rv-drill');
    if(Object.keys(data.progress).length)start.textContent=counts()===data.exercises.length?'Another round':'Continue warm-up';
    practice(actions,'Chapter questions',1).id='rv-chapter-btn';
    const next=node(chapter,'p','','rv-chapter-next');
    next.id='rv-chapter-next';next.hidden=true;
    const drill=section(chapter,'rv-drill');
    drill.id='rv-drill';drill.hidden=true;
    node(drill,'strong','Warm-up · instant feedback');
    section(drill,'rv-tabs').id='rv-tabs';
    section(drill,'rv-exercise').id='rv-exercise';
    if(data.exercises.length)
      exercise(Math.max(0,data.exercises.findIndex(q=>!data.progress[q.id]?.passed)));
    mountCorrections(plan.notebook);
    window.Community?.home(main);
    const links=section(main,'studio-links');
    for(const [name,key,action,id] of [
      ['To review','bookmark',()=>{el('rv-later').click();log.scrollIntoView({block:'start'});},'count-later'],
      ['Topics','bulb',()=>{el('rv-topics').click();log.scrollIntoView({block:'start'});},'count-topics'],
      ['Past papers','books',()=>navigation.openPractice(),'count-bank']]){
      const b=button(links,'',()=>{if(id!=='count-bank')window.StudyPlan.tab('records');action();},'studio-shortcut');
      icon(b,key);node(b,'span',name);node(b,'strong',id==='count-topics'?info.topics.length:'–').id=id;
    }
    const log=section(plan.notebook,'card rv-archive');
    node(log,'h2','Earlier assessments');
    log.hidden=!info.records.length&&!info.topics.length&&!info.materials;
    node(log,'p','','rv-helper').id='rv-subhead';
    const tabs=section(log,'rv-filters');
    for(const [key,label] of [['all','All'],['later','To review'],['topics','Topics']]){
      const b=button(tabs,label,()=>{
        filter=key;
        for(const t of tabs.children)t.setAttribute('aria-pressed',String(t===b));
        renderRecords();
      },'rv-filter');
      b.id='rv-'+key;
      b.setAttribute('aria-pressed',String(key===filter));
    }
    if(!info.records.length){
      tabs.hidden=true;
      if(info.topics.length)filter='topics';
    }
    if(!info.topics.length)el('rv-topics').hidden=true;
    rows=section(log,'rv-rows');
    refreshStats();renderRecords();
    const side=section(grid,'rv-side');
    chapters=section(side,'card rv-block studio-map');
    node(chapters,'h2','Chapter map');
    node(chapters,'p','Loading questions…','rv-helper');
    const review=section(plan.notesSide,'card rv-block studio-weak');
    node(review,'h2','From earlier assessments');
    const weak=info.topics.filter(q=>q.status==='Needs Review');
    for(const q of weak.slice(0,5)){
      const line=practice(review,'',q.chapter,null,'rv-weak');
      node(line,'span','Ch. '+q.chapter);
      node(line,'strong',window.CSEnglish?.text(q.topic)??q.topic);
    }
    if(weak.length)button(review,'All assessed topics →',()=>{el('rv-topics').click();log.scrollIntoView({block:'start'});},'rv-link');
    else review.hidden=true;
    if(info.records.some(r=>r.items.length)){
      node(plan.notesSide,'p','Review ticks track your activity. They do not change original marks or teacher assessments.','rv-foot');
    }else if(!weak.length)plan.notesSide.hidden=true;
    el('count-later').closest('button').hidden=!info.records.some(r=>r.items.length);
    el('count-topics').closest('button').hidden=!info.topics.length;
    window.StudyPlan.registerLibrary(grid);
  }
  function ready(items){
    bank=items;
    window.Insights?.ready(items);
    bankById.clear();byChapter.clear();
    window.PracticeSets?.ready(items);
    for(const q of items){
      bankById.set(q.id,q);
      const chapter=chapterOf(q);
      if(!chapter)continue;
      if(!byChapter.has(chapter))byChapter.set(chapter,[]);
      byChapter.get(chapter).push(q);
    }
    for(const b of el('revision').querySelectorAll('[data-practice]'))available(b);
    renderCorrections();
    el('count-bank').textContent=items.length;
    el('rv-chapter-btn').textContent='Chapter questions · '+(byChapter.get('1')?.length||0);
    chapters.replaceChildren();
    const top=section(chapters,'rv-title');
    node(top,'h2','Chapter map');
    node(top,'span',byChapter.size+' chapters · '+items.length+' questions','rv-counter');
    const tabs=section(chapters,'map-papers');
    const list=section(chapters,'rv-directory');
    const groups=new Map();
    for(let paper=1;paper<=4;paper++){
      const panel=section(list,'paper-path');
      const b=button(tabs,'P'+paper,()=>{
        for(const {panel:part,b:tab} of groups.values()){
          part.hidden=part!==panel;tab.setAttribute('aria-pressed',String(tab===b));
        }
        list.scrollTop=0;
      },'paper-tab');
      b.setAttribute('aria-label','Paper '+paper);b.title='Paper '+paper;
      groups.set(paper,{panel,b});
    }
    for(const [num,questions] of [...byChapter].sort((a,b)=>Number(a[0])-Number(b[0]))){
      const q={name:navigation.describe(questions[0]).topic,n:questions.length};
      const group=groups.get(+num<=8?1:+num<=12?2:+num<=18?3:4);
      const b=practice(group.panel,'',num,null,'rv-chapter-row');
      b.title=q.name+' · '+q.n+' exam questions';
      if(num==='1')b.classList.add('starting');
      node(b,'span',num.padStart(2,'0'));
      b.dataset.chapter=num;
      const groupText=section(b,'chapter-summary');
      node(groupText,'strong',navigation.chapterTitle(num)||q.name);
      node(b,'small',q.n+' questions');
    }
    for(const {panel,b} of groups.values())b.disabled=!panel.children.length;
    [...groups.values()].find(x=>!x.b.disabled)?.b.click();
    practice(chapters,'Browse all questions →',null,null,'rv-link');
    syncProgress(data.understanding);
  }
  async function staff(){
    let people=await api('/v1/teacher/revision');
    if (!people.length)return;
    const entry=el('class-link');
    entry.hidden=false;
    let generation=0;
    async function updateRoster(background=false){
      // Check before bumping the generation: a skipped poll must not cancel
      // a foreground load already in flight.
      if(background && (document.hidden || el('revision').hidden || !el('rv-roster') || el('rv-roster').querySelector('.invite-action:disabled')))return;
      const load=++generation;
      if(el('revision').hidden){
        display('class-link');
        el('revision').replaceChildren();
        header('G11 · Progress','View registration, Paper 1 practice and earlier review points for each student.');
        window.ChapterClass.mount(el('revision'));
      }
      const latest=await api('/v1/teacher/revision').catch(()=>null);
      if(load!==generation || el('revision').hidden)return;
      // A malformed roster must not replace the good one mid-rebuild:
      // validate the nested shape the renderer dereferences first.
      const rosterOk=Array.isArray(latest)&&latest.every(row=>row&&typeof row==='object'&&
        (!row.understanding||(typeof row.understanding==='object'&&
          Array.isArray(row.understanding.chapters)&&
          row.understanding.chapters.every(c=>c&&typeof c==='object'&&Array.isArray(c.evidence)&&
            c.evidence.every(e=>e&&typeof e==='object')))));
      if(latest&&!rosterOk){if(!background)inform('Could not load the class list. Try again later.');return;}
      // An invite started while this load was in flight would finish into a
      // detached container if the roster were replaced now, hiding the new
      // code. Keep the current roster; the next poll refreshes it.
      if(el('rv-roster')?.querySelector('.invite-action:disabled'))return;
      if(!latest){if(!background)inform('Could not load the class list. Try again later.');return;}
      const current=el('rv-roster');
      const changed=JSON.stringify(people)!==JSON.stringify(latest);
      if(background && !changed)return;
      const previous=new Map();
      if(current){
        for(const [i,person] of people.entries()){
          const old=current.children[i];
          if(old)previous.set(person.view,{element:old,person});
        }
      }
      people=latest;
      const summary=el('revision').querySelector('.rv-top p');
      const active=people.filter(p=>p.passed>0||p.understanding?.attempted>0).length;
      if(summary)summary.textContent=people.length+(people.length===1?' student · ':' students · ')+people.filter(p=>p.registered).length+' registered · '+active+' started practice';
      // Rebuilding the roster would drop keyboard focus; remember the focused
      // control (identical labels are told apart by position) and refocus it.
      const held=current?.contains(document.activeElement)?document.activeElement:null;
      const heldKey=held?JSON.stringify([held.tagName,held.className,
        held.getAttribute?.('aria-label')||'',held.textContent.trim().slice(0,80)]):null;
      const heldIndex=held?[...current.querySelectorAll('button,a[href],summary,input,select')]
        .filter(n=>JSON.stringify([n.tagName,n.className,n.getAttribute?.('aria-label')||'',
          n.textContent.trim().slice(0,80)])===heldKey).indexOf(held):-1;
      el('rv-roster')?.remove();
      const roster=section(el('revision'),'card rv-archive');roster.id='rv-roster';
      for(const row of latest){
        const prior=previous.get(row.view);
        if(prior && JSON.stringify(prior.person)===JSON.stringify(row)){
          roster.append(prior.element);
          continue;
        }
        const r=section(roster,'rv-person');
        const identity=section(r,'roster-name');
        node(identity,'strong',displayName(row.name));
        node(identity,'small',row.registered?'Registered · '+row.username:'Not registered');
        if(row.registered&&row.last_login&&!Number.isNaN(Date.parse(row.last_login)))node(identity,'small','Last login · '+new Date(row.last_login).toLocaleDateString('en-GB',{timeZone:'Asia/Shanghai'}));
        const study=section(r,'roster-score');
        const u=row.understanding;
        const label=node(study,'strong','Paper 1');
        node(label,'span',percent(u?.percent)+'%');
        progressBar(study,displayName(row.name)+' Paper 1',u?.percent||0);
        node(study,'small','Warm-up '+row.passed+'/7 · '+(u?.attempted||0)+' marked · '+row.items+(row.items===1?' review point':' review points'));
        const controls=section(r,'roster-actions');
        window.Accounts?.inviteControls(controls,row);
        if(!row.registered && prior?.element.querySelector('.account-invite')){
          controls.replaceWith(prior.element.querySelector('.roster-actions'));
        }
        if(u){
          const more=node(r,'details','','roster-chapters');
          more.open=!!prior?.element.querySelector('.roster-chapters[open]');
          node(more,'summary','Chapter marks');
          for(const c of u.chapters){
            const item=section(more,'roster-chapter');
            node(item,'strong','Ch. '+c.chapter+' · '+navigation.chapterTitle(c.chapter));
            progressBar(item,'Chapter '+c.chapter,c.percent);
            node(item,'span',percent(c.percent)+'%');
            node(item,'small',c.evidence.map(e=>navigation.describe({id:e.question_id}).label+' · '+e.score+'/'+e.max_marks+' · '+(e.source==='teacher'?'Teacher':'AI')).join('  /  ')||'No marked questions yet');
          }
        }
        if(row.practice_set)window.PracticeSets?.staff(r,row.practice_set,prior?.element);
        if(!personal)continue;
        const link=node(controls,'a','Student view ↗','btn btn-outline-primary btn-sm');
        link.href=row.view==='student'?'/':'/#view='+row.view;
        link.target='cs-personal-'+row.view;
        link.addEventListener('click',event=>{
          if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
          const tab=window.open('',link.target);
          if(!tab)return;
          event.preventDefault();
          try{
            if(tab.location.href!==link.href)tab.location.replace(link.href);
          }catch{tab.location=link.href;}
          tab.focus();
        });
      }
      if(held&&document.activeElement===document.body){
        const matches=[...roster.querySelectorAll('button,a[href],summary,input,select')]
          .filter(n=>!n.disabled&&JSON.stringify([n.tagName,n.className,
            n.getAttribute?.('aria-label')||'',n.textContent.trim().slice(0,80)])===heldKey);
        matches[Math.min(heldIndex,matches.length-1)]?.focus({preventScroll:true});
      }
    }
    entry.onclick=()=>{
      if(location.hash!=='#class')history.replaceState(history.state,'','#class');
      updateRoster();
    };
    async function openClassLink(){
      if(leaving||!['#class','#chapter-class'].includes(location.hash))return;
      await updateRoster();
      if(!leaving&&location.hash==='#chapter-class')el('revision').querySelector('.cc-entry')?.click();
    }
    window.addEventListener('hashchange',openClassLink);
    await openClassLink();
    setInterval(()=>updateRoster(true),15000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateRoster(true);});
  }
  // Recommend only published items with a confirmed link to this topic.
  function related(ids){
    const pool=ids.filter(id=>bankById.has(id));
    if(!pool.length)return null;
    const retry=corrections.find(row=>pool.includes(row.question_id));
    const fresh=pool.find(id=>!practiceHistory.has(id));
    const id=retry?.question_id||fresh||pool[0];
    return {id,marks:bankById.get(id).max_marks,
      reason:retry?'Correct a mistake':fresh?'Try a new question':'Retry a question'};
  }
  return {leave,student,basic,ready,staff,refresh,syncPractice,related};
})();
