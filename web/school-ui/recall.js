'use strict';
window.Recall=(()=>{
  const display=value=>window.CSEnglish?.text?.(value)??value;
  const path='/v1/recall',book=path+'?warmup=true',tabs={due:'Due',waiting:'Later',kept:'Reviewed'};
  let root,go,seq=0,last,ref=0,fromProgress=null;
  function backToProgress(){window.SkillProgress.show(fromProgress,'chapter');}
  const node=(p,t,c='',s)=>{
    const n=document.createElement(t);n.className=c;
    if(s!=null)n.textContent=s;
    p.append(n);return n;
  };
  const box=(p,c)=>node(p,'div',c);
  function button(p,c,s,fn){
    const b=node(p,'button',c,s);b.type='button';b.onclick=fn;return b;
  }
  function icon(p,key){const n=node(p,'i','ti ti-'+key);n.setAttribute('aria-hidden','true');}
  function art(p){const n=node(p,'img','rc-art');n.src='/ui/recall-book.svg';n.alt='';n.width=210;n.height=156;}
  function current(id){return id===seq&&root&&root.isConnected&&!root.hidden&&!el('revision').hidden&&!leaving&&role==='student';}
  function dateLabel(d,day){
    const real=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
      const t=new Date(s+'T00:00:00Z');
      return !Number.isNaN(t.getTime())&&t.toISOString().slice(0,10)===s;};
    if(!real(d)||!real(day))return '—';
    const diff=(Date.parse(d)-Date.parse(day))/86400000;
    if(Number.isNaN(diff))return '—';
    return diff===1?'Tomorrow':diff===0?'Today':diff===-1?'Yesterday':new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  }
  function origin(host,i,day){
    const paper=i.source==='paper';
    const line=node(host,'small','rc-origin');
    const label=paper?'Past paper':i.source==='daily'?'Daily three':'Chapter 1';
    node(line,'span','rc-source',label);
    if(paper&&i.question_id){
      line.dataset.paper='';
      const ref=navigation.describe({id:i.question_id}).label+(i.part&&i.part!=='Full question'?i.part:'');
      node(line,'span','rc-ref',ref);
    }
    node(line,'span','rc-age',(paper?'Corrected ':'Added ')+dateLabel(i.source_day,day).replace(/^(Yesterday|Today|Tomorrow)$/,day=>day.toLowerCase()));
  }
  function topicText(i){
    // Paper topics are opaque lookup keys. Only the public name belongs on screen.
    const topic=i.source==='paper'?i.display_topic:i.topic;
    return topic&&i.label!==topic?display(topic):'';
  }
  function focusTitle(n){
    n.tabIndex=-1;n.focus({preventScroll:true});
  }
  function drawEntry(){
    for(const b of document.querySelectorAll('.rc-entry')){
      const d=last;
      b.querySelector('small').textContent=!d?'Try a fresh question':
        d.due?(d.due_today??d.due)+' due today'+(d.deferred?' · '+d.deferred+' paced to later days':''):d.networks?.pending?d.networks.pending+' to correct':d.waiting?dateLabel(d.next_on,d.day)+' · '+d.waiting+' upcoming':
        d.kept?'Reviewed · '+d.kept:d.networks?.corrected?d.networks.corrected+' corrected':'Collect missed questions';
      b.querySelector('b').textContent=d?.due?'Review':'View';
    }
  }
  async function refresh(){
    if(role!=='student'||leaving)return;
    const id=++ref;
    try{const data=await api(path+'/summary?networks=true');if(id===ref&&!leaving){last=data;drawEntry();}}
    catch{if(id===ref&&!last){drawEntry();}}
  }
  function entry(p){
    const b=button(p,'rc-entry '+(p.id==='sp-records'?'rc-record-link':'rc-launch'),'',()=>go('recall'));
    art(b);const label=box(b,'rc-copy');
    node(label,'strong','','Mistakes');node(label,'small');node(b,'b');icon(b,'chevron-right');drawEntry();
  }
  function mount(fn){
    go=fn;
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&!leaving&&!el('revision').hidden){
        if(current(seq)&&root.querySelector('.rc-hero'))load(false,null,true);
        else if(!current(seq))refresh();
      }
    });
  }
  function header(text,fn,caption='My review · 9618'){
    root.replaceChildren();el('revision').scrollTop=0;
    const bar=box(root,'rc-bar');
    const back=button(bar,'rc-back','',fn);icon(back,'arrow-left');back.append(text);
    node(bar,'span','',caption);
  }
  function fail(owner,err,fn){
    const m=node(owner,'p','rc-error',err.status===409?'Your progress changed. Check your new schedule.':'Unable to connect. Please try again.');
    m.setAttribute('role','alert');
    button(owner,'rc-btn',err.status===409?'View schedule':'Retry',fn);
  }
  async function load(next=false,returnTo=null,silent=false){
    const id=++seq;
    fromProgress=null;
    // Silent (tab-return) refresh keeps the board on screen until the
    // new data arrives; a failure then leaves it readable.
    if(!silent){
      if(next?.fromProgress)header('Back to progress',()=>window.SkillProgress.show(next.topic,'chapter'));
      else header('Back to Today',()=>go('today'));
      node(root,'p','rc-loading','Loading your reviews…');
    }
    try{
      const d=await api(next?.warmup?book:book+'&networks=true');
      if(!current(id))return;
      last=d;ref++;drawEntry();
      if(next?.warmup){
        const w=d.warmup;
        if(!w)return board(d);
        if(w.day!==d.day||next.day&&next.day!==w.day)return changedDay();
        if(w.goal&&w.done>=w.goal)return recap(w);
        const i=w.queue[0];
        if(w.goal>w.done&&i?.status==='due')return play(i,null,w,next.changed);
        return board(d);
      }
      if(next?.fromDaily||next?.fromProgress){
        const selected=d.items.find(i=>i.topic===next.topic&&i.skill===next.skill);
        // A second device or a new school day can change the schedule.
        // Never upgrade an optional practice request into a graded review.
        if(selected&&(next.fromProgress||next.extra)&&next.extra===(selected.status!=='due')){
          if(next.fromProgress)fromProgress=selected.topic;
          return play(selected,next.extra?{round:1}:null);
        }
        return board(d,selected);
      }
      const due=next&&d.items.find(i=>i.status==='due'&&
        (next===true||(i.topic===next.topic&&i.skill===next.skill)));
      if(due)return play(due);
      const keepScroll=silent?el('revision').scrollTop:0;
      board(d,returnTo);
      if(silent)el('revision').scrollTop=keepScroll;
    }catch(e){if(current(id)){
      if(silent&&root.querySelector('.rc-hero')){
        if(!root.querySelector('.rc-stale')){
          const m=node(root,'p','rc-error rc-stale','Unable to connect. Showing your last loaded reviews.');
          m.setAttribute('role','alert');
        }
      }else{root.querySelector('.rc-loading')?.remove();fail(root,e,()=>load(next,returnTo));}
    }}
  }
  function meter(p,stage,m=box(p,'rc-meter')){
    stage=Number.isFinite(stage)?Math.min(3,Math.max(0,Math.trunc(stage))):0;
    m.replaceChildren();m.setAttribute('role','img');m.setAttribute('aria-label','Streak of '+stage+' out of 3 correct answers');
    for(let i=0;i<3;i++)node(m,'span',i<stage?'rc-fill':'');
    node(m,'small','','Streak '+stage+' / 3');return m;
  }
  function changedDay(){
    root.replaceChildren();el('revision').scrollTop=0;
    const panel=box(root,'rc-panel');
    focusTitle(node(panel,'h2','','A new review day has started'));
    node(panel,'p','','Open Today to see your current questions.');
    button(panel,'rc-btn','Back to Today',()=>go('today'));
  }
  function roundProgress(panel,w){
    const num=v=>Number.isFinite(v)&&v>0?Math.trunc(v):0;
    w={...w,done:num(w?.done),goal:Math.min(50,Math.max(1,num(w?.goal)||1))};
    if(w.done>=w.goal)w.done=w.goal-1;
    const head=box(panel,'rc-round');
    const line=box(head,'rc-round-line');
    node(line,'strong','','Today’s review');
    const step=w.done+1;
    const label=node(line,'span','','Question '+step+' of '+w.goal);
    const strip=box(head,'rc-round-strip');
    strip.setAttribute('aria-hidden','true');
    for(let k=1;k<=w.goal;k++)node(strip,'span',k<step?'rc-finished':k===step?'rc-current':'');
    return ()=>{
      label.textContent=step+' of '+w.goal+' reviewed';
      if(strip.children[step-1])strip.children[step-1].className='rc-finished';
    };
  }
  function nextDate(i,day){
    if(!i.due_on)return i.stage===3?'Mastered':'No review scheduled';
    if(i.due_on<=day)return 'Due today';
    const d=dateLabel(i.due_on,day);
    return d==='Tomorrow'?'Review tomorrow':'Review on '+d;
  }
  function recap(w){
    root.replaceChildren();el('revision').scrollTop=0;
    const panel=box(root,'rc-panel rc-recap');
    const hero=box(panel,'rc-recap-head');
    const copy=box(hero,'rc-copy');
    const chapters=new Set(w.results.map(r=>r.chapter||1));
    node(copy,'small','rc-kicker',(chapters.size===1?'Chapter '+[...chapters][0]+' · ':'')+'Today’s review');
    const title=node(copy,'h2','','Review complete');
    node(copy,'p','',w.done+' reviewed · '+w.correct+' correct');
    const image=node(hero,'img','rc-trophy');
    image.src='/ui/trail.svg';image.alt='';image.width=190;image.height=142;
    const list=box(panel,'rc-recap-list');
    for(const i of w.results){
      const row=box(list,'rc-recap-item');
      row.dataset.ok=String(i.correct);
      icon(row,i.correct?'circle-check':'refresh');
      const detail=box(row,'rc-recap-skill');
      node(detail,'strong','',display(i.label));
      const sub=i.source==='paper'&&i.question_id?navigation.describe({id:i.question_id}).label+(i.part&&i.part!=='Full question'?i.part:''):topicText(i);
      if(sub)node(detail,'small','',sub);
      const outcome=box(row,'rc-recap-date');
      node(outcome,'b','',i.correct?'Correct':'Missed');
      node(outcome,'small','',nextDate(i,w.day));
    }
    const actions=box(panel,'rc-actions');
    button(actions,'rc-btn','Back to Today',()=>go('today'));
    if(w.remaining>0)button(actions,'rc-continue','Mistakes · '+w.remaining+' more paced to later days',()=>load());
    focusTitle(title);
  }
  function corrections(net,day,only){
    const group=node(root,'details','rc-network');
    group.open=!!only;
    const label=node(group,'summary');
    node(label,'strong','','Chapter 2 · Lesson corrections');
    node(label,'small','',net.pending?net.pending+' to retry':net.corrected+' corrected');
    icon(label,'chevron-down');
    for(const i of net.items){
      const row=box(group,'rc-nr-line');
      const sub=i.title+(i.unit===10?' · Mixed challenge':'')+' · '+dateLabel(i.day,day);
      if(i.corrected){
        const more=node(row,'details','rc-detail');
        const head=node(more,'summary','',i.skill);
        node(head,'small','',sub);
        node(more,'p','rc-english',i.prompt);
        node(more,'strong','rc-english',i.answer);
        node(more,'p','',i.worked);
      }else{
        const b=button(row,'rc-nr-jump','',()=>window.StudyPlan.tab('chapter2',{unit:i.unit,fromBook:true}));
        const copy=box(b,'rc-copy');node(copy,'strong','',i.skill);node(copy,'small','',sub);
        node(b,'span','','Retry');icon(b,'chevron-right');
      }
    }
  }
  function board(d,returnTo){
    header('Back to Today',()=>go('today'));
    const hero=box(root,'rc-hero'),copy=box(hero,'rc-copy');
    node(copy,'small','rc-kicker','Mistakes');
    const first=d.items.find(i=>i.status==='due');
    const next=d.waiting?dateLabel(d.next_on,d.day):'';
    const net=d.networks;
    const fix=net?.items.find(i=>!i.corrected);
    const netOnly=net?.corrected&&!d.items.length&&!fix;
    const complete=d.kept&&!first&&!next&&!fix;
    const done=!first&&d.reviewed_today>0;
    hero.dataset.state=first||fix?'due':complete||done||netOnly?'done':next?'waiting':'empty';
    const title=first?'Due today · '+(d.due_today??d.due):fix?'Chapter 2 · Try again':
      netOnly?'Corrections complete':complete?'All mastered':done?'Done for today':
      next?'Next review · '+next:'Start practising';
    const heading=node(copy,'h2','',title);
    const paced=d.deferred&&window.DueQueue?window.DueQueue.deferralCopy(d.deferred,
      d.deferred_from?Date.parse(d.deferred_from)/86400000:null):'';
    const summary=first?'Try a new question on '+display(first.label)+'.'+(paced?' '+paced:''):
      fix?fix.skill+' · '+fix.title:netOnly?'Revisit the explanations below or continue your lesson.':
      complete?'Three correct reviews in a row for every scheduled skill. Choose one for extra practice.':
      done?'Reviewed today · '+d.reviewed_today+'. '+(next?'Next review · '+next+'.':''):
      next?'Try extra practice below without changing your review date.':
      'Missed questions from lessons and the daily three appear here. Correct a past-paper mistake to get a new question next week.';
    node(copy,'p','',summary);
    if(first)button(copy,'rc-btn rc-start',d.reviewed_today?'Continue':'Start review',()=>play(first));
    else if(fix)button(copy,'rc-btn','Continue lesson',()=>window.StudyPlan.tab('chapter2',{unit:fix.unit,fromBook:true}));
    else if(done||complete||netOnly||next)button(copy,'rc-btn','Back to Today',()=>go('today'));
    else button(copy,'rc-btn','Start Chapter 1',()=>go('chapter1'));
    art(hero);
    window.FlagReview.entry(root);
    const w=d.warmup;
    if(w?.goal&&w.done>=w.goal){
      const summary=button(root,'rc-recap-link','Today’s review · '+w.done+' done',()=>load({warmup:true,day:w.day}));
      const text=node(summary,'span','','See recap');icon(text,'chevron-right');
    }
    if(net?.items.length)corrections(net,d.day,!d.items.length);
    if(!d.items.length&&!net?.items.length){
      const empty=box(root,'rc-empty');
      node(empty,'h3','','How do I master a skill?');
      const route=box(empty,'rc-route');
      for(const [delay,step] of [['Next week','Review 1'],['Week after','Review 2'],['Week after','Review 3']]){
        const stop=box(route,'rc-stop');node(stop,'strong','',delay);node(stop,'small','',step);
      }
      node(empty,'p','','Answer correctly in three weekly reviews in a row. If you miss one, it returns the following week.');
    }else if(d.items.length){
      const nav=box(root,'rc-nav'),list=box(root,'rc-list'),controls={};
      function select(status,restore){
        list.replaceChildren();
        let target;
        for(const [key,b] of Object.entries(controls))b.setAttribute('aria-pressed',String(key===status));
        for(const i of d.items.filter(i=>i.status===status)){
          const row=box(list,'rc-item');row.dataset.source=i.source;row.dataset.skill=i.skill;
          if(i.source!=='paper')row.dataset.topic=i.topic;
          origin(row,i,d.day);
          const line=box(row,'rc-line');
          const c=box(line,'rc-copy');
          const name=node(c,'h3','',display(i.label));
          const topic=topicText(i);
          if(topic)node(name,'small','',topic);
          meter(c,i.stage);
          let action;
          if(status==='due'&&i.present_on&&i.present_on>d.day){
            const aside=box(line,'rc-aside');
            node(aside,'span','rc-date','Paced to '+dateLabel(i.present_on,d.day));
            action=button(aside,'rc-play rc-extra','Practise anyway',()=>play(i));
            action.setAttribute('aria-label','Practise anyway · '+display(i.label));icon(action,'chevron-right');
          }else if(status==='due'){
            action=button(line,'rc-play','Review',()=>play(i));
            action.setAttribute('aria-label','Review · '+display(i.label));icon(action,'chevron-right');
          }else{
            const aside=box(line,'rc-aside');
            const date=node(aside,'span','rc-date');
            if(status==='kept'){if(window.EvidenceSignal)window.EvidenceSignal.badge(date,'delayed',{label:'3 reviews passed'});
              else{icon(date,'circle-check');date.append('3 reviews passed');}}
            else date.append(dateLabel(i.due_on,d.day));
            action=button(aside,'rc-play rc-extra','Practise',()=>play(i,{round:1}));
            action.setAttribute('aria-label','Practise · '+display(i.label));icon(action,'chevron-right');
          }
          if(i===restore)target=action;
          if(status!=='due'&&i.review){
            const detail=node(row,'details','rc-detail');
            node(detail,'summary','',(i.last_on?dateLabel(i.last_on,d.day):'Last time')+(i.last_correct?' · Correct':' · Missed')+' · See solution');
            node(detail,'p','rc-english',i.review.prompt);
            node(detail,'p','',display(i.review.worked));
            window.MistakeGuide.recap(detail,i.review.reminder);
          }
        }
        if(!list.children.length)node(list,'p','rc-empty',({due:'No reviews due today.',waiting:'No upcoming reviews.',kept:'Answer correctly three times in a row to see a skill here.'})[status]);
        if(target){
          target.focus({preventScroll:true});
          target.closest('.rc-item').scrollIntoView({block:'nearest'});
        }
      }
      for(const [key,name] of Object.entries(tabs)){
        const b=button(nav,'rc-tab',name,()=>select(key));controls[key]=b;b.dataset.status=key;
        node(b,'span','',key==='due'?(d.due_today??d.due):d[key]);
      }
      const pinned=returnTo&&d.items.find(i=>i.topic===returnTo.topic&&i.skill===returnTo.skill);
      select(pinned?.status||(d.due?'due':d.waiting?'waiting':'kept'),pinned);
    }
    node(root,'p','rc-private',d.items.length?'Private · A fresh question returns next week. Miss one and it comes back the week after.':'Only you can see this book.');
    if(!root.querySelector('.rc-list :focus'))focusTitle(heading);
  }
  function practiceIntro(panel,i,practice){
    const top=box(panel,'rc-practice-intro');
    const copy=box(top,'rc-copy'),tag=box(copy,'rc-practice-tag');
    icon(tag,'refresh');tag.append('Extra practice · Q'+practice.round);
    node(copy,'strong','',display(i.label));
    const img=node(top,'img','rc-practice-art');
    img.src='/ui/cards.svg';img.alt='';img.width=120;img.height=82;
    node(panel,'p','rc-no-change','Practice leaves marks, check-ins and review dates unchanged.');
  }
  function verdict(panel,r,practice,warmup){
    const result=box(panel,'rc-result');result.setAttribute('role','status');
    result.dataset.ok=String(r.correct);
    const title=node(result,'h3','');
    icon(title,r.correct?'circle-check':'bulb');
    if(!practice&&r.stage===3)title.append(warmup?'Three correct reviews for this skill!':'Three reviews in a row!');
    else title.append(r.correct?'Correct!':warmup?'Not quite':'Review this step');
    if(warmup&&r.due_on)node(result,'b','rc-schedule',nextDate(r,r.day));
    else if(!practice&&r.due_on)node(result,'b','rc-schedule',dateLabel(r.due_on,r.day)+' · New question'+
      (r.correct?' · '+(3-r.stage)+' more in this sequence':' · Restart with review 1'));
    node(result,'p','',display(r.worked));window.MistakeGuide.recap(result,r.reminder);
    return result;
  }
  function followup(panel,i,q,r,practice,more,warmup){
    const result=verdict(panel,r,practice,warmup);
    const actions=box(panel,'rc-actions');
    let main;
    if(warmup){
      const lastOne=warmup.done+1>=warmup.goal;
      main=button(actions,'rc-btn rc-next',lastOne?'See recap':'Continue',()=>load({warmup:true,day:warmup.day}));
      icon(main,'arrow-right');
    }else if(practice){
      main=button(actions,'rc-btn rc-next','Try another',()=>play(i,{
        round:practice.round+1,last:q.nonce,more:practice.more
      }));
      icon(main,'refresh');
      if(fromProgress)button(actions,'rc-continue','Back to progress',backToProgress);
      else if(practice.more)button(actions,'rc-continue','Continue reviews',()=>load(true));
      else button(actions,'rc-continue','Back to mistakes',()=>load(false,i));
    }else if(!r.correct){
      main=button(actions,'rc-btn rc-extra','Try a similar question',()=>play(i,{round:1,more}));
      icon(main,'arrow-right');
      if(fromProgress)button(actions,'rc-continue','Back to progress',backToProgress);
      else button(actions,'rc-continue',more?'Continue reviews':'Back to mistakes',()=>load(more,more?null:i));
    }else{
      main=fromProgress?button(actions,'rc-btn rc-next','See updated progress',backToProgress):
        button(actions,'rc-btn rc-next',more?'Next question':'View schedule',()=>load(more));
    }
    main.focus({preventScroll:true});
    actions.scrollIntoView({block:'nearest'});
    if(result.getBoundingClientRect().top<el('revision').getBoundingClientRect().top){
      result.scrollIntoView({block:'start'});
    }
  }
  async function play(i,practice=null,warmup=null,changed=false){
    const id=++seq;
    if(warmup)header('Back to Today',()=>go('today'),'Chapter '+(i.chapter||1));
    else if(fromProgress)header('Back to progress',backToProgress);
    else header('Back to mistakes',()=>load(false,i));
    const panel=box(root,'rc-panel');
    panel.dataset.mode=warmup?'warmup':practice?'practice':'review';
    const resume=()=>load({warmup:true,day:warmup.day,changed:true});
    // The server checks the signed review token again on submission. Avoid
    // sending a draft from a tab left open across Shanghai midnight.
    const schoolDay=()=>Math.floor((Date.now()+8*3600000)/86400000);
    const opened=schoolDay();
    const loading=node(panel,'p','rc-loading','Preparing a new question…');
    loading.setAttribute('role','status');
    try{
      const params=new URLSearchParams({topic:i.topic,skill:i.skill});
      if(practice?.last)params.set('last',practice.last);
      const q=await api(path+(practice?'/practice?':'/item?')+params);
      if(!current(id))return;
      if(warmup&&q.day!==warmup.day)return changedDay();
      loading.remove();
      let skill,progress,hint,advance;
      if(practice)practiceIntro(panel,i,practice);
      else{
        if(warmup){
          advance=roundProgress(panel,warmup);
          if(changed)node(panel,'p','rc-updated','Your schedule changed. Here’s the next review.').setAttribute('role','status');
        }
        origin(panel,i,q.day);
        skill=box(panel,'rc-skill');
        const topic=topicText(i);
        node(skill,'strong','',display(i.label)+(topic?' · '+topic:''));
        if(!warmup)progress=meter(skill,q.stage);
      }
      const heading=node(panel,'h2','rc-english',q.stem||q.prompt);
      if(!heading.textContent.includes('\n'))window.TermHelp?.render(heading,heading.textContent);
      const form=node(panel,'form','rc-form');
      // IME composition Enter confirms the candidate; it must not submit.
      form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||e.keyCode===229))e.preventDefault();});
      let input,selected='',busy=false,pending;
      const choices=[];
      if(Array.isArray(q.options)&&q.options.length){
        for(const [n,label] of q.options.entries()){
          const b=button(form,'rc-option','',()=>{
            if(busy)return;selected=String(n+1);
            choices.forEach(k=>k.setAttribute('aria-pressed',String(k===b)));
            send.disabled=false;note.textContent='';
          });
          b.dataset.index=n+1;b.setAttribute('aria-pressed','false');
          node(b,'b','',n+1);node(b,'span','',label);choices.push(b);
        }
      }else{
        const label=node(form,'label','rc-input');
        node(label,'span','','Your answer'+(q.unit?' · '+q.unit:''));
        input=node(label,'input','rc-answer');input.autocomplete='off';input.spellcheck=false;
        input.maxLength=32;input.autocapitalize='off';input.setAttribute('autocorrect','off');
        const unsigned=q.format==='denary'&&i.skill<4&&q.topic!=='补码运算';
        input.inputMode=q.format==='binary'||unsigned?'numeric':'text';input.enterKeyHint='done';
        const placeholders={binary:'Keep leading zeros',hex:'Enter hexadecimal digits',letter:'Check capitalisation',
          words:'Separate words with spaces',rle:'Count first, then colour code'};
        input.placeholder=Object.hasOwn(placeholders,q.format)?placeholders[q.format]:'Whole number only';
        input.oninput=()=>{send.disabled=!input.value.trim();note.textContent='';};
      }
      if(practice&&q.hint){
        hint=node(form,'details','rc-hint');
        const label=node(hint,'summary','');
        icon(label,'bulb');label.append('Show a hint');icon(label,'chevron-down');
        node(hint,'p','',display(q.hint));
      }
      const note=node(form,'p','rc-error');note.setAttribute('role','alert');
      const send=node(form,'button','rc-btn rc-submit','Check answer');send.type='submit';send.disabled=true;
      if(input){
        note.id='rc-format';input.setAttribute('aria-describedby',note.id);
        input.onfocus=()=>send.scrollIntoView({block:'nearest'});
      }
      focusTitle(heading);
      const fields=[send,...(input?[input]:choices)];
      form.onsubmit=async e=>{
        e.preventDefault();
        const answer=input?input.value.trim():selected;
        if(!answer||busy||!current(id))return;
        if(warmup&&schoolDay()!==opened)return resume();
        if(pending?.answer!==answer)pending=practice?
          {topic:i.topic,skill:i.skill,nonce:q.nonce,answer}:
          {topic:i.topic,skill:i.skill,token:q.token,request_id:crypto.randomUUID(),answer};
        busy=true;note.textContent='';fields.forEach(n=>n.disabled=true);
        try{
          const r=await api(path+(practice?'/practice':'/check'),'POST',pending);
          if(!current(id))return;
          if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.correct!=='boolean')
            throw Error('Malformed check result');
          if(warmup&&r.day!==warmup.day)return changedDay();
          const more=last?.due>1;
          pending=null;send.remove();hint?.remove();
          if(!practice){
            ref++;last=null;
            if(warmup)advance();else meter(skill,r.stage,progress);
          }
          if(!practice){
            // School dates arrive as ISO strings; convert to day numbers.
            const num=v=>Number.isInteger(v)?v:
              typeof v==='string'?Math.floor(Date.parse(v+'T00:00:00Z')/86400000):NaN;
            const prior=num(i.last_on||i.source_day),today=num(r.day);
            if(Number.isFinite(prior)&&Number.isFinite(today))
              window.CSMetrics?.delayedCheckResult(prior,today,r.correct,false);
          }
          followup(panel,i,q,r,practice,more,warmup);
        }catch(e){
          if(!current(id))return;
          if(e.status===409){
            if(warmup)return resume();
            send.remove();hint?.remove();note.textContent='Your progress has changed.';
            const view=button(panel,'rc-btn','View progress',()=>load(false,i));
            if(document.activeElement===document.body)view.focus({preventScroll:true});
            return;
          }
          busy=false;fields.forEach(n=>n.disabled=false);
          if(e.status===422){
            pending=null;note.textContent=e.message&&!e.message.includes('[object')?display(e.message):'Check the format and digit count. You can still try again.';
            if(input)input.focus();
            else if(document.activeElement===document.body)
              (choices.find(c=>c.getAttribute('aria-pressed')==='true')||choices[0])?.focus({preventScroll:true});
            send.scrollIntoView({block:'nearest'});
          }
          else{note.textContent='No result yet. Keep your answer and retry.';send.textContent='Retry';
            if(document.activeElement===document.body)send.focus({preventScroll:true});}
          return;
        }
        if(!practice)window.StudyPlan?.changed?.();
      };
    }catch(e){
      if(!current(id))return;
      if(warmup){
        if(e.status===409&&!changed)return resume();
        loading.remove();fail(panel,e,resume);return;
      }
      if(e.status===409)return load(false,i);
      loading.remove();fail(panel,e,()=>play(i,practice));
    }
  }
  return {mount,entry,refresh,open(p,autoPlay=false){root=p;load(autoPlay);},leave(){seq++;root?.replaceChildren();root=null;fromProgress=null;}};
})();
