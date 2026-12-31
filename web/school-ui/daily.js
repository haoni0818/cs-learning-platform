'use strict';
// The teacher picker, daily recap and study plan share one topic map.
window.Daily=(()=>{
  const display=value=>window.CSEnglish?.text?.(value)??value;
  const topics=['数制与单位','补码运算','字符编码','图像表示','声音采样','数据压缩'];
  const glyphs=['binary','math-function','typography','photo','headphones','box'];
  const title=topic=>display(window.StudyPlan.topicName(topic));
  const dailyUrl='/v1/daily-path?guided=true&quick=true';
  function glyph(topic){
    const extra={Arrays:'table',Records:'books',Files:'book-2',
      Stack:'stack-2','Linked list':'link','Circular queue':'refresh','跟踪表':'table','模块结构图':'sitemap'};
    return glyphs[topics.indexOf(topic)]||(Object.hasOwn(extra,topic)?extra[topic]:'bulb');
  }
  const validPath=v=>!!v&&typeof v==='object'&&Array.isArray(v.steps)&&
    v.steps.length===3&&
    v.steps.every(step=>step&&typeof step==='object'&&
      (step.stem==null||typeof step.stem==='string')&&
      (step.prompt==null||typeof step.prompt==='string')&&
      (step.options==null||(Array.isArray(step.options)&&
        step.options.every(o=>typeof o==='string'))))&&
    typeof v.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.day)&&
    // Round-trip rejects overflow dates (2026-02-31) Date.parse rolls over.
    new Date(v.day+'T00:00:00Z').toISOString().slice(0,10)===v.day&&
    Number.isInteger(v.completed)&&v.completed>=0&&v.completed<=v.steps.length&&
    (v.finished||v.completed<v.steps.length);
  let home,modal,content,path,busy=false,cursor=0,loadId=0,dayTimer,shortcutRow,refreshSig='';
  function node(p,tag,cls='',str){
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(str!=null)n.textContent=display(str);
    p.append(n);return n;
  }
  const div=(p,cls)=>node(p,'div',cls);
  function icon(p,key){
    const i=node(p,'i','ti ti-'+key);i.setAttribute('aria-hidden','true');return i;
  }
  function btn(p,label,click,cls='dy-go',key){
    const b=node(p,'button',cls,label);b.type='button';b.onclick=click;
    if(key)b.prepend(icon(b,key));
    return b;
  }
  function artwork(p){
    const img=node(p,'img','dy-pic');img.src='/ui/trail.svg';img.alt='';img.width=190;img.height=142;
  }
  function mount(p){
    home=node(p,'section','dy dy-home');home.id='today';home.hidden=true;
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&!el('revision').hidden&&!modal?.open)refresh();
    });
    refresh();
  }
  function nextRoll(){
    clearTimeout(dayTimer);
    const next=Date.parse(path.day+'T00:00:00+08:00')+86400000;
    if(!Number.isFinite(next))return;
    dayTimer=setTimeout(()=>{
      if(!leaving&&!document.hidden&&!modal?.open)refresh();
    },Math.min(86400000,Math.max(next-Date.now()+1000,60000)));
  }
  async function refresh(){
    if(leaving||role!=='student'||busy||modal?.open)return;
    const hadFocus=!!home?.contains(document.activeElement);
    const id=++loadId;
    try{
      const updated=await api(dailyUrl);
      if(id!==loadId||leaving)return;
      if(!validPath(updated))throw Error('Daily unavailable');
      // Unchanged background refreshes must not rebuild the home card
      // (or the shortcut) and drop keyboard focus.
      const sig=JSON.stringify(updated);
      path=updated;
      if(sig!==refreshSig||!home?.children.length){
        refreshSig=sig;paint();
        if(hadFocus&&document.activeElement===document.body)
          home.querySelector('.dy-go')?.focus({preventScroll:true});
      }
      nextRoll();
    }catch(e){
      if(id!==loadId||leaving)return;
      // A transient background failure keeps the card already shown;
      // only a first load with nothing rendered falls back to Reload.
      if(path&&home?.children.length)return;
      // The retry button replaces the card. Even an identical response must restore both views.
      refreshSig='';
      window.StudyPlan?.daily(null);
      if(home&&id===loadId&&!leaving){
        home.hidden=false;home.replaceChildren();
        const reloadBtn=btn(home,'Reload challenge',refresh,'dy-ghost','refresh');
        if(hadFocus&&document.activeElement===document.body)reloadBtn.focus({preventScroll:true});
      }
    }
  }
  function shortcut(p){
    shortcutRow=div(p,'dy dy-shortcut');setShortcut();
    if(!home||el('revision').hidden)refresh();
  }
  function setShortcut(){
    if(!shortcutRow?.isConnected)return;
    shortcutRow.replaceChildren();
    const b=btn(shortcutRow,'',open,'dy-mini');
    icon(b,path?.finished?'circle-check':'bolt');
    node(b,'strong','',path?.finished?'Daily challenge complete':'Daily three');
    node(b,'span','',path?path.completed+' / 3':'Daily three');
    node(b,'b','',path?.finished?'Review  →':'Start  →');
  }
  function paint(){
    window.StudyPlan?.daily(path);
    setShortcut();
    if(!home)return;
    home.hidden=false;home.replaceChildren();
    const top=div(home,'dy-line');
    node(top,'span','dy-kicker','DAILY CHALLENGE  /  9618');
    const progress=node(top,'span','dy-xp',path.completed+' / 3');
    progress.prepend(icon(progress,'bolt'));
    const grid=div(home,'dy-walk');
    const msg=div(grid,'dy-intro');
    const steps=Array.isArray(path.steps)?path.steps:[];
    node(msg,'h2','',path.finished||!steps[path.completed]?'All three complete!':'Daily three');
    const now=steps[path.completed];
    const done=path.finished||!now;
    node(msg,'p','',done?'See your solutions and upcoming reviews.':'Start with '+title(now.topic)+' · '+display(now.reason));
    btn(msg,done?'See results':path.completed||now.tries?'Resume':'Start challenge',open,'dy-go','arrow-right');
    const trail=div(grid,'dy-trail');
    for(const [i,s] of steps.entries()){
      const c=div(trail,'dy-point '+s.status);
      const circle=div(c,'dy-orb');
      icon(circle,s.status==='passed'?'check':s.status==='locked'?'lock':glyph(s.topic));
      node(c,'span','',title(s.topic));
      node(c,'small','',s.status==='passed'?'Passed':s.status==='locked'?'Step '+(i+1):'Up next');
    }
  }
  async function open(){
    if(leaving||role!=='student'||modal?.open)return;
    if(!modal){
      modal=node(document.body,'dialog','dy dy-modal');modal.setAttribute('aria-labelledby','dy-title');
      modal.oncancel=e=>{if(busy)e.preventDefault();};
      modal.onclose=()=>{
        if(modal.open)return;
        if(location.hash==='#daily')history.replaceState(history.state,'','#today');
        loadId++;cursor++;modal.replaceChildren();
        window.Community?.refresh();window.StudyPlan?.refresh(false);refresh();
      };
    }
    modal.replaceChildren();
    const top=div(modal,'dy-line');
    node(top,'h2','','Daily three · Mixed review').id='dy-title';
    btn(top,'',()=>{if(!busy)modal.close();},'dy-close','x').setAttribute('aria-label','Close challenge');
    content=div(modal,'dy-content');
    modal.showModal();
    // Back dismisses the check-in without navigating away from the school page.
    if(location.hash!=='#daily'){
      const hash=location.hash,mark=crypto.randomUUID();
      history.pushState({...history.state,csDaily:mark},'');
      const back=()=>{if(modal.open&&history.state?.csDaily!==mark)modal.close();};
      window.addEventListener('popstate',back);
      modal.addEventListener('close',()=>{
        window.removeEventListener('popstate',back);
        if(!leaving&&location.hash===hash&&history.state?.csDaily===mark)history.back();
      },{once:true});
    }
    await reload();
  }
  async function reload(message){
    const hadFocus=!!content?.contains(document.activeElement);
    const id=++loadId;
    content.replaceChildren();node(content,'p','dy-explain','Preparing your daily three…');
    try{
      const v=await api(dailyUrl);
      if(!modal.open||id!==loadId||leaving)return;
      if(!validPath(v))throw Error('Daily unavailable');
      path=v;paint();nextRoll();
      if(path.finished)await finish(v);
      else draw(message);
    }catch(e){
      if(!modal.open||id!==loadId)return;
      content.replaceChildren();
      node(content,'p','dy-error',!e.message||e.message.includes('object Object')?
        'Daily three is unavailable. Check your connection and try again.':e.message);
      const reconnect=btn(content,'Reconnect',()=>reload(),'dy-go','refresh');
      if(hadFocus&&document.activeElement===document.body)reconnect.focus({preventScroll:true});
    }
  }
  function stages(data){
    const p=div(content,'dy-progress');
    for(let i=0;i<3;i++)node(p,'span',i<data.completed?'dy-ok':i===data.completed?'dy-current':'');
    p.setAttribute('role','img');p.setAttribute('aria-label','Completed today · '+data.completed+' / 3');
  }
  function draw(message){
    const id=++cursor;
    const index=path.completed;
    const step=path.steps[index];
    content.replaceChildren();stages(path);
    const header=div(content,'dy-header');
    icon(header,glyph(step.topic));
    const copy=div(header,'');
    const guide=path.guide?.[index];
    node(copy,'b','','Step '+(index+1)+'  ·  '+title(step.topic));
    node(copy,'p','',(guide?.chapter?'Ch. '+guide.chapter+' · ':'')+display(step.reason));
    const tag=node(header,'span','dy-label','Up to 3 XP');
    tag.title='Daily limit of 100 XP, Shanghai time';
    const origin=guide?.paper;
    const point=origin?.point&&typeof origin.point==='object'?origin.point:null;
    const sources={ai:'AI estimate',teacher:'Teacher mark',memory:'Teacher confirmed',history:'Past mark'};
    if(point&&Number.isFinite(point.score)&&Number.isFinite(point.max_marks)&&
       point.max_marks>0&&point.score>=0&&point.score<=point.max_marks){
      const why=div(content,'dy-origin');
      node(why,'span','',navigation.describe({id:origin.question_id}).label+' '+
        (typeof point.part==='string'&&point.part?point.part:'Full question')+' · '+
        (Object.hasOwn(sources,point.source)?sources[point.source]:'Past mark')+
        ' '+point.score+'/'+point.max_marks);
      node(why,'small','','Finish all three questions to revisit the original paper.');
    }else if(guide?.previous?.first_correct===false){
      node(content,'p','dy-retry-note','You needed a second try last time. Try a new version today.');
    }
    const form=node(content,'form','dy-form');
    // IME composition Enter confirms the candidate; it must not submit.
    form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
    const choices=step.options?.length>0;
    const stem=step.stem||step.prompt||'';
    // Keep definition buttons outside the label and out of code snippets.
    const words=!stem.includes('\n')&&(!guide?.chapter||[1,2].includes(guide.chapter));
    const prompt=node(form,choices||words?'p':'label','dy-question'+(stem.includes('\n')?' dy-code':''),stem);
    prompt.id='dy-stem';prompt.lang='en';
    if(words)window.TermHelp?.render(prompt,prompt.textContent);
    const enter=div(form,choices?'dy-options':'dy-input');
    const input=node(enter,'input');input.id='dy-answer';input.autocomplete='off';
    if(choices){
      enter.setAttribute('role','radiogroup');enter.setAttribute('aria-labelledby','dy-stem');
      input.type='hidden';
      for(const [n,option] of step.options.entries()){
        const row=node(enter,'label','dy-option');
        const radio=node(row,'input');radio.type='radio';radio.name='answer';radio.value=String(n+1);
        radio.required=true;radio.onchange=()=>{input.value=radio.value;submit.disabled=false;};
        node(row,'b','',n+1);node(row,'span','',option).lang='en';
      }
    }else{
      if(words)input.setAttribute('aria-labelledby',prompt.id);
      else prompt.htmlFor=input.id;
      input.required=true;
      // Keep bit strings as text so that leading zeroes survive. Signed
      // answers and hexadecimal digits need the full keyboard on phones.
      const digits=['8 bits','7 bits','bytes','bits','bits per pixel','levels','seconds','samples','%','pairs','pixels'];
      input.inputMode=digits.includes(step.unit)?'numeric':'text';
      input.enterKeyHint='done';
      input.placeholder='Your answer';input.maxLength=32;input.spellcheck=false;input.autocapitalize='off';
      node(enter,'span','',step.unit).id='dy-unit';input.setAttribute('aria-describedby','dy-unit');
    }
    function focusAnswer(){
      if(choices)(enter.querySelector('input:checked')||enter.querySelector('input[type=radio]')).focus({preventScroll:true});
      else input.focus({preventScroll:true});
    }
    const note=div(form,'dy-feedback');note.setAttribute('role','status');
    if(message)node(note,'p','dy-hint',message);
    if(step.hint&&!window.MistakeGuide?.show(note,step.guide,step.hint)&&!message)node(note,'p','dy-hint',step.hint);
    const error=node(form,'p','dy-error');error.setAttribute('role','alert');
    const submit=btn(form,'Check answer',null,'dy-go');submit.type='submit';
    submit.disabled=choices;
    let pending;
    const close=modal.querySelector('.dy-close');
    function completed(reply){
      input.disabled=true;submit.remove();note.replaceChildren();
      if(choices){
        enter.dataset.result=reply.correct?'correct':'missed';
        const chosen=enter.querySelector('.dy-option:has(:checked)');
        if(chosen)icon(chosen,reply.correct?'check':'x');
      }
      const changed=!reply.correct&&reply.explanation;
      const recovered=reply.correct&&!step.tries&&guide?.previous?.first_correct===false;
      if(reply.correct||changed||!window.MistakeGuide?.show(note,reply.guide,reply.hint)){
        const box=div(note,reply.correct?'dy-success':'dy-hint');
        const heading=node(box,'strong','',reply.correct?(recovered?'First try this time!':'Correct'):changed?'Review the solution, then try a new question':'Try again');
        heading.prepend(icon(heading,reply.correct?'circle-check':'bulb'));
        node(box,'p','',reply.explanation||reply.hint);
      }
      const next=btn(form,reply.correct?(path.finished?'See results':'Next step'):changed?'Try a new question':'Try again',()=>{
        if(path.finished)finish();else draw();
      },'dy-go');
      if(reply.correct){
        const track=content.querySelector('.dy-progress');
        track.children[index].className='dy-ok';
      }
      next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy||input.disabled||!modal.open||id!==cursor)return;
      const answer=input.value.trim();if(!answer){error.textContent='Enter an answer first.';return;}
      if(!pending||pending.answer!==answer)pending={day:path.day,index,topic:step.topic,tries:step.tries,answer,...(path.quick?{quick:true}:{}),...(step.start_variant?{start_variant:step.start_variant}:{}),request_id:crypto.randomUUID()};
      error.textContent='';busy=true;input.readOnly=submit.disabled=close.disabled=true;
      if(choices)for(const radio of enter.querySelectorAll('[type=radio]'))radio.disabled=true;
      try{
        const reply=await api('/v1/daily-path/check','POST',pending);
        if(!reply||typeof reply!=='object'||!validPath(reply.path))
          throw Error('Daily unavailable');
        if(reply.correct)window.StudyPlan?.checkin();
        if(!modal.open||id!==cursor||leaving)return;
        const prior=path.guide;
        const wasFinished=path.finished;
        path=reply.path;
        // P0-9 metrics: count completion once, on the finishing answer
        // only -- reopening a finished Daily to review must not recount.
        if(!wasFinished&&path.finished)
          window.CSMetrics?.dailyComplete(path.steps.filter(s=>s.tries===1).length);
        // Keep only stable topic metadata across a receipt. Re-read paper links after marking.
        path.guide=path.steps.map((s,i)=>prior?.[i]?.topic===s.topic?
          {chapter:prior[i].chapter,topic:s.topic,previous:prior[i].previous}:null);
        paint();completed(reply);
        if(!path.finished){
          const snapshot=path;
          api(dailyUrl).then(v=>{
            if(snapshot===path&&v.day===path.day&&v.completed===path.completed&&id===cursor&&modal.open){
              path.guide=v.guide;paint();
            }
          }).catch(()=>{});
        }
      }catch(e){
        if(e.status===409){await reload('Your progress changed. Please answer the current question.');return;}
        error.textContent=e.status===422&&e.message.includes('object Object')?'Use the format given in the question.':display(e.message);
      }finally{
        busy=false;input.readOnly=submit.disabled=close.disabled=false;
        if(!input.disabled&&input.isConnected){
          if(choices)for(const radio of enter.querySelectorAll('[type=radio]'))radio.disabled=false;
          focusAnswer();if(!choices)input.select();
        }
      }
    };
    focusAnswer();modal.scrollTop=0;
  }
  // A replacement prompt can test another skill. Only the server knows which
  // attempts entered Mistakes and when each one is due.
  function reviewPlan(host,data,active){
    const items=(Array.isArray(data?.reviews)?data.reviews:[])
      .filter(i=>i&&typeof i==='object');
    if(!items.length)return;
    const dateLabel=d=>{
      const when=typeof d==='string'?new Date(d+'T00:00:00Z'):new Date(NaN);
      if(Number.isNaN(when.getTime())||when.toISOString().slice(0,10)!==d)return 'Review soon';
      const date=when.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
      const tomorrow=when.valueOf()-Date.parse(data.day+'T00:00:00Z')===86400000;
      return tomorrow?'Review tomorrow, '+date:'Review on '+date;
    };
    const sameDay=items.every(i=>i.due_on===items[0].due_on);
    const group=node(host,'fieldset','dy-review-plan');
    const heading=node(group,'legend','','In Mistakes');
    heading.prepend(icon(heading,'calendar-event'));
    if(sameDay)node(group,'p','dy-review-day',dateLabel(items[0].due_on));
    const choices=div(group,'dy-skill-list');
    let selected=items[0];
    const name=i=>typeof i.label==='string'&&i.label&&i.label!==i.topic?display(i.label):title(i.topic);
    for(const item of items){
      const row=node(choices,items.length>1?'label':'div','dy-skill');
      if(items.length>1){
        const radio=node(row,'input');
        radio.type='radio';radio.name='daily-review';radio.checked=item===selected;
        radio.onchange=()=>{if(radio.checked)selected=item;};
      }
      node(row,'strong','',name(item));
      if(Number.isInteger(item.step_index)&&item.step_index>=0)node(row,'small','','Step '+(item.step_index+1));
      if(!sameDay)node(row,'small','dy-skill-date',dateLabel(item.due_on));
    }
    const visit=extra=>{
      if(!active())return;
      const {topic,skill}=selected;
      modal.close();
      if(location.hash==='#daily')history.replaceState(history.state,'',location.pathname+location.search+'#recall');
      if(el('revision').hidden)window.StudyPlan.go('today');
      window.StudyPlan.tab('recall',{topic,skill,fromDaily:true,extra});
    };
    node(group,'p','dy-review-note','Extra practice won’t change your marks or review date.');
    const actions=div(group,'dy-review-actions');
    btn(actions,'Try one more',()=>visit(true));
    btn(actions,'Open Mistakes',()=>visit(false),'dy-text');
  }
  async function finish(loaded){
    const mark=++cursor;
    const active=()=>mark===cursor&&modal.open&&!leaving&&role==='student';
    content.replaceChildren();stages(path);
    const banner=div(content,'dy-done');
    artwork(banner);
    const copy=div(banner,'');
    const heading=node(copy,'h3','','All three complete!');
    heading.tabIndex=-1;heading.focus({preventScroll:true});
    const tally=node(copy,'p','','Progress saved');
    const summary=div(content,'dy-review-stats');
    const first=path.steps.filter(s=>s.tries===1).length;
    node(summary,'strong','',first+' / 3 on the first try');
    const gains=node(summary,'span','',first===3?'':(3-first)+' corrected');
    window.EvidenceSignal?.dailySummary(summary,{firstTry:first,corrected:3-first});
    const plan=div(content,'dy-schedule');
    plan.setAttribute('role','status');
    if(first<3&&!loaded)node(plan,'p','dy-review-note','Loading your review dates…');
    const solutions=node(content,'h3','dy-solutions','Today’s solutions');
    const rows=div(content,'dy-recap');
    const extras=new Map();
    for(const s of path.steps){
      const review=node(rows,'details');
      const summary=node(review,'summary');
      if(window.EvidenceSignal)window.EvidenceSignal.badge(summary,s.tries===1?'independent':'corrected',
        {label:s.tries===1?'Correct first try':'Corrected'});
      node(summary,'b','',title(s.topic));
      node(summary,'span','',s.tries===1?'First try':s.tries+' attempts');icon(summary,'chevron-down');
      node(review,'p','dy-original',s.prompt).lang='en';
      if(s.worked)node(review,'p','',s.worked);
      const extra=div(review,'dy-more');
      extras.set(s.topic,extra);
      // Leave the recap open underneath the editor. Only the topic travels.
      const practice=btn(extra,'Practise cards',()=>{modal.close();window.Community.practiceTopic(s.topic);},'dy-text dy-practice','stack-2');
      practice.setAttribute('aria-label','Practise cards · '+title(s.topic));
      const write=btn(extra,'Write a card',()=>window.Community.shareCard(s.topic),'dy-text dy-write','pencil');
      write.setAttribute('aria-label','Write a card · '+title(s.topic));
    }
    const follow=div(content,'dy-follow');
    const footer=div(content,'dy-actions');
    if(window.DailyHistory){
      const historyLink=btn(footer,'Daily history',()=>{
        if(!active())return;
        const date=path.day;
        modal.close();
        if(location.hash==='#daily')history.replaceState(history.state,'',location.pathname+location.search+'#daily-history');
        window.DailyHistory.open(date);
      },'dy-text dy-open-history','history');
      historyLink.setAttribute('aria-haspopup','dialog');
    }
    const done=btn(footer,'Done',()=>modal.close());
    modal.scrollTop=0;
    api('/v1/study-growth?view=checkin').then(g=>{
      if(active()&&g.done&&g.day===path.day)tally.textContent='Checked in · '+g.last28+' of last 28 days';
    }).catch(()=>{});
    // POST receipts omit live review dates and paper permissions. A reopened
    // challenge already has the current guided response from reload().
    const fresh=loaded||await api(dailyUrl).catch(()=>null);
    if(!active())return;
    if(fresh&&(fresh.day!==path.day||!fresh.finished))return reload();
    plan.replaceChildren();
    const scheduled=!!fresh?.reviews?.length;
    if(scheduled){
      reviewPlan(plan,fresh,active);
      done.className='dy-text';
    }else{
      solutions.hidden=true;
      if(!fresh||first<3&&!Array.isArray(fresh.reviews)){
        node(plan,'p','dy-review-note','Your results are saved. We couldn’t load all the next steps.');
        btn(plan,'Try again',()=>finish(),'dy-text','refresh');
      }
    }
    const guide=fresh?.guide||[];
    const ordered=path.steps.map((step,i)=>({...step,...guide[i]})).sort((a,b)=>
      b.tries-a.tries||Number(b.paper?.kind==='part')-Number(a.paper?.kind==='part'));
    const progress=ordered.filter(s=>s.previous?.first_correct===false&&s.tries===1);
    if(progress.length)gains.textContent=progress.length+' previously missed, now correct on the first try';
    const openPaper=s=>{
      modal.close();
      const p=s.paper;
      window.StudyMap.guide(s.topic,{...p,focus:p.point?'Focus on '+p.point.part+' · '+p.focus:p.focus});
      navigation.openPractice(null,p.question_id);
    };
    for(const s of ordered){
      const p=s.paper;
      if(!p||typeof p!=='object'||typeof p.question_id!=='string'||!p.question_id||
         StudyPlan.waiting(p.question_id))continue;
      const extra=extras.get(s.topic);
      // Keep the paper link in the corresponding solution when a review
      // already occupies the main action.
      if(follow.childElementCount&&!scheduled){
        extra.prepend(btn(extra,'Try a past paper',()=>openPaper(s),'dy-text','book-2'));
        continue;
      }
      const b=btn(scheduled?extra:follow,'',()=>openPaper(s),'dy-paper');
      if(scheduled)extra.prepend(b);
      icon(b,'book-2');
      const label=div(b,'');
      const kinds={part:'Original paper',fresh:'New question',again:'Retry question'};
      node(label,'strong','',(Object.hasOwn(kinds,p.kind)?kinds[p.kind]:'Past paper')+'  ·  '+title(s.topic));
      node(label,'span','',navigation.describe({id:p.question_id}).label+
        (Number.isFinite(p.max_marks)&&p.max_marks>0?'  ·  Total '+p.max_marks+(p.max_marks===1?' mark':' marks'):''));
      if(p.point&&typeof p.point==='object'&&Number.isFinite(p.point.score)&&
         Number.isFinite(p.point.max_marks)&&p.point.max_marks>0)
        node(label,'span','dy-point-score',(typeof p.point.part==='string'&&p.point.part?p.point.part:'Full question')+
          ' · Last time '+p.point.score+'/'+p.point.max_marks);
      if(p.focus)node(label,'span','',p.focus);
      icon(b,'arrow-right');
    }
    const counts=await Promise.all(ordered.map(s=>window.Community.topicCount(s.topic)));
    if(!active())return;
    for(const [i,s] of ordered.entries()){
      if(!counts[i])continue;
      const open=()=>{modal.close();window.Community.openTopic(s.topic);};
      btn(extras.get(s.topic),'Class tips',open,'dy-text','messages');
    }
  }
  return {mount,shortcut,open,refresh};
})();
