'use strict';
// Both chapters share the shell and check-in. Only the server selects the
// question, checks an answer, awards a pass and unlocks the challenge.
window.NetworkRun=(()=>{
  const endpoint='/v1/chapters/2';
  let pane,seq=0,toFocus,fromProgress,fromBook;
  const node=(p,t,c='',s)=>{
    const n=document.createElement(t);n.className=c;
    if(s!=null)n.textContent=s;
    p.append(n);return n;
  };
  const box=(p,c,s)=>node(p,'div',c,s);
  function icon(p,k){
    const n=node(p,'i','ti ti-'+k);n.setAttribute('aria-hidden','true');
  }
  function button(p,c,s,fn,glyph){
    const b=node(p,'button',c,s);b.type='button';b.onclick=fn;
    if(glyph)icon(b,glyph);
    return b;
  }
  function art(p,src='signal-hill'){
    const img=node(p,'img','cr-art');img.src='/ui/'+src+'.svg';img.alt='';
  }
  function meter(p,n,max,label){
    const el=box(p,'cr-meter');
    el.setAttribute('role','progressbar');el.setAttribute('aria-label',label);
    el.setAttribute('aria-valuemin',0);el.setAttribute('aria-valuemax',max);
    const bar=node(el,'i');
    const cap=Number.isFinite(max)&&max>0?max:1;
    el.setAttribute('aria-valuemax',cap);
    const set=v=>{const n=Math.min(cap,Math.max(0,Number.isFinite(v)?v:0));el.setAttribute('aria-valuenow',n);bar.style.width=n/cap*100+'%';};
    set(n);return set;
  }
  function focus(el){
    el.tabIndex=-1;el.focus({preventScroll:true});
  }
  function picker(top,active){
    top.querySelector('span')?.remove();
    const choose=node(top,'nav','nr-picker');
    choose.setAttribute('aria-label','Lesson paths');
    for(const n of [1,2]){
      const b=button(choose,'','Ch. '+n,()=>{if(active!==n)window.StudyPlan.go('chapter'+n);});
      b.setAttribute('aria-label','Chapter '+n+' · '+(n===1?'Information representation':'Communication'));
      if(active===n)b.setAttribute('aria-current','page');
    }
  }
  function heading(p,home=false){
    const row=box(p,'cr-top');
    const back=button(row,'cr-back','',home?()=>window.StudyPlan.go('today'):
      fromBook?()=>window.StudyPlan.go('recall'):fromProgress?()=>window.StudyPlan.go('progress'):()=>load(),'arrow-left');
    back.append(home?'Back to Today':fromBook?'Back to mistakes':fromProgress?'Back to progress':'Chapter 2 path');
    if(home)picker(row,2);
    else node(row,'span','','9618  /  CHAPTER 02');
  }
  function open(p,unit,focusTopic){
    pane=p;toFocus=focusTopic;
    fromProgress=unit?.fromProgress===true;
    fromBook=unit?.fromBook===true;
    if(fromBook||fromProgress)unit=unit.unit;
    load(Number.isInteger(unit)&&unit>=1&&unit<=10?unit:null);
  }
  function leave(){
    seq++;pane?.removeAttribute('aria-busy');pane?.replaceChildren();pane=null;
  }
  const active=id=>id===seq&&pane&&!pane.hidden&&!el('revision').hidden&&!leaving;
  async function load(unit){
    const id=++seq;
    if(!active(id))return;
    if(!pane.firstChild)node(pane,'p','cr-wait','Loading Chapter 2…');
    pane.setAttribute('aria-busy','true');
    pane.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      const d=await api(endpoint+(unit?'?unit='+unit:''));
      if(!active(id))return;
      // Validate before replacing the screen: a malformed payload takes
      // the failure path below instead of half-rendering over the lesson
      // the student is looking at (or trapping them on an empty map).
      if(!d||typeof d!=='object'||!Array.isArray(d.units)||!d.units.length||
         d.units.length>20||!d.units.every(u=>u&&typeof u==='object')||
         (unit&&!d.units[unit-1]))
        throw Error('Chapter unavailable');
      const cur=d.current;
      if(unit&&cur!=null&&(typeof cur!=='object'||!Number.isInteger(cur.step)||
         cur.step<0||typeof cur.prompt!=='string'||!Array.isArray(cur.options)||
         cur.options.length<2||cur.options.length>6||
         !cur.options.every(o=>typeof o==='string')||
         (cur.tries!=null&&!Number.isFinite(cur.tries))))
        throw Error('Chapter unavailable');
      if(unit&&!cur&&d.units[unit-1].status==='complete'&&
         (!Array.isArray(d.steps)||!d.steps.every(x=>x&&typeof x==='object')))
        throw Error('Chapter unavailable');
      // The requested unit locates the lesson even if the payload's
      // selected marker is missing or out of range.
      if(unit&&(!Number.isInteger(d.selected)||d.selected<1||d.selected>d.units.length))
        d.selected=unit;
      window.StudyPlan.remember(2,unit&&(d.current||d.units[unit-1].status==='complete')?unit:null);
      pane.replaceChildren();el('revision').scrollTop=0;
      if(unit&&d.current)question(d,id);
      else if(unit&&d.units?.[unit-1]?.status==='complete')finish(d);
      else map(d);
    }catch(e){
      if(!active(id))return;
      pane.replaceChildren();heading(pane,true);
      const fail=box(pane,'cr-paper cr-oops');
      node(fail,'p','','Could not load this lesson. Check your connection and try again.');
      button(fail,'cr-btn','Reload',()=>load(unit),'refresh').focus({preventScroll:true});
    }finally{if(active(id))pane.removeAttribute('aria-busy');}
  }
  // A missing bank or an older API must never prevent the next lesson.
  const paperTokens=new WeakMap();
  async function paperLink(host,unit=0,advance,extra,chapter=2){
    const token=(paperTokens.get(host)||0)+1;paperTokens.set(host,token);
    const valid=()=>paperTokens.get(host)===token&&host.isConnected&&!host.closest('[hidden],[aria-busy="true"]')&&!leaving;
    let data;
    try{data=await api('/v1/paper-drill?'+(chapter===2?'chapter=2&':'')+'unit=0');}catch{return;}
    if(!data||typeof data!=='object'||!valid()||(data.chapter||1)!==chapter||
      !Number.isFinite(data.total)||data.total<=0)return;
    const units=Array.isArray(data.units)?data.units.filter(r=>r&&typeof r==='object'):[];
    const g=unit&&units.find(r=>r.unit===unit);
    const completed=Number.isFinite(data.completed)&&data.completed>0?Math.trunc(data.completed):0;
    const label='Paper drills · '+completed+' / '+data.total;
    if(!unit){
      const link=host.querySelector('.nr-papers')||button(host,'nr-papers','',()=>
        window.PaperDrill.open(0,link,false,chapter,()=>{if(valid())paperLink(host,0,null,null,chapter);}));
      if(host.firstChild!==link)host.replaceChildren(link);
      link.textContent=label;icon(link,'chevron-right');
      return;
    }
    let primary=host.querySelector('.nr-original');
    const available=g&&(Number(g.passed)||0)+(Number(g.blocked)||0)<(Number(g.total)||0);
    const promote=available&&(g.pending||!g.passed);
    if(!primary){
      primary=button(host,'nr-original','',()=>window.PaperDrill.open(unit,primary,false,chapter,()=>{
        if(valid())paperLink(host,unit,advance,extra,chapter);
      }));
    }
    const restore=document.activeElement===primary;
    primary.textContent=g?.pending?'Finish the paper drill':g?.passed?'Try another paper drill':'Try one exam part';
    primary.hidden=!available;
    primary.className='nr-original'+(promote?' cr-btn':'');
    advance?.classList.toggle('cr-btn',!promote);
    advance?.classList.toggle('nr-skip',!!promote);
    if(promote){
      icon(primary,'arrow-right');
      host.prepend(primary);
    }else{
      const summary=extra?.querySelector?.('summary');
      if(summary)summary.after(primary);else host.append(primary);
      if(restore)advance?.focus({preventScroll:true});
    }
  }
  function map(d){
    fromProgress=false;fromBook=false;
    const page=box(pane,'nr-map');
    heading(page,true);
    path(page,d,2,load);
  }
  function path(page,d,chapter,play){
    d=d&&typeof d==='object'?d:{};
    const first=chapter===1,limit=Array.isArray(d.units)?d.units.length:0;
    page.dataset.chapter=chapter;
    const units=Array.isArray(d.units)?d.units.filter(u=>u&&typeof u==='object'):[];
    const next=units[d.recommended-1]||units.find(u=>u.status!=='complete')||units.at(-1)||{unit:limit,title:'',completed:0};
    const final=next.unit===limit;
    const banner=box(page,'nr-banner');
    const body=box(banner,'nr-copy');
    const status=box(body,'nr-tag');
    icon(status,d.finished?'circle-check':'book-2');
    const name=first?'Information representation':'Communication';
    status.append('Chapter '+chapter+(d.finished?' complete':' · '+name));
    const title=node(body,'h2','',d.finished?name:(typeof next.title==='string'?next.title:name));
    const line=box(body,'nr-total');
    const doneTotal=Number.isFinite(d.completed)&&d.completed>0?Math.trunc(d.completed):0;
    const grandTotal=Number.isFinite(d.total)&&d.total>0?Math.trunc(d.total):0;
    meter(line,doneTotal,grandTotal,'Chapter '+chapter+' passes');
    node(line,'strong','',doneTotal+' / '+grandTotal);
    const resume=!!d.current?.tries||next.completed>0;
    const action=d.finished?'View results':resume?'Continue':final?'Start challenge':d.completed?'Next set':'Start lesson';
    button(body,'cr-btn nr-start'+(first?' cr-start':''),action,()=>play(next.unit),'arrow-right');
    art(banner,first?'chapter-flag':'signal-hill');
    const head=box(page,'cr-road-title');
    node(head,'h3','','Your path');
    const completed=units.filter(u=>u.status==='complete'&&u.unit!==limit).length;
    paperLink(node(head,'small','nr-paper-slot',completed+' / '+Math.max(0,limit-1)+' sets'),0,null,null,chapter);
    const list=box(page,'nr-road');
    for(const u of units){
      const done=u.status==='complete',locked=u.status==='locked',now=!done&&u.unit===d.recommended;
      const b=button(list,'nr-unit','',()=>play(u.unit));
      b.disabled=locked;b.dataset.unit=u.unit;b.dataset.state=done?'done':now?'next':u.status;
      if(now)b.setAttribute('aria-current','step');
      const dot=node(b,'span','nr-index');
      if(locked||done||u.unit===limit)icon(dot,locked?'lock':done?'check':'flag');
      else dot.textContent=u.unit;
      const label=node(b,'span','nr-name');
      node(label,'strong','',typeof u.title==='string'?u.title:'Set '+(Number.isInteger(u.unit)?u.unit:''));
      if(locked)node(label,'small','','Pass all '+Math.max(0,limit-1)+' sets to unlock');
      else if(now&&d.current&&typeof d.current.skill==='string')node(label,'small','',d.current.skill);
      else if(!done&&u.description)node(label,'small','',u.description);
      if(!locked){
        node(b,'span','nr-count',done?'Review':(Number.isFinite(u.completed)?Math.max(0,Math.trunc(u.completed)):0)+' / '+(Number.isFinite(u.total)?Math.max(0,Math.trunc(u.total)):0));
        icon(b,'chevron-right');
      }
    }
    focus(title);
  }
  function question(d,id){
    const q=d.current,u=d.units[d.selected-1];
    const page=box(pane,'cr-exercise cr-tone-2');
    heading(page);
    const line=box(page,'cr-strip');
    const update=meter(line,q.step,u.total,'Passed in this set');
    const position=node(line,'span','',q.step+1+' / '+u.total);
    position.setAttribute('aria-label','Question '+(q.step+1)+' of '+u.total);
    const sheet=node(page,'form','cr-paper nr-question');
    const meta=box(sheet,'nr-tag');
    icon(meta,u.unit===10?'flag':'book-2');meta.append(u.unit===10?'Mixed challenge · '+q.skill:q.skill);
    const title=node(sheet,'h2','cr-question',q.prompt);title.id='nr-prompt';
    window.TermHelp?.render(title,q.prompt);
    const group=node(sheet,'fieldset','nr-answers');group.setAttribute('aria-labelledby',title.id);
    const feedback=box(sheet,'nr-response');feedback.setAttribute('role','status');
    const error=box(sheet,'cr-error');error.setAttribute('role','alert');
    const foot=box(sheet,'nr-foot');
    const submit=node(foot,'button','cr-btn',q.hint?'Check again':'Check answer');
    submit.type='submit';submit.disabled=true;
    const options=[];
    let pending=null,tries=q.tries,awaiting=false,ended=false;
    for(const [i,text] of q.options.entries()){
      const label=node(group,'label','nr-option');
      const radio=node(label,'input');radio.type='radio';radio.name='answer';radio.value=i;
      radio.required=true;
      node(label,'span','nr-letter','ABCDEF'[i]||'').setAttribute('aria-hidden','true');
      node(label,'span','nr-text',text);
      radio.onchange=()=>{if(!awaiting&&!ended)submit.disabled=false;};
      options.push(radio);
    }
    function notice(type,heading,copy){
      feedback.replaceChildren();feedback.dataset.state=type;
      icon(feedback,type==='ok'?'circle-check':'bulb');
      const text=box(feedback,'');node(text,'strong','',heading);node(text,'p','',copy);
    }
    if(q.hint)notice('hint','Try once more',q.hint);
    else if(tries)notice('hint','New example','Use the same idea in this situation.');
    if(q.step&&u.unit!==10)node(foot,'small','',u.title);
    focus(title);
    sheet.onsubmit=async e=>{
      e.preventDefault();
      if(!active(id)||awaiting||ended)return;
      const answer=options.findIndex(o=>o.checked);
      if(answer<0)return;
      // On an uncertain network result replay exactly the same request.
      pending??={unit:u.unit,step:q.step,tries,answer,request_id:crypto.randomUUID()};
      group.disabled=true;submit.disabled=true;awaiting=true;error.textContent='';
      try{
        const r=await api(endpoint+'/check','POST',pending);
        if(!active(id))return;
        // A malformed success reply must not be read as a wrong answer
        // (which would permanently disable the chosen option); throwing
        // keeps the same pending request_id for a safe retry.
        if(!r||typeof r!=='object'||typeof r.correct!=='boolean'||
           (r.changed!=null&&typeof r.changed!=='boolean'))
          throw Error('Malformed check reply');
        tries=r.tries;pending=null;
        const selected=options[answer].parentElement;
        selected.dataset.result=r.correct?'yes':'no';
        if(r.correct||r.changed){
          ended=true;foot.replaceChildren();
          const last=q.step+1===u.total;
          if(r.correct){
            update(q.step+1);
            notice('ok',tries===1?'Correct':'Good correction',r.worked);
            window.StudyPlan.checkin();
          }else notice('hint','Let’s try a different example','The next question checks the same skill.');
          const next=button(foot,'cr-btn nr-next',r.changed?'Try another example':last?'See results':'Continue',()=>load(q.unit),'arrow-right');
          next.focus({preventScroll:true});
        }else{
          notice('hint','Try once more',r.hint);
          group.disabled=false;
          options[answer].checked=false;options[answer].disabled=true;
          submit.textContent='Check again';
          (options.find(o=>!o.disabled)||submit).focus({preventScroll:true});
        }
      }catch(err){
        if(!active(id))return;
        if(err.status===409||err.status===422){
          ended=true;
          error.textContent='Your question has changed. Reopen the lesson to continue.';
          foot.replaceChildren();
          button(foot,'cr-btn','View progress',()=>load(q.unit),'refresh').focus({preventScroll:true});
        }else{
          error.textContent='We couldn’t confirm this answer. Retry to check whether it was saved.';
          submit.disabled=false;submit.textContent='Retry';
          if(document.activeElement===document.body)submit.focus({preventScroll:true});
        }
      }finally{awaiting=false;}
      if(active(id))foot.scrollIntoView({block:'nearest'});
    };
  }
  function finish(d){
    const u=d.units[d.selected-1],mixed=u.unit===10;
    const page=box(pane,'cr-complete cr-tone-'+(mixed?7:2));
    heading(page);
    const sheet=box(page,'cr-paper nr-finish'),hero=box(sheet,'cr-victory');
    const copy=box(hero,'cr-win-copy');
    const tag=box(copy,'cr-kicker');icon(tag,'circle-check');
    tag.append(mixed?'Chapter 2 complete':'Set '+u.unit+' complete');
    const title=node(copy,'h2','',mixed?'36 questions solved':u.title);
    const first=(Array.isArray(d.steps)?d.steps:[]).filter(s=>s&&s.tries===1).length;
    node(copy,'p','cr-recap',(mixed?'Final challenge · ':'')+
      (first===u.total?'All '+first+' right on the first try!':first+' first try · '+(u.total-first)+' corrected'));
    art(hero,mixed?'trail':'signal-hill');
    const details=node(sheet,'details','nr-answers-key');
    const reveal=node(details,'summary','','Review answers');icon(reveal,'chevron-down');
    for(const s of (Array.isArray(d.steps)?d.steps:[]).filter(s=>s&&typeof s==='object').slice(0,50)){
      const row=node(details,'section');
      const title=box(row,'cr-work-title');
      node(title,'strong','',typeof s.skill==='string'?s.skill:'');
      node(title,'small','',s.tries===1?'First try':'Corrected');
      node(row,'p','',typeof s.prompt==='string'?s.prompt:'');
      node(row,'b','',Array.isArray(s.options)&&typeof s.options[s.choice]==='string'?s.options[s.choice]:'');
      node(row,'p','',typeof s.worked==='string'?s.worked:'');
    }
    const actions=box(sheet,'cr-links');
    if(!d.finished){
      const next=d.units[d.recommended-1]||{unit:u.unit,completed:0};
      button(actions,'cr-btn nr-advance',next.completed?'Continue set':next.unit===10?'Start challenge':'Next set',()=>load(next.unit),'arrow-right');
    }else button(actions,'cr-btn nr-advance','Back to Today',()=>window.StudyPlan.go('today'),'arrow-right');
    if(mixed)node(copy,'p','cr-stamp','Communication badge earned');
    const steps=Array.isArray(d.steps)?d.steps:[];
    const group=mixed&&steps.length?(d.units[[...steps].sort((a,b)=>b.tries-a.tries)[0].step]||u):u;
    const topic=group.topic;
    const extra=node(actions,'details','cr-more');
    node(extra,'summary','','More practice');
    paperLink(actions,group.unit,actions.querySelector('.nr-advance'),extra);
    if(mixed)button(extra,'','View badges',()=>window.Community.achievements(),'sparkles');
    button(extra,'','Flashcards on this topic',()=>window.Community.practiceTopic(topic),'stack-2');
    button(extra,'','Explore this topic',()=>toFocus(topic),'book-2');
    button(extra,'','Write a card for the class',()=>window.Community.shareCard(topic),'pencil');
    node(sheet,'p','cr-private','Progress saved · Exam marks unchanged');
    focus(title);
  }
  return {open,leave,picker,path,paperLink};
})();
