'use strict';
window.ChapterRun=(()=>{
  const display=value=>window.CSEnglish?.text?.(value)??value;
  const path='/v1/chapter-run';
  const symbols=['binary','math-function','typography','photo','headphones','box','sparkles'];
  const guide=['Convert units and number bases','Read signed values','From characters to bytes','Pixels, colour depth and headers','Sample rate, duration and channels','Calculate space saved','Try six new questions'];
  let root,launch,toFocus,seq=0,summary,refreshing,last=0;
  function node(p,tag,cls='',value){
    const n=document.createElement(tag);n.className=cls;
    if(value!=null)n.textContent=display(value);
    p.append(n);return n;
  }
  const box=(p,cls)=>node(p,'div',cls);
  function icon(p,k){const i=node(p,'i','ti ti-'+k);i.setAttribute('aria-hidden','true');return i;}
  function button(p,cls,text,handler,key){
    const b=node(p,'button',cls);b.type='button';
    if(key)icon(b,key);if(text)b.append(display(text));b.onclick=handler;return b;
  }
  function art(p){
    const img=node(p,'img','cr-art');img.src='/ui/chapter-flag.svg';img.alt='';
    img.width=240;img.height=176;
  }
  function parkLink(parent,primary=false){
    if(!document.querySelector('meta[name="park-pilot"][content="1"]'))return false;
    const link=node(parent,'a',primary?'cr-park cr-btn':'cr-park','Visit our class park');
    link.href='/park';
    icon(link,primary?'arrow-right':'chevron-right');
    return true;
  }
  function active(id){return root&&!root.hidden&&!el('revision').hidden&&!leaving&&id===seq;}
  function top(){el('revision').scrollTop=0;}
  function mount(go,focus){
    launch=go;toFocus=focus;
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&!leaving&&role==='student'&&!el('revision').hidden){
        if(active(seq)&&root.querySelector('.cr-world'))load(null,'map',false);
        else if(document.querySelector('#sp-today:not([hidden]) .cr-launch'))refresh(true);
      }
    });
  }
  function updateEntry(){
    const b=document.querySelector('.cr-launch');
    if(!b||leaving)return;
    const done=summary?.completed||0,full=done===30;
    b.querySelector('b').textContent=full?'See solutions':summary?.started?'Continue':'Start practice';
    b.querySelector('.cr-entry-count').textContent=summary?.started?done+' / 30':'6 topics · 1 challenge';
    b.querySelectorAll('.cr-mini i').forEach((n,i)=>n.style.setProperty('--part',
      ((summary?.units?.[i]||0)/(i===6?6:4))*100+'%'));
  }
  async function refresh(force=false){
    if(refreshing||(!force&&summary&&Date.now()-last<6000))return;
    refreshing=true;const before=seq;
    try{
      const result=await api(path+'/summary');
      if(!leaving&&before===seq){summary=result;last=Date.now();updateEntry();}
    }catch{/* The standalone route still retries when opened. */}
    finally{refreshing=false;}
  }
  function entry(parent){
    const b=button(parent,'cr-launch','',launch);
    art(b);
    const name=box(b,'cr-entry-copy');
    node(name,'strong','','Ch. 1 · Information representation');
    node(name,'span','cr-entry-count','6 topics · 1 challenge');
    const strip=box(name,'cr-mini');strip.setAttribute('aria-hidden','true');
    for(let i=0;i<7;i++)node(strip,'i');
    node(b,'b','','Start practice');icon(b,'chevron-right');
    updateEntry();refresh();
  }
  let direct=false,fromProgress=false;
  function open(p,unit){
    fromProgress=unit?.fromProgress===true;
    if(fromProgress)unit=unit.unit;
    root=p;direct=Number.isInteger(unit)&&unit>=1&&unit<=7;
    load(direct?unit:null,direct?'play':'map');
  }
  function back(page,topic){
    if(fromProgress)heading(page,'Back to progress',()=>window.SkillProgress.show(topic,'chapter'));
    else if(direct)heading(page,'Back to Today',()=>window.StudyPlan.go('today'));
    else heading(page,'Back to path',()=>load(null,'map'));
  }
  function leave(){
    seq++;root?.replaceChildren();root=null;
  }
  function heading(p,label,action){
    const bar=box(p,'cr-top');
    button(bar,'cr-back',label,action,'arrow-left');
    node(bar,'span','','9618  /  CHAPTER 01');
  }
  function meter(p,num,total){
    const m=box(p,'cr-meter');m.setAttribute('role','progressbar');
    m.setAttribute('aria-label','Questions passed');m.setAttribute('aria-valuemin','0');
    m.setAttribute('aria-valuemax',total);m.setAttribute('aria-valuenow',num);
    const fill=node(m,'i');fill.style.width=(num/total*100)+'%';
  }
  function flag(p,symbol,caption){
    const l=box(p,'cr-kicker');icon(l,symbol);l.append(caption);return l;
  }
  function info(e){
    return e.status&&e.status!==422||e.status===422&&!e.message.includes('object Object')?
      display(e.message):'Check your connection and try again.';
  }
  async function load(unit,view,scroll=true){
    const id=++seq;
    if(!root||leaving)return;
    if(!root.children.length)node(root,'p','cr-wait','Loading Chapter 1…');
    root.setAttribute('aria-busy','true');
    root.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      const data=await api(path+'?quick=true'+(unit?'&unit='+unit:''));
      if(!active(id))return;
      summary={completed:data.completed,started:data.completed>0||data.units.some(x=>x.mistakes),
        units:data.units.map(x=>x.completed)};
      last=Date.now();updateEntry();
      root.replaceChildren();
      if(scroll)top();
      if(view==='map')world(data);
      else if(data.current)exercise(data,id);
      else if(data.units[data.selected-1].status==='complete')finish(data);
      else world(data);
    }catch(e){
      if(!active(id))return;
      root.replaceChildren();
      heading(root,'Back to Today',()=>window.StudyPlan.go('today'));
      const fail=box(root,'cr-paper cr-oops');node(fail,'p','',info(e));
      button(fail,'cr-btn','Reload',()=>load(unit,view),'refresh');
    }finally{if(root&&id===seq)root.removeAttribute('aria-busy');}
  }
  function world(data){
    const u=data.units[data.selected-1],mixed=u.unit===7,done=u.status==='complete';
    const container=box(root,'cr-world');
    heading(container,'Back to Today',()=>window.StudyPlan.go('today'));
    window.NetworkRun?.picker(container.querySelector('.cr-top'),1);
    const banner=box(container,'cr-banner');
    const hero=box(banner,'cr-hero-copy');
    flag(hero,'book-2','Chapter 1 review');
    node(hero,'h2','','Information representation');
    const total=box(hero,'cr-total');
    meter(total,data.completed,30);node(total,'strong','',data.completed+' / 30');
    parkLink(hero);
    art(banner);
    const area=box(container,'cr-area');
    const road=node(area,'section','cr-road');
    const label=box(road,'cr-road-title');
    node(label,'h3','','Your path');
    const groups=data.units.filter(item=>item.unit!==7&&item.status==='complete').length;
    node(label,'small','',data.finished?'Chapter complete':groups===6?'Challenge unlocked':groups+' / 6 sets');
    const trail=box(road,'cr-trail');
    for(const item of data.units){
      const pick=item.unit===u.unit,locked=item.status==='locked',passed=item.status==='complete';
      const b=button(trail,'cr-node cr-tone-'+item.unit,'',()=>{
        if(pick){root.querySelector('.cr-start')?.focus();return;}
        load(item.unit,'map',false);
      });
      b.dataset.unit=item.unit;b.dataset.status=item.status;
      b.setAttribute('aria-pressed',String(pick));b.disabled=locked;
      const next=item.unit===data.recommended&&!passed&&!locked;
      if(next)b.setAttribute('aria-current','step');
      const bubble=box(b,'cr-bubble');icon(bubble,locked?'lock':passed?'check':symbols[item.unit-1]);
      const meta=box(b,'cr-stop');
      node(meta,'strong','',item.topic);
      node(meta,'small','',locked?'Finish all six sets to unlock':guide[item.unit-1]);
      if(!locked){
        const count=item.completed+' / '+item.count;
        node(b,'span','cr-number',passed?'Passed':next?'Next':item.completed?count:'');
        if(next||passed)b.setAttribute('aria-label',display(item.topic)+', '+guide[item.unit-1]+', '+(next?'Next, ':'')+'Passed '+count);
      }
    }
    const side=node(area,'aside','cr-preview cr-tone-'+u.unit);
    const intro=box(side,'cr-intro');
    const group=box(intro,'cr-school');
    icon(group,symbols[u.unit-1]);
    const section=box(intro,'');
    node(section,'small','',(mixed?'Final challenge':'Set '+u.unit)+' · '+(done?'Passed':u.completed?'Passed '+u.completed+' / '+u.count:u.count+' questions'));
    node(section,'h3','',u.topic);
    node(side,'p','cr-why',data.recommended===u.unit?data.reason:
      done?'All correct. Revisit the solutions any time.':guide[u.unit-1]+'.');
    const entries=box(side,'cr-list');
    for(const step of data.steps){
      const state=step.completed?'passed':step.step===u.completed?'now':'later';
      const row=box(entries,'cr-part cr-'+state);
      if(step.completed)icon(row,'circle-check');else node(row,'span','',step.step+1);
      node(row,'strong','',mixed?step.topic:step.label);
      if(state==='now')node(row,'small','',data.current?.tries?'Resume':'Next');
    }
    const go=button(side,'cr-btn cr-start',done?'Review this set':u.completed||data.current?.tries?'Continue':mixed?'Start challenge':'Start practice',()=>load(u.unit,'play'));
    icon(go,'arrow-right');
    window.PaperDrill.entry(side);
    node(side,'p','cr-private','Progress saves after each check. No exam marks or XP.');
    if(el('revision').scrollTop>0&&window.innerWidth<=810)side.scrollIntoView({block:'nearest'});
  }
  function exercise(data,id){
    const q=data.current,g=data.units[q.unit-1],mixed=q.unit===7;
    const page=box(root,'cr-exercise cr-tone-'+q.unit);
    back(page,q.topic);
    const bar=box(page,'cr-strip');
    node(bar,'strong','',g.topic);meter(bar,q.step,g.count);
    node(bar,'span','',q.step+1+' / '+g.count);
    const sheet=node(page,'article','cr-paper');
    const tag=flag(sheet,symbols[mixed?q.step:q.unit-1],q.label);
    if(q.revisit)node(tag,'span','cr-revisit','Review');
    node(sheet,'h2','cr-question',q.prompt).lang='en';
    if(q.worked){
      const details=node(sheet,'details','cr-prior');
      node(details,'summary','','Previous solution');
      node(details,'div','cr-previous',q.previous_prompt);
      node(details,'p','',q.worked);
    }
    const form=node(sheet,'form','cr-form');
    const hint={binary:'Keep all leading zeros',hex:'Two hexadecimal digits',letter:'Check capitalisation',denary:'Whole number only'};
    const line=box(form,'cr-answer-label');
    const label=node(line,'label','','Your answer');label.htmlFor='cr-input';
    node(line,'small','',hint[q.format]);
    const field=box(form,'cr-input');
    const answer=node(field,'input','cr-answer');
    answer.id='cr-input';answer.required=true;answer.maxLength=32;answer.spellcheck=false;answer.autocomplete='off';answer.autocapitalize='off';
    answer.placeholder=q.format==='binary'?'0 / 1':q.format==='hex'?'00 – FF':q.format==='letter'?'a – z':'Answer';
    if(q.format==='binary'||q.format==='denary'&&q.topic!=='补码运算')answer.inputMode='numeric';
    node(field,'span','',q.unit_label);
    const keys=box(form,'cr-keys');
    if(q.format==='binary'||q.format==='hex'){
      for(const n of q.format==='binary'?['0','1']:['A','B','C','D','E','F']){
        button(keys,'cr-key',n,()=>{
          if(answer.disabled||answer.value.length>=32)return;
          answer.setRangeText(n,answer.selectionStart,answer.selectionEnd,'end');
          answer.dispatchEvent(new Event('input'));answer.focus();
        });
      }
      const del=button(keys,'cr-key cr-del',q.format==='hex'?'⌫':'Delete',()=>{
        const {selectionStart:a,selectionEnd:b}=answer;
        answer.setRangeText('',a===b?Math.max(0,a-1):a,b,'end');
        answer.dispatchEvent(new Event('input'));answer.focus();
      });
      del.setAttribute('aria-label','Delete one digit');
    }else keys.hidden=true;
    const error=node(form,'p','cr-error');error.setAttribute('role','alert');
    let attempt=q.tries,pending,busy=false;
    const feed=box(sheet,'cr-feedback');feed.setAttribute('role','status');feed.hidden=true;
    const foot=box(sheet,'cr-foot');
    const submit=button(foot,'cr-btn cr-submit','Check answer',()=>form.requestSubmit(),'check');
    submit.disabled=true;
    function feedback(ok,changed,text,guide){
      feed.replaceChildren();feed.hidden=false;feed.dataset.kind=ok?'right':changed?'show':'hint';
      if(!ok&&!changed&&window.MistakeGuide?.show(feed,guide,text))return;
      flag(feed,ok?'circle-check':changed?'book-2':'bulb',ok?'Correct':changed?'Review this step, then try a new question':'Try again');
      node(feed,'p','',text);
    }
    if(q.hint)feedback(false,false,q.hint,q.guide);
    answer.addEventListener('input',()=>{
      error.textContent='';submit.disabled=busy||!answer.value.trim();
    });
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy||!active(id)||submit.disabled)return;
      const value=answer.value.trim();
      if(!value)return;
      if(!pending||pending.answer!==value||pending.tries!==attempt)
        pending={unit:q.unit,step:q.step,tries:attempt,...(q.quick?{quick:true}:{}),answer:value,request_id:crypto.randomUUID()};
      busy=true;error.textContent='';submit.disabled=true;answer.disabled=true;
      for(const n of keys.children)n.disabled=true;
      try{
        const r=await api(path+'/check','POST',pending);
        if(!active(id))return;
        attempt=r.tries;pending=null;summary=null;last=0;
        feedback(r.correct,r.changed,r.worked||r.hint,r.guide);
        if(r.correct||r.changed){
          foot.replaceChildren();keys.hidden=true;
          const go=button(foot,'cr-btn cr-next',r.changed?'Try a new question':q.step+1===g.count?'See results':'Next',()=>load(q.unit,'play'));
          icon(go,'arrow-right');go.focus({preventScroll:true});
          if(r.correct){
            window.StudyPlan.checkin();
            bar.querySelector('.cr-meter i').style.width=((q.step+1)/g.count*100)+'%';
            bar.querySelector('.cr-meter').setAttribute('aria-valuenow',q.step+1);
          }
        }else{
          busy=false;answer.disabled=false;answer.select();
          for(const n of keys.children)n.disabled=false;
          submit.disabled=false;submit.textContent='Check again';
        }
        foot.scrollIntoView({block:'nearest'});
      }catch(e){
        if(!active(id))return;
        error.textContent=info(e);
        if(e.status===409){
          foot.replaceChildren();
          button(foot,'cr-btn cr-sync','View progress',()=>load(q.unit,'play'),'refresh');
        }else{
          busy=false;submit.disabled=false;answer.disabled=false;
          for(const n of keys.children)n.disabled=false;
          if(e.status===422){pending=null;answer.focus();}
        }
      }
    };
  }
  function recap(sheet,steps,mixed){
    const gains=box(sheet,'cr-gains');
    if(mixed)node(gains,'strong','cr-challenge','Final challenge');
    // A step can have several misses, including on a previous variant. Count
    // the completed skill once and keep its reminder separate from the solution.
    for(const corrected of [false,true]){
      const group=steps.filter(s=>!!s.mistakes===corrected);
      if(!group.length)continue;
      const row=box(gains,corrected?'cr-corrected':'cr-first');
      const label=node(row,'strong','');
      icon(label,corrected?'refresh':'circle-check');
      label.append(corrected?'Corrected':'First try');
      node(row,'span','',group.map(s=>display(s.label)).join(' · '));
    }
    const tip=steps.filter(s=>s.mistakes&&s.reminder?.why).sort((a,b)=>b.mistakes-a.mistakes)[0];
    if(tip){
      const hint=box(gains,'cr-remember');
      icon(hint,'bulb');
      node(hint,'p','',tip.reminder.why);
    }
    const review=node(sheet,'details','cr-solutions');
    const reveal=node(review,'summary','',mixed?'Challenge solutions':'See solutions');
    icon(reveal,'chevron-down');
    const details=box(review,'cr-worked');
    for(const step of steps){
      const d=node(details,'section','');
      const line=box(d,'cr-work-title');
      node(line,'strong','',step.label);
      node(line,'small','',step.mistakes?'Corrected':'First try');
      node(d,'p','cr-previous',step.prompt);node(d,'p','',step.worked);
      if(step!==tip)window.MistakeGuide?.recap(d,step.reminder);
    }
  }
  function finish(data){
    const g=data.units[data.selected-1],mixed=g.unit===7;
    const page=box(root,'cr-complete cr-tone-'+g.unit);
    back(page,mixed?null:g.topic);
    const sheet=box(page,'cr-paper');
    const hero=box(sheet,'cr-victory');
    const copy=box(hero,'cr-win-copy');
    flag(copy,'sparkles',mixed?'Chapter 1 complete':'Set '+g.unit+' complete');
    const title=node(copy,'h2','',mixed?data.completed+' questions solved':g.topic);
    const total=mixed?data.completed:g.count;
    const first=mixed?data.units.reduce((n,u)=>n+u.first_try,0):g.first_try;
    node(copy,'p','cr-recap',first===total?'All '+total+' right on your first try!':
      first?first+' right on the first try · '+(total-first)+' corrected':'All '+total+' corrected.');
    const stamp=node(copy,'p','cr-stamp');
    art(hero);
    stamp.hidden=true;
    api('/v1/study-growth?view=checkin').then(d=>{
      if(!d.done||!stamp.isConnected||leaving)return;
      stamp.hidden=false;icon(stamp,'circle-check');
      stamp.append('Checked in today · '+d.streak+'-day streak');
    }).catch(()=>{ /* The solved exercises remain accessible offline. */ });
    recap(sheet,data.steps,mixed);
    const links=box(sheet,'cr-links');
    const focus=mixed?[...data.steps].sort((a,b)=>b.mistakes-a.mistakes||
      data.units[b.step].mistakes-data.units[a.step].mistakes)[0]:g;
    const topic=focus.topic,unit=mixed?focus.step+1:g.unit;
    const park=mixed&&data.finished&&parkLink(links,true);
    if(!data.finished){
      const next=data.units[data.recommended-1];
      const resume=next.completed||next.mistakes;
      // The server considers due reviews when choosing the next unopened set.
      const action=next.unit===7?(resume?'Resume challenge':'Start challenge'):resume?'Resume set':'Next set';
      icon(button(links,'cr-btn cr-advance',action,()=>load(null,'play')),'arrow-right');
    }else if(!park&&window.NetworkRun){
      button(links,'cr-btn cr-practice','Explore Chapter 2',()=>window.StudyPlan.go('chapter2'),'arrow-right');
    }
    const more=node(links,'details','cr-more');
    node(more,'summary','','More options');
    if((!fromProgress||mixed)&&window.SkillProgress?.show)button(more,'cr-progress','Progress · '+display(topic),()=>window.SkillProgress.show(topic,'chapter'),'chart-bar');
    window.PaperDrill.entry(more,unit);
    if(park&&window.NetworkRun)button(more,'cr-practice','Explore Chapter 2',()=>window.StudyPlan.go('chapter2'),'arrow-right');
    button(more,'cr-practice','Past papers & flashcards',()=>toFocus(topic),'book-2');
    if(!mixed)button(more,'cr-share','Write a card for classmates',()=>window.Community.shareCard(topic),'pencil');
    if(!direct)button(more,'cr-exit','Back to Today',()=>window.StudyPlan.go('today'),'arrow-left');
    node(sheet,'p','cr-private','Progress saved. No change to your exam marks.');
    title.tabIndex=-1;title.focus({preventScroll:true});
  }
  return {mount,entry,open,leave};
})();
