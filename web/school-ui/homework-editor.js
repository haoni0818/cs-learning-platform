'use strict';
// Keep unsent text in this tab. The only durable copy is scoped to the signed-in
// learner and the current assignment on the server. Never store it in history.
window.HomeworkEditor=(()=>{
  const entries=new Map();
  let visible=null;
  const live=s=>entries.get(s.id)===s&&!leaving;
  const dirty=s=>s.local!==s.base;
  const get=id=>api('/v1/homework-draft?question_id='+encodeURIComponent(id));
  function paint(s){
    if(s===visible&&s.id===current&&live(s))navigation.answerChanged();
  }
  function render(id){
    const s=visible?.id===id?visible:null;
    const target=el('side-pane'),button=el('send-teacher');
    target.toggleAttribute('data-checking',!!s&&!s.assigned&&!s.wasActive&&!s.version&&!s.other&&!s.error&&!s.closed);
    if(target.hasAttribute('data-homework')!==!!s){
      target.toggleAttribute('data-homework',!!s);
      el('hw-draft').hidden=!s;
      button.querySelector('span').textContent=s?'Submit homework':'Send to teacher';
      button.setAttribute('aria-describedby',s?'hw-note hw-message':'local-note');
    }
    const conflict=!!s?.other,issue=!!(s?.error||conflict||s?.closed);
    button.disabled=saving||!!(s&&(!s.version||issue||!s.local.trim()));
    if(!s)el('draft-label').classList.remove('hw-issue');
    const details=el('hw-copy');
    const sample=conflict?(s.other.answer||'(empty draft)'):'';
    const pre=details.querySelector('pre');
    if(pre.textContent!==sample){pre.textContent=sample;details.open=false;}
    if(!s)return false;
    const label=el('draft-label');
    label.textContent=s.closed?'Assignment closed':conflict?'Choose a draft':
      s.error?(dirty(s)?'Not saved':'Could not sync'):!s.version?'Checking draft…':
      s.writing||dirty(s)?'Saving…':s.restored?'Draft restored':s.local?'Draft saved':'Autosave on';
    label.classList.toggle('hw-issue',issue);
    el('hw-alert').hidden=!issue;
    el('hw-note').hidden=issue;
    el('hw-message').textContent=s.closed?
      'This task was submitted or withdrawn. You can still copy your text here. Check Homework for its status.':
      conflict?'The saved draft has changed. Compare both versions before deciding which to keep.':
      s.error?(navigator.onLine?'Could not sync your draft. Keep this tab open and try again.':
        'You’re offline. Keep this tab open. Saving will resume when you reconnect.'):'';
    const stranded=['hw-retry','hw-load','hw-keep'].includes(document.activeElement?.id)?
      document.activeElement:null;
    el('hw-retry').hidden=!s.error;
    el('hw-retry').textContent=s.version?'Retry save':'Retry';
    details.hidden=el('hw-load').hidden=el('hw-keep').hidden=!conflict;
    if(stranded?.hidden&&document.activeElement===document.body)
      el('answer').focus({preventScroll:true});
    return true;
  }
  function remove(s){
    clearTimeout(s.timer);
    entries.delete(s.id);
    if(visible===s){visible=null;navigation.answerChanged();}
  }
  function inactive(s){
    if(s.assigned||s.version||(s.wasActive&&dirty(s))){
      s.closed=true;
      s.error=false;
      paint(s);
    }else{
      if(s.wasActive&&!dirty(s)){
        drafts.delete(s.id);
        if(visible===s&&current===s.id)el('answer').value='';
      }
      remove(s);
    }
  }
  function accept(s,copy){
    s.version=copy.version;
    s.base=s.local=copy.answer;
    s.restored=!!s.local;
    s.other=null;
    drafts.set(s.id,s.local);
    if(visible===s&&current===s.id&&el('answer').value!==s.local)el('answer').value=s.local;
    paint(s);
  }
  async function read(s,conflict=false){
    if(!live(s))return;
    s.error=false;
    s.recheck=conflict;
    paint(s);
    try{
      const copy=await get(s.id);
      if(!live(s))return;
      if(!copy||typeof copy!=='object'||(copy.active&&(typeof copy.answer!=='string'||!Number.isInteger(copy.version)||copy.version<0)))
        throw new Error('Malformed draft response');
      if(!copy.active){inactive(s);return;}
      // A student may already have typed while this request was in flight.
      // An unrelated practice answer must never silently replace homework.
      if(conflict||(dirty(s)&&copy.answer!==s.local&&(copy.answer||s.previous||s.version))){
        s.other=copy;
      }else if(dirty(s)&&!copy.answer){
        s.version=copy.version;
        s.base='';
      }else accept(s,copy);
    }catch{if(live(s))s.error=true;}
    finally{paint(s);}
  }
  async function drain(s){
    while(live(s)&&s.version&&!s.error&&!s.closed&&!s.other&&dirty(s)){
      const body={question_id:s.id,version:s.version,answer:s.local};
      try{
        const copy=await api('/v1/homework-draft','PUT',body);
        if(!live(s))return;
        if(!copy||typeof copy!=='object'||(copy.active&&(typeof copy.answer!=='string'||!Number.isInteger(copy.version)||copy.version<0)))
          throw new Error('Malformed draft response');
        if(!copy.active){inactive(s);return;}
        const changed=!!s.base.trim()!==!!copy.answer.trim();
        s.version=copy.version;
        s.base=copy.answer;
        // A normalised/truncated echo that differs from what we sent,
        // with no newer local typing, would loop PUTs forever. Surface
        // it through the existing choose-a-draft conflict instead.
        if(copy.answer!==body.answer&&s.local===body.answer){s.other=copy;return;}
        if(changed)window.dispatchEvent(new CustomEvent('homework-draft-saved',
          {detail:{question_id:s.id,has_draft:!!s.base.trim()}}));
      }catch(error){
        if(!live(s))return;
        if(error.status===409)await read(s,true);
        else s.error=true;
        return;
      }
    }
  }
  async function flush(s){
    if(!s||!live(s))return;
    clearTimeout(s.timer);
    if(s.reading)await s.reading;
    if(s.writing)await s.writing;
    if(!live(s)||s.closed||s.error||s.other||!s.version||!dirty(s))return;
    if(!s.writing){
      s.writing=drain(s).finally(()=>{s.writing=null;paint(s);});
      paint(s);
    }
    await s.writing;
  }
  function check(s,conflict=false){
    s.reading=read(s,conflict).finally(()=>{s.reading=null;});
    void flush(s);
  }
  function attach(id){
    if(!id||role!=='student'||leaving||current!==id||el('study').hidden||el('desk').hidden||
       !/^9618_[sw]\d{2}_[1-4][1-3]_q[1-9]\d?$/.test(id))return;
    const assigned=!!history.state?.csHomework&&history.state.csAssigned===true;
    const prior=entries.get(id);
    if(prior&&!prior.closed&&(prior.writing||prior.reading||dirty(prior)||prior.other||prior.error)){
      visible=prior;
      prior.assigned||=assigned;
      el('answer').value=prior.local;
      paint(prior);
      return;
    }
    const local=el('answer').value;
    const s={id,assigned,local,base:prior?.base||'',previous:!!local&&(!prior||prior.closed),wasActive:!!prior?.version};
    visible=s;
    entries.set(id,s);
    check(s);
  }
  function detach(){
    void flush(visible);
    visible=null;
    render(null);
  }
  function edit(id,value){
    const s=visible;
    if(!s||s.id!==id)return;
    s.local=value;
    s.restored=false;
    clearTimeout(s.timer);
    if(!s.closed&&!s.other&&!s.error)s.timer=setTimeout(()=>flush(s),800);
  }
  function retry(s){
    if(!s||!live(s)||s.writing||s.reading||s.closed||s.other)return;
    s.error=false;
    if(!s.version||s.recheck)check(s,!!s.recheck);
    else void flush(s);
    paint(s);
  }
  function choose(keep){
    const s=visible;
    if(!s?.other||!live(s))return;
    s.recheck=false;
    if(!keep){accept(s,s.other);return;}
    s.version=s.other.version;
    s.base=s.other.answer;
    s.other=null;
    s.restored=false;
    paint(s);
    void flush(s);
  }
  async function prepare(id,answer){
    const s=entries.get(id);
    if(!s||s.local!==answer)return null;
    await flush(s);
    return live(s)&&!s.closed&&!s.other&&!s.error&&s.base===answer&&s.local===answer?s.version:null;
  }
  function failed(id){
    const s=entries.get(id);
    if(!s||s.writing||s.reading)return;
    s.recheck=true;
    check(s,true);
  }
  function submitted(id,attempt){
    const s=entries.get(id);
    if(s)remove(s);
    if(current===id&&history.state?.csHomework&&location.hash==='#papers/'+id){
      history.replaceState({...history.state,csAssigned:false,csAttempt:attempt},'',location.href);
      el('sm-context').querySelector('.hw-heading')?.setAttribute('data-receipt','');
      if(matchMedia('(max-width:850px)').matches)el('desk').scrollTop=el('history-section').scrollTop=0;
    }
    window.dispatchEvent(new CustomEvent('homework-submitted',{detail:{question_id:id,attempt_id:attempt}}));
  }
  const pending=()=>[...entries.values()].some(s=>dirty(s)||s.writing||s.other);
  async function canSignOut(){
    if(!pending())return true;
    await Promise.all([...entries.values()].map(flush));
    return !pending()||window.confirm('Some draft changes have not been saved. Sign out and discard them?');
  }
  function reset(){
    for(const s of entries.values())clearTimeout(s.timer);
    entries.clear();
    visible=null;
    render(null);
  }
  document.addEventListener('DOMContentLoaded',()=>{
    el('hw-load').onclick=()=>choose(false);
    el('hw-keep').onclick=()=>choose(true);
    el('hw-retry').onclick=()=>retry(visible);
    el('answer').addEventListener('blur',()=>flush(visible));
  });
  window.addEventListener('online',()=>{for(const s of entries.values())if(s.error)retry(s);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void flush(visible);});
  window.addEventListener('beforeunload',event=>{
    if(pending()){
      event.preventDefault();
      event.returnValue=true;
    }
  });
  return {render,attach,detach,edit,prepare,submitted,failed,reset,canSignOut,active:id=>entries.has(id)};
})();

// Only count a teacher comment once the learner has actually had it on screen.
// A background refresh, a score in a list, or an open overlay cannot clear it.
window.HomeworkFeedback=(()=>{
  let unread=new Map(),observer,retry;
  const acknowledged=new Map(),watching=new Map(),sending=new Set();
  const saved=item=>item.revision<=(acknowledged.get(item.attempt_id)||0);
  function visible(entry){
    if(leaving||document.hidden||!document.hasFocus()||document.querySelector('dialog[open]')||
        entry.item.question_id!==current||!entry.target.isConnected||
        el('study').hidden||el('desk').hidden||el('history-section').hidden)return false;
    const {left,top,width,height}=entry.target.getBoundingClientRect();
    if(!width||!height)return false;
    const x=left+width/2;
    // Check the beginning of the actual feedback, including clipping by the
    // desktop split pane, the phone navigation bar and any sheet above it.
    return [Math.min(4,height/3),Math.min(36,height*.8)].every(offset=>
      entry.target.contains(document.elementFromPoint(x,top+offset)));
  }
  function stop(entry){
    clearTimeout(entry.timer);
    entry.timer=null;
  }
  function forget(id){
    const entry=watching.get(id);
    if(!entry)return;
    stop(entry);
    observer.unobserve(entry.target);
    watching.delete(id);
  }
  async function acknowledge(entry){
    const {attempt_id,revision}=entry.item;
    stop(entry);
    if(sending.has(attempt_id)||watching.get(attempt_id)!==entry||!visible(entry))return;
    sending.add(attempt_id);
    try{
      const result=await api('/v1/feedback-read','PUT',{attempt_id,revision});
      if(leaving||result?.ok!==true)return;
      acknowledged.set(attempt_id,revision);
      window.Insights?.feedbackSeen(attempt_id,revision);
    }catch(error){
      if(leaving)return;
      // An updated mark belongs to its own revision. Never acknowledge it
      // using a timer that started while the old comment was visible.
      if(error.status===409||error.status===404){
        forget(attempt_id);
        window.Insights?.changed();
      }else{
        clearTimeout(retry);
        retry=setTimeout(check,12000);
      }
    }finally{
      sending.delete(attempt_id);
      if(watching.get(attempt_id)!==entry)check();
    }
  }
  function check(){
    for(const [id,entry] of watching){
      if(!visible(entry)){stop(entry);continue;}
      if(!entry.timer&&!sending.has(id))entry.timer=setTimeout(()=>acknowledge(entry),1200);
    }
  }
  function watch(){
    if(!unread.size&&!watching.size)return;
    for(const [id,entry] of watching){
      if(entry.item.revision!==unread.get(id)?.revision||!entry.target.isConnected||
          entry.item.question_id!==current||studentCards.get(id)?.row.revision!==entry.item.revision)forget(id);
    }
    for(const [id,item] of unread){
      if(watching.has(id)||item.question_id!==current)continue;
      const view=studentCards.get(id);
      if(!view||view.row.revision!==item.revision||view.row.phase!=='published')continue;
      const comment=view.outcome.querySelector(':scope > pre');
      const target=comment?.textContent.trim()?comment:view.outcome.querySelector(':scope > strong');
      if(!target)continue;
      observer??=new IntersectionObserver(check,{threshold:[0,.05,.25,.5,.75,1]});
      watching.set(id,{item,target});
      observer.observe(target);
    }
    check();
  }
  function snapshot(items){
    unread=new Map(items.filter(item=>!saved(item)).map(item=>[item.attempt_id,item]));
    watch();
    return unread;
  }
  function reset(){
    clearTimeout(retry);
    for(const id of watching.keys())forget(id);
    observer?.disconnect();
    unread.clear();
    acknowledged.clear();
  }
  let frame;
  function revisit(){
    if(!watching.size||frame)return;
    frame=requestAnimationFrame(()=>{frame=0;check();});
  }
  for(const event of ['blur','focus','online'])window.addEventListener(event,check);
  document.addEventListener('visibilitychange',check);
  document.addEventListener('scroll',revisit,{passive:true,capture:true});
  document.addEventListener('close',revisit,true);
  document.addEventListener('toggle',event=>{if(event.target.matches('dialog'))check();},true);
  return {snapshot,watch,reset};
})();

// Edit a submitted answer in place. Unsaved text is kept in this tab only.
// A newer publication or another tab's edit never rebases text silently.
window.SubmissionEdit=(()=>{
  const edits=new Map();
  function build(view){
    const box=document.createElement('div');
    box.className='hw-edit';box.hidden=true;
    const details=view.card.querySelector('.attempt-answer');
    details.after(box);
    const launch=text(box,'button','Edit submission');
    launch.type='button';launch.className='hw-edit-open';
    const note=text(box,'small','');
    note.className='hw-edit-note';note.setAttribute('role','status');
    const form=text(box,'form','');
    form.hidden=true;
    const field=text(form,'textarea','');
    field.className='form-control hw-edit-answer';
    field.setAttribute('aria-label','Revised answer');
    field.maxLength=12000;field.autocomplete='off';field.spellcheck=false;
    const message=text(form,'p','');
    message.setAttribute('role','status');
    const bar=text(form,'div','');
    const cancel=text(bar,'button','Cancel');
    cancel.type='button';cancel.className='hw-edit-close';
    const save=text(bar,'button','Update submission');
    save.type='submit';save.className='hw-edit-send';
    const ui={box,launch,form,field,details,message,note,cancel,save};
    view.edit=ui;
    launch.onclick=()=>{
      const row=view.row;
      if(!row.can_edit||leaving||typeof row.answer!=='string')return;
      edits.set(row.id,{revision:row.answer_revision||0,base:row.answer,value:row.answer});
      field.value=row.answer;
      show(view);field.focus({preventScroll:true});
    };
    cancel.onclick=()=>{
      const s=edits.get(view.row.id);
      if(!s||s.busy)return;
      if(s.value!==s.base&&!window.confirm('Discard your unsent changes?'))return;
      edits.delete(view.row.id);show(view);
      if(!launch.hidden)launch.focus({preventScroll:true});
    };
    field.oninput=()=>{
      const s=edits.get(view.row.id);
      if(!s||s.busy)return;
      s.value=field.value;s.error='';s.request=null;
      show(view);
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      const id=view.row.id,s=edits.get(id);
      if(!s||s.busy||save.disabled||leaving)return;
      const hadFocus=form.contains(document.activeElement);
      s.busy=true;s.error='';let updated=false;
      s.request??={attempt_id:id,revision:s.revision,answer:s.value,request_id:crypto.randomUUID()};
      show(view);
      try{
        const reply=await api('/v1/homework-edit','PUT',s.request);
        if(leaving||edits.get(id)!==s)return;
        if(reply.attempt_id!==id||reply.answer_revision!==s.revision+1)throw new Error();
        edits.delete(id);updated=true;
        const live=studentCards.get(id);
        if(live){
          if((live.row.answer_revision||0)<reply.answer_revision){
            live.row={...live.row,answer:s.value,answer_revision:reply.answer_revision};
          }
          show(live);
        }
        syncRows();
      }catch(e){
        if(leaving||edits.get(id)!==s)return;
        if([409,404].includes(e.status)){
          s.stale=true;syncRows();
        }else if(e.status===422){
          s.error='Check your answer and try again.';
        }else{
          s.unknown=true;
          s.error='No confirmation yet. Retry to check this update.';
        }
      }finally{
        s.busy=false;
        const live=studentCards.get(id);
        if(live&&!leaving){
          show(live);
          // The form that held focus is now hidden; land on Edit again.
          if(updated&&live.edit&&!live.edit.launch.hidden)live.edit.launch.focus({preventScroll:true});
          else if(!updated&&hadFocus&&document.activeElement===document.body&&live.edit){
            // Busy state disabled Save/Cancel: on failure return to Save, or
            // Cancel when the edit is stale and Save stays disabled.
            const target=[live.edit.save,live.edit.cancel,live.edit.field]
              .find(n=>!n.disabled&&!n.hidden);
            target?.focus({preventScroll:true});
          }
        }
      }
    };
    return ui;
  }
  function show(view){
    const row=view.row,revision=row.answer_revision||0;
    const s=edits.get(row.id);
    const shown=view.card.querySelector('.attempt-answer pre');
    const answerText=typeof row.answer==='string'?row.answer:'';
    if(shown.textContent!==answerText)shown.textContent=answerText;
    const include=view.card.querySelector('.tutor .answer-sharing');
    if(include&&revision){include.querySelector('input').checked=false;include.hidden=true;}
    const revise=view.card.querySelector('.load-answer');
    revise.hidden=!!row.can_edit||!!s;
    if(!view.edit&&!s&&!row.can_edit&&!revision)return;
    const {box,launch,form,field,details,message,note,cancel,save}=view.edit||build(view);
    const stale=s&&(s.stale||revision!==s.revision||!row.can_edit);
    const liveRetry=!!s?.unknown&&!s.stale;
    box.hidden=!s&&!row.can_edit&&!revision;
    launch.hidden=!!s||!row.can_edit;
    form.hidden=!s;
    note.textContent=s?'':revision?'Updated · Version '+(revision+1):'';
    details.hidden=!!s&&!stale;
    if(!s){field.value='';return;}
    if(field.value!==s.value)field.value=s.value;
    field.readOnly=!!(s.busy||liveRetry);
    cancel.disabled=!!s.busy;
    save.disabled=!!(s.busy||(stale&&!liveRetry)||!s.value.trim()||s.value===s.base);
    save.textContent=s.busy?'Updating…':liveRetry?'Retry':'Update submission';
    message.textContent=s.busy?'Sending your changes…':liveRetry?s.error:stale?
      'The submission has changed or closed. Your text is still here to copy. Cancel to see the latest version.':
      s.error||'Your teacher will see the new version when you update.';
  }
  const pending=()=>[...edits.values()].some(s=>s.busy||s.value!==s.base);
  window.addEventListener('beforeunload',event=>{
    if(!leaving&&pending()){event.preventDefault();event.returnValue=true;}
  });
  return {show,reset:()=>edits.clear(),pending};
})();
